"""A dodging bot plays 8 full runs (1,225 m, real difficulty) with 99 lives to count hits: a playability check, not a score.
usage: python3 tests/bot_play.py [--rev <commit>]"""
import re, shutil, subprocess, sys, tempfile, json, html, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
tmp = tempfile.mkdtemp(prefix='chimney-bot-')
rev = sys.argv[sys.argv.index('--rev') + 1] if '--rev' in sys.argv else None      # play an older commit of the game to compare difficulty
if rev: os.makedirs(tmp + '/g'); subprocess.run(f'git -C {ROOT} archive {rev} src/site/game | tar -x -C {tmp}/g --strip-components=3', shell=True, check=True)
else:
    shutil.copytree(ROOT + '/src/site/game', tmp + '/g')
    shutil.copytree(ROOT + '/src/site/fonts', tmp + '/fonts')
    shutil.copy(ROOT + '/src/site/name.js', tmp + '/name.js')
    shutil.copy(ROOT + '/src/site/stats.js', tmp + '/stats.js')
p = tmp + '/g/index.html'; s = open(p).read(); h = open(ROOT + '/tests/bot_harness.js').read()
i = s.rindex('})();\n</script>'); open(p, 'w').write(s[:i] + h + '\n' + s[i:])
out = subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--no-sandbox', '--window-size=1100,900', '--virtual-time-budget=600000', '--dump-dom', 'file://' + p], capture_output=True, text=True, timeout=590).stdout
m = re.search(r'<pre id="rep">@@(.*?)@@</pre>', out, re.S); R = json.loads(html.unescape(m.group(1)))
for r in R['runs']: print(r)
print('errors:', R['errors']); hits = [r['hits'] for r in R['runs']]
print(f"hits per full run: min {min(hits)}, mean {sum(hits)/len(hits):.1f}, max {max(hits)}"); shutil.rmtree(tmp, ignore_errors=True)
