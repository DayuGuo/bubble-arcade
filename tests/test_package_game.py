"""Regression tests for the public static distribution."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from zipfile import ZipFile

import package_game


class StaticArchiveTest(unittest.TestCase):
    def test_same_size_edits_change_static_file_modification_time(self):
        # Static hosts commonly validate using Last-Modified (or mtime + size).
        with TemporaryDirectory() as tmp, patch.object(package_game, 'ROOT', Path(tmp)):
            root = Path(tmp)
            for name in ['LICENSE', 'assets/art/tile.png', 'assets/music/garden.mp3',
                         'assets/music/rush.mp3', 'assets/music/CREDITS.md']:
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.touch()
            (root / 'index.html').write_text('<link rel="stylesheet" href="style.css"><script src="app.js"></script>')
            (root / 'style.css').touch()

            def archive_entry(contents, modified):
                script = root / 'app.js'
                script.write_bytes(contents)
                os.utime(script, (modified, modified))
                package_game.build()
                with ZipFile(root / package_game.ARCHIVE) as archive:
                    return archive.read('app.js'), archive.getinfo('app.js').date_time

            old, old_date = archive_entry(b'let n=1;', 1700000000)
            new, new_date = archive_entry(b'let n=2;', 1700000600)
            self.assertEqual(len(old), len(new))
            self.assertNotEqual(old, new)
            self.assertLess(old_date, new_date)
