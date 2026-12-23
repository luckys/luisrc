import json
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]


class IdentityAssetsTest(unittest.TestCase):
    def test_archived_trace_matches_lab(self):
        output = subprocess.check_output([sys.executable, '-B', str(ROOT / 'examples/oidc-identidad-local/run.py')],
                                         cwd=ROOT, text=True)
        stored = (ROOT / 'public/assets/interactive/oidc-identidad-local/results.json').read_text()
        self.assertEqual(json.loads(output), json.loads(stored))
