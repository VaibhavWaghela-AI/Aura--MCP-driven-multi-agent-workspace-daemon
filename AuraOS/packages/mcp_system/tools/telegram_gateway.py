import os
import json
import asyncio
import datetime
import traceback
from telegram import Update
from telegram.ext import ApplicationBuilder, MessageHandler, CommandHandler, filters, ContextTypes
from dotenv import load_dotenv

load_dotenv()

TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN")
ALLOWED_USER_ID = os.getenv("ALLOWED_TELEGRAM_USER_ID")

_on_message_callback = None

async def _handle_message(update: Update, context: ContextTypes.DEFAULT_TYPE):
    user_id = str(update.effective_user.id)
    text = update.message.text

    if not ALLOWED_USER_ID or user_id != ALLOWED_USER_ID:
        print(f"[TELEGRAM] Blocked unauthorized message from user {user_id}")
        await update.message.reply_text("Access Denied.")
        return

    print(f"[TELEGRAM] Authorized message received: {text}")

    import uuid
    task_id = f"tg_{uuid.uuid4().hex[:8]}"
    
    await update.message.reply_text(f"Processing your request...")

    if _on_message_callback:
        asyncio.create_task(_on_message_callback(task_id, text, update))
    else:
        await update.message.reply_text("Backend callback not connected.")

async def start_telegram_listener(on_message_callback=None):
    """Starts the Telegram polling daemon for AuraOS V2"""
    global _on_message_callback
    _on_message_callback = on_message_callback
    if not TELEGRAM_BOT_TOKEN:
        print("[TELEGRAM] Warning: TELEGRAM_BOT_TOKEN not set. Telegram gateway is disabled.")
        return
        
    if not ALLOWED_USER_ID:
        print("[TELEGRAM] Warning: ALLOWED_TELEGRAM_USER_ID not set. Gateway will reject ALL messages.")
        
    print("[TELEGRAM] Starting inbound gateway...")
    application = ApplicationBuilder().token(TELEGRAM_BOT_TOKEN).build()
    
    message_handler = MessageHandler(filters.TEXT & (~filters.COMMAND), _handle_message)
    application.add_handler(message_handler)
    
    try:
        await application.initialize()
        await application.start()
        await application.updater.start_polling()
        print("[TELEGRAM] Gateway running.")
    except Exception as e:
        print(f"[TELEGRAM] Failed to start gateway: {e}")
        traceback.print_exc()
