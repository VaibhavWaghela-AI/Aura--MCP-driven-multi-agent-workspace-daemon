"""
AuraOS — Guardrail System: Tool-Call Loop Prevention
=====================================================

A middleware that sits BETWEEN the agent and the tool executor:

    guard.check(name, args)   -> called BEFORE execution.
                                 Returns None (proceed) or an intervention
                                 string to return as the tool result instead.
    guard.record(name, args, output, is_error)
                              -> called AFTER execution to update history.

Detection strategy
------------------
Tracks the last WINDOW_SIZE (5) tool calls as (tool, canonical-args,
output-fingerprint) tuples:

  * HARD LOOP  — same tool + same args + same error output repeated
                 `hard_loop_threshold` times: the call is VETOED, a
                 CRITICAL SYSTEM WARNING is injected, and the tool is
                 temporarily blocklisted so the agent MUST change strategy.
  * SOFT LOOP  — same tool + same args repeated (outputs vary): a milder
                 nudge is injected once, execution still proceeds.

The guard is deliberately framework-agnostic: it works as a hook inside
any executor (the self-healing graph's `execute_tools` node already calls
it), and `wrap_tool()` is provided for decorating standalone LangChain
tools.
"""

from __future__ import annotations

import hashlib
import json
import time
from collections import deque
from dataclasses import dataclass, field
from typing import Any, Callable, Deque, Optional

WINDOW_SIZE = 5

CRITICAL_WARNING = (
    "CRITICAL SYSTEM WARNING: You are in a loop. You have called the tool "
    "`{tool}` with identical arguments {n} times and received the same "
    "error every time. This call has been BLOCKED. Change your strategy: "
    "use a DIFFERENT tool, DIFFERENT arguments, or ask the user for help. "
    "The tool `{tool}` is suspended for your next {cooldown} tool calls.\n"
    "Repeated error was:\n{error}"
)

SOFT_WARNING = (
    "SYSTEM NOTICE: You have repeated the exact same call to `{tool}` "
    "{n} times. If the next attempt does not clearly make progress, "
    "switch to a different approach."
)


def _fingerprint(payload: Any) -> str:
    """Stable hash of arbitrary JSON-serializable data."""
    canonical = json.dumps(payload, sort_keys=True, default=str)
    return hashlib.sha256(canonical.encode()).hexdigest()[:16]


@dataclass
class CallRecord:
    tool: str
    args_fp: str
    output_fp: Optional[str] = None
    is_error: bool = False
    ts: float = field(default_factory=time.monotonic)

    @property
    def call_sig(self) -> str:
        return f"{self.tool}|{self.args_fp}"


