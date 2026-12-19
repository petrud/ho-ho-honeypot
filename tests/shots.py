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
p = tmp + '/g/index.html'; s = open(p).read(); h = open(ROOT + '/tests/shot_harness.js').read()
i = s.rindex('})();\n</script>'); open(p, 'w').write(s[:i] + h + '\n' + s[i:])
for sc in scenes:
    f = f"{out}/{sc}_{size.replace(',', 'x')}.png"
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--no-sandbox', f'--window-size={size}', '--virtual-time-budget=60000', f'--screenshot={f}', f'file://{p}#scene={sc}&depth={depth}'], capture_output=True, timeout=180)
    print(f, os.path.exists(f))
shutil.rmtree(tmp, ignore_errors=True)
