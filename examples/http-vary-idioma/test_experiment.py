import unittest
from experiment import run


class CacheTests(unittest.TestCase):
    def test_variant_key_and_conditional_validation(self):
        data = run()
        self.assertEqual(data['bad'], [{'body': 'Hola', 'source': 'origin', 'status': 200},
                                       {'body': 'Hola', 'source': 'cache', 'status': None}])
        self.assertEqual(data['good'], [{'body': 'Hola', 'source': 'origin', 'status': 200},
                                        {'body': 'Hello', 'source': 'origin', 'status': 200},
                                        {'body': 'Hola', 'source': 'revalidated', 'status': 304},
                                        {'body': 'Hello', 'source': 'revalidated', 'status': 304}])
        self.assertEqual(data['origin_requests'], [['es', None], ['es', None], ['en', None], ['es', '"es-1"'], ['en', '"en-1"']])


if __name__ == '__main__':
    unittest.main()
