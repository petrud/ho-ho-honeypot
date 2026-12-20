"""Test-only jump to the hearth or the game-over card. Not shipped with the site.
usage: python3 tests/jump_hearth.py <outdir> [hearth|over] [--size WxH]
"""
import json, os, shutil, subprocess, sys, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
args = sys.argv[1:]
out = args.pop(0)
size = '1100,900'
scenes = []
while args:
    a = args.pop(0)
    if a == '--size':
        size = args.pop(0).replace('x', ',')
    else:
        scenes.append(a)
scenes = scenes or ['hearth', 'over']
os.makedirs(out, exist_ok=True)
tmp = tempfile.mkdtemp(prefix='chimney-jump-')
shutil.copytree(ROOT + '/src/site/game', tmp + '/g')
shutil.copytree(ROOT + '/src/site/fonts', tmp + '/fonts')
shutil.copy(ROOT + '/src/site/name.js', tmp + '/name.js')
shutil.copy(ROOT + '/src/site/stats.js', tmp + '/stats.js')
p = tmp + '/g/index.html'
s = open(p).read()
h = open(ROOT + '/tests/jump_hearth.js').read()
i = s.rindex('})();\n</script>')
open(p, 'w').write(s[:i] + h + '\n' + s[i:])
for sc in scenes:
    f = f'{out}/{sc}_{size.replace(",", "x")}.png'
    url = f'file://{p}#scene={sc}'
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--no-sandbox', '--allow-file-access-from-files',
                    f'--window-size={size}', '--virtual-time-budget=60000', f'--screenshot={f}', url],
                   capture_output=True, timeout=180)
    dump = subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--no-sandbox', '--allow-file-access-from-files',
                           f'--window-size={size}', '--virtual-time-budget=60000', '--dump-dom', url],
                          capture_output=True, text=True, timeout=180).stdout
    print(f, os.path.exists(f))
    marker = 'data-card="'
    if marker in dump:
        raw = dump.split(marker, 1)[1].split('"', 1)[0]
        raw = raw.replace('&quot;', '"').replace('&amp;', '&')
        print('CARD', sc, raw)
    elif 'ERR ' in dump:
        print('ERR', dump[dump.find('ERR '):dump.find('ERR ') + 80])
    else:
        print('NO CARD TEXT', sc)
shutil.rmtree(tmp, ignore_errors=True)
