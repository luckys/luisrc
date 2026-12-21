import tempfile
import unittest
from pathlib import Path
from demo import experiment
from worker import apply_effect, initialize, snapshot


class CrashAfterEffectTest(unittest.TestCase):
    def test_naive_retries_duplicate_effect(self):
        result = experiment('naive')
        self.assertEqual(result['after_crash'], {'total': 1, 'state': 'pending', 'inbox_count': 0})
        self.assertEqual(result['after_retry'], {'total': 2, 'state': 'acked', 'inbox_count': 0})

    def test_inbox_and_effect_commit_together(self):
        result = experiment('inbox')
        self.assertEqual(result['after_crash'], {'total': 1, 'state': 'pending', 'inbox_count': 1})
        self.assertEqual(result['after_retry'], {'total': 1, 'state': 'acked', 'inbox_count': 1})

    def test_exception_before_commit_rolls_back_both_writes(self):
        with tempfile.TemporaryDirectory() as folder:
            path = str(Path(folder) / 'queue.sqlite')
            initialize(path)
            with self.assertRaises(RuntimeError):
                apply_effect(path, 'inbox', fail_before_commit=True)
            self.assertEqual(snapshot(path), {'total': 0, 'state': 'pending', 'inbox_count': 0})

    def test_unknown_mode_is_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            path = str(Path(folder) / 'queue.sqlite')
            initialize(path)
            with self.assertRaises(ValueError):
                apply_effect(path, 'invalid')
            self.assertEqual(snapshot(path)['total'], 0)


if __name__ == '__main__':
    unittest.main()
