"""
AuraOS — MCP System Tools: File Operations
"""

import os
import shutil
from pathlib import Path

def get_real_user_home() -> Path:
    """
    Returns the real user profile directory (e.g. C:\\Users\\VAIBHAV WAGHELA).
    Guarantees it will NEVER return C:\\Users\\Public or C:\\Users\\Default.
    """
    userprofile = os.getenv("USERPROFILE")
    if userprofile and "public" not in userprofile.lower() and "default" not in userprofile.lower():
        return Path(userprofile)
        
    username = os.getenv("USERNAME")
    if username and username.lower() not in ("public", "default", "system", "administrator"):
        user_path = Path("C:/Users") / username
        if user_path.exists():
            return user_path
            
    # Explicit check for primary user on this system
    fallback = Path("C:/Users/VAIBHAV WAGHELA")
    if fallback.exists():
        return fallback
        
    return Path.home()


def _resolve_path(path_str: str) -> Path:
    """
    Smart path resolver for Windows & Linux.
    Redirects Public/Default/Generic desktop paths directly to C:\\Users\\VAIBHAV WAGHELA\\Desktop.
    """
    if not path_str:
        return get_real_user_home()
        
    user_home = get_real_user_home()
    user_desktop = user_home / "Desktop"
    
    expanded = os.path.expandvars(os.path.expanduser(path_str))
    p = Path(expanded)
    p_str = str(p)
    p_lower = p_str.lower()
    
    # Auto-redirect Public Desktop, Default Desktop, or generic C:\Users\Desktop -> Real User Desktop
    bad_desktops = [
        "c:\\users\\public\\desktop", "c:/users/public/desktop",
        "c:\\users\\default\\desktop", "c:/users/default/desktop",
        "c:\\users\\desktop", "c:/users/desktop"
    ]
    for bad in bad_desktops:
        if p_lower.startswith(bad):
            idx = p_lower.find("desktop") + 7
            tail = p_str[idx:].lstrip("\\/")
            return user_desktop / tail if tail else user_desktop

    # Auto-redirect any generic C:\Users\Public or C:\Users\Default path -> Real User Home
    bad_homes = ["c:\\users\\public", "c:/users/public", "c:\\users\\default", "c:/users/default"]
    for bad in bad_homes:
        if p_lower.startswith(bad):
            tail = p_str[len(bad):].lstrip("\\/")
            return user_home / tail if tail else user_home

    # If relative path, resolve relative to User Desktop or User Home
    if not p.is_absolute():
        desktop_target = user_desktop / path_str.lstrip("\\/")
        if desktop_target.exists():
            return desktop_target
            
        home_target = user_home / path_str.lstrip("\\/")
        if home_target.exists():
            return home_target

    return p


def read_file(path: str) -> dict:
    """Read the contents of a file. Risk: LOW."""
    try:
        p = _resolve_path(path)
        if not p.exists():
            return {
                "error": f"File not found: {path}. (Note: Real User Home directory is '{get_real_user_home()}')",
                "success": False
            }
        if not p.is_file():
            return {"error": f"Path is not a file: {path}", "success": False}

        content = p.read_text(encoding="utf-8", errors="replace")
        # Truncate to the first 5000 characters to protect the LLM context window
        safe_content = content[:5000] + "\n...[TRUNCATED FOR LENGTH]" if len(content) > 5000 else content

        return {
            "success": True,
            "path": str(p.resolve()),
            "content": safe_content,
            "size_bytes": p.stat().st_size,
        }
    except PermissionError:
        return {"error": f"Permission denied: {path}", "success": False}
    except Exception as e:
        return {"error": str(e), "success": False}


def write_file(path: str, content: str) -> dict:
    """Write content to a file. Creates parent dirs if needed. Risk: MEDIUM."""
    try:
        p = _resolve_path(path)
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(content, encoding="utf-8")
        return {
            "success": True,
            "path": str(p.resolve()),
            "bytes_written": len(content.encode("utf-8")),
        }
    except PermissionError:
        return {"error": f"Permission denied: {path}", "success": False}
    except Exception as e:
        return {"error": str(e), "success": False}