class ToolCallGuard:
    """Sliding-window loop detector with veto power and tool cooldowns."""

    def __init__(
        self,
        *,
        window_size: int = WINDOW_SIZE,
        hard_loop_threshold: int = 3,   # identical call + identical error
        soft_loop_threshold: int = 3,   # identical call, any outcome
        cooldown_calls: int = 3,        # how long a vetoed tool stays suspended
    ):
        self.history: Deque[CallRecord] = deque(maxlen=window_size)
        self.hard_loop_threshold = hard_loop_threshold
        self.soft_loop_threshold = soft_loop_threshold
        self.cooldown_calls = cooldown_calls
        # tool name -> remaining cooldown (decremented on every OTHER call)
        self._suspended: dict[str, int] = {}
        self._soft_warned_sigs: set[str] = set()
        self._pending: Optional[CallRecord] = None

    # ------------------------------------------------------------------ #
    # Middleware hooks                                                    #
    # ------------------------------------------------------------------ #

    def check(self, tool: str, args: dict[str, Any]) -> Optional[str]:
        """Pre-execution hook.

        Returns None if the call may proceed, or an intervention string
        that MUST be returned to the agent as the tool result instead of
        executing the tool.
        """
        # Tick down suspensions on every attempted call.
        self._tick_cooldowns(exclude=tool)

        if self._suspended.get(tool, 0) > 0:
            remaining = self._suspended[tool]
            return (
                f"SYSTEM: `{tool}` is suspended for {remaining} more call(s) "
                "due to loop detection. Use a different tool or approach."
            )

        record = CallRecord(tool=tool, args_fp=_fingerprint(args))
        sig = record.call_sig

        # HARD LOOP: same call producing the same error repeatedly.
        hard_repeats = [
            r for r in self.history
            if r.call_sig == sig and r.is_error and r.output_fp is not None
        ]
        if len(hard_repeats) >= self.hard_loop_threshold - 1:
            # All prior errors identical?
            fps = {r.output_fp for r in hard_repeats}
            if len(fps) == 1:
                self._suspended[tool] = self.cooldown_calls
                last_error = hard_repeats[-1]
                return CRITICAL_WARNING.format(
                    tool=tool,
                    n=len(hard_repeats) + 1,
                    cooldown=self.cooldown_calls,
                    error=f"(fingerprint {last_error.output_fp})",
                )

        # SOFT LOOP: same call repeated regardless of outcome.
        soft_repeats = sum(1 for r in self.history if r.call_sig == sig)
        if soft_repeats >= self.soft_loop_threshold - 1 and sig not in self._soft_warned_sigs:
            self._soft_warned_sigs.add(sig)
            # Allow execution but stage the record; caller should surface
            # this notice alongside the real result.
            self._pending = record
            return None  # proceed — soft warnings don't veto

        self._pending = record
        return None

    def record(
        self,
        tool: str,
        args: dict[str, Any],
        *,
        output: str,
        is_error: bool,
    ) -> Optional[str]:
        """Post-execution hook. Returns an optional notice to append to the
        tool output (soft-loop nudge)."""
        rec = self._pending if (
            self._pending
            and self._pending.tool == tool
            and self._pending.args_fp == _fingerprint(args)
        ) else CallRecord(tool=tool, args_fp=_fingerprint(args))
        self._pending = None

        rec.is_error = is_error
        rec.output_fp = _fingerprint(output)
        self.history.append(rec)

        sig = rec.call_sig
        soft_repeats = sum(1 for r in self.history if r.call_sig == sig)
        if is_error and soft_repeats >= self.soft_loop_threshold and sig in self._soft_warned_sigs:
            return SOFT_WARNING.format(tool=tool, n=soft_repeats)
        return None

    # ------------------------------------------------------------------ #
    # Convenience: wrap a plain callable / LangChain tool                 #
    # ------------------------------------------------------------------ #

    def wrap_tool(self, fn: Callable[..., str], tool_name: str) -> Callable[..., str]:
        """Decorate a tool function so the guard is applied transparently."""

        def guarded(**kwargs: Any) -> str:
            veto = self.check(tool_name, kwargs)
            if veto is not None:
                return veto
            try:
                output = fn(**kwargs)
                is_error = isinstance(output, str) and output.lstrip().startswith(("ERROR", "EXCEPTION"))
            except Exception as exc:  # noqa: BLE001
                output, is_error = f"EXCEPTION: {exc}", True
            notice = self.record(tool_name, kwargs, output=str(output), is_error=is_error)
            return f"{output}\n\n{notice}" if notice else str(output)

        guarded.__name__ = f"guarded_{tool_name}"
        return guarded

    # ------------------------------------------------------------------ #
    # Internals                                                           #
    # ------------------------------------------------------------------ #

    def _tick_cooldowns(self, *, exclude: str) -> None:
        for name in list(self._suspended):
            if name == exclude:
                continue
            self._suspended[name] -= 1
            if self._suspended[name] <= 0:
                del self._suspended[name]

    # Introspection for the AuraOS dashboard / WebSocket stream.
    def snapshot(self) -> dict[str, Any]:
        return {
            "window": [
                {"tool": r.tool, "args_fp": r.args_fp, "is_error": r.is_error}
                for r in self.history
            ],
            "suspended": dict(self._suspended),
        }
