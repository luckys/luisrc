import unittest
from fractions import Fraction
from gate import Row, evaluate, fixture


class GateTests(unittest.TestCase):
    def test_equal_overall_masks_a_drop(self):
        report = evaluate(fixture(), {'comun', 'raro'}, 10, Fraction(1, 20))
        self.assertEqual(report['global']['baseline'], 88)
        self.assertEqual(report['global']['candidate'], 88)
        self.assertTrue(report['global']['passes'])
        self.assertEqual(report['groups']['raro']['baseline'], 8)
        self.assertEqual(report['groups']['raro']['candidate'], 3)
        self.assertFalse(report['groups']['raro']['passes'])
        self.assertEqual(report['decision'], 'reject')

    def test_no_evidence_is_not_a_pass(self):
        report = evaluate(fixture(), {'comun', 'raro', 'ausente'}, 10, Fraction(1, 20))
        self.assertEqual(report['groups']['ausente']['status'], 'insufficient')
        self.assertEqual(report['decision'], 'insufficient')

    def test_too_few_examples_is_not_a_pass(self):
        report = evaluate(fixture(), {'comun', 'raro'}, 11, Fraction(1, 20))
        self.assertEqual(report['groups']['raro']['status'], 'insufficient')
        self.assertEqual(report['decision'], 'insufficient')

    def test_exact_threshold_passes(self):
        rows = [Row(str(i), 'g', True, i != 0) for i in range(20)]
        self.assertEqual(evaluate(rows, {'g'}, 1, Fraction(1, 20))['decision'], 'pass')

    def test_duplicate_ids_and_invalid_policy_fail(self):
        with self.assertRaises(ValueError):
            evaluate([Row('1', 'g', True, True)] * 2, {'g'}, 1, Fraction(0))
        with self.assertRaises(ValueError):
            evaluate(fixture(), {'g'}, 0, Fraction(0))
        with self.assertRaises(ValueError):
            evaluate(fixture(), {'g'}, 1, Fraction(-1, 10))


if __name__ == '__main__':
    unittest.main()
