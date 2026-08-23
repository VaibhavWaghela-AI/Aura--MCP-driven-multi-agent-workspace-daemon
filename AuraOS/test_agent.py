import sys
sys.path.insert(0, 'packages')
import asyncio
from auraos.models import LLMFactory, TaskClass
from orchestrator.server_v2 import _make_self_healing_agent

async def main():
    try:
        agent = _make_self_healing_agent("sys_admin", TaskClass.CODING)
        res = await agent("hello", "context")
        print("SUCCESS:", res)
    except Exception as e:
        import traceback
        traceback.print_exc()

asyncio.run(main())
