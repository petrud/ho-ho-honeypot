"""Merges the art manifest into assets/manifest.json (key "art") and injects the game's copy between the ART-DATA markers in src/site/game/index.html.
Run after bg.py and objects.py."""
from common import *
M = json.load(open(PROC + '/art_manifest.json'))
for n in ('back_1', 'back_2', 'back_3', 'side_1', 'side_2', 'side_3', 'paper', 'top', 'hearth'):
    im = Image.open(f'{PROC}/{n}.png'); M[n] = dict(file=f'art/{n}.webp', w=im.width, h=im.height, ready=True)
# landmarks inside the single drawings (fractions of the image), measured on the processed files
M['top'].update(body=[0.339, 0.659], crop=[0.14, 0.50], note='chimney stack: body x-range at the bottom, crop rows kept (cap and upper body)')
M['hearth'].update(firebox=[0.343, 0.65], floor=0.86, top=0.04, note='firebox x-range; floor = stone slab Santa lands on; top = first ink row')
M['hat'].update(note='UI: lives')
for k, v in M.items():
    if v.get('ready') and not os.path.exists(f"{ROOT}/src/site/game/{v['file']}"): v['ready'] = False
man_path = ROOT + '/assets/manifest.json'
man = json.load(open(man_path)); man['art'] = {k: dict(v, fallback='code-drawn' if k.split('_')[0] in ('gift', 'bauble', 'tree', 'cane', 'key', 'rocket', 'flames', 'hat', 'back', 'side', 'top', 'hearth', 'paper', 'doodle') else 'not spawned without the file') for k, v in M.items()}
json.dump(man, open(man_path, 'w'), indent=1, default=lambda o: o.item())
game = {k: {kk: vv for kk, vv in v.items() if kk != 'note' and kk != 'fallback'} for k, v in M.items() if v.get('ready')}
page = ROOT + '/src/site/game/index.html'; s = open(page).read()
a, b = '/*ART-DATA-START*/', '/*ART-DATA-END*/'
i, j = s.index(a) + len(a), s.index(b)
s = s[:i] + '\nconst ART=' + json.dumps(game, separators=(',', ':'), default=lambda o: o.item()) + ';\n' + s[j:]
open(page, 'w').write(s)
print('art entries ready:', len(game), 'of', len(M))
