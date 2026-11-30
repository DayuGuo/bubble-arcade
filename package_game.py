"""Build the offline HTML and the portable multiplayer bundle using Python's standard library."""

import base64
import json
import os
import re
import tempfile
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parent
GAME = '泡泡大作战'
LAUNCHER = '启动双人联机.command'
HTML = GAME + '.html'
ARCHIVE = GAME + '-多人联机.zip'
STYLESHEET = re.compile(r'<link rel="stylesheet" href="([\w.-]+\.css)">')
SCRIPT = re.compile(r'<script src="([\w.-]+\.js)"></script>')


def build():
    template = (ROOT / 'index.html').read_text(encoding='utf-8')
    styles = STYLESHEET.findall(template)
    scripts = SCRIPT.findall(template)
    if not styles or not scripts:
        raise ValueError('index.html must link stylesheets and scripts')

    assets = [path.relative_to(ROOT).as_posix() for path in sorted((ROOT / 'assets/art').glob('*.png'))]
    if not assets:
        raise ValueError('No PNG sprite atlases found')
    music = ['assets/music/garden.mp3', 'assets/music/rush.mp3']

    def inline_style(match):
        css = (ROOT / match[1]).read_text(encoding='utf-8')
        return '<style>\n' + css + '\n</style>'

    def inline_script(match):
        js = (ROOT / match[1]).read_text(encoding='utf-8')
        js = re.sub(r'</script', lambda _: r'<\/script', js, flags=re.IGNORECASE)
        if match[1] == 'atlas.js':
            embedded = {name: 'data:image/png;base64,' + base64.b64encode((ROOT / name).read_bytes()).decode('ascii')
                        for name in assets}
            js = 'window.BubbleEmbeddedArt=' + json.dumps(embedded, separators=(',', ':')) + ';\n' + js
        if match[1] == 'music.js':
            embedded = {Path(name).stem: 'data:audio/mpeg;base64,' + base64.b64encode((ROOT / name).read_bytes()).decode('ascii')
                        for name in music}
            js = 'window.BubbleEmbeddedMusic=' + json.dumps(embedded, separators=(',', ':')) + ';\n' + js
        return '<script>\n' + js + '\n</script>'

    standalone = SCRIPT.sub(inline_script, STYLESHEET.sub(inline_style, template))
    license_text = (ROOT / 'LICENSE').read_text(encoding='utf-8').rstrip()
    standalone = standalone.replace('<html lang="zh-CN">', f'<!--\n{license_text}\n-->\n<html lang="zh-CN">', 1)
    files = dict.fromkeys(['index.html', *styles, *scripts, *assets, *music, 'assets/music/CREDITS.md', 'server.cjs', 'room-stream.cjs',
                           'static.cjs', 'client-ip.cjs', 'lan-origins.cjs',
                           'README.md', 'LICENSE', LAUNCHER, 'Dockerfile', 'package_game.py',
                           *(path.relative_to(ROOT).as_posix() for path in sorted((ROOT / 'docs').glob('*')) if path.is_file()),
                           *(path.relative_to(ROOT).as_posix() for path in sorted((ROOT / 'tests').glob('*.cjs')))])
    # Stage both outputs on the same filesystem. A missing runtime asset
    # or a failed zip write never truncates a previously working build.
    with tempfile.TemporaryDirectory(prefix='.bubble-build-', dir=ROOT) as temporary:
        staging = Path(temporary)
        single = staging / HTML
        single.write_text(standalone, encoding='utf-8')
        with ZipFile(staging / ARCHIVE, 'w') as archive:
            for name in [*files, HTML]:
                path = single if name == HTML else ROOT / name
                info = ZipInfo.from_file(path, arcname=GAME + '/' + name)
                info.create_system = 3
                info.external_attr = (0o100755 if name == LAUNCHER else 0o100644) << 16
                archive.writestr(info, path.read_bytes(), compress_type=ZIP_DEFLATED)
        os.replace(single, ROOT / HTML)
        os.replace(staging / ARCHIVE, ROOT / ARCHIVE)
    print(f'Generated {HTML} and {ARCHIVE}')


if __name__ == '__main__':
    build()
