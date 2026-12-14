"""
AuraOS — Multi-Model Routing (Mixture of Agents)
================================================

`LLMFactory` avoids the "one model for everything" trap. A cheap, fast
*router* model classifies the intent of an incoming prompt, then the factory
hands back the specialist model best suited for the job:

    coding / debugging / refactor   -> deepseek-ai/deepseek-3.2
    massive context / long docs     -> moonshotai/kimi-2.5
    general reasoning / everything  -> nvidia/gpt-oss-120b   (default)

Design notes
------------
* All models are exposed through an OpenAI-compatible endpoint (NVIDIA NIM,
  OpenRouter, vLLM, ...), so a single `AsyncOpenAI` client + base_url covers
  every backend. Swap `base_url`/`api_key` via env without code changes.
* Classification is *defense-in-depth*: a fast regex heuristic runs first and
  short-circuits the common cases for free; only ambiguous prompts pay for an
  LLM router round-trip. If the router errors or times out we fail safe to the
  general model — routing must never break the OS.
* Instances are cached per role so we don't rebuild clients on every task.
* `get_langchain_model()` returns a `ChatOpenAI` for LangGraph nodes;
  `get_raw_client()` exposes the async client for non-LangChain call sites.
"""

from __future__ import annotations

import asyncio
import logging
import os
import re
from dataclasses import dataclass, field
from enum import Enum
from functools import lru_cache
from typing import Final, Optional

logger = logging.getLogger("auraos.llm_factory")


class TaskClass(str, Enum):
    """Intent buckets that map to specialist models."""

    CODING = "coding"
    LONG_CONTEXT = "long_context"
    GENERAL = "general"


@dataclass(frozen=True)
class ModelSpec:
    """Immutable description of a routable model."""

    model_id: str
    # Rough ceiling used to auto-promote to a long-context model.
    context_window: int
    # Sampling defaults appropriate for this model's role.
    temperature: float = 0.7
    # Human-facing note surfaced in telemetry / logs.
    note: str = ""


# --- Model registry --------------------------------------------------------
# Central source of truth. Override IDs via env for on-prem deployments.

ROUTER_MODEL_ID: Final[str] = os.getenv("AURA_ROUTER_MODEL", "nvidia/nemotron-3-ultra-550b-a55b")

MODEL_REGISTRY: Final[dict[TaskClass, ModelSpec]] = {
    TaskClass.CODING: ModelSpec(
        model_id=os.getenv("AURA_CODING_MODEL", "nvidia/nemotron-3-ultra-550b-a55b"),
        context_window=131_072,
        temperature=0.1,  # deterministic-ish for code
        note="Specialist for code generation, debugging and refactors.",
    ),
    TaskClass.LONG_CONTEXT: ModelSpec(
        model_id=os.getenv("AURA_LONGCTX_MODEL", "nvidia/nemotron-3-ultra-550b-a55b"),
        context_window=1_000_000,
        temperature=0.4,
        note="Specialist for very large context / document-heavy tasks.",
    ),
    TaskClass.GENERAL: ModelSpec(
        model_id=os.getenv("AURA_GENERAL_MODEL", "nvidia/nemotron-3-ultra-550b-a55b"),
        context_window=131_072,
        temperature=0.7,
        note="Default generalist for reasoning, planning and orchestration.",
    ),
}

# Prompt-length (in chars) above which we force LONG_CONTEXT regardless of
# semantic intent. ~4 chars/token, so this is roughly a 90k-token guard.
_LONG_CONTEXT_CHAR_THRESHOLD: Final[int] = 360_000

# Cheap heuristic keywords — hit before paying for an LLM classification.
_CODING_HINTS: Final[re.Pattern] = re.compile(
    r"\b(code|coding|debug|refactor|stack ?trace|traceback|compile|function|"
    r"class|regex|bug|exception|unit ?test|python|typescript|javascript|rust|"
    r"golang|sql|api endpoint|npm|pip install|git|dockerfile)\b",
    re.IGNORECASE,
)
_CODE_FENCE: Final[re.Pattern] = re.compile(r"```")


