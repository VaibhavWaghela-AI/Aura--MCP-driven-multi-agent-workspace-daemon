"""
AuraOS — Bulletproof Browser Tools (Playwright)
================================================

Click resolution uses a four-tier fallback ladder so a single stale
selector never kills a task:

    Tier 1: data-aura-id attribute stamped by the distiller (exact)
    Tier 2: re-distill + exact match on role/text of the remembered element
    Tier 3: fuzzy text match across all interactive elements (difflib)
    Tier 4: coordinate click at the element's last known center

Every tool returns a STRING (never raises) so the orchestrator's failure
classifier can route errors instead of crashing the graph.
"""

from __future__ import annotations

import difflib
from typing import Optional

from playwright.async_api import Page, TimeoutError as PlaywrightTimeout

from tools.dom_distiller import DistilledPage, ElementRef, distill_page

FUZZY_THRESHOLD = 0.62
CLICK_TIMEOUT_MS = 5_000


class ResilientBrowser:
    """Stateful wrapper around a Playwright Page exposing MCP-ready tools.

    Keeps the last DistilledPage so click targets can be resolved by
    number, stable id, or fuzzy text — with graceful degradation.
    """

    def __init__(self, page: Page):
        self.page = page
        self.last_read: Optional[DistilledPage] = None

    # ------------------------------------------------------------------ #
    # Tools                                                               #
    # ------------------------------------------------------------------ #

    async def browser_navigate(self, url: str) -> str:
        try:
            resp = await self.page.goto(url, wait_until="domcontentloaded", timeout=20_000)
            status = resp.status if resp else "?"
            self.last_read = None  # invalidate registry on navigation
            return f"Navigated to {self.page.url} (HTTP {status})"
        except PlaywrightTimeout:
            return f"ERROR: navigation to {url} timed out after 20s (page may still be usable — try browser_read_page)"
        except Exception as exc:  # noqa: BLE001
            return f"ERROR: navigation failed: {exc}"

    async def browser_read_page(self) -> str:
        try:
            self.last_read = await distill_page(self.page)
            return self.last_read.text
        except Exception as exc:  # noqa: BLE001
            return f"ERROR: page read failed: {exc}"

    async def browser_click(
        self,
        element_id: Optional[int] = None,
        text: Optional[str] = None,
    ) -> str:
        """Click by numbered id (from browser_read_page) and/or visible text.

        Falls back automatically: stable-id -> re-read exact match ->
        fuzzy text -> coordinates.
        """
        target = self._resolve_from_registry(element_id, text)

        # --- Tier 1: stamped data-aura-id -------------------------------
        if target is not None:
            result = await self._click_selector(f'[data-aura-id="{target.stable_id}"]')
            if result is None:
                return await self._after_click(f"Clicked [{target.num}] \"{target.text}\" via stable id.")

            # --- Tier 2: re-distill and re-match the same element --------
            refreshed = await self._rematch_after_reread(target)
            if refreshed is not None:
                result = await self._click_selector(f'[data-aura-id="{refreshed.stable_id}"]')
                if result is None:
                    return await self._after_click(f"Clicked \"{refreshed.text}\" after page re-read (DOM had changed).")

        # --- Tier 3: fuzzy text matching ---------------------------------
        query = text or (target.text if target else None)
        if query:
            fuzzy = await self._fuzzy_find(query)
            if fuzzy is not None:
                el, score = fuzzy
                result = await self._click_selector(f'[data-aura-id="{el.stable_id}"]')
                if result is None:
                    return await self._after_click(
                        f"Clicked \"{el.text}\" via fuzzy text match (similarity {score:.2f})."
                    )
                # --- Tier 4: coordinate click ----------------------------
                coord_result = await self._click_coordinates(el.cx, el.cy)
                if coord_result is None:
                    return await self._after_click(
                        f"Clicked at ({el.cx},{el.cy}) — coordinate fallback for \"{el.text}\"."
                    )

        # Tier 4 for id-only targets with known coordinates.
        if target is not None:
            coord_result = await self._click_coordinates(target.cx, target.cy)
            if coord_result is None:
                return await self._after_click(
                    f"Clicked at ({target.cx},{target.cy}) — coordinate fallback for [{target.num}]."
                )

        hint = f"element_id={element_id}, text={text!r}"
        return (
            f"ERROR: could not click ({hint}). All strategies failed "
            f"(stable id, re-read, fuzzy text, coordinates). "
            f"Call browser_read_page to get fresh element ids."
        )

    async def browser_type(self, element_id: int, value: str, press_enter: bool = False) -> str:
        target = self._resolve_from_registry(element_id, None)
        if target is None:
            return f"ERROR: unknown element_id {element_id}. Call browser_read_page first."
        try:
            locator = self.page.locator(f'[data-aura-id="{target.stable_id}"]')
            await locator.fill(value, timeout=CLICK_TIMEOUT_MS)
            if press_enter:
                await locator.press("Enter")
            return f"Typed into [{target.num}] \"{target.text}\"" + (" and pressed Enter" if press_enter else "")
        except Exception as exc:  # noqa: BLE001
            return f"ERROR: typing failed: {exc}"

    # ------------------------------------------------------------------ #
    # Internals                                                           #
    # ------------------------------------------------------------------ #

    def _resolve_from_registry(
        self, element_id: Optional[int], text: Optional[str]
    ) -> Optional[ElementRef]:
        if self.last_read is None:
            return None
        if element_id is not None and element_id in self.last_read.elements:
            return self.last_read.elements[element_id]
        if text:
            for el in self.last_read.elements.values():
                if el.text.strip().lower() == text.strip().lower():
                    return el
        return None

    async def _click_selector(self, selector: str) -> Optional[str]:
        """Try clicking a selector. Returns None on success, error string on failure."""
        try:
            await self.page.locator(selector).first.click(timeout=CLICK_TIMEOUT_MS)
            return None
        except Exception as exc:  # noqa: BLE001
            return str(exc)

    async def _click_coordinates(self, x: int, y: int) -> Optional[str]:
        try:
            await self.page.mouse.click(x, y)
            return None
        except Exception as exc:  # noqa: BLE001
            return str(exc)

    async def _rematch_after_reread(self, old: ElementRef) -> Optional[ElementRef]:
        """Re-distill the page and find the element matching the old role+text."""
        try:
            self.last_read = await distill_page(self.page)
        except Exception:  # noqa: BLE001
            return None
        for el in self.last_read.elements.values():
            if el.role == old.role and el.text.strip().lower() == old.text.strip().lower():
                return el
        return None

    async def _fuzzy_find(self, query: str) -> Optional[tuple[ElementRef, float]]:
        """Best fuzzy match over interactive element texts (fresh read)."""
        try:
            self.last_read = await distill_page(self.page)
        except Exception:  # noqa: BLE001
            if self.last_read is None:
                return None

        q = query.strip().lower()
        best: Optional[tuple[ElementRef, float]] = None
        for el in self.last_read.elements.values():
            t = el.text.strip().lower()
            if not t:
                continue
            # Substring containment is a strong signal on its own.
            score = 0.95 if (q in t or t in q) else difflib.SequenceMatcher(None, q, t).ratio()
            if best is None or score > best[1]:
                best = (el, score)
        if best and best[1] >= FUZZY_THRESHOLD:
            return best
        return None

    async def _after_click(self, message: str) -> str:
        """Settle briefly after a click and report any navigation."""
        try:
            await self.page.wait_for_load_state("domcontentloaded", timeout=3_000)
        except PlaywrightTimeout:
            pass
        return f"{message} Current URL: {self.page.url}"
