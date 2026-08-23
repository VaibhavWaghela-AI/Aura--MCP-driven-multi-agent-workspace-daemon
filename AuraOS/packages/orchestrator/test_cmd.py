import sys
import json
import os

sys.path.insert(0, r"c:\Users\VAIBHAV WAGHELA\Desktop\GP\AuraOS\packages\mcp_system")
os.chdir(r"c:\Users\VAIBHAV WAGHELA\Desktop\GP\AuraOS\packages\mcp_system")

from server import TOOL_REGISTRY

entry = TOOL_REGISTRY['execute_cli']
result = entry['fn'](command="echo 'Fallback execution for: list files on C:\\Users\\VAIBHAV WAGHELA\\Desktop'")
print(json.dumps(result))
