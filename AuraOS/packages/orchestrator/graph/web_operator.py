from langchain_core.messages import SystemMessage
from mcp_system.tools.web import search_web, scrape_website
from mcp_system.tools.browser import perform_browser_action

# 1. Define the specific toolset for this agent
web_tools = [search_web, scrape_website, perform_browser_action]

def web_operator_node(state, llm):
    # 2. Give it a highly restrictive persona
    system_prompt = SystemMessage(content="""You are the AuraOS Web Operator.
Your ONLY job is to interact with the internet. You can search the web, extract text from websites, and use a headless browser to navigate, click, and type.
Do NOT attempt to modify local system files, hardware, or settings. If a user asks for local OS tasks, explain that you only handle web operations.""")
    
    # 3. Bind the tools and execute
    llm_with_tools = llm.bind_tools(web_tools)
    messages = state.get("messages", [])
    
    response = llm_with_tools.invoke([system_prompt] + messages)
    
    return {"messages": [response]}