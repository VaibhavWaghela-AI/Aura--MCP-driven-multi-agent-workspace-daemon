import sys
import os
sys.path.insert(0, 'packages')
import asyncio
from orchestrator.server_v2 import run_orchestration, app, TaskRequest

async def main():
    req = TaskRequest(prompt='create a file hello.txt')
    await run_orchestration(app, req)

asyncio.run(main())
