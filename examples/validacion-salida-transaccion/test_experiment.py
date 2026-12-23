import unittest
from experiment import run


class TransactionBoundaryTest(unittest.TestCase):
    def test_bad_output_after_commit_leaves_stock_changed(self):
        result = run('validate_after_commit')
        self.assertEqual((result['outcome'], result['stock']), ('error_salida', 2))
        self.assertIn('commit', result['events'])
        self.assertNotIn('rollback', result['events'])

    def test_bad_output_inside_transaction_rolls_back(self):
        result = run('validate_before_commit')
        self.assertEqual((result['outcome'], result['stock']), ('error_salida', 3))
        self.assertIn('rollback', result['events'])
        self.assertNotIn('commit', result['events'])

    def test_lost_response_after_commit_does_not_undo_reservation(self):
        result = run('lost_response')
        self.assertEqual((result['outcome'], result['stock']), ('sin_respuesta', 2))
        self.assertIn('commit', result['events'])

    def test_success_and_unknown_case(self):
        self.assertEqual((run('success')['outcome'], run('success')['stock']), ('respuesta_correcta', 2))
        with self.assertRaises(ValueError):
            run('unknown')


if __name__ == '__main__':
    unittest.main()
