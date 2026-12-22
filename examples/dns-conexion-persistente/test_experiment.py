import unittest
from experiment import run


class ConnectionTests(unittest.TestCase):
    def test_change_affects_new_connection_not_the_old_one(self):
        result = run()
        self.assertEqual(result['responses'], ['A', 'A', 'B'])
        self.assertTrue(result['same_socket_first_two'])
        self.assertEqual(result['resolutions'], ['127.0.0.1', '127.0.0.2'])
        self.assertEqual(result['hosts'], ['service.example.test'] * 3)


if __name__ == '__main__':
    unittest.main()
