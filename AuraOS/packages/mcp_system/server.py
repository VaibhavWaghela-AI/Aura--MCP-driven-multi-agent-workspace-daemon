"""
AuraOS — Python MCP System Server
Tier 2: Nervous System — Local OS Tools (God-Mode)

Exposes a single, raw CLI tool to the LangGraph orchestrator via MCP.
All actions are driven by the LLM generating native Windows commands,
gated by the HIGH risk_level Pre-Execution Hook.
"""

import asyncio
import json
from mcp.server import Server
from mcp.server.stdio import stdio_server
from mcp.types import Tool, TextContent

# ── Only import the raw terminal execution tool ───────────────────────────────
from tools.cli import execute_cli
from tools.telegram_outbound import send_telegram_message

# ── File System Tools ─────────────────────────────────────────────────────────
from tools.files import (
    read_file, write_file, list_directory, create_directory, delete_path,
    generate_pdf_report
)

# ── Hardware & Process Monitoring ─────────────────────────────────────────────
from tools.system import (
    get_system_info, get_thermal_data, list_processes, kill_process
)

# ── Package Management ────────────────────────────────────────────────────────
from tools.packages import install_package

# ── Web and Browser Tools ─────────────────────────────────────────────────────
# (duckduckgo search_web/scrape_website disabled to force browser tools)
from tools.browser import (
    browser_navigate,
    browser_click,
    browser_type,
    browser_screenshot,
    browser_read_page,
    browser_scroll,
    browser_search_web,
    browser_extract_text,
    browser_go_back,
    browser_close,
)

# ── Windows Advanced Tools ────────────────────────────────────────────────────
from tools.settings_advanced import (
    set_desktop_wallpaper,
    uninstall_application,
    set_display_brightness,
    set_system_volume,
    get_wireless_network_status,
    manage_windows_updates,
    manage_windows_services,
    manage_firewall_rules,
    get_startup_programs,
    manage_startup_programs,
    clear_system_cache,
    get_battery_status,
    manage_local_users,
    flush_dns_cache,
    lock_workstation,
    set_power_plan
)

from tools.settings_automation import get_system_configuration

# ── GitHub & Git Tools ────────────────────────────────────────────────────────
from tools.github import (
    git_clone,
    git_status,
    git_add_commit,
    git_push,
    git_pull,
    github_create_repo,
    github_delete_repo,
    github_fork_repo,
    github_open_pr,
    github_merge_pr,
    github_create_issue,
    github_trigger_workflow
)

# ── Assistant & Web Tools ─────────────────────────────────────────────────────
from tools.google_api import (
    google_calendar_get_events, google_gmail_read_unread, google_gmail_create_draft,
    google_calendar_create_event, google_gmail_send_email
)
from tools.daily_briefing import get_current_weather, get_crypto_prices, send_windows_notification
from tools.roast import get_system_roast_stats
from tools.ui import ui_switch_tab

# ── Cybersecurity & EDR Tools ─────────────────────────────────────────────────
from tools.cyber.behavioral import cyber_analyze_process_tree
from tools.cyber.lotl_detector import cyber_scan_lotl_abuse
from tools.cyber.incident_response import cyber_quarantine_threat, cyber_release_quarantine

# ── Server instance ───────────────────────────────────────────────────────────
server = Server("auraos-system-mcp")

