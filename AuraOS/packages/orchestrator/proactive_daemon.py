"""
AuraOS — Proactivity: The Background Daemon
===========================================

A standalone process that watches the machine and *initiates* agent runs
without user input. Two independent monitors run concurrently on the asyncio
loop:

1. SystemHealthMonitor (psutil)
   Samples CPU, memory, disk and battery. Sustained anomalies (not one-off
   spikes) raise a debounced anomaly event.

2. FolderMonitor (watchdog)
   Watches configured directories for churn (e.g. a Downloads folder filling
   with files) and raises an anomaly when activity crosses a threshold.

On any anomaly the daemon builds a JSON `TaskRequest` and POSTs it to the
FastAPI server's `/api/orchestrate` endpoint, triggering an autonomous agent
run. Every anomaly type is debounced with a cooldown so the OS is never
spammed with duplicate tasks.

Run:  python proactive_daemon.py
Env:  AURA_SERVER_URL (default http://127.0.0.1:8000)
      AURA_WATCH_DIRS  (os-pathsep separated; default: ~/Downloads)
"""

from __future__ import annotations

import asyncio
import logging
import os
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Optional

import httpx

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [proactive-daemon] %(levelname)s: %(message)s",
)
logger = logging.getLogger("auraos.daemon")

SERVER_URL = os.getenv("AURA_SERVER_URL", "http://127.0.0.1:8000")
ORCHESTRATE_ENDPOINT = f"{SERVER_URL}/api/orchestrate"


# --- Anomaly model ---------------------------------------------------------


@dataclass
class Anomaly:
    """A detected condition worth an autonomous agent run."""

    kind: str
    severity: str  # "info" | "warning" | "critical"
    summary: str
    suggested_goal: str
    details: dict[str, Any] = field(default_factory=dict)

    def to_task_request(self) -> dict[str, Any]:
        """Shape matches the server's TaskRequest schema."""
        return {
            "source": "proactive_daemon",
            "trigger": self.kind,
            "severity": self.severity,
            "goal": self.suggested_goal,
            "context": {"summary": self.summary, **self.details},
            "autonomous": True,
        }


# --- Debounce --------------------------------------------------------------


class Debouncer:
    """Suppresses repeat anomalies of the same kind within a cooldown window."""

    def __init__(self, cooldown_s: float = 300.0) -> None:
        self._cooldown = cooldown_s
        self._last: dict[str, float] = {}

    def allow(self, kind: str) -> bool:
        now = time.monotonic()
        if now - self._last.get(kind, -1e9) < self._cooldown:
            return False
        self._last[kind] = now
        return True


# --- Dispatcher ------------------------------------------------------------


class TaskDispatcher:
    """POSTs TaskRequests to the FastAPI orchestrator with retry/backoff."""

    def __init__(self, endpoint: str = ORCHESTRATE_ENDPOINT) -> None:
        self._endpoint = endpoint

    async def dispatch(self, anomaly: Anomaly) -> None:
        payload = anomaly.to_task_request()
        for attempt in range(1, 4):
            try:
                async with httpx.AsyncClient(timeout=15) as client:
                    resp = await client.post(self._endpoint, json=payload)
                if resp.status_code < 400:
                    logger.info("Dispatched autonomous task '%s' (%s).", anomaly.kind, resp.status_code)
                    return
                logger.warning("Orchestrator returned %s: %s", resp.status_code, resp.text[:200])
            except Exception as exc:  # noqa: BLE001 — daemon must survive server downtime
                logger.warning("Dispatch attempt %d failed: %s", attempt, exc)
            await asyncio.sleep(2 ** attempt)
        logger.error("Giving up dispatching anomaly '%s' after retries.", anomaly.kind)


# --- System health monitor -------------------------------------------------


class SystemHealthMonitor:
    """Samples system resources and emits anomalies on sustained pressure."""

    def __init__(
        self,
        *,
        cpu_pct: float = 90.0,
        mem_pct: float = 90.0,
        disk_pct: float = 92.0,
        sustained_samples: int = 3,
        interval_s: float = 10.0,
    ) -> None:
        self._cpu_pct = cpu_pct
        self._mem_pct = mem_pct
        self._disk_pct = disk_pct
        self._sustained = sustained_samples
        self._interval = interval_s
        self._streaks: dict[str, int] = {"cpu": 0, "mem": 0, "disk": 0}

    async def run(self, on_anomaly) -> None:
        import psutil

        # Prime the non-blocking CPU counter.
        psutil.cpu_percent(interval=None)
        while True:
            try:
                await self._sample(psutil, on_anomaly)
            except Exception as exc:  # noqa: BLE001
                logger.warning("Health sample failed: %s", exc)
            await asyncio.sleep(self._interval)

    async def _sample(self, psutil, on_anomaly) -> None:
        cpu = psutil.cpu_percent(interval=None)
        mem = psutil.virtual_memory().percent
        disk = psutil.disk_usage(os.path.abspath(os.sep)).percent

        await self._track(on_anomaly, "cpu", cpu, self._cpu_pct,
                          "critical", "CPU usage sustained above threshold",
                          "Investigate the top CPU-consuming processes and report offenders; "
                          "suggest safe remediation.")
        await self._track(on_anomaly, "mem", mem, self._mem_pct,
                          "critical", "Memory pressure sustained above threshold",
                          "Identify memory-hogging processes and recommend which to close.")
        await self._track(on_anomaly, "disk", disk, self._disk_pct,
                          "warning", "Disk almost full",
                          "Scan for large/temporary files that can be safely cleaned and "
                          "summarise reclaimable space.")

    async def _track(self, on_anomaly, key, value, threshold, severity, summary, goal) -> None:
        if value >= threshold:
            self._streaks[key] += 1
            if self._streaks[key] >= self._sustained:
                self._streaks[key] = 0
                await on_anomaly(Anomaly(
                    kind=f"system_{key}_high",
                    severity=severity,
                    summary=f"{summary} ({value:.0f}%).",
                    suggested_goal=goal,
                    details={"metric": key, "value": value, "threshold": threshold},
                ))
        else:
            self._streaks[key] = 0


