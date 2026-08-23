import re

text = """```ui
{
  "title": "hi"
}
```"""

ui_blocks = re.findall(r"```(?:ui|json)?\s+(.*?)\s+```", text, re.DOTALL)
print(ui_blocks)
