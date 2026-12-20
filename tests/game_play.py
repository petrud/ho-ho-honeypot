"""Headless-Chrome play-through of the game (start, hit, boost, lose, restart, win, play again).
Makes a temporary copy of src/site/game with the harness injected INSIDE the game's closure and a shortened depth.
usage: python3 tests/game_play.py [--phone]            -> prints PASS/FAIL lines, exit 1 on any failure or console error"""
import re, shutil, subprocess, sys, tempfile, json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
tmp = tempfile.mkdtemp(prefix='chimney-play-')
shutil.copytree(ROOT + '/src/site/game', tmp + '/g')
shutil.copytree(ROOT + '/src/site/fonts', tmp + '/fonts')
shutil.copy(ROOT + '/src/site/name.js', tmp + '/name.js')
shutil.copy(ROOT + '/src/site/stats.js', tmp + '/stats.js')
p = tmp + '/g/index.html'; s = open(p).read()
s = s.replace('TARGET_M=1225', 'TARGET_M=400', 1)
h = open(ROOT + '/tests/game_harness.js').read()
i = s.rindex('})();\n</script>'); s = s[:i] + h + '\n' + s[i:]
open(p, 'w').write(s)
phone = '--phone' in sys.argv          # 390 x 844 viewport (headless windows are at least 500 px wide, so the game runs in an iframe of exactly that size)
if phone:
    open(tmp + '/wrap.html', 'w').write('<body><script>addEventListener("message",e=>{var p=document.createElement("pre");p.id="rep";p.textContent=e.data;document.body.appendChild(p);});</script><iframe src="file://' + p + '" width="390" height="844" style="border:0"></iframe>')
    target = 'file://' + tmp + '/wrap.html'; size = '560,1000'
else: target = 'file://' + p; size = '1100,900'
out = subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--no-sandbox', '--allow-file-access-from-files', '--window-size=' + size, '--virtual-time-budget=240000', '--dump-dom', target], capture_output=True, text=True, timeout=900).stdout
m = re.search(r'<pre id="rep">@@(.*?)@@</pre>', out, re.S)
if not m: print('no report', out[-500:]); sys.exit(1)
import html
R = json.loads(html.unescape(m.group(1)))
for l in R['steps']: print(l)
for e in R['errors']: print('ERROR', e)
bad = [l for l in R['steps'] if l.startswith('FAIL')] + R['errors']
print('done:', len(R['steps']), 'checks,', len(bad), 'problems'); shutil.rmtree(tmp, ignore_errors=True)
sys.exit(1 if bad else 0)
