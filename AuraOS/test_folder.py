import subprocess

cmd_str = "powershell -Command 'New-Item -ItemType Directory -Path \"C:\\Users\\VAIBHAV WAGHELA\\Desktop\\AuraConfig\"'"

try:
    print("Test folder creation:")
    res = subprocess.run(cmd_str, shell=False, capture_output=True, text=True)
    print("Return code:", res.returncode)
    print("Stdout:", res.stdout)
    print("Stderr:", res.stderr)
except Exception as e:
    print("Failed:", str(e))
