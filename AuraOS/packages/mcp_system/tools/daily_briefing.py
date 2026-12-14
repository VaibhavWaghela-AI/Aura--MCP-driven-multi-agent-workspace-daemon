import requests
import urllib.parse
from plyer import notification

def get_current_weather(lat: float, lon: float) -> dict:
    """Fetches current weather for given coordinates using Open-Meteo."""
    try:
        url = f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&current_weather=true"
        response = requests.get(url, timeout=10)
        response.raise_for_status()
        data = response.json()
        return {
            "success": True, 
            "temperature": data['current_weather']['temperature'],
            "windspeed": data['current_weather']['windspeed'],
            "is_day": data['current_weather']['is_day']
        }
    except Exception as e:
        return {"success": False, "error": str(e)}

def get_crypto_prices(coins: list) -> dict:
    """Fetches current crypto prices in USD using CoinGecko."""
    try:
        ids = ",".join([urllib.parse.quote(c.lower()) for c in coins])
        url = f"https://api.coingecko.com/api/v3/simple/price?ids={ids}&vs_currencies=usd"
        response = requests.get(url, timeout=10)
        response.raise_for_status()
        return {"success": True, "prices": response.json()}
    except Exception as e:
        return {"success": False, "error": str(e)}

def send_windows_notification(title: str, message: str) -> dict:
    """Sends a native Windows desktop toast notification."""
    try:
        notification.notify(
            title=title,
            message=message,
            app_name="AuraOS Assistant",
            timeout=10
        )
        return {"success": True, "status": "Notification sent successfully"}
    except Exception as e:
        return {"success": False, "error": str(e)}
