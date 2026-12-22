import asyncio
import json
import platform
from experiment import compare

print(json.dumps({'python': platform.python_version(), 'result': asyncio.run(compare())}, indent=2))
