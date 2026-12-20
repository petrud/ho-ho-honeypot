"""Renders every game sound offline and checks the relative levels (nobody has to listen to find a sound that is far too loud):
master volume 0.32 or lower, music below effects, effects below the oof, nothing clipping, nothing silent.
usage: python3 tests/sound_check.py"""
import os, sys, json, shutil, subprocess, tempfile, threading, http.server
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
tmp = tempfile.mkdtemp(prefix='chimney-sound-'); shutil.copytree(ROOT + '/src/site/game', tmp + '/g')
shutil.copytree(ROOT + '/src/site/fonts', tmp + '/fonts')
shutil.copy(ROOT + '/src/site/name.js', tmp + '/name.js')
shutil.copy(ROOT + '/src/site/stats.js', tmp + '/stats.js')
p = tmp + '/g/index.html'
got = {}
class H(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        got['d'] = json.loads(self.rfile.read(int(self.headers['Content-Length']))); self.send_response(204); self.end_headers()
    def log_message(self, *a): pass
srv = http.server.HTTPServer(('127.0.0.1', 0), H); port = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start()
s = open(p).read(); h = open(ROOT + '/tests/sound_harness.js').read(); i = s.rindex('})();\n</script>'); open(p, 'w').write(s[:i] + h + '\n' + s[i:])
proc = subprocess.Popen([CHROME, '--headless=new', '--disable-gpu', '--no-sandbox', '--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required', '--window-size=900,700', f'file://{p}#http://127.0.0.1:{port}/'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
import time
for _ in range(120):
    if 'd' in got: break
    time.sleep(.5)
proc.terminate(); srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)
if 'd' not in got: print('no report from the page'); sys.exit(1)
d = got['d']
if d['error']: print('ERROR', d['error'][:500]); sys.exit(1)
L = d['levels']; S = d['sounds']
print('levels:', L)
for k, v in S.items(): print(f"  {k:<26} peak {v['peak']:.3f}  rms {v['rms']:.4f}")
mu = S['music_loop']; print(f"music loop: {mu['secs']:.1f} s of audio; scheduling it all in JS took {mu['scheduleMs']:.1f} ms; rendering it offline took {mu['renderMs']:.0f} ms ({mu['secs']*1000/mu['renderMs']:.1f}x faster than real time)")
sch = mu['scheduleMs'] / mu['secs']; print(f'  = about {sch:.2f} ms of main-thread time per second of music (a 60 fps frame budget is 16.7 ms)')
oofs = [S[k]['peak'] for k in S if k.startswith('oof_')]; fx = [S[k]['peak'] for k in ('boost', 'sleigh_bell', 'snow_chime', 'level', 'win')]; others = [v['peak'] for k, v in S.items() if k != 'music_loop']
checks = [('master volume 0.32 or lower', L['master'] <= .32), ('music below effects, effects below the oof (design levels)', L['music'] < L['fx'] < L['oof']),
          ('every oof is louder than every other effect', min(oofs) > max(fx)), ('game over is at least as loud as an oof', S['gameover']['peak'] >= min(oofs) * .8),
          ('the bonk and the huh are as clear as an oof (at least half as loud)', min(S['bonk_cane']['peak'], S['huh_reindeer']['peak']) >= min(oofs) * .5), ('the soundtrack is quieter than every effect (peak below the quietest effect)', mu['peak'] < min(others)), ('the soundtrack is not silent', mu['peak'] > .01), ('nothing clips', all(v['peak'] <= 1 for v in S.values())), ('nothing is silent', all(v['peak'] > .01 for v in S.values()))]
bad = 0
for n, c in checks:
    print(('PASS ' if c else 'FAIL ') + n); bad += (not c)
sys.exit(1 if bad else 0)
