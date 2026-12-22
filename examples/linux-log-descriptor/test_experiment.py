import unittest
from experiment import run


class RotationTests(unittest.TestCase):
    def test_rename_unlink_and_reopen(self):
        self.assertEqual(run(), {
            'same_old_identity': True,
            'different_new_identity': True,
            'old_after_rotation': 'antes\ndespues\n',
            'new_before_reopen': '',
            'deleted_open': True,
            'deleted_links': 0,
            'deleted_content': 'antes\ndespues\n',
            'new_after_reopen': 'nuevo\n',
            'visible_content': 'nuevo\n',
        })


if __name__ == '__main__':
    unittest.main()
