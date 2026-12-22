import json
import platform
from experiment import run

print(json.dumps({'python': platform.python_version(), 'implementation': platform.python_implementation(), 'result': run()}, indent=2))
