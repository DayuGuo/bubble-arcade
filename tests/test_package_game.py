"""Regression tests for the public static distribution."""
import hashlib
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from zipfile import ZipFile

import package_game


class StaticArchiveTest(unittest.TestCase):
    def test_media_change_versions_loader_and_preserves_offline_data(self):
        with TemporaryDirectory() as tmp, patch.object(package_game, 'ROOT', Path(tmp)):
            root = Path(tmp)
            media = ['assets/art/tile.png', 'assets/art/map-previews.png', 'assets/art/cover.webp',
                     'assets/music/garden.mp3', 'assets/music/rush.mp3']
            linked = ['style.css', 'atlas.js', 'music.js', 'new-module.js']
            for name in [*media, *linked, 'LICENSE', 'assets/music/CREDITS.md']:
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(name)
            (root / 'index.html').write_text('<link rel="stylesheet" href="style.css">' +
                ''.join(f'<script src="{name}"></script>' for name in linked[1:]))

            def build_and_verify():
                package_game.build()
                standalone = (root / package_game.HTML).read_text()
                self.assertEqual(standalone.count('data:image/png;base64,'), 1)
                self.assertEqual(standalone.count('data:image/webp;base64,'), 1)
                self.assertNotIn('map-previews.png', standalone)
                self.assertEqual(standalone.count('data:audio/mpeg;base64,'), 2)
                self.assertNotIn('BubbleArtVersions', standalone)
                with ZipFile(root / package_game.ARCHIVE) as archive:
                    def version(name):
                        return hashlib.sha256(archive.read(name)).hexdigest()[:24]
                    markup = archive.read('index.html').decode()
                    for name in linked:
                        self.assertIn(f'"{name}?v={version(name)}"', markup)
                    manifest = archive.read('atlas.js').decode().splitlines()[0]
                    versions = json.loads(manifest.removeprefix('window.BubbleArtVersions=').removesuffix(';'))
                    self.assertEqual(versions, {name: version(name) for name in media})
                    return version('atlas.js')

            old = build_and_verify()
            (root / 'assets/music/garden.mp3').write_text('assets/music/winter.mp3')
            self.assertNotEqual(old, build_and_verify())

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
