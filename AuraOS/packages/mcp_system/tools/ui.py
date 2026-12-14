"""
AuraOS — MCP System Tools: UI Control
"""

def ui_switch_tab(tab_name: str) -> dict:
    """
    Instructs the AuraOS Desktop UI to switch to a different dashboard tab.
    Valid tabs: 'terminal', 'github', 'system', 'processes', 'git', 'docker', 'telegram', 'browser', 'files', 'memory', 'settings'
    Risk: LOW.
    """
    return {
        "success": True,
        "ui_action": "switch_tab",
        "tab_name": tab_name
    }
