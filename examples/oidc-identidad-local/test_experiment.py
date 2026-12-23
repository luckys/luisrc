import unittest
from experiment import Store, scenario


class IdentityMappingTest(unittest.TestCase):
    def setUp(self):
        self.store = Store()
        self.addCleanup(self.store.close)

    def test_same_issuer_and_subject_remain_same_after_email_change(self):
        first = self.store.resolve('https://id-a.example', 'user-7', 'old@example.test')
        second = self.store.resolve('https://id-a.example', 'user-7', 'new@example.test')
        self.assertEqual(first, second)
        self.assertEqual(self.store.counts(), (1, 1))

    def test_same_subject_from_distinct_issuers_is_not_the_same_account(self):
        first = self.store.resolve('https://id-a.example', 'user-7', 'a@example.test')
        second = self.store.resolve('https://id-b.example', 'user-7', 'a@example.test')
        self.assertNotEqual(first, second)
        self.assertEqual(self.store.counts(), (2, 2))

    def test_same_email_from_distinct_subjects_does_not_link_accounts(self):
        first = self.store.resolve('https://id-a.example', 'user-7', 'same@example.test')
        second = self.store.resolve('https://id-a.example', 'user-8', 'same@example.test')
        self.assertNotEqual(first, second)

    def test_subjects_are_compared_exactly(self):
        first = self.store.resolve('https://id-a.example', 'User', None)
        second = self.store.resolve('https://id-a.example', 'user', None)
        self.assertNotEqual(first, second)

    def test_trace_distinguishes_claims_from_account_ids(self):
        steps = scenario()
        self.assertEqual([step['account'] for step in steps], [1, 1, 2, 3])


if __name__ == '__main__':
    unittest.main()
