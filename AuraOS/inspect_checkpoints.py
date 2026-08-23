import sqlite3, pickle

conn = sqlite3.connect('auraos_checkpoints.sqlite')
c = conn.cursor()
c.execute("SELECT thread_id, checkpoint FROM checkpoints ORDER BY checkpoint_id DESC LIMIT 5")
rows = c.fetchall()

print(f"Found {len(rows)} checkpoints.")
for row in rows:
    thread_id = row[0]
    try:
        data = pickle.loads(row[1])
        final = data.get('channel_values', {}).get('final')
        if final:
            print(f"[{thread_id}] final: {repr(final[:200])}...")
        else:
            print(f"[{thread_id}] no final text.")
    except Exception as e:
        print(f"Failed to unpickle: {e}")