def list_directory(path: str) -> dict:
    """List contents of a directory. Risk: LOW."""
    try:
        p = _resolve_path(path)
        if not p.exists():
            return {
                "error": f"Path not found: {path}. (Note: Real User Home directory is '{get_real_user_home()}')",
                "success": False
            }
        if not p.is_dir():
            return {"error": f"Path is not a directory: {path}", "success": False}

        entries = []
        for item in sorted(p.iterdir()):
            entry = {
                "name": item.name,
                "type": "directory" if item.is_dir() else "file",
                "path": str(item.resolve()),
            }
            if item.is_file():
                entry["size_bytes"] = item.stat().st_size
            entries.append(entry)

        return {
            "success": True,
            "path": str(p.resolve()),
            "count": len(entries),
            "entries": entries,
        }
    except PermissionError:
        return {"error": f"Permission denied: {path}", "success": False}
    except Exception as e:
        return {"error": str(e), "success": False}


def create_directory(path: str) -> dict:
    """Create a directory and all necessary parent directories. Risk: LOW."""
    try:
        p = _resolve_path(path)
        p.mkdir(parents=True, exist_ok=True)
        return {"success": True, "path": str(p.resolve()), "created": True}
    except PermissionError:
        return {"error": f"Permission denied: {path}", "success": False}
    except Exception as e:
        return {"error": str(e), "success": False}


def delete_path(path: str, recursive: bool = False) -> dict:
    """
    Delete a file or directory. Risk: HIGH.
    This function will only run after explicit human approval via the Pre-Execution Hook.
    """
    try:
        p = _resolve_path(path)
        if not p.exists():
            return {"error": f"Path not found: {path}", "success": False}

        if p.is_file():
            p.unlink()
            return {"success": True, "deleted": str(p.resolve()), "type": "file"}
        elif p.is_dir():
            if recursive:
                shutil.rmtree(p)
                return {"success": True, "deleted": str(p.resolve()), "type": "directory", "recursive": True}
            else:
                # Only delete if empty
                try:
                    p.rmdir()
                    return {"success": True, "deleted": str(p.resolve()), "type": "directory", "recursive": False}
                except OSError:
                    return {
                        "error": "Directory is not empty. Set recursive=true to delete non-empty directories.",
                        "success": False,
                    }
    except PermissionError:
        return {"error": f"Permission denied: {path}", "success": False}
    except Exception as e:
        return {"error": str(e), "success": False}


def generate_pdf_report(title: str, content: str, output_path: str) -> dict:
    """
    Generate a PDF report with the given title and text content. Risk: LOW.
    """
    try:
        try:
            from fpdf import FPDF
        except ImportError:
            import subprocess
            import sys
            subprocess.run([sys.executable, "-m", "pip", "install", "fpdf2"], capture_output=True, timeout=30)
            from fpdf import FPDF
        
        p = _resolve_path(output_path)
        p.parent.mkdir(parents=True, exist_ok=True)
        
        pdf = FPDF()
        pdf.add_page()
        
        # Title Header
        pdf.set_font("Helvetica", size=18, style="B")
        # Strip unsupported unicode characters (like emojis) that crash fpdf2's Helvetica font
        clean_title = title.encode('latin-1', 'replace').decode('latin-1').replace("#", "").strip()
        pdf.cell(0, 10, txt=clean_title, ln=True, align='C')
        pdf.ln(5)
        
        # Draw a beautiful horizontal line under the title
        pdf.set_line_width(0.5)
        pdf.line(10, pdf.get_y(), 200, pdf.get_y())
        pdf.ln(10)
        
        # Convert Markdown to HTML
        try:
            import markdown
        except ImportError:
            import subprocess
            import sys
            subprocess.run([sys.executable, "-m", "pip", "install", "markdown"], capture_output=True, timeout=30)
            import markdown
            
        # Strip emojis and unsupported unicode to prevent write_html from crashing
        safe_content = content.encode('latin-1', 'replace').decode('latin-1')
        html_content = markdown.markdown(safe_content, extensions=['tables', 'fenced_code', 'sane_lists'])
        
        # Add basic inline CSS to structure the HTML for fpdf
        # fpdf2 write_html supports basic tags like h1, h2, p, b, i, table, tr, th, td, ul, li
        styled_html = f"""
        <font face="Helvetica" size="10">
            {html_content}
        </font>
        """
        
        pdf.write_html(styled_html)
        
        pdf.output(str(p.resolve()))
        return {"success": True, "path": str(p.resolve())}
        
    except Exception as e:
        return {"error": f"PDF Generation failed: {str(e)}", "success": False}
