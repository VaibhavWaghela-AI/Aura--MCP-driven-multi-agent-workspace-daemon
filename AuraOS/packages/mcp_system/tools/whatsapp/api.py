import requests
import json
import logging
from typing import Dict, Any, List

logger = logging.getLogger("whatsapp_tools")
WA_BACKEND_URL = "http://localhost:3006"

def get_recent_whatsapp_messages() -> List[Dict[str, Any]]:
    """
    Returns the most recent WhatsApp messages received by the system.
    Use this to get context when asked to reply to a message.
    """
    # Import the deque from server_v2 dynamically to avoid circular imports
    try:
        import server_v2
        return list(server_v2.recent_whatsapp_messages)
    except Exception as e:
        logger.error(f"Failed to fetch recent messages: {e}")
        return []

def send_whatsapp_message(chatId: str, message: str) -> str:
    """
    Send a WhatsApp message to a specific chat ID.
    
    Args:
        chatId: The ID of the chat (e.g. '1234567890@c.us'). You can get this from get_recent_whatsapp_messages().
        message: The text message to send.
        
    Returns:
        A success message or an error string.
    """
    if not chatId or not message:
        return "Error: chatId and message are required."
        
    try:
        response = requests.post(
            f"{WA_BACKEND_URL}/send",
            json={"chatId": chatId, "message": message},
            headers={"Content-Type": "application/json"}
        )
        if response.status_code == 200:
            return f"Successfully sent message to {chatId}"
        else:
            return f"Failed to send message. HTTP {response.status_code}: {response.text}"
    except Exception as e:
        return f"Failed to connect to WhatsApp service: {e}"
