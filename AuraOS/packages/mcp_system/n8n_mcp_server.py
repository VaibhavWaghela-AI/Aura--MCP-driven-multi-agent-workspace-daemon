import sys
import asyncio
import urllib.request
import json
from mcp.server import Server
from mcp.server.stdio import stdio_server
from mcp.types import Tool, TextContent

app = Server("n8n-bridge")

@app.list_tools()
async def list_tools() -> list[Tool]:
    return [
        Tool(
            name="trigger_n8n_webhook",
            description="Trigger an n8n workflow by sending data to its webhook URL. Use this to post to social media (Instagram, Twitter), send WhatsApp messages, or interact with APIs managed by n8n.",
            inputSchema={
                "type": "object",
                "properties": {
                    "webhook_id": {"type": "string", "description": "The unique ID of the n8n webhook (e.g., '1234-abcd-5678')"},
                    "payload": {"type": "string", "description": "A JSON string containing the data variables to send to the workflow."}
                },
                "required": ["webhook_id", "payload"]
            }
        )
    ]

@app.call_tool()
async def call_tool(name: str, arguments: dict) -> list[TextContent]:
    if name == "trigger_n8n_webhook":
        webhook_id = arguments["webhook_id"]
        payload_str = arguments["payload"]
        
        # Ensure it's a valid JSON string payload
        if not isinstance(payload_str, str):
            payload_str = json.dumps(payload_str)

        url = f"http://localhost:5678/webhook/{webhook_id}"
        req = urllib.request.Request(
            url, 
            data=payload_str.encode('utf-8'), 
            headers={'Content-Type': 'application/json'}, 
            method='POST'
        )
        try:
            with urllib.request.urlopen(req) as response:
                result = response.read().decode('utf-8')
            return [TextContent(type="text", text=f"Successfully triggered n8n workflow: {result}")]
        except Exception as e:
            return [TextContent(type="text", text=f"Failed to trigger n8n workflow: {e}")]
    raise ValueError(f"Unknown tool: {name}")

async def main():
    # Use standard IO to communicate with AuraOS orchestrator
    async with stdio_server() as (read_stream, write_stream):
        await app.run(read_stream, write_stream, app.create_initialization_options())

if __name__ == "__main__":
    asyncio.run(main())
