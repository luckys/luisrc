import importlib.util
from pathlib import Path
import unittest
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('package_editorial_labs', ROOT / 'scripts/package-editorial-labs.py')
packager = importlib.util.module_from_spec(spec)
spec.loader.exec_module(packager)


class EditorialArchivesTests(unittest.TestCase):
    def test_archives_match_source_files(self):
        for lab in packager.LABS:
            with self.subTest(lab=lab), ZipFile(ROOT / 'public/assets/laboratorios' / f'{lab}.zip') as archive:
                files = packager.files_for(lab)
                expected = {p.relative_to(ROOT).as_posix(): p for p in files}
                self.assertEqual(set(archive.namelist()), set(expected))
                for name, path in expected.items():
                    self.assertEqual(archive.read(name), path.read_bytes(), name)


if __name__ == '__main__':
    unittest.main()
