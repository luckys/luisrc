import unittest
from registry import Registry, register


class RegistryTests(unittest.TestCase):
    def test_invalid_config_does_not_publish(self):
        registry = Registry()
        with self.assertRaises(ValueError):
            register(registry, 'alpha', 0)
        self.assertEqual(registry.entries, {})

    def test_repeating_same_registration_reuses_entry(self):
        registry = Registry()
        first = register(registry, 'alpha', 3)
        second = register(registry, 'alpha', 3)
        self.assertIs(first, second)
        self.assertEqual(len(registry.entries), 1)

    def test_conflicting_registration_is_rejected_without_replacement(self):
        registry = Registry()
        first = register(registry, 'alpha', 3)
        with self.assertRaises(ValueError):
            register(registry, 'alpha', 4)
        self.assertIs(registry.entries['alpha'], first)

    def test_invalid_types_are_rejected(self):
        registry = Registry()
        for name, timeout in [('', 1), ('alpha', True), ('alpha', -1), ('alpha', '3')]:
            with self.subTest(name=name, timeout=timeout), self.assertRaises(ValueError):
                register(registry, name, timeout)
        self.assertEqual(registry.entries, {})


if __name__ == '__main__':
    unittest.main()
