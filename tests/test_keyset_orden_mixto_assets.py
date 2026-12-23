import json
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]


class KeysetAssetsTest(unittest.TestCase):
    def test_archived_results_match_lab(self):
        output = subprocess.check_output(
            [sys.executable, '-B', str(ROOT / 'examples/keyset-orden-mixto/run.py')],
            cwd=ROOT, text=True,
        )
        archived = (ROOT / 'public/assets/interactive/keyset-orden-mixto/results.json').read_text()
        self.assertEqual(json.loads(output), json.loads(archived))


if __name__ == '__main__':
    unittest.main()
