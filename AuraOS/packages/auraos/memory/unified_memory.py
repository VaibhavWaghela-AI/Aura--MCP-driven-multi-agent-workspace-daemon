"""
AuraOS — Unified Memory (ChromaDB RAG)
======================================

A persistent, local vector store that gives AuraOS long-term episodic memory.

Write path (after every task):
    orchestrator -> UnifiedMemory.remember(episode)
    An episode = { prompt, tool_actions[], result }. The three parts are
    serialised into a single searchable document, embedded, and stored with
    rich metadata (timestamp, task_class, success, tool names).

Read path (before every task):
    orchestrator -> UnifiedMemory.recall(prompt) -> top-k similar episodes
    -> UnifiedMemory.format_for_prompt(...) injects a compact "MEMORY" block
    into the supervisor's system prompt (RAG).

Design notes
------------
* All Chroma calls are synchronous; we wrap them with `asyncio.to_thread`
  so the OS event loop is never blocked.
* Embeddings default to Chroma's built-in ONNX MiniLM (zero external calls),
  but a custom embedding function (e.g. an API embedder) can be injected.
* Recall is defensive: any failure returns an empty context rather than
  breaking task execution — memory is an enhancement, never a dependency.
"""

from __future__ import annotations

import asyncio
import json
import logging
import time
import uuid
from dataclasses import dataclass, field
from typing import Any, Optional, Sequence

logger = logging.getLogger("auraos.memory")


@dataclass
class ToolAction:
    """A single tool invocation captured during a task."""

    tool: str
    args: dict[str, Any] = field(default_factory=dict)
    output_summary: str = ""


@dataclass
class Episode:
    """A complete unit of experience to be memorised."""

    prompt: str
    tool_actions: list[ToolAction] = field(default_factory=list)
    result: str = ""
    task_class: str = "general"
    success: bool = True
    session_id: Optional[str] = None
    timestamp: float = field(default_factory=time.time)

    def to_document(self) -> str:
        """Flatten the episode into a single embeddable text document."""
        actions = "\n".join(
            f"  - {a.tool}({json.dumps(a.args, default=str)[:200]}) -> {a.output_summary[:200]}"
            for a in self.tool_actions
        ) or "  (none)"
        return (
            f"USER REQUEST:\n{self.prompt}\n\n"
            f"ACTIONS TAKEN:\n{actions}\n\n"
            f"OUTCOME ({'success' if self.success else 'failure'}):\n{self.result}"
        )

    def to_metadata(self) -> dict[str, Any]:
        # Chroma metadata must be flat scalars.
        return {
            "task_class": self.task_class,
            "success": self.success,
            "timestamp": self.timestamp,
            "session_id": self.session_id or "",
            "tools": ",".join(a.tool for a in self.tool_actions),
            "prompt_preview": self.prompt[:180],
        }


