import unittest
from cache import run


class CacheTest(unittest.TestCase):
    def run_stage(self, cache, **changes):
        args = dict(path='data.csv', snapshot=[1, 2], factor=2, code_version='v1', policy='declared_inputs')
        args.update(changes)
        return run(cache, **args)

    def test_path_only_returns_stale_result_after_data_changes(self):
        cache = {}
        self.run_stage(cache, policy='path_only')
        result = self.run_stage(cache, policy='path_only', snapshot=[1, 3])
        self.assertEqual(result, {'reused': True, 'output': [2, 4]})

    def test_same_declared_inputs_reuse_but_modified_inputs_invalidate(self):
        cache = {}
        self.assertFalse(self.run_stage(cache)['reused'])
        self.assertTrue(self.run_stage(cache)['reused'])
        self.assertEqual(self.run_stage(cache, snapshot=[1, 3])['output'], [2, 6])
        self.assertFalse(self.run_stage(cache, factor=3)['reused'])
        self.assertFalse(self.run_stage(cache, code_version='v2')['reused'])

    def test_failed_computation_does_not_publish_entry(self):
        cache = {}
        with self.assertRaises(RuntimeError):
            self.run_stage(cache, fail=True)
        self.assertEqual(cache, {})
        self.assertFalse(self.run_stage(cache)['reused'])

    def test_result_copy_cannot_modify_cached_snapshot(self):
        cache = {}
        self.run_stage(cache)['output'].append(999)
        self.assertEqual(self.run_stage(cache)['output'], [2, 4])

    def test_unknown_policy_is_rejected(self):
        with self.assertRaises(ValueError):
            self.run_stage({}, policy='typo')


if __name__ == '__main__':
    unittest.main()
