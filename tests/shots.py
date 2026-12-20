"""Screenshots of the game scenes in headless Chrome. usage: python3 tests/shots.py <outdir> [scene ...] [--size WxH] [--depth m]
Scenes: title, mid, over, win. Uses a temporary copy of the game with tests/shot_harness.js injected inside its closure."""
import shutil, subprocess, sys, tempfile, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
args = sys.argv[1:]; out = args.pop(0); size = '1100,900'; depth = '60'; scenes = []
while args:
    a = args.pop(0)
    if a == '--size': size = args.pop(0).replace('x', ',')
    elif a == '--depth': depth = args.pop(0)
    else: scenes.append(a)
scenes = scenes or ['title', 'mid', 'over', 'win']
os.makedirs(out, exist_ok=True)
tmp = tempfile.mkdtemp(prefix='chimney-shot-'); shutil.copytree(ROOT + '/src/site/game', tmp + '/g')
shutil.copytree(ROOT + '/src/site/fonts', tmp + '/fonts')
shutil.copy(ROOT + '/src/site/name.js', tmp + '/name.js')
shutil.copy(ROOT + '/src/site/stats.js', tmp + '/stats.js')
p = tmp + '/g/index.html'; s = open(p).read(); h = open(ROOT + '/tests/shot_harness.js').read()
i = s.rindex('})();\n</script>'); open(p, 'w').write(s[:i] + h + '\n' + s[i:])
vw, vh = (int(v) for v in size.split(','))
# Chrome's headless window cannot be narrower than about 500 px, so phone sizes are shown in an iframe of exactly that size and cropped
for sc in scenes:
    name, _, sub = sc.partition(':')
    f = f"{out}/{name}{'_' + sub if sub else ''}_{size.replace(',', 'x')}.png"; url = f'file://{p}#scene={name}&depth={depth}' + (f'&pose={sub}' if sub else '')
    if vw < 560:
        wrap = tmp + '/wrap.html'; open(wrap, 'w').write(f'<body style="margin:0;background:#777"><iframe src="{url}" width="{vw}" height="{vh}" style="border:0;display:block"></iframe>')
        subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--no-sandbox', f'--window-size=560,{vh + 120}', '--virtual-time-budget=60000', f'--screenshot={f}', 'file://' + wrap], capture_output=True, timeout=180)
        from PIL import Image; Image.open(f).crop((0, 0, vw, vh)).save(f)
    else:
        subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--no-sandbox', f'--window-size={size}', '--virtual-time-budget=60000', f'--screenshot={f}', url], capture_output=True, timeout=180)
    print(f, os.path.exists(f))
shutil.rmtree(tmp, ignore_errors=True)
