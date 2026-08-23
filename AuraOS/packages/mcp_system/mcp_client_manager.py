import asyncio
import json
import os
import logging
from typing import List
from contextlib import AsyncExitStack

from langchain_core.tools import StructuredTool
from pydantic import create_model, Field

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from mcp.client.sse import sse_client

logger = logging.getLogger("auraos.mcp_client")


def _json_schema_to_pydantic(schema: dict, tool_name: str):
    """
    Dynamically creates a Pydantic model from a JSON Schema to serve as args_schema.
    """
    fields = {}
    properties = schema.get("properties", {})
    required = schema.get("required", [])

    for k, v in properties.items():
        type_str = v.get("type", "string")
        ptype = str
        if type_str == "integer":
            ptype = int
        elif type_str == "number":
            ptype = float
        elif type_str == "boolean":
            ptype = bool
        elif type_str == "array":
            ptype = list
        elif type_str == "object":
            ptype = dict

        description = v.get("description", "")
        enum_values = v.get("enum")
        if enum_values:
            description += f" (Allowed values: {', '.join(map(str, enum_values))})"
            
        if k in required:
            fields[k] = (ptype, Field(..., description=description))
        else:
            fields[k] = (ptype, Field(None, description=description))

    # If the schema has no properties but Langchain requires a model, we provide an empty one.
    return create_model(f"{tool_name}_schema", **fields)


class ExternalMCPServerManager:
    def __init__(self, config_path: str):
        self.config_path = config_path
        self.sessions: List[ClientSession] = []
        self._stack = AsyncExitStack()

    async def connect_all(self) -> List[StructuredTool]:
        """Reads config, connects to all MCP servers, and returns LangChain tools."""
        if not os.path.exists(self.config_path):
            logger.warning("MCP config not found at %s", self.config_path)
            return []

        with open(self.config_path, "r", encoding="utf-8") as f:
            try:
                config = json.load(f)
            except json.JSONDecodeError as e:
                logger.error("Failed to parse MCP config: %s", e)
                return []

        servers = config.get("mcpServers", {})
        all_tools = []

        for name, srv_config in servers.items():
            mcp_type = srv_config.get("type", "stdio")

            try:
                if mcp_type == "sse":
                    url = srv_config.get("url")
                    if not url:
                        logger.error("MCP server '%s' is type 'sse' but missing 'url'.", name)
                        continue
                    
                    env = srv_config.get("env", {})
                    headers = {k: str(v) for k, v in env.items()} if env else None
                    
                    # Enter sse_client context
                    read, write = await self._stack.enter_async_context(sse_client(url=url, headers=headers))
                else:
                    cmd = srv_config.get("command")
                    args = srv_config.get("args", [])
                    env = srv_config.get("env", {})
                    
                    if not cmd:
                        continue

                    merged_env = {**os.environ}
                    for k, v in env.items():
                        merged_env[k] = str(v)

                    server_params = StdioServerParameters(
                        command=cmd,
                        args=args,
                        env=merged_env
                    )
                    # Enter stdio_client context
                    read, write = await self._stack.enter_async_context(stdio_client(server_params))

                # Enter ClientSession context
                session = await self._stack.enter_async_context(ClientSession(read, write))
                await session.initialize()

                self.sessions.append(session)

                # Fetch tools
                tools_response = await session.list_tools()
                for mcp_tool in tools_response.tools:
                    lc_tool = self._wrap_mcp_tool(session, mcp_tool, name)
                    all_tools.append(lc_tool)

                logger.info("Connected to MCP server: %s (Loaded %d tools)", name, len(tools_response.tools))
            except Exception as e:
                logger.error("Failed to connect to MCP server '%s': %s", name, e)

        return all_tools

    def _wrap_mcp_tool(self, session: ClientSession, mcp_tool, server_name: str) -> StructuredTool:
        """Wraps a raw MCP Tool into a Langchain StructuredTool."""
        tool_name = mcp_tool.name

        # Prevent invalid tool names for langchain (must match ^[a-zA-Z0-9_-]+$)
        tool_name = tool_name.replace(" ", "_")

        args_schema = _json_schema_to_pydantic(mcp_tool.inputSchema, tool_name)

        async def _run_tool(**kwargs):
            try:
                # Strip None values so they aren't sent as JSON 'null'
                clean_kwargs = {k: v for k, v in kwargs.items() if v is not None}
                res = await session.call_tool(mcp_tool.name, arguments=clean_kwargs)
                texts = [c.text for c in res.content if c.type == "text"]
                return "\n".join(texts)
            except Exception as e:
                return f"Error calling external tool {tool_name}: {e}"

        return StructuredTool(
            name=tool_name,
            description=mcp_tool.description or f"External MCP Tool from {server_name}",
            func=None,
            coroutine=_run_tool,
            args_schema=args_schema
        )

    async def close(self):
        """Closes all background servers and sessions."""
        logger.info("Shutting down ExternalMCPServerManager...")
        await self._stack.aclose()
