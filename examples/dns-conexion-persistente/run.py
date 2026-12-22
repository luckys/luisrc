import json
import platform
from experiment import run

print(json.dumps({'python': platform.python_version(), 'kernel': platform.release(), 'result': run()}, indent=2))
