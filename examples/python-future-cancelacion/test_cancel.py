import unittest
from experiment import compare


class CancelTests(unittest.TestCase):
    def test_running_and_pending_are_distinct(self):
        self.assertEqual(compare(), {
            'running_cancel': False,
            'pending_cancel': True,
            'pending_cancelled': True,
            'pending_ran': False,
            'running_finished': True,
        })


if __name__ == '__main__':
    unittest.main()