class UnifiedMemory:
    """Persistent episodic memory backed by a local ChromaDB collection."""

    def __init__(
        self,
        *,
        persist_dir: str = "./.aura_memory",
        collection_name: str = "aura_episodes",
        embedding_function: Optional[Any] = None,
        max_recall: int = 4,
    ) -> None:
        self._persist_dir = persist_dir
        self._collection_name = collection_name
        self._embedding_function = embedding_function
        self._max_recall = max_recall
        self._client = None
        self._collection = None
        self._lock = asyncio.Lock()

    # -- lifecycle ----------------------------------------------------------

    def _ensure_collection(self):
        """Lazily create the Chroma client + collection (sync, thread-safe)."""
        if self._collection is not None:
            return self._collection
        import chromadb
        from chromadb.config import Settings

        self._client = chromadb.PersistentClient(
            path=self._persist_dir,
            settings=Settings(anonymized_telemetry=False, allow_reset=False),
        )
        kwargs: dict[str, Any] = {
            "name": self._collection_name,
            "metadata": {"hnsw:space": "cosine"},
        }
        if self._embedding_function is not None:
            kwargs["embedding_function"] = self._embedding_function
        self._collection = self._client.get_or_create_collection(**kwargs)
        return self._collection

    async def initialize(self) -> None:
        """Warm up the client at startup so the first task isn't penalised."""
        async with self._lock:
            await asyncio.to_thread(self._ensure_collection)
        logger.info("UnifiedMemory ready at %s", self._persist_dir)

    # -- write path ---------------------------------------------------------

    async def remember(self, episode: Episode) -> Optional[str]:
        """Embed and persist a completed episode. Returns the record id."""
        try:
            episode_id = f"ep-{uuid.uuid4().hex}"
            document = episode.to_document()
            metadata = episode.to_metadata()

            def _write() -> None:
                col = self._ensure_collection()
                col.add(ids=[episode_id], documents=[document], metadatas=[metadata])

            async with self._lock:
                await asyncio.to_thread(_write)
            logger.debug("Remembered episode %s (%s)", episode_id, episode.task_class)
            return episode_id
        except Exception as exc:  # noqa: BLE001 — memory writes are best-effort
            logger.warning("Failed to persist episode: %s", exc)
            return None

    # -- read path ----------------------------------------------------------

    async def recall(
        self, prompt: str, *, k: Optional[int] = None, where: Optional[dict] = None
    ) -> list[dict[str, Any]]:
        """Return up to k past episodes most relevant to `prompt`."""
        top_k = k or self._max_recall
        try:

            def _query() -> dict[str, Any]:
                col = self._ensure_collection()
                if col.count() == 0:
                    return {}
                return col.query(
                    query_texts=[prompt],
                    n_results=min(top_k, col.count()),
                    where=where,
                    include=["documents", "metadatas", "distances"],
                )

            async with self._lock:
                raw = await asyncio.to_thread(_query)
            if not raw:
                return []

            docs = raw.get("documents", [[]])[0]
            metas = raw.get("metadatas", [[]])[0]
            dists = raw.get("distances", [[]])[0]
            return [
                {"document": d, "metadata": m, "similarity": round(1.0 - dist, 4)}
                for d, m, dist in zip(docs, metas, dists)
            ]
        except Exception as exc:  # noqa: BLE001 — recall must never break tasks
            logger.warning("Recall failed (%s); proceeding with no memory.", exc)
            return []

    def format_for_prompt(self, memories: Sequence[dict[str, Any]]) -> str:
        """Render recalled episodes into a compact system-prompt block."""
        if not memories:
            return ""
        lines = [
            "## RELEVANT MEMORY (from past sessions)",
            "Use these prior experiences to inform your plan. Do not repeat past mistakes.",
            "",
        ]
        for i, mem in enumerate(memories, 1):
            meta = mem.get("metadata", {})
            status = "OK" if meta.get("success") else "FAILED"
            lines.append(
                f"### Memory {i} [{status}, similarity={mem.get('similarity')}]\n"
                f"{mem.get('document', '').strip()[:900]}\n"
            )
        return "\n".join(lines)

    async def recall_as_prompt(self, prompt: str, **kwargs: Any) -> str:
        """Convenience: recall + format in one call."""
        return self.format_for_prompt(await self.recall(prompt, **kwargs))

    # -- maintenance --------------------------------------------------------

    async def stats(self) -> dict[str, Any]:
        def _stats() -> dict[str, Any]:
            col = self._ensure_collection()
            count = col.count()
            if count == 0:
                return {"episodes": 0, "collection": self._collection_name, "distribution": {}}
            
            # Fetch all metadatas to compute distribution
            raw = col.get(include=["metadatas"])
            metas = raw.get("metadatas", [])
            dist = {}
            for m in metas:
                tc = m.get("task_class", "general")
                dist[tc] = dist.get(tc, 0) + 1
                
            return {"episodes": count, "collection": self._collection_name, "distribution": dist}

        try:
            return await asyncio.to_thread(_stats)
        except Exception as exc:  # noqa: BLE001
            return {"error": str(exc)}

    async def recent(self, limit: int = 5) -> list[dict[str, Any]]:
        def _recent() -> list[dict[str, Any]]:
            col = self._ensure_collection()
            if col.count() == 0:
                return []
            
            raw = col.get(include=["metadatas", "documents"])
            metas = raw.get("metadatas", [])
            docs = raw.get("documents", [])
            ids = raw.get("ids", [])
            
            # Combine and sort by timestamp descending
            episodes = []
            for i in range(len(ids)):
                episodes.append({
                    "id": ids[i],
                    "metadata": metas[i],
                    "document": docs[i]
                })
            episodes.sort(key=lambda x: x["metadata"].get("timestamp", 0), reverse=True)
            return episodes[:limit]
            
        try:
            return await asyncio.to_thread(_recent)
        except Exception as exc:
            logger.warning("Failed to fetch recent memories: %s", exc)
            return []


__all__ = ["UnifiedMemory", "Episode", "ToolAction"]
