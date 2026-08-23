import sys
import json
from win11toast import toast

def main():
    if len(sys.argv) < 3: return
    result = toast(
        sys.argv[1],
        sys.argv[2],
        input="ai_instruction",
        button="? Reply with AI",
        app_id="AuraOS"
    )
    print(json.dumps(result))

if __name__ == "__main__": main()
