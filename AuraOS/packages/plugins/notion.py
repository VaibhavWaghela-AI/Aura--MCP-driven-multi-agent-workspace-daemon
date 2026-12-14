"""
AuraOS AgentSkill — Notion integration (example plugin).

Dropping this file into `plugins/` auto-registers `notion_create_page` and
`notion_search` as agent tools. Set NOTION_API_KEY in the environment.
"""

from __future__ import annotations

import os
from typing import Optional

import httpx

from auraos.plugins.loader import agent_skill

_NOTION_VERSION = "2022-06-28"
_BASE = "https://api.notion.com/v1"


def _headers() -> dict[str, str]:
    return {
        "Authorization": f"Bearer {os.getenv('NOTION_API_KEY', '')}",
        "Notion-Version": _NOTION_VERSION,
        "Content-Type": "application/json",
    }


@agent_skill(
    name="notion_create_page",
    description="Create a new Notion page inside a database with a title and text body.",
)
async def create_page(title: str, body: str, database_id: str) -> str:
    """Create a page in the given Notion database."""
    if not os.getenv("NOTION_API_KEY"):
        return "ERROR: NOTION_API_KEY is not configured."
    payload = {
        "parent": {"database_id": database_id},
        "properties": {"title": {"title": [{"text": {"content": title}}]}},
        "children": [
            {
                "object": "block",
                "type": "paragraph",
                "paragraph": {"rich_text": [{"text": {"content": body}}]},
            }
        ],
    }
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(f"{_BASE}/pages", headers=_headers(), json=payload)
    if resp.status_code >= 400:
        return f"ERROR: Notion API {resp.status_code}: {resp.text[:300]}"
    return f"Created Notion page '{title}' (id={resp.json().get('id')})."


@agent_skill(
    name="notion_search",
    description="Search Notion pages and databases matching a query string.",
)
async def search(query: str, page_size: int = 5) -> str:
    """Search the Notion workspace."""
    if not os.getenv("NOTION_API_KEY"):
        return "ERROR: NOTION_API_KEY is not configured."
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(
            f"{_BASE}/search",
            headers=_headers(),
            json={"query": query, "page_size": page_size},
        )
    if resp.status_code >= 400:
        return f"ERROR: Notion API {resp.status_code}: {resp.text[:300]}"
    results = resp.json().get("results", [])
    return f"Found {len(results)} result(s) for '{query}'."
