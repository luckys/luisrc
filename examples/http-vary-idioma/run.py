import json
import platform
from experiment import run

print(json.dumps({'python': platform.python_version(), 'result': run()}, ensure_ascii=False, indent=2))
