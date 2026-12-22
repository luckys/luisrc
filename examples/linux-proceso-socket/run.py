import json
import platform
from experiment import run

print(json.dumps({'kernel': platform.release(), 'python': platform.python_version(), 'result': run()}, indent=2))
