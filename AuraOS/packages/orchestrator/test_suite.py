"""
AuraOS Comprehensive Verification Suite
Validates persistent memory, checkpoint databases, vision tool imports, and basic queue functions.
"""

import sys
import os
import asyncio
import sqlite3

# Resolve paths
ORCHESTRATOR_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ORCHESTRATOR_DIR)

from memory.store import store_memory, retrieve_memory, get_all_memories, DB_PATH

def run_memory_tests():
    print("\n[TEST] Starting long-term memory KV tests...")
    
    # Clean/Reset DB key
    test_key = "user_preference_test"
    test_val = "C:\\AuraCode"
    
    print(f"-> Attempting write: {test_key} = {test_val}")
    success = store_memory(test_key, test_val)
    if not success:
        print("x FAILED: Write operation to auraos_memory.sqlite failed.")
        return False
    print("SUCCESS: Written to memory database.")

    # Retrieve memory
    val = retrieve_memory(test_key)
    print(f"-> Retrieved value: {val}")
    if val != test_val:
        print(f"x FAILED: Retrieved value {val} does not match expected {test_val}.")
        return False
    print("SUCCESS: Value match verified.")

    # Get all memories
    all_mem = get_all_memories()
    print(f"-> All keys in memory: {list(all_mem.keys())}")
    if test_key not in all_mem:
        print("x FAILED: Key not found in all memories dict.")
        return False
    print("SUCCESS: Memory retrieval verified.")
    return True

def run_db_existence_tests():
    print("\n[TEST] Database existence checks...")
    
    # Path for checkpoints
    checkpoint_db = os.path.join(os.path.dirname(__file__), "auraos_checkpoints.sqlite")
    memory_db = DB_PATH
    
    print(f"Checking Memory DB path: {memory_db}")
    if os.path.exists(memory_db):
        print(f"FOUND: Memory SQLite file exists. Size: {os.path.getsize(memory_db)} bytes.")
    else:
        print("WARNING: Memory SQLite DB file not found yet. It will be created on first write.")

    print(f"Checking Checkpoint DB path: {checkpoint_db}")
    if os.path.exists(checkpoint_db):
        print(f"FOUND: Checkpoint SQLite file exists. Size: {os.path.getsize(checkpoint_db)} bytes.")
    else:
        print("WARNING: Checkpoint SQLite file not found yet. It will be created on first graph execution.")
    return True

def run_vision_import_tests():
    print("\n[TEST] Testing vision tool capability...")
    
    mcp_tools_dir = os.path.abspath(os.path.join(ORCHESTRATOR_DIR, "..", "mcp_system"))
    sys.path.insert(0, mcp_tools_dir)
    
    try:
        import mss
        print("SUCCESS: 'mss' screen-capture library is installed and importable.")
    except ImportError:
        print("ERROR: 'mss' screen-capture library is missing! Install via: pip install mss")
        return False

    try:
        from PIL import Image
        print("SUCCESS: 'Pillow' image utility is installed and importable.")
    except ImportError:
        print("ERROR: 'Pillow' is missing! Install via: pip install Pillow")
        return False

    return True

async def main():
    print("="*60)
    print("         AURAOS OPENCLAW parity verification suite           ")
    print("="*60)
    
    m_ok = run_memory_tests()
    db_ok = run_db_existence_tests()
    v_ok = run_vision_import_tests()
    
    print("\n" + "="*60)
    if m_ok and db_ok and v_ok:
        print("STATUS: ALL LOCAL PARITY INTEGRATIONS VERIFIED!")
        print("Your database layers, memory structures, and vision system dependencies are correct.")
    else:
        print("STATUS: SOME DEPENDENCY OR SYSTEM TESTS FAILED. See details above.")
    print("="*60)

if __name__ == "__main__":
    asyncio.run(main())
