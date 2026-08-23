"""
AuraOS — Plugin: OS Control (GUI Automation)
============================================

This plugin grants the AuraOS agent deep, physical control over the host
operating system. It uses pyautogui to move the mouse cursor, click, 
type on the keyboard, and take screenshots.

WARNING: This is a highly privileged plugin. If the agent acts erratically,
SLAM YOUR MOUSE INTO ANY CORNER OF THE SCREEN to trigger the pyautogui
FAILSAFE and instantly terminate the agent's action.
"""

import os
import time
from typing import Optional, Dict, Any

try:
    import pyautogui
    from PIL import Image
except ImportError:
    pyautogui = None

# Enable the failsafe (moving mouse to corner throws an exception)
if pyautogui:
    pyautogui.FAILSAFE = True
    # Add a tiny delay to pyautogui actions for fast, smooth execution
    pyautogui.PAUSE = 0.02


def _ensure_ready():
    if pyautogui is None:
        return "Error: pyautogui or Pillow is not installed. Please run 'pip install pyautogui pillow'."
    return None


def skill_os_mouse_move(x: int, y: int, duration: float = 0.5) -> str:
    """
    Move the physical mouse cursor to the specified screen coordinates (x, y).
    
    :param x: The horizontal pixel coordinate on the screen.
    :param y: The vertical pixel coordinate on the screen.
    :param duration: How long (in seconds) the mouse movement should take.
    :return: A status message confirming the movement.
    """
    err = _ensure_ready()
    if err: return err

    try:
        pyautogui.moveTo(x, y, duration=duration)
        return f"Mouse moved to ({x}, {y})."
    except pyautogui.FailSafeException:
        return "ACTION TERMINATED: User triggered the failsafe by moving the mouse to a corner."
    except Exception as e:
        return f"Error moving mouse: {e}"


def skill_os_mouse_click(button: str = "left", clicks: int = 1) -> str:
    """
    Click the physical mouse at its current location.
    
    :param button: 'left', 'right', or 'middle'.
    :param clicks: Number of times to click (1 for single, 2 for double).
    :return: A status message confirming the click.
    """
    err = _ensure_ready()
    if err: return err

    try:
        pyautogui.click(button=button, clicks=clicks)
        return f"Mouse clicked ({button}, {clicks} times) at current location."
    except pyautogui.FailSafeException:
        return "ACTION TERMINATED: User triggered the failsafe by moving the mouse to a corner."
    except Exception as e:
        return f"Error clicking mouse: {e}"


def skill_os_keyboard_type(text: str, press_enter: bool = False, interval: float = 0.02) -> str:
    """
    Type a string of text using the physical keyboard. 
    Make sure the correct window is focused before using this!
    
    :param text: The text to type.
    :param press_enter: If True, presses the Enter key immediately after typing the text.
    :param interval: Seconds between each keystroke (default 0.02 to simulate human typing).
    :return: A status message confirming the typing.
    """
    err = _ensure_ready()
    if err: return err

    try:
        pyautogui.write(text, interval=interval)
        if press_enter:
            pyautogui.press('enter')
        return f"Typed text: '{text}' (Enter pressed: {press_enter})"
    except pyautogui.FailSafeException:
        return "ACTION TERMINATED: User triggered the failsafe."
    except Exception as e:
        return f"Error typing text: {e}"


def skill_os_keyboard_hotkey(keys: str) -> str:
    """
    Press a combination of keys (a hotkey) simultaneously.
    
    :param keys: A comma-separated string of keys (e.g. 'ctrl,c', 'win,d', 'alt,tab').
    :return: A status message confirming the hotkey press.
    """
    err = _ensure_ready()
    if err: return err

    key_list = [k.strip().lower() for k in keys.split(",")]
    try:
        pyautogui.hotkey(*key_list)
        return f"Pressed hotkey: {' + '.join(key_list)}"
    except pyautogui.FailSafeException:
        return "ACTION TERMINATED: User triggered the failsafe."
    except Exception as e:
        return f"Error pressing hotkey: {e}"


def skill_os_screenshot(save_path: Optional[str] = None) -> Dict[str, Any]:
    """
    Take a screenshot of the primary monitor.
    This allows the AI to "see" the screen to locate UI elements.
    
    :param save_path: Optional path to save the image to. If None, saves to the current working directory as 'screen_capture.png'.
    :return: A dictionary containing the path to the saved screenshot and the screen dimensions.
    """
    err = _ensure_ready()
    if err: return {"error": err, "success": False}

    try:
        if not save_path:
            save_path = os.path.abspath("screen_capture.png")
            
        img = pyautogui.screenshot()
        img.save(save_path)
        
        # Get screen dimensions so the agent knows the coordinate bounds
        width, height = pyautogui.size()
        
        return {
            "success": True,
            "path": save_path,
            "screen_width": width,
            "screen_height": height,
            "message": f"Screenshot saved to {save_path}. Screen resolution is {width}x{height}."
        }
    except Exception as e:
        return {"success": False, "error": f"Error taking screenshot: {e}"}
