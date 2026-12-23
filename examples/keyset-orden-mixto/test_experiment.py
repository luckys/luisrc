import unittest
from experiment import run, compare_all_cursors


class MixedOrderTest(unittest.TestCase):
    def test_correct_pages_match_full_order_for_each_page_size(self):
        for size in range(1, 9):
            with self.subTest(size=size):
                result = run(size)
                self.assertEqual(result['correct_ids'], result['all_ids'])
                self.assertEqual(len(result['correct_ids']), len(set(result['correct_ids'])))

    def test_one_tuple_operator_does_not_match_mixed_order(self):
        result = run(2)
        self.assertEqual(result['all_ids'], [1, 2, 3, 4, 5, 6, 7])
        self.assertEqual(result['pages'][0], [1, 2])
        self.assertEqual(result['pages'][1], [3, 4])
        self.assertNotEqual(result['wrong_ids'], result['all_ids'])
        self.assertNotIn(3, result['wrong_ids'])

    def test_each_cursor_produces_the_expected_suffix(self):
        self.assertTrue(compare_all_cursors())

    def test_page_size_must_be_positive(self):
        with self.assertRaises(ValueError):
            run(0)


if __name__ == '__main__':
    unittest.main()