# --- Folder monitor --------------------------------------------------------


class FolderMonitor:
    """Watches directories via watchdog and emits anomalies on churn bursts."""

    def __init__(
        self,
        watch_dirs: list[Path],
        *,
        burst_threshold: int = 20,
        window_s: float = 60.0,
    ) -> None:
        self._dirs = [d for d in watch_dirs if d.exists()]
        self._burst = burst_threshold
        self._window = window_s
        self._events: list[float] = []

    async def run(self, on_anomaly) -> None:
        if not self._dirs:
            logger.info("No existing watch dirs; folder monitor idle.")
            return
        try:
            from watchdog.events import FileSystemEventHandler
            from watchdog.observers import Observer
        except Exception as exc:  # noqa: BLE001
            logger.warning("watchdog unavailable (%s); folder monitor disabled.", exc)
            return

        loop = asyncio.get_running_loop()
        daemon = self

        class _Handler(FileSystemEventHandler):
            def on_created(self, event) -> None:  # noqa: ANN001
                if not event.is_directory:
                    loop.call_soon_threadsafe(daemon._events.append, time.monotonic())

        observer = Observer()
        handler = _Handler()
        for d in self._dirs:
            observer.schedule(handler, str(d), recursive=False)
        observer.start()
        logger.info("Watching %d folder(s) for churn.", len(self._dirs))

        try:
            while True:
                await asyncio.sleep(self._window)
                cutoff = time.monotonic() - self._window
                self._events = [t for t in self._events if t >= cutoff]
                if len(self._events) >= self._burst:
                    count = len(self._events)
                    self._events.clear()
                    await on_anomaly(Anomaly(
                        kind="folder_churn",
                        severity="info",
                        summary=f"{count} new files appeared in watched folders within {self._window:.0f}s.",
                        suggested_goal=(
                            "Organise the recently added files in the watched folder(s) by type "
                            "into subfolders and produce a short summary of what was sorted."
                        ),
                        details={"new_files": count, "dirs": [str(d) for d in self._dirs]},
                    ))
        finally:
            observer.stop()
            observer.join()


# --- Daemon orchestration --------------------------------------------------


class ProactiveDaemon:
    """Wires monitors -> debouncer -> dispatcher and supervises the tasks."""

    def __init__(self) -> None:
        self._debouncer = Debouncer()
        self._dispatcher = TaskDispatcher()
        watch = os.getenv("AURA_WATCH_DIRS", str(Path.home() / "Downloads"))
        self._watch_dirs = [Path(p) for p in watch.split(os.pathsep) if p]
        self._health = SystemHealthMonitor()
        self._folders = FolderMonitor(self._watch_dirs)

    async def _on_anomaly(self, anomaly: Anomaly) -> None:
        if not self._debouncer.allow(anomaly.kind):
            logger.debug("Debounced anomaly '%s'.", anomaly.kind)
            return
        logger.info("ANOMALY [%s/%s]: %s", anomaly.kind, anomaly.severity, anomaly.summary)
        await self._dispatcher.dispatch(anomaly)

    async def run(self) -> None:
        logger.info("Proactive daemon online. Dispatching to %s", ORCHESTRATE_ENDPOINT)
        tasks = [
            asyncio.create_task(self._health.run(self._on_anomaly), name="health"),
            asyncio.create_task(self._folders.run(self._on_anomaly), name="folders"),
        ]
        # If one monitor dies, keep the others alive and log loudly.
        for coro in asyncio.as_completed(tasks):
            try:
                await coro
            except Exception as exc:  # noqa: BLE001
                logger.error("Monitor crashed: %s", exc)


def main() -> None:
    try:
        asyncio.run(ProactiveDaemon().run())
    except KeyboardInterrupt:
        logger.info("Proactive daemon stopped.")


if __name__ == "__main__":
    main()
