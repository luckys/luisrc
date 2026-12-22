import unittest
from experiment import mapping_at, measure


class MappingTests(unittest.TestCase):
    def test_selects_region_and_reads_kib(self):
        data = '''1000-2000 rw-p 00000000 00:00 0\nSize: 4 kB\nRss: 0 kB\nPss: 0 kB\nPrivate_Dirty: 0 kB\nAnonHugePages: 0 kB\n2000-4000 rw-p 00000000 00:00 0\nSize: 8 kB\nRss: 4 kB\nPss: 4 kB\nPrivate_Dirty: 4 kB\nAnonHugePages: 0 kB\n'''
        self.assertEqual(mapping_at(data, 0x2100)['Rss'], 4)
        with self.assertRaises(ValueError):
            mapping_at(data, 0x4000)

    def test_observes_our_mapping(self):
        result = measure()
        self.assertGreaterEqual(result['before']['Size'] * 1024, result['requested_bytes'])
        self.assertEqual(result['before']['Size'], result['after']['Size'])
        self.assertGreater(result['after']['Rss'], result['before']['Rss'])


if __name__ == '__main__':
    unittest.main()
