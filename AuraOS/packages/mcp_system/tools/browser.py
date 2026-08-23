import os
import time
import json
import asyncio
from playwright.async_api import async_playwright
from tools.resilient_browser import ResilientBrowser

_playwright = None
_browser_context = None
_page = None
_resilient = None

async def _ensure_browser():
    global _playwright, _browser_context, _page, _resilient
    if not _playwright:
        _playwright = await async_playwright().start()
        
        user_data_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "orchestrator", ".auraos_browser_profile"))
        os.makedirs(user_data_dir, exist_ok=True)
        
        # Launch persistent context to keep cookies/session
        _browser_context = await _playwright.chromium.launch_persistent_context(
            user_data_dir=user_data_dir,
            headless=False,
            viewport={"width": 1280, "height": 720}
        )
        if len(_browser_context.pages) > 0:
            _page = _browser_context.pages[0]
        else:
            _page = await _browser_context.new_page()
        _resilient = ResilientBrowser(_page)

def _format_result(success: bool, stdout: str) -> dict:
    return {
        "success": success,
        "stdout": str(stdout),
        "exit_code": 0 if success else 1
    }

async def _auto_screenshot(stdout_text: str) -> str:
    """Takes a screenshot and appends UI marker."""
    try:
        import time
        filename = f"media_{int(time.time()*1000)}.png"
        graphs_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", "apps", "desktop-ui", "public", "graphs"))
        os.makedirs(graphs_dir, exist_ok=True)
        filepath = os.path.join(graphs_dir, filename)
        await _page.screenshot(path=filepath)
        return stdout_text + f"\n[UI_IMAGE:/graphs/{filename}]"
    except Exception:
        return stdout_text

async def browser_navigate(url: str) -> dict:
    """Navigate to a URL and wait for load."""
    try:
        await _ensure_browser()
        if not url.startswith("http"):
            url = "https://" + url
        await _page.goto(url, wait_until="networkidle", timeout=15000)
        title = await _page.title()
        msg = await _auto_screenshot(f"Navigated to {url}. Title: {title}")
        return _format_result(True, msg)
    except Exception as e:
        return _format_result(False, f"Navigation failed: {str(e)}")

async def browser_click(selector: str) -> dict:
    """Click an element using Ironclad 4-tier fallback (stable-id -> re-read -> fuzzy -> coordinates)."""
    try:
        await _ensure_browser()
        # Support both [N] numbered format and text-based clicking
        element_id = None
        text = None
        if selector.startswith("[") and selector.endswith("]"):
            try:
                element_id = int(selector.strip("[]"))
            except ValueError:
                text = selector
        else:
            text = selector
        result = await _resilient.browser_click(element_id=element_id, text=text)
        if not result.startswith("ERROR"):
            result = await _auto_screenshot(result)
        return _format_result(not result.startswith("ERROR"), result)
    except Exception as e:
        return _format_result(False, f"Click failed: {str(e)}")

async def browser_type(selector: str, text: str) -> dict:
    """Type text into an input field using Ironclad resilient browser."""
    try:
        await _ensure_browser()
        element_id = None
        if selector.startswith("[") and selector.endswith("]"):
            try:
                element_id = int(selector.strip("[]"))
            except ValueError:
                pass
        if element_id is not None:
            result = await _resilient.browser_type(element_id, text)
            if not result.startswith("ERROR"):
                result = await _auto_screenshot(result)
            return _format_result(not result.startswith("ERROR"), result)
        else:
            # Fallback to direct fill for CSS selectors
            await _page.fill(selector, text, timeout=5000)
            msg = await _auto_screenshot(f"Typed into {selector}")
            return _format_result(True, msg)
    except Exception as e:
        return _format_result(False, f"Type failed: {str(e)}")

async def browser_screenshot() -> dict:
    """Capture full-page PNG and return URL for inline rendering."""
    try:
        await _ensure_browser()
        timestamp = int(time.time())
        filename = f"browser_{timestamp}.png"
        filepath = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", "apps", "desktop-ui", "public", "graphs", filename))
        
        os.makedirs(os.path.dirname(filepath), exist_ok=True)
        await _page.screenshot(path=filepath)
        
        return _format_result(True, f"/graphs/{filename}")
    except Exception as e:
        return _format_result(False, f"Screenshot failed: {str(e)}")

