import json
from experiment import measure

print(json.dumps(measure(), indent=2))
