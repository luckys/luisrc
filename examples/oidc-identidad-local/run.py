import json
from experiment import scenario

if __name__ == '__main__':
    print(json.dumps(scenario(), ensure_ascii=False, indent=2))
