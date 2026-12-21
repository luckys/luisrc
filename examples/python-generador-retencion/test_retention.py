import gc
import inspect
import unittest
from retention import demo, pending_batch


class GeneratorRetentionTest(unittest.TestCase):
    def test_suspended_generator_keeps_object_needed_by_continuation(self):
        generator = pending_batch()
        observer = next(generator)
        gc.collect()
        self.assertEqual(inspect.getgeneratorstate(generator), 'GEN_SUSPENDED')
        self.assertIsNotNone(observer())
        self.assertEqual(next(generator), 1024 * 1024)
        generator.close()

    def test_releasing_generator_allows_collection_when_no_other_owner_remains(self):
        result = demo(False)
        self.assertTrue(result['suspended']['alive'])
        self.assertEqual(result['after_close']['state'], 'GEN_CLOSED')
        self.assertFalse(result['after_generator_release']['alive'])

    def test_another_owner_keeps_object_alive_after_close(self):
        result = demo(True)
        self.assertTrue(result['after_close']['alive'])
        self.assertTrue(result['after_generator_release']['alive'])
        self.assertFalse(result['after_owner_release']['alive'])

    def test_exhaustion_also_finishes_generator(self):
        generator = pending_batch(8)
        observer = next(generator)
        self.assertEqual(next(generator), 8)
        with self.assertRaises(StopIteration):
            next(generator)
        gc.collect()
        self.assertEqual(inspect.getgeneratorstate(generator), 'GEN_CLOSED')
        self.assertIsNone(observer())


if __name__ == '__main__':
    unittest.main()
