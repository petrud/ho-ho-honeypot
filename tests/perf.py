"""Real-time profile of the game: python3 tests/perf.py [--dpr 2] [--rev <git commit>]  (default: working tree)
Average / worst frame time at 0 m, 600 m and 1,000 m, and heap use plus live object counts over 3 simulated minutes.
Headless Chrome draws in software, so absolute numbers are higher than on a laptop with a GPU: compare before and after."""
import os, re, sys, json, html, shutil, subprocess, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
a = sys.argv[1:]; dpr = a[a.index('--dpr') + 1] if '--dpr' in a else '1'; rev = a[a.index('--rev') + 1] if '--rev' in a else None
tmp = tempfile.mkdtemp(prefix='chimney-perf-'); g = tmp + '/g'
if rev:
    subprocess.run(f'git -C {ROOT} archive {rev} src/site/game | tar -x -C {tmp}', shell=True, check=True); shutil.move(tmp + '/src/site/game', g)
else:
    shutil.copytree(ROOT + '/src/site/game', g)
    shutil.copytree(ROOT + '/src/site/fonts', tmp + '/fonts')
    shutil.copy(ROOT + '/src/site/name.js', tmp + '/name.js')
    shutil.copy(ROOT + '/src/site/stats.js', tmp + '/stats.js')
p = g + '/index.html'; s = open(p).read(); brk = '--break' in a; h = open(ROOT + ('/tests/perf_break.js' if brk else '/tests/perf_harness.js')).read()
i = s.rindex('})();\n</script>'); s = s[:i] + h + '\n' + s[i:]; open(p, 'w').write(s)
out = subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--no-sandbox', '--allow-file-access-from-files', '--enable-precise-memory-info', '--window-size=1280,800', f'--force-device-scale-factor={dpr}', '--dump-dom', 'file://' + p], capture_output=True, text=True, timeout=1500).stdout
m = re.search(r'<pre id="perf">@@(.*?)@@</pre>', out, re.S)
if not m: print('no report', out[-400:]); sys.exit(1)
R = json.loads(html.unescape(m.group(1)))
if R.get('error'): print('ERROR', R['error'][:600]); sys.exit(1)
if brk: print(json.dumps(R['brk'],indent=1)); shutil.rmtree(tmp, ignore_errors=True); sys.exit(0)
print(f"viewport {R['W']}x{R['H']} css px, devicePixelRatio {R['dpr']}")
for k in ('m0', 'm600', 'm1000'):
    ph = R['phases'][k]; print(f"{k:>5}: total avg {ph['total']['avg']} ms, p99 {ph['total']['p99']}, worst {ph['total']['worst']}, >25 ms: {ph['total']['over25']}/{ph['total']['n']}   (update avg {ph['update']['avg']}, render avg {ph['render']['avg']})")
print('series (every 10 s of play): heap MB, avg ms, worst ms, live objects')
for r in R['series']: print(f"  {r['t']:>3}s heap {r['heapMB']:>6} MB  avg {r['avg']:>6}  worst {r['worst']:>6}  depth {r['depth']:>4}  parts {r['parts']} notes {r['notes']} obs {r['obs']} doodles {r['doodles']} motes {r['motes']}  {r['extra'] or ''}")
shutil.rmtree(tmp, ignore_errors=True)