async def browser_read_page() -> dict:
    """Return simplified DOM with interactive element selectors using the Ironclad DOM distiller."""
    try:
        await _ensure_browser()
        text = await _resilient.browser_read_page()
        if not text.startswith("ERROR"):
            text = await _auto_screenshot(text[:8000])
        return _format_result(not text.startswith("ERROR"), text)
    except Exception as e:
        return _format_result(False, f"Read page failed: {str(e)}")

async def browser_scroll(direction: str) -> dict:
    """Scroll up/down by viewport height."""
    try:
        await _ensure_browser()
        if direction.lower() == "down":
            await _page.evaluate("window.scrollBy(0, window.innerHeight)")
        else:
            await _page.evaluate("window.scrollBy(0, -window.innerHeight)")
        await asyncio.sleep(0.5)
        return _format_result(True, f"Scrolled {direction}")
    except Exception as e:
        return _format_result(False, f"Scroll failed: {str(e)}")

async def browser_search_web(query: str) -> dict:
    """Perform a web search using Jina AI and return pristine Markdown results."""
    try:
        import httpx
        import urllib.parse
        jina_key = os.getenv("JINA_API_KEY", "")
        
        async with httpx.AsyncClient(timeout=60.0) as client:
            headers = {"Accept": "application/json"}
            if jina_key:
                headers["Authorization"] = f"Bearer {jina_key}"
            
            resp = await client.get(f"https://s.jina.ai/{query}", headers=headers)
            if resp.status_code == 200:
                data = resp.json()
                results = "\n\n".join([f"### {item.get('title')}\nURL: {item.get('url')}\n{item.get('description')}" for item in data.get('data', [])])
                return _format_result(True, f"# Search Results for '{query}'\n\n{results}"[:8000])
            
            # Fallback: use Jina Reader on DuckDuckGo (scraper-friendly, no 403)
            encoded_q = urllib.parse.quote_plus(query)
            fallback_resp = await client.get(
                f"https://r.jina.ai/https://html.duckduckgo.com/html/?q={encoded_q}",
                timeout=60.0
            )
            if fallback_resp.status_code == 200 and len(fallback_resp.text) > 100:
                return _format_result(True, f"# Search Results for '{query}'\n\n{fallback_resp.text}"[:8000])
            
            return _format_result(False, f"Search failed with status: {resp.status_code}")
    except Exception as e:
        return _format_result(False, f"Search failed: {str(e)}")

async def browser_extract_text(url: str = None) -> dict:
    """Extract pristine Markdown content of a URL (or the CURRENT URL) using Jina Reader AI."""
    try:
        await _ensure_browser()
        target_url = url or (_page.url if _page else None)
        if not target_url or target_url == "about:blank":
            return _format_result(False, "No valid URL provided or loaded to extract.")
        
        import httpx
        async with httpx.AsyncClient(timeout=60.0) as client:
            # Tell Jina to return markdown content directly
            resp = await client.get(f"https://r.jina.ai/{target_url}")
            if resp.status_code == 200:
                return _format_result(True, resp.text[:8000])
            else:
                return _format_result(False, f"Jina Extraction failed with status: {resp.status_code}")
    except Exception as e:
        return _format_result(False, f"Extract text failed: {str(e)}")

async def browser_go_back() -> dict:
    """Navigate browser history backward."""
    try:
        await _ensure_browser()
        await _page.go_back()
        return _format_result(True, "Went back to previous page")
    except Exception as e:
        return _format_result(False, f"Go back failed: {str(e)}")

async def browser_close() -> dict:
    """Gracefully close browser session."""
    global _playwright, _browser_context, _page, _resilient
    try:
        if _browser_context:
            await _browser_context.close()
        if _playwright:
            await _playwright.stop()
        _playwright = None
        _browser_context = None
        _page = None
        _resilient = None
        return _format_result(True, "Browser closed successfully")
    except Exception as e:
        return _format_result(False, f"Close failed: {str(e)}")