class LLMFactory:
    """Routes prompts to the best specialist model.

    Thread/async-safe: model builders are memoised and the OpenAI client is
    reused across calls. Instantiate once and share (e.g. app.state.llm).
    """

    def __init__(
        self,
        *,
        base_url: Optional[str] = None,
        api_key: Optional[str] = None,
        router_model_id: str = ROUTER_MODEL_ID,
        classify_timeout_s: float = 60.0,
    ) -> None:
        self._base_url = base_url or os.getenv(
            "AURA_LLM_BASE_URL", "https://integrate.api.nvidia.com/v1"
        )
        self._api_key = api_key or os.getenv("AURA_LLM_API_KEY", "")
        self._router_model_id = router_model_id
        self._classify_timeout_s = classify_timeout_s
        self._client = None  # lazy AsyncOpenAI
        self._lc_cache: dict[str, object] = {}

        if not self._api_key:
            logger.warning(
                "AURA_LLM_API_KEY is not set; LLM calls will fail until configured."
            )

    # -- client management --------------------------------------------------

    def get_raw_client(self):
        """Return a cached AsyncOpenAI client (OpenAI-compatible)."""
        if self._client is None:
            # Imported lazily so the module loads even if the dep is absent.
            from openai import AsyncOpenAI

            self._client = AsyncOpenAI(base_url=self._base_url, api_key=self._api_key)
        return self._client

    def get_langchain_model(self, task_class: TaskClass):
        """Return a cached `ChatOpenAI` bound to the specialist for `task_class`."""
        spec = MODEL_REGISTRY[task_class]
        if spec.model_id not in self._lc_cache:
            from langchain_openai import ChatOpenAI

            self._lc_cache[spec.model_id] = ChatOpenAI(
                model=spec.model_id,
                temperature=spec.temperature,
                base_url=self._base_url,
                api_key=self._api_key,
                timeout=300,  # Increased from 120s to 300s for massive models like Nemotron 550b
                max_retries=2,
            )
        return self._lc_cache[spec.model_id]

    # -- classification -----------------------------------------------------

    def _heuristic_class(self, prompt: str) -> Optional[TaskClass]:
        """Zero-cost pre-classification. Returns None if unsure."""
        if len(prompt) >= _LONG_CONTEXT_CHAR_THRESHOLD:
            return TaskClass.LONG_CONTEXT
        if _CODE_FENCE.search(prompt) or _CODING_HINTS.search(prompt):
            return TaskClass.CODING
        return None

    async def classify(self, prompt: str) -> TaskClass:
        """Classify a prompt's intent, heuristics first then LLM fallback."""
        heuristic = self._heuristic_class(prompt)
        if heuristic is not None:
            logger.debug("Heuristic routed prompt -> %s", heuristic.value)
            return heuristic

        try:
            task_class = await asyncio.wait_for(
                self._llm_classify(prompt), timeout=self._classify_timeout_s
            )
            logger.debug("Router LLM routed prompt -> %s", task_class.value)
            return task_class
        except Exception as exc:  # noqa: BLE001 — routing must fail safe
            logger.warning("Router classification failed (%s); defaulting general.", exc)
            return TaskClass.GENERAL

    async def _llm_classify(self, prompt: str) -> TaskClass:
        """Use the lightweight router model to bucket the intent."""
        client = self.get_raw_client()
        system = (
            "You are an intent router for an agentic OS. Classify the user's "
            "request into EXACTLY one label. Reply with ONLY the label word.\n"
            "Labels:\n"
            "  coding        -> writing/debugging/refactoring software\n"
            "  long_context  -> summarizing or reasoning over very large text\n"
            "  general       -> anything else (planning, chat, web tasks)\n"
        )
        # Truncate to keep the router cheap; intent lives in the opening tokens.
        snippet = prompt[:2000]
        resp = await client.chat.completions.create(
            model=self._router_model_id,
            temperature=0.0,
            max_tokens=4,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": snippet},
            ],
        )
        raw = (resp.choices[0].message.content or "").strip().lower()
        for tc in TaskClass:
            if tc.value in raw:
                return tc
        return TaskClass.GENERAL

    # -- convenience --------------------------------------------------------

    async def route(self, prompt: str) -> tuple[TaskClass, object, ModelSpec]:
        """One-shot: classify a prompt and return (class, langchain_model, spec)."""
        task_class = await self.classify(prompt)
        spec = MODEL_REGISTRY[task_class]
        model = self.get_langchain_model(task_class)
        logger.info("Routed to %s (%s)", spec.model_id, task_class.value)
        return task_class, model, spec

    def describe_routing(self) -> dict[str, str]:
        """Expose the routing table for dashboards / debugging."""
        return {tc.value: spec.model_id for tc, spec in MODEL_REGISTRY.items()}


__all__ = ["LLMFactory", "TaskClass", "ModelSpec", "MODEL_REGISTRY", "ROUTER_MODEL_ID"]
