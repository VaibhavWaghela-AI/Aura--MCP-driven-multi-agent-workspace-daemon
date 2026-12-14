from duckduckgo_search import DDGS
import requests
from bs4 import BeautifulSoup

def _format_result(success: bool, stdout: str) -> dict:
    return {
        "success": success,
        "stdout": str(stdout),
        "exit_code": 0 if success else 1
    }

def search_web(query: str, max_results: int = 5) -> dict:
    """Searches the internet using DuckDuckGo and returns top results with URLs."""
    try:
        results = []
        with DDGS() as ddgs:
            for r in ddgs.text(query, max_results=max_results):
                results.append({
                    "title": r.get("title"),
                    "link": r.get("href"),
                    "snippet": r.get("body")
                })
        return _format_result(True, str(results))
    except Exception as e:
        print(f"🔥 WEB SEARCH ERROR: {str(e)}")
        return _format_result(False, str(e))

def scrape_website(url: str) -> dict:
    """Scrapes the main text content from a specific URL."""
    try:
        headers = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'}
        response = requests.get(url, headers=headers, timeout=10)
        response.raise_for_status()
        
        soup = BeautifulSoup(response.text, 'html.parser')
        
        # Strip out scripts, styles, and navbars to save LLM tokens
        for script in soup(["script", "style", "nav", "footer", "header"]):
            script.extract()
            
        text = soup.get_text(separator=' ', strip=True)
        
        # Truncate to first 5000 characters to prevent blowing up the context window
        return _format_result(True, text[:5000])
    except Exception as e:
        print(f"🔥 WEB SCRAPE ERROR: {str(e)}")
        return _format_result(False, str(e))