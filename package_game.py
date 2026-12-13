"""Build the offline HTML and the static website archive using Python's standard library."""

import base64
import hashlib
import json
import os
import re
import tempfile
import time
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parent
GAME = '泡泡大作战'
HTML = GAME + '.html'
ARCHIVE = 'bubble-arcade-web.zip'
STYLESHEET = re.compile(r'<link rel="stylesheet" href="([\w.-]+\.css)">')
SCRIPT = re.compile(r'<script src="([\w.-]+\.js)"></script>')


def digest(body):
    return hashlib.sha256(body).hexdigest()[:24]


def build():
    template = (ROOT / 'index.html').read_text(encoding='utf-8')
    styles = STYLESHEET.findall(template)
    scripts = SCRIPT.findall(template)
    if not styles or not scripts:
        raise ValueError('index.html must link stylesheets and scripts')

    assets = [path.relative_to(ROOT).as_posix() for path in sorted((ROOT / 'assets/art').iterdir())
              if path.suffix in ('.png', '.webp')]
    if not assets:
        raise ValueError('No artwork found')
    music = ['assets/music/garden.mp3', 'assets/music/rush.mp3']
    # Both distributions and their cache keys use the same byte snapshot.
    files = {name: (ROOT / name).read_bytes() for name in
             [*styles, *scripts, *assets, *music, 'assets/music/CREDITS.md', 'LICENSE']}

    def inline_style(match):
        css = files[match[1]].decode('utf-8')
        return '<style>\n' + css + '\n</style>'

    def inline_script(match):
        js = files[match[1]].decode('utf-8')
        js = re.sub(r'</script', lambda _: r'<\/script', js, flags=re.IGNORECASE)
        if match[1] == 'atlas.js':
            # The offline chooser can draw directly from the embedded full maps.
            embedded = {name: 'data:image/' + name.split('.')[-1] + ';base64,' + base64.b64encode(files[name]).decode('ascii')
                        for name in assets if name != 'assets/art/map-previews.png'}
            js = 'window.BubbleEmbeddedArt=' + json.dumps(embedded, separators=(',', ':')) + ';\n' + js
        if match[1] == 'music.js':
            embedded = {Path(name).stem: 'data:audio/mpeg;base64,' + base64.b64encode(files[name]).decode('ascii')
                        for name in music}
            js = 'window.BubbleEmbeddedMusic=' + json.dumps(embedded, separators=(',', ':')) + ';\n' + js
        return '<script>\n' + js + '\n</script>'

    standalone = SCRIPT.sub(inline_script, STYLESHEET.sub(inline_style, template))
    license_text = files['LICENSE'].decode('utf-8').rstrip()
    standalone = standalone.replace('<html lang="zh-CN">', f'<!--\n{license_text}\n-->\n<html lang="zh-CN">', 1)

    # Keep the static site in sync with static.cjs. Changing a texture or
    # soundtrack must also change the URL of the script carrying its version.
    if 'atlas.js' in files:
        versions = {name: digest(files[name]) for name in [*assets, *music]}
        manifest = 'window.BubbleArtVersions=' + json.dumps(versions, separators=(',', ':')) + ';\n'
        files['atlas.js'] = manifest.encode('utf-8') + files['atlas.js']

    def versioned(match):
        name = match[1]
        return match[0].replace(name, name + '?v=' + digest(files[name]))

    files['index.html'] = SCRIPT.sub(versioned, STYLESHEET.sub(versioned, template)).encode('utf-8')
    # Stage both outputs on the same filesystem. A missing runtime asset
    # or a failed zip write never truncates a previously working build.
    with tempfile.TemporaryDirectory(prefix='.bubble-build-', dir=ROOT) as temporary:
        staging = Path(temporary)
        single = staging / HTML
        single.write_text(standalone, encoding='utf-8')
        built_at = time.localtime()[:6]
        with ZipFile(staging / ARCHIVE, 'w') as archive:
            for name, body in files.items():
                # Static hosts use extracted file dates to revalidate cached assets.
                info = ZipInfo.from_file(ROOT / name, arcname=name, strict_timestamps=False)
                # These generated files can change when only a dependency changes.
                if name in ('index.html', 'atlas.js'):
                    info.date_time = built_at
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                archive.writestr(info, body, compress_type=ZIP_DEFLATED)
        os.replace(single, ROOT / HTML)
        os.replace(staging / ARCHIVE, ROOT / ARCHIVE)
    print(f'Generated {HTML} and {ARCHIVE}')


if __name__ == '__main__':
    build()