# ── Tool registry with risk classification ───────────────────────────────────
TOOL_REGISTRY = {
    # ── CLI God Tool ────────────────────────────────
    "execute_cli": {"fn": execute_cli, "risk": "HIGH"},
    
    # ── File System Tools ─────────────────────────
    "read_file":        {"fn": read_file,        "risk": "LOW"},
    "write_file":       {"fn": write_file,       "risk": "MEDIUM"},
    "list_directory":   {"fn": list_directory,   "risk": "LOW"},
    "create_directory": {"fn": create_directory, "risk": "LOW"},
    "delete_path":      {"fn": delete_path,      "risk": "HIGH"},
    "generate_pdf_report": {"fn": generate_pdf_report, "risk": "LOW"},
    
    # ── System & Hardware ─────────────────────────
    "get_system_info":  {"fn": get_system_info,  "risk": "LOW"},
    "get_thermal_data": {"fn": get_thermal_data, "risk": "LOW"},
    "list_processes":   {"fn": list_processes,   "risk": "LOW"},
    "kill_process":     {"fn": kill_process,     "risk": "HIGH"},
    
    # ── Package Management ────────────────────────
    "install_package":  {"fn": install_package,  "risk": "MEDIUM"},

    # ── Telegram Tools ────────────────────────────
    "send_telegram_message": {"fn": send_telegram_message, "risk": "MEDIUM"},
    
    # ── Browser Automation Tools ────────────────
    "browser_navigate":     {"fn": browser_navigate,     "risk": "MEDIUM"},
    "browser_click":        {"fn": browser_click,        "risk": "HIGH"},
    "browser_type":         {"fn": browser_type,         "risk": "HIGH"},
    "browser_screenshot":   {"fn": browser_screenshot,   "risk": "LOW"},
    "browser_read_page":    {"fn": browser_read_page,    "risk": "LOW"},
    "browser_scroll":       {"fn": browser_scroll,       "risk": "LOW"},
    "browser_search_web":   {"fn": browser_search_web,   "risk": "MEDIUM"},
    "browser_extract_text": {"fn": browser_extract_text, "risk": "LOW"},
    "browser_go_back":      {"fn": browser_go_back,      "risk": "LOW"},
    "browser_close":        {"fn": browser_close,        "risk": "LOW"},

    # ── Web Search & Scraping Tools ─────────────
    # (Disabled to force browser-based tools)
    
    # ── System Configuration & Windows ──────────
    "get_system_configuration": {"fn": get_system_configuration, "risk": "LOW"},
    "set_desktop_wallpaper":    {"fn": set_desktop_wallpaper,    "risk": "HIGH"},
    "uninstall_application":    {"fn": uninstall_application,    "risk": "HIGH"},
    "set_display_brightness":   {"fn": set_display_brightness,   "risk": "MEDIUM"},
    "set_system_volume":        {"fn": set_system_volume,        "risk": "MEDIUM"},
    "get_wireless_network_status": {"fn": get_wireless_network_status, "risk": "LOW"},
    "manage_windows_updates":   {"fn": manage_windows_updates,   "risk": "HIGH"},
    "manage_windows_services":  {"fn": manage_windows_services,  "risk": "HIGH"},
    "manage_firewall_rules":    {"fn": manage_firewall_rules,    "risk": "HIGH"},
    "get_startup_programs":     {"fn": get_startup_programs,     "risk": "LOW"},
    "manage_startup_programs":  {"fn": manage_startup_programs,  "risk": "HIGH"},
    "clear_system_cache":       {"fn": clear_system_cache,       "risk": "MEDIUM"},
    "get_battery_status":       {"fn": get_battery_status,       "risk": "LOW"},
    "manage_local_users":       {"fn": manage_local_users,       "risk": "HIGH"},
    "flush_dns_cache":          {"fn": flush_dns_cache,          "risk": "LOW"},
    "lock_workstation":         {"fn": lock_workstation,         "risk": "LOW"},
    "set_power_plan":           {"fn": set_power_plan,           "risk": "MEDIUM"},

    # ── AI Persona Configuration ───────────────
    # "list_personas":            {"fn": list_personas,            "risk": "LOW"},
    # "set_persona":              {"fn": set_persona,              "risk": "MEDIUM"},
    # "get_current_persona":      {"fn": get_current_persona,      "risk": "LOW"},
    
    # ── Personal Protector (Cybersecurity) ──────
    "cyber_analyze_process_tree": {"fn": cyber_analyze_process_tree, "risk": "LOW"},
    "cyber_scan_lotl_abuse":      {"fn": cyber_scan_lotl_abuse,      "risk": "LOW"},
    "cyber_quarantine_threat":    {"fn": cyber_quarantine_threat,    "risk": "HIGH"},
    "cyber_release_quarantine":   {"fn": cyber_release_quarantine,   "risk": "HIGH"},

    # ── Git & GitHub Tools ──────────────────────
    "git_clone":                {"fn": git_clone,                "risk": "LOW"},
    "git_status":               {"fn": git_status,               "risk": "LOW"},
    "git_add_commit":           {"fn": git_add_commit,           "risk": "MEDIUM"},
    "git_push":                 {"fn": git_push,                 "risk": "MEDIUM"},
    "git_pull":                 {"fn": git_pull,                 "risk": "MEDIUM"},
    "github_create_repo":       {"fn": github_create_repo,       "risk": "MEDIUM"},
    "github_delete_repo":       {"fn": github_delete_repo,       "risk": "HIGH"},
    "github_fork_repo":         {"fn": github_fork_repo,         "risk": "MEDIUM"},
    "github_open_pr":           {"fn": github_open_pr,           "risk": "MEDIUM"},
    "github_merge_pr":          {"fn": github_merge_pr,          "risk": "HIGH"},
    "github_create_issue":      {"fn": github_create_issue,      "risk": "LOW"},
    "github_trigger_workflow":  {"fn": github_trigger_workflow,  "risk": "MEDIUM"},

    # ── Assistant & Web Tools ───────────────────
    "google_calendar_get_events": {"fn": google_calendar_get_events, "risk": "LOW"},
    "google_calendar_create_event": {"fn": google_calendar_create_event, "risk": "MEDIUM"},
    "google_gmail_read_unread":   {"fn": google_gmail_read_unread,   "risk": "LOW"},
    "google_gmail_create_draft":  {"fn": google_gmail_create_draft,  "risk": "MEDIUM"},
    "google_gmail_send_email":    {"fn": google_gmail_send_email,    "risk": "HIGH"},
    "get_current_weather":        {"fn": get_current_weather,        "risk": "LOW"},
    "get_crypto_prices":          {"fn": get_crypto_prices,          "risk": "LOW"},
    "send_windows_notification":  {"fn": send_windows_notification,  "risk": "LOW"},
    "get_system_roast_stats":     {"fn": get_system_roast_stats,     "risk": "LOW"},
    
    # ── UI Tools ────────────────────────────────────
    "ui_switch_tab":              {"fn": ui_switch_tab,              "risk": "LOW"},
}

