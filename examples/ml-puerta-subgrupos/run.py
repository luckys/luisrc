import json
import platform
from fractions import Fraction
from gate import evaluate, fixture

print(json.dumps({'python': platform.python_version(),
                  'report': evaluate(fixture(), {'comun', 'raro'}, 10, Fraction(1, 20))},
                 ensure_ascii=False, indent=2))
