import importlib.util
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('editorial_inventory', ROOT / 'scripts/inventory-editorial.py')
inventory = importlib.util.module_from_spec(spec)
spec.loader.exec_module(inventory)


class EditorialInventoryTests(unittest.TestCase):
    def test_inventory_matches_current_sources(self):
        entries = inventory.collect()
        self.assertEqual(len(entries), 175)
        self.assertEqual(inventory.OUTPUT.read_text(encoding='utf-8'), inventory.render(entries))

    def test_manual_aliases_are_used_when_direct_id_is_absent(self):
        entries = {number: paths for number, _, paths in inventory.collect()}
        for number, filename in inventory.ALIASES.items():
            with self.subTest(number=number):
                self.assertIn(inventory.POSTS / filename, entries[number])


if __name__ == '__main__':
    unittest.main()
