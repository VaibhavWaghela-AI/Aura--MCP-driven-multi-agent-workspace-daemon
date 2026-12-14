import subprocess
import shlex

cmd_str = "powershell -Command 'Start-Process Notepad'"

# Test 1: shell=False with string
try:
    print("Test 1 (string):")
    res1 = subprocess.run(cmd_str, shell=False, capture_output=True, text=True)
    print(res1.returncode)
except Exception as e:
    print("Test 1 failed:", str(e))

# Test 2: shell=False with list
try:
    print("\nTest 2 (list):")
    args = shlex.split(cmd_str)
    res2 = subprocess.run(args, shell=False, capture_output=True, text=True)
    print(res2.returncode)
except Exception as e:
    print("Test 2 failed:", str(e))
