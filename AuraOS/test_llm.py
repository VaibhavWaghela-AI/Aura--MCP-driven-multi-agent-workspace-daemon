import os, sys, json
from dotenv import load_dotenv
load_dotenv(r'C:\Users\VAIBHAV WAGHELA\Desktop\GP\AuraOS\.env')
from langchain_groq import ChatGroq
from langchain_core.messages import SystemMessage, HumanMessage

prompt = """You are a JSON-only routing agent for AuraOS.
You route tasks to one of these agents:
    - sys_admin
    - web_operator
    - END
Respond with ONLY this JSON structure:
{"next_agent":"sys_admin","instruction":"<what the agent must do>","plan":["step1","step2"]}"""

llm = ChatGroq(model='openai/gpt-oss-120b', api_key=os.getenv('GROQ_API_KEY'))
print("Invoking LLM...")
try:
    res = llm.invoke([SystemMessage(content=prompt), HumanMessage(content='Search the web for Python 3.13 release notes')])
    print("RAW RESPONSE:")
    print(res.content)
except Exception as e:
    import traceback
    traceback.print_exc()
