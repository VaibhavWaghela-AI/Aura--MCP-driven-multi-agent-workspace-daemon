import os
import json
import requests
from dotenv import load_dotenv

load_dotenv()

TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN")
WORKSPACE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
CONTACTS_FILE = os.path.join(WORKSPACE_DIR, "contacts.json")

def send_telegram_message(contact_name: str, text: str) -> dict:
    """Sends a message to a specific contact via Telegram."""
    if not TELEGRAM_BOT_TOKEN:
        return {"success": False, "error": "TELEGRAM_BOT_TOKEN is not configured.", "exit_code": 1}

    try:
        if not os.path.exists(CONTACTS_FILE):
            return {"success": False, "error": f"Contacts file not found at {CONTACTS_FILE}", "exit_code": 1}
            
        with open(CONTACTS_FILE, "r") as f:
            contacts = json.load(f)
            
        chat_id = contacts.get(contact_name.lower())
        if not chat_id:
            return {"success": False, "error": f"Contact '{contact_name}' not found in address book.", "exit_code": 1}
            
        url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage"
        payload = {
            "chat_id": chat_id,
            "text": text,
            "parse_mode": "Markdown"
        }
        
        response = requests.post(url, json=payload, timeout=10)
        response.raise_for_status()
        
        return {"success": True, "stdout": f"Message sent successfully to {contact_name}.", "exit_code": 0}
        
    except requests.exceptions.RequestException as e:
        return {"success": False, "error": f"Telegram API error: {e}", "exit_code": 1}
    except Exception as e:
        return {"success": False, "error": f"Error: {e}", "exit_code": 1}
