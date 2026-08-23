import os
import datetime
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build

SCOPES = [
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/calendar.readonly',
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.compose',
    'https://www.googleapis.com/auth/gmail.send'
]

# Navigate to root directory to find credentials
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__))))
CREDENTIALS_FILE = os.path.join(BASE_DIR, "credentials.json")
TOKEN_FILE = os.path.join(BASE_DIR, "token.json")

def get_google_service(api_name: str, api_version: str):
    """Authenticate and return the Google API service."""
    creds = None
    if os.path.exists(TOKEN_FILE):
        try:
            creds = Credentials.from_authorized_user_file(TOKEN_FILE, SCOPES)
        except Exception as e:
            print(f"[GOOGLE API] Error loading token: {e}")
            creds = None
            
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            try:
                creds.refresh(Request())
            except Exception as e:
                print(f"[GOOGLE API] Refresh failed: {e}. Re-authenticating...")
                creds = None
                
        if not creds:
            if not os.path.exists(CREDENTIALS_FILE):
                raise FileNotFoundError(f"credentials.json not found at {CREDENTIALS_FILE}. Please download it from Google Cloud Console.")
            flow = InstalledAppFlow.from_client_secrets_file(CREDENTIALS_FILE, SCOPES)
            creds = flow.run_local_server(port=0)
            
        with open(TOKEN_FILE, 'w') as token:
            token.write(creds.to_json())

    return build(api_name, api_version, credentials=creds)

def google_calendar_get_events(max_results: int = 10) -> dict:
    """Fetches upcoming events from Google Calendar."""
    try:
        service = get_google_service('calendar', 'v3')
        now = datetime.datetime.utcnow().isoformat() + 'Z'
        print(f"[GOOGLE API] Fetching upcoming {max_results} calendar events...")
        events_result = service.events().list(
            calendarId='primary', timeMin=now,
            maxResults=max_results, singleEvents=True,
            orderBy='startTime'
        ).execute()
        events = events_result.get('items', [])
        
        parsed_events = []
        return {"success": True, "events": events}
    except Exception as e:
        return {"success": False, "error": str(e)}

def google_calendar_create_event(summary: str, start_time: str, end_time: str, description: str = "") -> dict:
    """Creates a new event in Google Calendar. start_time and end_time must be ISO formatting (e.g., '2026-06-25T10:00:00Z')."""
    try:
        service = get_google_service('calendar', 'v3')
        event = {
            'summary': summary,
            'description': description,
            'start': {'dateTime': start_time, 'timeZone': 'UTC'},
            'end': {'dateTime': end_time, 'timeZone': 'UTC'},
        }
        event_result = service.events().insert(calendarId='primary', body=event).execute()
        return {"success": True, "event_link": event_result.get('htmlLink')}
    except Exception as e:
        return {"success": False, "error": str(e)}

def google_gmail_read_unread(max_results: int = 5) -> dict:
    """Fetches recent unread emails from Gmail."""
    try:
        service = get_google_service('gmail', 'v1')
        print(f"[GOOGLE API] Fetching up to {max_results} unread emails...")
        results = service.users().messages().list(userId='me', labelIds=['INBOX', 'UNREAD'], maxResults=max_results).execute()
        messages = results.get('messages', [])

        if not messages:
            return {"success": True, "emails": []}

        parsed_emails = []
        for msg in messages:
            msg_data = service.users().messages().get(userId='me', id=msg['id'], format='full').execute()
            payload = msg_data.get('payload', {})
            headers = payload.get('headers', [])
            
            subject = next((h['value'] for h in headers if h['name'] == 'Subject'), "No Subject")
            sender = next((h['value'] for h in headers if h['name'] == 'From'), "Unknown Sender")
            
            # Very basic extraction (snippet is easier for LLM to digest)
            snippet = msg_data.get('snippet', "")
            
            parsed_emails.append({
                "id": msg['id'],
                "sender": sender,
                "subject": subject,
                "snippet": snippet
            })
            
        return {"success": True, "emails": parsed_emails}
    except Exception as e:
        return {"success": False, "error": str(e)}

def google_gmail_create_draft(to: str, subject: str, body: str) -> dict:
    """Creates a draft email in Gmail."""
    import base64
    from email.message import EmailMessage
    
    try:
        service = get_google_service('gmail', 'v1')
        print(f"[GOOGLE API] Creating draft to {to}...")
        
        message = EmailMessage()
        message.set_content(body)
        message['To'] = to
        message['From'] = 'me'
        message['Subject'] = subject

        encoded_message = base64.urlsafe_b64encode(message.as_bytes()).decode()
        create_message = {
            'message': {
                'raw': encoded_message
            }
        }
        
        draft = service.users().drafts().create(userId='me', body=create_message).execute()
        return {"success": True, "draft_id": draft['id'], "status": "Draft created successfully"}
    except Exception as e:
        return {"success": False, "error": str(e)}

def google_gmail_send_email(to: str, subject: str, body: str) -> dict:
    """Sends an email via Gmail immediately."""
    import base64
    from email.message import EmailMessage

    try:
        service = get_google_service('gmail', 'v1')
        message = EmailMessage()
        message.set_content(body)
        message['To'] = to
        message['From'] = 'me'
        message['Subject'] = subject
        raw = base64.urlsafe_b64encode(message.as_bytes()).decode()
        create_message = {'raw': raw}
        
        sent_message = service.users().messages().send(userId='me', body=create_message).execute()
        return {"success": True, "message_id": sent_message['id'], "status": "Email sent successfully"}
    except Exception as e:
        return {"success": False, "error": str(e)}

def get_assistant_dashboard_data() -> dict:
    """Fetches combined dashboard data for the UI."""
    data = {"calendar": [], "emails": [], "success": True}
    
    if not os.path.exists(TOKEN_FILE):
        return {"success": False, "error": "Not authenticated. Please ask the AI to check your calendar first to trigger login."}

    # Fetch Calendar
    try:
        service_cal = get_google_service('calendar', 'v3')
        now = datetime.datetime.utcnow().isoformat() + 'Z'
        events_result = service_cal.events().list(
            calendarId='primary', timeMin=now,
            maxResults=3, singleEvents=True,
            orderBy='startTime'
        ).execute()
        events = events_result.get('items', [])
        
        for event in events:
            start = event['start'].get('dateTime', event['start'].get('date'))
            data["calendar"].append({
                "summary": event.get('summary', 'Untitled'),
                "start": start,
                "link": event.get('htmlLink', '')
            })
    except Exception as e:
        print(f"[ASSISTANT DASHBOARD] Calendar error: {e}")
        data["calendar_error"] = str(e)

    # Fetch Gmail
    try:
        service_gmail = get_google_service('gmail', 'v1')
        results = service_gmail.users().messages().list(userId='me', labelIds=['INBOX', 'UNREAD'], maxResults=3).execute()
        messages = results.get('messages', [])
        
        for msg in messages:
            msg_data = service_gmail.users().messages().get(userId='me', id=msg['id'], format='metadata', metadataHeaders=['Subject', 'From']).execute()
            headers = msg_data.get('payload', {}).get('headers', [])
            subject = next((h['value'] for h in headers if h['name'] == 'Subject'), 'No Subject')
            sender = next((h['value'] for h in headers if h['name'] == 'From'), 'Unknown')
            data["emails"].append({
                "subject": subject,
                "sender": sender,
                "snippet": msg_data.get('snippet', '')
            })
    except Exception as e:
        print(f"[ASSISTANT DASHBOARD] Gmail error: {e}")
        data["gmail_error"] = str(e)

    return data
