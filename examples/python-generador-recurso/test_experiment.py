import unittest
from experiment import run


class ResourceTests(unittest.TestCase):
    def test_break_retained_and_alias(self):
        data = run()
        self.assertEqual(data['break_retained'], {'opened': 1, 'closed_before': False, 'closed_after': True})

    def test_unstarted_never_opens_file(self):
        self.assertEqual(run()['unstarted'], {'opened': 0})

    def test_exhaustion_and_parsing_failure_close(self):
        data = run()
        self.assertEqual(data['exhausted'], {'values': [10, 20], 'closed': True})
        self.assertEqual(data['invalid'], {'error': 'ValueError', 'closed': True})

    def test_context_manager_closes_after_break(self):
        self.assertEqual(run()['closing'], {'closed_inside': False, 'closed_after': True})


if __name__ == '__main__':
    unittest.main()
