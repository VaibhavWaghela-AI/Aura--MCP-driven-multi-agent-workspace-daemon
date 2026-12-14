"""
AuraOS AgentSkill — Spotify controller (example plugin).

Demonstrates the `skill_`-prefix convention (no decorator required). Uses a
user OAuth token from SPOTIFY_ACCESS_TOKEN to control playback.
"""

from __future__ import annotations

import os
from typing import Optional

import httpx

_BASE = "https://api.spotify.com/v1"


def _headers() -> dict[str, str]:
    return {"Authorization": f"Bearer {os.getenv('SPOTIFY_ACCESS_TOKEN', '')}"}


async def skill_play_track(query: str, device_id: Optional[str] = None) -> str:
    """Search for a track by name and start playback on the active device."""
    token = os.getenv("SPOTIFY_ACCESS_TOKEN")
    if not token:
        return "ERROR: SPOTIFY_ACCESS_TOKEN is not configured."
    async with httpx.AsyncClient(timeout=30) as client:
        search = await client.get(
            f"{_BASE}/search",
            headers=_headers(),
            params={"q": query, "type": "track", "limit": 1},
        )
        if search.status_code >= 400:
            return f"ERROR: Spotify search {search.status_code}: {search.text[:200]}"
        items = search.json().get("tracks", {}).get("items", [])
        if not items:
            return f"No track found for '{query}'."
        uri = items[0]["uri"]
        name = items[0]["name"]
        params = {"device_id": device_id} if device_id else None
        play = await client.put(
            f"{_BASE}/me/player/play",
            headers=_headers(),
            params=params,
            json={"uris": [uri]},
        )
    if play.status_code >= 400:
        return f"ERROR: Spotify play {play.status_code}: {play.text[:200]}"
    return f"Now playing '{name}'."


async def skill_pause_playback() -> str:
    """Pause the user's current Spotify playback."""
    if not os.getenv("SPOTIFY_ACCESS_TOKEN"):
        return "ERROR: SPOTIFY_ACCESS_TOKEN is not configured."
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.put(f"{_BASE}/me/player/pause", headers=_headers())
    if resp.status_code >= 400:
        return f"ERROR: Spotify pause {resp.status_code}: {resp.text[:200]}"
    return "Playback paused."
