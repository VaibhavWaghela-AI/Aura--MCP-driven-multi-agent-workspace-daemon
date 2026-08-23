"""
AuraOS — Token-Efficient DOM Distillation for LLMs
===================================================

Converts a live Playwright page into a compact, numbered representation:

    [1] <button> "Sign in"
    [2] <input type=email> placeholder="Email address"
    [3] <link> "Forgot password?" -> /reset
    ## Pricing
    Plans start at $10/month ...

Design decisions
----------------
* Stable IDs: each interactive element gets a `data-aura-id` attribute
  stamped onto the live DOM. IDs are content-derived (hash of role + text +
  structural path), so the SAME element keeps the SAME id across re-reads
  as long as it hasn't materially changed — the LLM's plan survives
  incidental re-renders.
* Garbage stripping: scripts, styles, svg internals, hidden elements,
  cookie-banner noise, and tracking iframes are excluded in-page (in JS),
  so the payload crossing the CDP boundary is already small.
* The registry (id -> locator metadata) is returned to Python so click
  tools can resolve ids WITHOUT re-reading the page.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any, Optional

from playwright.async_api import Page

# JavaScript executed in-page. Does ALL heavy lifting browser-side so we
# only ship a compact JSON payload back to Python.
_DISTILL_JS = r"""
() => {
  const INTERACTIVE = new Set(['a','button','input','select','textarea','summary','option']);
  const INTERACTIVE_ROLES = new Set(['button','link','checkbox','radio','tab','menuitem','combobox','switch','slider','searchbox','textbox']);
  const SKIP = new Set(['script','style','noscript','svg','path','meta','link','head','template','iframe']);

  const isVisible = (el) => {
    if (!(el instanceof Element)) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 1 && rect.height > 1;
  };

  const isInteractive = (el) => {
    const tag = el.tagName.toLowerCase();
    if (INTERACTIVE.has(tag)) return true;
    const role = el.getAttribute('role');
    if (role && INTERACTIVE_ROLES.has(role)) return true;
    if (el.hasAttribute('onclick') || el.getAttribute('tabindex') === '0') return true;
    if (getComputedStyle(el).cursor === 'pointer' && el.childElementCount === 0) return true;
    return false;
  };

  const label = (el) => {
    const aria = el.getAttribute('aria-label');
    if (aria) return aria;
    if (el.tagName === 'INPUT') {
      return el.getAttribute('placeholder') || el.getAttribute('name') || el.value?.slice(0, 40) || '';
    }
    return (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  };

  // FNV-1a hash for stable, content-derived ids.
  const fnv = (str) => {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36);
  };

  const structuralPath = (el) => {
    const parts = [];
    let node = el;
    for (let d = 0; node && node !== document.body && d < 6; d++) {
      const parent = node.parentElement;
      const idx = parent ? Array.prototype.indexOf.call(parent.children, node) : 0;
      parts.push(node.tagName + ':' + idx);
      node = parent;
    }
    return parts.join('/');
  };

  const registry = [];
  const lines = [];
  const seenHashes = new Map(); // hash -> count, to disambiguate duplicates
  let counter = 0;

  const walk = (node, depth) => {
    if (depth > 40) return;
    for (const el of node.children || []) {
      const tag = el.tagName.toLowerCase();
      if (SKIP.has(tag) || !isVisible(el)) continue;

      if (isInteractive(el)) {
        counter += 1;
        const text = label(el);
        const role = el.getAttribute('role') || tag;
        const base = fnv(role + '|' + text + '|' + structuralPath(el));
        const dup = seenHashes.get(base) || 0;
        seenHashes.set(base, dup + 1);
        const stableId = dup === 0 ? base : base + '-' + dup;

        el.setAttribute('data-aura-id', stableId);
        const rect = el.getBoundingClientRect();

        let desc = `[${counter}] <${role}`;
        const type = el.getAttribute('type');
        if (type) desc += ` type=${type}`;
        desc += `>`;
        if (text) desc += ` "${text}"`;
        const href = el.getAttribute('href');
        if (href && href.length < 120) desc += ` -> ${href}`;
        if (el.disabled) desc += ' (disabled)';
        lines.push(desc);

        registry.push({
          num: counter,
          stable_id: stableId,
          role, text, type: type || null, href: href || null,
          cx: Math.round(rect.x + rect.width / 2),
          cy: Math.round(rect.y + rect.height / 2),
        });
        continue; // don't descend into interactive elements
      }

      // Structural / textual content.
      if (/^h[1-6]$/.test(tag)) {
        const t = el.innerText.replace(/\s+/g, ' ').trim().slice(0, 120);
        if (t) lines.push('#'.repeat(parseInt(tag[1])) + ' ' + t);
        continue;
      }
      if (el.childElementCount === 0) {
        const t = (el.innerText || '').replace(/\s+/g, ' ').trim();
        if (t.length > 2) lines.push(t.slice(0, 200));
        continue;
      }
      walk(el, depth + 1);
    }
  };

  walk(document.body, 0);

  return {
    url: location.href,
    title: document.title,
    lines,
    registry,
  };
}
"""

MAX_PAGE_CHARS = 12_000  # hard token budget for the page text


@dataclass
class ElementRef:
    """Python-side handle for one interactive element."""

    num: int
    stable_id: str
    role: str
    text: str
    type: Optional[str]
    href: Optional[str]
    cx: int
    cy: int


@dataclass
class DistilledPage:
    url: str
    title: str
    text: str                       # the LLM-facing representation
    elements: dict[int, ElementRef]  # numeric id -> element

    def find_by_stable_id(self, stable_id: str) -> Optional[ElementRef]:
        for el in self.elements.values():
            if el.stable_id == stable_id:
                return el
        return None


async def distill_page(page: Page, *, max_chars: int = MAX_PAGE_CHARS) -> DistilledPage:
    """Read the page into a compact, numbered, LLM-friendly representation.

    Also stamps `data-aura-id` attributes onto the live DOM so subsequent
    clicks can target elements without a second full read.
    """
    await page.wait_for_load_state("domcontentloaded")
    raw: dict[str, Any] = await page.evaluate(_DISTILL_JS)

    elements = {
        item["num"]: ElementRef(**item)
        for item in raw["registry"]
    }

    body = "\n".join(_dedupe_consecutive(raw["lines"]))
    if len(body) > max_chars:
        body = body[:max_chars] + f"\n... [truncated, {len(raw['lines'])} total lines]"

    header = f"PAGE: {raw['title']}\nURL: {raw['url']}\nINTERACTIVE ELEMENTS ARE NUMBERED [n].\n---\n"
    return DistilledPage(url=raw["url"], title=raw["title"], text=header + body, elements=elements)


def _dedupe_consecutive(lines: list[str]) -> list[str]:
    """Collapse runs of identical lines (nav menus, list noise)."""
    out: list[str] = []
    for line in lines:
        if out and out[-1] == line:
            continue
        out.append(line)
    return out


def registry_to_json(page: DistilledPage) -> str:
    """Serialize the element registry (for persisting in agent state)."""
    return json.dumps(
        {num: vars(el) for num, el in page.elements.items()},
        ensure_ascii=False,
    )
