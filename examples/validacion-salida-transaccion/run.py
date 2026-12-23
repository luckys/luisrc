import json
from experiment import run

if __name__ == '__main__':
    cases = ['validate_after_commit', 'validate_before_commit', 'lost_response', 'success']
    print(json.dumps({case: run(case) for case in cases}, ensure_ascii=False, indent=2))
