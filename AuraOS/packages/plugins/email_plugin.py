import os
from auraos.plugins.loader import agent_skill
import sys

# Ensure the old mcp_system package is accessible
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))
if BASE_DIR not in sys.path:
    sys.path.append(BASE_DIR)

from packages.mcp_system.tools.google_api import google_gmail_send_email

@agent_skill(
    name="send_email_notification",
    description="Sends an email notification using the authenticated Google Gmail API. Useful for notifying users when a task is complete.",
)
def send_email_notification(to_email: str, subject: str, body: str) -> str:
    """
    Sends an email notification. 
    """
    try:
        result = google_gmail_send_email(to=to_email, subject=subject, body=body)
        if result.get("success"):
            return f"Successfully sent email notification to {to_email} via Google API."
        else:
            return f"ERROR failed to send email via Google API: {result.get('error')}"
    except Exception as e:
        return f"ERROR failed to send email: {str(e)}"

