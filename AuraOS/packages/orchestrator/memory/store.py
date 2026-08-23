import sqlite3
import os

DB_PATH = os.path.join(os.path.dirname(__file__), "..", "auraos_memory.sqlite")

def _get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.execute('''
        CREATE TABLE IF NOT EXISTS long_term_memory (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        )
    ''')
    conn.commit()
    return conn

def store_memory(key: str, value: str) -> bool:
    """Store a key-value pair in long term memory."""
    try:
        conn = _get_conn()
        conn.execute('INSERT OR REPLACE INTO long_term_memory (key, value) VALUES (?, ?)', (key, value))
        conn.commit()
        conn.close()
        return True
    except Exception as e:
        print(f"[MEMORY] Error storing {key}: {e}")
        return False

def retrieve_memory(key: str) -> str | None:
    """Retrieve a value by key from long term memory."""
    try:
        conn = _get_conn()
        cursor = conn.execute('SELECT value FROM long_term_memory WHERE key = ?', (key,))
        row = cursor.fetchone()
        conn.close()
        return row[0] if row else None
    except Exception as e:
        print(f"[MEMORY] Error retrieving {key}: {e}")
        return None

def get_all_memories() -> dict:
    """Get all key-value pairs in memory."""
    try:
        conn = _get_conn()
        cursor = conn.execute('SELECT key, value FROM long_term_memory')
        rows = cursor.fetchall()
        conn.close()
        return {k: v for k, v in rows}
    except Exception as e:
        print(f"[MEMORY] Error retrieving all: {e}")
        return {}
