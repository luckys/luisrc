import json
from experiment import run

if __name__ == '__main__':
    print(json.dumps({str(size): run(size) for size in (1, 2, 3, 4)}, indent=2))