# ── Tool schemas exposed to the MCP client ────────────────────────────────────
TOOL_SCHEMAS = [
    Tool(
        name="execute_cli",
        description="[HIGH RISK] Execute a shell command and return stdout, stderr, and exit code. Use this to run ANY native Windows cmd or powershell command to achieve your goal.",
        inputSchema={
            "type": "object",
            "properties": {
                "command": {"type": "string",  "description": "The shell command to execute."},
                "cwd":     {"type": "string",  "description": "Working directory for the command.", "default": None},
                "timeout": {"type": "integer", "description": "Timeout in seconds.", "default": 60},
            },
            "required": ["command"],
        },
    ),
    Tool(
        name="send_telegram_message",
        description="Sends a text message to a contact via the Telegram Bot API. Use this to text the user or a group. You must provide the contact_name exactly as it appears in the address book (e.g., 'vaibhav', 'team_group').",
        inputSchema={
            "type": "object",
            "required": ["contact_name", "text"],
            "properties": {
                "contact_name": {"type": "string", "description": "The name of the contact in the address book."},
                "text": {"type": "string", "description": "The message to send, formatted in markdown."}
            }
        }
    ),
    Tool(
        name="browser_navigate",
        description="[MEDIUM RISK] Navigate to a URL and wait for load. Returns page title and screenshot path.",
        inputSchema={"type": "object", "required": ["url"], "properties": {"url": {"type": "string"}}}
    ),
    Tool(
        name="browser_click",
        description="[HIGH RISK] Click an element by CSS selector or [N] ID.",
        inputSchema={"type": "object", "required": ["selector"], "properties": {"selector": {"type": "string"}}}
    ),
    Tool(
        name="browser_type",
        description="[HIGH RISK] Type text into an input field by selector or [N] ID.",
        inputSchema={"type": "object", "required": ["selector", "text"], "properties": {"selector": {"type": "string"}, "text": {"type": "string"}}}
    ),
    Tool(
        name="browser_screenshot",
        description="[LOW RISK] Capture full-page PNG and return URL.",
        inputSchema={"type": "object", "properties": {}}
    ),
    Tool(
        name="browser_read_page",
        description="[LOW RISK] Return simplified DOM with interactive element selectors.",
        inputSchema={"type": "object", "properties": {}}
    ),
    Tool(
        name="browser_scroll",
        description="[LOW RISK] Scroll up/down by viewport height. direction='up' or 'down'",
        inputSchema={"type": "object", "required": ["direction"], "properties": {"direction": {"type": "string"}}}
    ),
    Tool(
        name="browser_search_web",
        description="[MEDIUM RISK] Navigate to DuckDuckGo, search, and extract results.",
        inputSchema={"type": "object", "required": ["query"], "properties": {"query": {"type": "string"}}}
    ),
    Tool(
        name="browser_extract_text",
        description="[LOW RISK] Extract all visible text content for summarization.",
        inputSchema={"type": "object", "properties": {}}
    ),
    Tool(
        name="browser_go_back",
        description="[LOW RISK] Navigate browser history backward.",
        inputSchema={"type": "object", "properties": {}}
    ),
    Tool(
        name="browser_close",
        description="[LOW RISK] Gracefully close browser session.",
        inputSchema={"type": "object", "properties": {}}
    ),
    # ── Windows Advanced Tools Schemas ──
    Tool(
        name="get_system_configuration",
        description="[LOW RISK] Generates a beautiful system dashboard (CPU, RAM, Disk) and returns an embedded image.",
        inputSchema={"type": "object", "properties": {}}
    ),
    Tool(
        name="set_desktop_wallpaper",
        description="[HIGH RISK] Sets the Windows desktop wallpaper to the given absolute image path.",
        inputSchema={"type": "object", "required": ["image_path"], "properties": {"image_path": {"type": "string"}}}
    ),
    Tool(
        name="uninstall_application",
        description="[HIGH RISK] Uninstalls software using WMI or winget.",
        inputSchema={"type": "object", "required": ["app_name"], "properties": {"app_name": {"type": "string"}}}
    ),
    Tool(
        name="set_display_brightness",
        description="[MEDIUM RISK] Sets display brightness from 0 to 100.",
        inputSchema={"type": "object", "required": ["level"], "properties": {"level": {"type": "integer"}}}
    ),
    Tool(
        name="set_system_volume",
        description="[MEDIUM RISK] Sets system volume (0-100) and/or mute state.",
        inputSchema={"type": "object", "properties": {"level": {"type": "integer"}, "mute": {"type": "boolean"}}}
    ),
    Tool(
        name="get_wireless_network_status",
        description="[LOW RISK] Returns current Wi-Fi status and interfaces.",
        inputSchema={"type": "object", "properties": {}}
    ),
    Tool(
        name="manage_windows_updates",
        description="[HIGH RISK] Checks for pending Windows Updates. action='check'",
        inputSchema={"type": "object", "properties": {"action": {"type": "string", "default": "check"}}}
    ),
    Tool(
        name="manage_windows_services",
        description="[HIGH RISK] Start, stop, or restart a service.",
        inputSchema={"type": "object", "required": ["service_name", "action"], "properties": {"service_name": {"type": "string"}, "action": {"type": "string", "enum": ["start", "stop", "restart"]}}}
    ),
    Tool(
        name="manage_firewall_rules",
        description="[HIGH RISK] Add/remove a firewall rule. Need port for 'add'.",
        inputSchema={"type": "object", "required": ["rule_name", "action"], "properties": {"rule_name": {"type": "string"}, "action": {"type": "string", "enum": ["add", "remove"]}, "port": {"type": "integer"}, "protocol": {"type": "string", "default": "TCP"}}}
    ),
    Tool(
        name="get_startup_programs",
        description="[LOW RISK] List registry startup apps.",
        inputSchema={"type": "object", "properties": {}}
    ),
    Tool(
        name="manage_startup_programs",
        description="[HIGH RISK] Add/remove an app from startup registry.",
        inputSchema={"type": "object", "required": ["action", "name"], "properties": {"action": {"type": "string", "enum": ["add", "remove"]}, "name": {"type": "string"}, "command": {"type": "string"}}}
    ),
    Tool(
        name="clear_system_cache",
        description="[MEDIUM RISK] Force clears the Windows Temp directory to save space.",
        inputSchema={"type": "object", "properties": {}}
    ),
    Tool(
        name="get_battery_status",
        description="[LOW RISK] Retrieves laptop battery percentage.",
        inputSchema={"type": "object", "properties": {}}
    ),
    Tool(
        name="manage_local_users",
        description="[HIGH RISK] List, add, or remove local OS users.",
        inputSchema={"type": "object", "required": ["action"], "properties": {"action": {"type": "string", "enum": ["list", "add", "remove"]}, "username": {"type": "string"}, "password": {"type": "string"}}}
    ),
    Tool(
        name="flush_dns_cache",
        description="[LOW RISK] Flushes the local DNS cache via ipconfig.",
        inputSchema={"type": "object", "properties": {}}
    ),
    Tool(
        name="lock_workstation",
        description="[LOW RISK] Instantly locks the Windows PC screen.",
        inputSchema={"type": "object", "properties": {}}
    ),
    Tool(
        name="set_power_plan",
        description="[MEDIUM RISK] Switch between balanced, high, or saver.",
        inputSchema={"type": "object", "required": ["plan"], "properties": {"plan": {"type": "string", "enum": ["balanced", "high", "saver"]}}}
    ),
    Tool(
        name="github_create_repo",
        description="Create a new GitHub repository natively via API.",
        inputSchema={
            "type": "object",
            "properties": {
                "repo_name": {"type": "string", "description": "The name of the repository"},
                "private": {"type": "boolean", "description": "Whether the repository should be private"},
                "description": {"type": "string", "description": "Repository description"}
            },
            "required": ["repo_name"],
        }
    ),
    Tool(
        name="github_delete_repo",
        description="Delete a GitHub repository.",
        inputSchema={
            "type": "object",
            "properties": {
                "repo_name": {"type": "string", "description": "The owner/repo name"}
            },
            "required": ["repo_name"],
        }
    ),
    Tool(
        name="github_fork_repo",
        description="Fork a GitHub repository.",
        inputSchema={
            "type": "object",
            "properties": {
                "repo_name": {"type": "string", "description": "The owner/repo name"}
            },
            "required": ["repo_name"],
        }
    ),
    Tool(
        name="github_open_pr",
        description="Open a Pull Request.",
        inputSchema={
            "type": "object",
            "properties": {
                "repo_name": {"type": "string", "description": "The owner/repo name"},
                "title": {"type": "string", "description": "PR title"},
                "body": {"type": "string", "description": "PR body"},
                "head": {"type": "string", "description": "The name of the branch where your changes are implemented"},
                "base": {"type": "string", "description": "The name of the branch you want the changes pulled into"}
            },
            "required": ["repo_name", "title", "body", "head", "base"],
        }
    ),
    Tool(
        name="github_merge_pr",
        description="Merge a Pull Request.",
        inputSchema={
            "type": "object",
            "properties": {
                "repo_name": {"type": "string", "description": "The owner/repo name"},
                "pr_number": {"type": "integer", "description": "The PR number to merge"}
            },
            "required": ["repo_name", "pr_number"],
        }
    ),
    Tool(
        name="github_create_issue",
        description="Create an issue in a repository.",
        inputSchema={
            "type": "object",
            "properties": {
                "repo_name": {"type": "string", "description": "The owner/repo name"},
                "title": {"type": "string", "description": "Issue title"},
                "body": {"type": "string", "description": "Issue body"}
            },
            "required": ["repo_name", "title", "body"],
        }
    ),
    Tool(
        name="github_trigger_workflow",
        description="Trigger a GitHub Action workflow.",
        inputSchema={
            "type": "object",
            "properties": {
                "repo_name": {"type": "string", "description": "The owner/repo name"},
                "workflow_id": {"type": "string", "description": "The workflow ID or filename (e.g. main.yml)"},
                "ref": {"type": "string", "description": "The git ref (branch/tag) to run the workflow on"}
            },
            "required": ["repo_name", "workflow_id", "ref"],
        }
    ),
    Tool(
        name="google_calendar_get_events",
        description="Fetches upcoming events from Google Calendar.",
        inputSchema={"type": "object", "properties": {"max_results": {"type": "integer"}}}
    ),
    Tool(
        name="google_calendar_create_event",
        description="Creates a new event in Google Calendar.",
        inputSchema={
            "type": "object",
            "properties": {
                "summary": {"type": "string", "description": "Title of the event"},
                "start_time": {"type": "string", "description": "ISO format start time, e.g., '2026-06-25T10:00:00Z'"},
                "end_time": {"type": "string", "description": "ISO format end time, e.g., '2026-06-25T11:00:00Z'"},
                "description": {"type": "string", "description": "Event description"}
            },
            "required": ["summary", "start_time", "end_time"]
        }
    ),
    Tool(
        name="google_gmail_read_unread",
        description="Fetches recent unread emails from Gmail.",
        inputSchema={"type": "object", "properties": {"max_results": {"type": "integer"}}}
    ),
    Tool(
        name="google_gmail_create_draft",
        description="Creates a draft email in Gmail.",
        inputSchema={
            "type": "object",
            "properties": {
                "to": {"type": "string", "description": "Recipient email"},
                "subject": {"type": "string", "description": "Email subject"},
                "body": {"type": "string", "description": "Email body text"}
            },
            "required": ["to", "subject", "body"]
        }
    ),
    Tool(
        name="google_gmail_send_email",
        description="Sends an email via Gmail immediately.",
        inputSchema={
            "type": "object",
            "properties": {
                "to": {"type": "string", "description": "Recipient email"},
                "subject": {"type": "string", "description": "Email subject"},
                "body": {"type": "string", "description": "Email body text"}
            },
            "required": ["to", "subject", "body"]
        }
    ),

    Tool(
        name="get_current_weather",
        description="Fetches current weather for given coordinates using Open-Meteo.",
        inputSchema={
            "type": "object",
            "properties": {
                "lat": {"type": "number"},
                "lon": {"type": "number"}
            },
            "required": ["lat", "lon"]
        }
    ),
    Tool(
        name="get_crypto_prices",
        description="Fetches current crypto prices in USD using CoinGecko.",
        inputSchema={
            "type": "object",
            "properties": {
                "coins": {"type": "array", "items": {"type": "string"}, "description": "List of coin names e.g., ['bitcoin', 'ethereum']"}
            },
            "required": ["coins"]
        }
    ),
    Tool(
        name="send_windows_notification",
        description="Sends a native Windows desktop toast notification.",
        inputSchema={
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "message": {"type": "string"}
            },
            "required": ["title", "message"]
        }
    ),
    Tool(
        name="get_system_roast_stats",
        description="Collects system stats (CPU, RAM, Disk, active processes) to be roasted by the AI.",
        inputSchema={"type": "object", "properties": {}}
    ),
    Tool(
        name="ui_switch_tab",
        description="Instructs the AuraOS Desktop UI to switch to a different dashboard tab. Use this to automatically redirect the user's view after you perform a relevant action, or if they ask to see a specific dashboard.",
        inputSchema={
            "type": "object",
            "properties": {
                "tab_name": {
                    "type": "string",
                    "description": "The name of the tab to switch to. Valid tabs: 'terminal', 'github', 'system', 'processes', 'git', 'docker', 'telegram', 'browser', 'files', 'memory', 'settings'"
                }
            },
            "required": ["tab_name"]
        }
    ),
    # ── File Operations ──
    Tool(
        name="read_file",
        description="[LOW RISK] Read the contents of a file.",
        inputSchema={"type": "object", "required": ["path"], "properties": {"path": {"type": "string"}}}
    ),
    Tool(
        name="write_file",
        description="[MEDIUM RISK] Write content to a file. Creates parent dirs if needed.",
        inputSchema={"type": "object", "required": ["path", "content"], "properties": {"path": {"type": "string"}, "content": {"type": "string"}}}
    ),
    Tool(
        name="list_directory",
        description="[LOW RISK] List contents of a directory.",
        inputSchema={"type": "object", "required": ["path"], "properties": {"path": {"type": "string"}}}
    ),
    Tool(
        name="create_directory",
        description="[LOW RISK] Create a directory and all necessary parent directories.",
        inputSchema={"type": "object", "required": ["path"], "properties": {"path": {"type": "string"}}}
    ),
    Tool(
        name="delete_path",
        description="[HIGH RISK] Delete a file or directory.",
        inputSchema={"type": "object", "required": ["path"], "properties": {"path": {"type": "string"}, "recursive": {"type": "boolean", "default": False}}}
    ),
    Tool(
        name="generate_pdf_report",
        description="[LOW RISK] Convert markdown text to a styled PDF using FPDF2.",
        inputSchema={"type": "object", "required": ["title", "content", "output_path"], "properties": {"title": {"type": "string"}, "content": {"type": "string"}, "output_path": {"type": "string"}}}
    ),
    # ── System / Hardware ──
    Tool(
        name="get_system_info",
        description="[LOW RISK] Returns CPU usage, RAM, and Disk info.",
        inputSchema={"type": "object", "properties": {}}
    ),
    Tool(
        name="get_thermal_data",
        description="[LOW RISK] Returns thermal data (temperatures).",
        inputSchema={"type": "object", "properties": {}}
    ),
    Tool(
        name="list_processes",
        description="[LOW RISK] Returns a list of running processes.",
        inputSchema={"type": "object", "properties": {}}
    ),
    Tool(
        name="kill_process",
        description="[HIGH RISK] Kills a process by PID.",
        inputSchema={"type": "object", "required": ["pid"], "properties": {"pid": {"type": "integer"}}}
    ),
    Tool(
        name="install_package",
        description="[MEDIUM RISK] Installs a Python package using pip.",
        inputSchema={"type": "object", "required": ["package_name"], "properties": {"package_name": {"type": "string"}}}
    ),
    # ── Git / GitHub Operations ──
    Tool(
        name="git_clone",
        description="[LOW RISK] Clone a repository from a URL to a destination directory.",
        inputSchema={"type": "object", "required": ["repo_url", "dest_dir"], "properties": {"repo_url": {"type": "string"}, "dest_dir": {"type": "string"}}}
    ),
    Tool(
        name="git_status",
        description="[LOW RISK] Get git status of a repository.",
        inputSchema={"type": "object", "required": ["repo_dir"], "properties": {"repo_dir": {"type": "string"}}}
    ),
    Tool(
        name="git_add_commit",
        description="[LOW RISK] Add all files and commit with a message.",
        inputSchema={"type": "object", "required": ["repo_dir", "message"], "properties": {"repo_dir": {"type": "string"}, "message": {"type": "string"}}}
    ),
    Tool(
        name="git_push",
        description="[LOW RISK] Push commits to remote origin.",
        inputSchema={"type": "object", "required": ["repo_dir"], "properties": {"repo_dir": {"type": "string"}}}
    ),
    Tool(
        name="git_pull",
        description="[LOW RISK] Pull latest changes from remote origin.",
        inputSchema={"type": "object", "required": ["repo_dir"], "properties": {"repo_dir": {"type": "string"}}}
    ),
    # ── Cybersecurity (EDR) ──
    Tool(
        name="cyber_analyze_process_tree",
        description="[LOW RISK] Deep behavioral analysis of a PID: ancestry, cmdlines, outbound connections. Read-only.",
        inputSchema={"type": "object", "required": ["pid"], "properties": {"pid": {"type": "integer"}, "max_depth": {"type": "integer"}}}
    ),
    Tool(
        name="cyber_scan_lotl_abuse",
        description="[LOW RISK] Scan running processes for Living-off-the-Land binary abuse (encoded PowerShell, etc.). Read-only.",
        inputSchema={"type": "object", "properties": {"extra_binaries": {"type": "array", "items": {"type": "string"}}, "min_severity": {"type": "string"}}}
    ),
    Tool(
        name="cyber_quarantine_threat",
        description="[HIGH RISK] Contain a local threat by SUSPENDING it and optionally firewall-blocking IP. MUTATING.",
        inputSchema={"type": "object", "required": ["pid", "reason", "confirm_token"], "properties": {"pid": {"type": "integer"}, "block_ip": {"type": "string"}, "dry_run": {"type": "boolean", "default": True}, "confirm_token": {"type": "string"}, "reason": {"type": "string"}}}
    ),
    Tool(
        name="cyber_release_quarantine",
        description="[HIGH RISK] Reverse a quarantine: resume process and remove firewall rule. MUTATING.",
        inputSchema={"type": "object", "required": ["pid", "confirm_token"], "properties": {"pid": {"type": "integer"}, "remove_ip": {"type": "string"}, "confirm_token": {"type": "string"}}}
    )
]


