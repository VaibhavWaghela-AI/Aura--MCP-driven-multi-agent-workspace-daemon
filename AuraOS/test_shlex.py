import subprocess
import shlex

cmd_str = "powershell -Command 'echo hello'"
args = shlex.split(cmd_str, posix=True)

print("Args:", args)
res = subprocess.run(args, shell=False, capture_output=True, text=True)
print("Return code:", res.returncode)
print("Stdout:", res.stdout)
