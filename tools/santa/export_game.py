"""Copy the Santa part and face images next to the game and put their manifest data into src/site/game/index.html
(between the SANTA-DATA markers). usage: export_game.py"""
import os, re, json, shutil
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
G = ROOT + '/src/site/game'
mf = json.load(open(ROOT + '/assets/manifest.json'))['santa_puppet']
os.makedirs(G + '/santa/parts', exist_ok=True); os.makedirs(G + '/santa/faces', exist_ok=True)
data = dict(parts={}, joints=mf['parts']['_joints_in_torso_px'], faces={}, out_scale=mf['parts']['_notes']['out_scale'])
for k, v in mf['parts'].items():
    if not (isinstance(v, dict) and 'file' in v): continue
    shutil.copy(ROOT + '/' + v['file'], f'{G}/santa/parts/{k}.png')
    data['parts'][k] = dict(src=f'santa/parts/{k}.png', pivot=v['pivot'], size=v['size'], axis=v['axis_deg_in_rig'], **({'distal': v['distal']} if 'distal' in v else {}))
for k, v in mf['faces'].items():
    if not isinstance(v, dict): continue
    shutil.copy(ROOT + '/' + v['file'], f'{G}/santa/faces/{k}.png')
    data['faces'][k] = dict(src=f'santa/faces/{k}.png', x=v['x'], y=v['y'], size=v['size'])
block = '/*SANTA-DATA-START*/\nconst SANTA=' + json.dumps(data, separators=(',', ':')) + ';\n/*SANTA-DATA-END*/'
html = open(G + '/index.html').read()
html, n = re.subn(r'/\*SANTA-DATA-START\*/.*?/\*SANTA-DATA-END\*/', lambda m: block, html, flags=re.S)
assert n == 1, 'markers not found in index.html'
open(G + '/index.html', 'w').write(html)
print('exported', len(data['parts']), 'parts,', len(data['faces']), 'faces')
