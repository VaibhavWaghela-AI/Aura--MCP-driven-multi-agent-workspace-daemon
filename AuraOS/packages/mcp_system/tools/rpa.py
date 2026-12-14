"""
AuraOS — MCP System Tools: Basic RPA / Keyboard Automation
"""

import time
import pyautogui

# Set a tiny delay between PyAutoGUI actions for smooth, fast execution
pyautogui.PAUSE = 0.02

def windows_ui_automation(actions: list[dict]) -> dict:
    """
    Executes a sequence of basic keyboard and timing actions to automate Windows UI interactively.
    ONLY USE THIS if the user explicitly asks you to "do it in front of me", "type it out", or "automate the UI".
    Otherwise, prefer silent background execution via execute_cli.
    
    Risk: HIGH (It takes over the user's keyboard/mouse).
    
    The 'actions' parameter should be a list of dictionaries. Supported actions:
    - {"type": "sleep", "seconds": 2} -> Pauses execution to wait for a window to load.
    - {"type": "typewrite", "text": "hello world"} -> Types the specified string exactly as written.
    - {"type": "press", "key": "enter"} -> Presses a single key (e.g., 'enter', 'tab', 'win', 'esc', 'up', 'down').
    - {"type": "hotkey", "keys": ["ctrl", "c"]} -> Presses a combination of keys simultaneously.
    """
    log = []
    
    try:
        for i, action in enumerate(actions):
            act_type = action.get("type")
            
            if act_type == "sleep":
                sec = action.get("seconds", 1)
                time.sleep(sec)
                log.append(f"Step {i+1}: Slept for {sec}s")
                
            elif act_type == "typewrite":
                text = action.get("text", "")
                pyautogui.typewrite(text, interval=0.01)
                log.append(f"Step {i+1}: Typed '{text}'")
                
            elif act_type == "press":
                key = action.get("key")
                if key:
                    pyautogui.press(key)
                    log.append(f"Step {i+1}: Pressed '{key}'")
                    
            elif act_type == "hotkey":
                keys = action.get("keys", [])
                if keys:
                    pyautogui.hotkey(*keys)
                    log.append(f"Step {i+1}: Hotkey {keys}")
                    
            else:
                log.append(f"Step {i+1}: Ignored unknown action type '{act_type}'")

        return {
            "success": True,
            "message": "UI Automation sequence completed successfully.",
            "execution_log": log
        }
    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "execution_log": log
        }