# ── MCP handler: list tools ───────────────────────────────────────────────────
@server.list_tools()
async def list_tools() -> list[Tool]:
    return TOOL_SCHEMAS


# ── MCP handler: call tool ────────────────────────────────────────────────────
@server.call_tool()
async def call_tool(name: str, arguments: dict) -> list[TextContent]:
    if name not in TOOL_REGISTRY:
        return [TextContent(type="text", text=json.dumps({"error": f"Unknown tool: {name}"}))]

    entry = TOOL_REGISTRY[name]
    tool_fn = entry["fn"]
    risk = entry["risk"]

    try:
        # Inject risk_level into result for the Pre-Execution Hook to read
        if asyncio.iscoroutinefunction(tool_fn):
            result = await tool_fn(**arguments)
        else:
            result = await asyncio.get_event_loop().run_in_executor(None, lambda: tool_fn(**arguments))
            
        # If the result itself is a coroutine (due to wrapper stripping async), await it
        if asyncio.iscoroutine(result):
            result = await result
            
        result["risk_level"] = risk
        result["tool_name"] = name
        return [TextContent(type="text", text=json.dumps(result))]

    except Exception as e:
        error_payload = {
            "error": str(e),
            "tool_name": name,
            "risk_level": risk,
        }
        return [TextContent(type="text", text=json.dumps(error_payload))]


# ── Entry point ───────────────────────────────────────────────────────────────
async def main():
    async with stdio_server() as (read_stream, write_stream):
        await server.run(
            read_stream,
            write_stream,
            server.create_initialization_options(),
        )


if __name__ == "__main__":
    asyncio.run(main())