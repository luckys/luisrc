import unittest
from experiment import run


class SocketTests(unittest.TestCase):
    def test_child_descriptor_corresponds_to_listener(self):
        self.assertEqual(run(), {'has_listening_port': True, 'has_socket_descriptor': True, 'same_socket_inode': True})


if __name__ == '__main__':
    unittest.main()
