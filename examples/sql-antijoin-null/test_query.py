import unittest
from query import evaluate


class AntijoinTest(unittest.TestCase):
    def by_name(self, keys):
        return {row['name']: row for row in evaluate(keys)}

    def test_match_false_even_if_right_contains_null(self):
        rows = self.by_name([1, None])
        self.assertEqual(rows['Ana']['not_in'], 0)
        self.assertEqual(rows['Ana']['not_exists'], 0)

    def test_missing_value_and_null_subquery_become_unknown(self):
        rows = self.by_name([1, None])
        self.assertIsNone(rows['Beto']['not_in'])
        self.assertEqual(rows['Beto']['not_exists'], 1)
        self.assertEqual(rows['Beto']['filtered_not_in'], 1)

    def test_nullable_left_is_distinct_from_absent_match(self):
        row = self.by_name([1])['Sin clave']
        self.assertIsNone(row['not_in'])
        self.assertEqual(row['not_exists'], 1)
        self.assertEqual(row['known_key_not_exists'], 0)

    def test_empty_subquery_returns_true_even_for_null_left(self):
        rows = self.by_name([])
        for row in rows.values():
            self.assertEqual(row['not_in'], 1)
            self.assertEqual(row['not_exists'], 1)
        self.assertEqual(rows['Sin clave']['known_key_not_exists'], 0)

    def test_duplicate_and_null_do_not_change_exists(self):
        rows = self.by_name([1, 1, None])
        self.assertEqual(rows['Ana']['not_exists'], 0)
        self.assertEqual(rows['Beto']['not_exists'], 1)


if __name__ == '__main__':
    unittest.main()
