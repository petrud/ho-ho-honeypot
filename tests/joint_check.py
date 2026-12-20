"""Checks that every puppet part overlaps its parent at the joint (no gaps) in six poses. usage: python3 tests/joint_check.py"""
import re, shutil, subprocess, sys, tempfile, json, html, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
tmp = tempfile.mkdtemp(prefix='chimney-joint-'); shutil.copytree(ROOT + '/src/site/game', tmp + '/g')
shutil.copytree(ROOT + '/src/site/fonts', tmp + '/fonts')
shutil.copy(ROOT + '/src/site/name.js', tmp + '/name.js')
shutil.copy(ROOT + '/src/site/stats.js', tmp + '/stats.js')
p = tmp + '/g/index.html'; s = open(p).read(); h = open(ROOT + '/tests/joint_harness.js').read()
i = s.rindex('})();\n</script>'); open(p, 'w').write(s[:i] + h + '\n' + s[i:])
out = subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--no-sandbox', '--allow-file-access-from-files', '--window-size=1100,900', '--virtual-time-budget=60000', '--dump-dom', 'file://' + p], capture_output=True, text=True, timeout=200).stdout
m = re.search(r'<pre id="rep">@@(.*?)@@</pre>', out, re.S); R = json.loads(html.unescape(m.group(1)))
bad = 0
for r in R['rows']:
    ok = r['both'] >= 25 * (r['rad'] / 28) ** 2   # the two drawings share a solid patch of at least about 5 x 5 px near the joint (a gap would give none)
    bad += not ok
    print(('PASS' if ok else 'FAIL'), r['pose'].ljust(7), r['joint'].ljust(24), f"overlap {r['both']} px of a {r['disk']} px disk", '')
for e in R['errors']: print('ERROR', e); bad += 1
print(f"{len(R['rows'])} joints checked, {bad} problems"); shutil.rmtree(tmp, ignore_errors=True); sys.exit(1 if bad else 0)
