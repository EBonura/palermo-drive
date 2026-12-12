#!/usr/bin/env python3
"""Compare the roof the game draws with the roof the Esri World Imagery aerial shows, building by building, and print the table entries where they clearly disagree.

  python3 tools/roofs/aerial-roofs.py --pins outskirts/pins/pins.json --radius 250 --min-r 1500 [--max-r 99999] [--centre X Z R] --out roofs.json [--cache DIR]

x east, z south, metres from the Quattro Canti. Output: {id: code} with code t (tiled terracotta), f (flat, pale), g (flat, grey), and the stats. Paste the entries into AERIAL in src/city/roof-fix-aerial.js
(one string, 'id:code id:code ...'); the game turns a code into an orthophoto colour and the existing roof rule (src/city/roof-want.js) does the rest.

Conservative on purpose. Skipped: footprints under 60 m2, footprints that are mostly tree canopy or shadow, ids that a landmark or a facade spec already handles, buildings with an OSM roof:shape,
churches and sheds, and anything that is neither clearly terracotta nor clearly flat. A building is only written when the game's own decision (roofWant, mirrored below) disagrees with what the aerial shows.
Tiled roofs are only asked for where the game can draw them (height <= 18 m, under 1500 m2).
"""
import argparse, glob, json, math, os, re, sys, time, urllib.request
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

LAT0, LON0 = 38.11572, 13.36126
KX = math.cos(math.radians(LAT0)) * 111320; KZ = 110540
Z = 18; NT = 2 ** Z
MPP = 156543.03 * math.cos(math.radians(LAT0)) / NT
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OLDZ_R = 2000

def px(x, z):
    lat = LAT0 - z / KZ; lon = LON0 + x / KX
    return (lon + 180) / 360 * NT * 256, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * NT * 256

def tile(cache, tx, ty):
    fn = f'{cache}/{Z}_{tx}_{ty}.jpg'
    if not os.path.exists(fn):
        u = f'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{Z}/{ty}/{tx}'
        for _ in range(4):
            try:
                open(fn, 'wb').write(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'palermo-drive-research/1.0'}), timeout=30).read()); break
            except Exception: time.sleep(2)
    try: return Image.open(fn).convert('RGB')
    except Exception: return Image.new('RGB', (256, 256))

def mosaic(cache, cx, cz, half):
    x0f, y0f = px(cx - half, cz - half); x1f, y1f = px(cx + half, cz + half)
    x0, y0, x1, y1 = int(x0f), int(y0f), int(x1f) + 1, int(y1f) + 1
    W = Image.new('RGB', (x1 - x0, y1 - y0))
    for tx in range(x0 // 256, x1 // 256 + 1):
        for ty in range(y0 // 256, y1 // 256 + 1): W.paste(tile(cache, tx, ty), (tx * 256 - x0, ty * 256 - y0))
    return W, x0, y0

def want(b, area, H0):   # mirror of src/city/roof-want.js roofWant: +1 tiled, -1 flat, 0 chance
    if b.get('rs'): return None
    rc = b.get('rc')
    if not rc: return 0
    n = int(rc, 16); R, G, B = (n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255
    mx, mn = max(R, G, B), min(R, G, B); d = mx - mn; s = d / mx if mx else 0
    h = 0
    if d:
        h = ((G - B) / d + 6) % 6 if mx == R else (B - R) / d + 2 if mx == G else (R - G) / d + 4
        h *= 60
    warm = h <= 50 or h >= 335
    if warm and s >= 0.14 and not (area >= 500 and mx > 0.7): return 1 if H0 <= 18 and area < 1500 else 0
    if s < 0.10 or not warm or mx >= 0.85: return -1
    return 0

def classify(arr):   # arr: N x 3 floats 0..1 of roof pixels. -> (kind, stats) kind in t, f, g or None
    mx = arr.max(1); mn = arr.min(1); d = mx - mn; s = np.where(mx > 0, d / np.maximum(mx, 1e-6), 0)
    r, g, b = arr[:, 0], arr[:, 1], arr[:, 2]
    h = np.zeros(len(arr)); m = d > 0
    h[m & (mx == r)] = (((g - b) / np.maximum(d, 1e-6)) % 6)[m & (mx == r)]
    h[m & (mx == g)] = ((b - r) / np.maximum(d, 1e-6) + 2)[m & (mx == g)]
    h[m & (mx == b)] = ((r - g) / np.maximum(d, 1e-6) + 4)[m & (mx == b)]
    h *= 60
    shadow = mx < 0.22
    tree = (h > 65) & (h < 175) & (s > 0.18)
    n = len(arr)
    lit = ~shadow & ~tree
    if n == 0 or tree.mean() > 0.2 or lit.mean() < 0.5: return None, None
    a = arr[lit]; hh = h[lit]; ss = s[lit]; vv = mx[lit]
    terr = ((hh < 38) | (hh > 345)) & (ss > 0.30) & (vv > 0.35)
    ft = terr.mean()
    mean = a.mean(0)
    if ft >= 0.62: return 't', mean
    if ft <= 0.10 and (ss < 0.30).mean() > 0.85:   # no terracotta, no colour: a terrace
        return ('f' if mean.mean() > 0.58 else 'g'), mean
    return None, mean

def load_tiles():
    T = {}
    def get(i, j):
        k = (i, j)
        if k not in T:
            fn = f'{ROOT}/world/tiles/{i}_{j}.json'
            T[k] = json.load(open(fn)).get('buildings', []) if os.path.exists(fn) else []
        return T[k]
    return get

def handled_ids():
    ids = set()
    pat = re.compile(r"\b([wrx]\d+(?:\.\d+)?)\b")
    for f in glob.glob(f'{ROOT}/src/landmarks/*.js') + [f'{ROOT}/assets/facades/specs.js']:
        for m in pat.finditer(open(f, encoding='utf8').read()): ids.add(m.group(1))
    return ids

def area_of(p):
    a = 0; n = len(p) // 2
    for i in range(n):
        j = (i + 1) % n; a += p[2*i] * p[2*j+1] - p[2*j] * p[2*i+1]
    return abs(a) / 2

def run_centre(cx, cz, rad, cache, get, skip, seen, res, st, every=False):
    half = rad + 60
    W, ox, oy = mosaic(cache, cx, cz, half)
    I = np.asarray(W).astype(np.float32) / 255
    i0, i1 = math.floor((cx - rad) / 500), math.floor((cx + rad) / 500); j0, j1 = math.floor((cz - rad) / 500), math.floor((cz + rad) / 500)
    for i in range(i0, i1 + 1):
        for j in range(j0, j1 + 1):
            for b in get(i, j):
                p = b['p']; id_ = b['id']
                if id_ in seen: continue
                xs, zs = p[0::2], p[1::2]; bx, bz = sum(xs) / len(xs), sum(zs) / len(zs)
                if math.hypot(bx - cx, bz - cz) > rad: continue
                seen.add(id_)
                ar = area_of(p)
                if ar < 60: st['small'] += 1; continue
                if id_ in skip: st['handled'] += 1; continue
                if b.get('t') in ('church', 'cathedral', 'chapel', 'religious', 'industrial', 'warehouse', 'ruins', 'roof', 'shed', 'hangar', 'greenhouse', 'construction', 'service'): st['type'] += 1; continue
                H0 = b.get('h', 10)
                w = want(b, ar, H0)
                if w is None: st['rs'] += 1; continue
                st['checked'] += 1
                pts = [px(p[2*k], p[2*k+1]) for k in range(len(p) // 2)]
                u0 = int(min(q[0] for q in pts)) - ox - 2; u1 = int(max(q[0] for q in pts)) - ox + 3
                v0 = int(min(q[1] for q in pts)) - oy - 2; v1 = int(max(q[1] for q in pts)) - oy + 3
                if u0 < 0 or v0 < 0 or u1 > I.shape[1] or v1 > I.shape[0]: st['edge'] += 1; continue
                m = Image.new('L', (u1 - u0, v1 - v0), 0)
                ImageDraw.Draw(m).polygon([(q[0] - ox - u0, q[1] - oy - v0) for q in pts], fill=255)
                m = m.filter(ImageFilter.MinFilter(9))   # 4 px (about 2 m) in from the walls: no wall faces, no neighbour
                mk = np.asarray(m) > 0
                if mk.sum() < 40: st['thin'] += 1; continue
                kind, mean = classify(I[v0:v1, u0:u1][mk])
                if kind is None: st['ambiguous'] += 1; continue
                if kind == 't':
                    if H0 > 18 or ar >= 1500:
                        if not every: st['cannot'] += 1; continue
                        kind = 'R'
                    elif w == 1 and not every: st['agree'] += 1; continue
                else:
                    if w == -1 and not every: st['agree'] += 1; continue
                res[id_] = kind
                st['fix_' + kind] += 1
                st.setdefault('rows', []).append((id_, kind, round(bx), round(bz), round(ar), H0, b.get('rc'), w, [round(float(x), 2) for x in mean]))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pins'); ap.add_argument('--radius', type=float, default=250); ap.add_argument('--min-r', type=float, default=0); ap.add_argument('--max-r', type=float, default=1e9)
    ap.add_argument('--centre', nargs=3, type=float, action='append', default=[]); ap.add_argument('--out', required=True); ap.add_argument('--all', action='store_true'); ap.add_argument('--cache', default=os.path.expanduser('~/.cache/palermo-drive/outskirts/est/roofs/tc'))
    a = ap.parse_args(); os.makedirs(a.cache, exist_ok=True)
    cs = [(c[0], c[1], c[2]) for c in a.centre]
    if a.pins:
        for n, x, z in json.load(open(a.pins)):
            if a.min_r < math.hypot(x, z) <= a.max_r: cs.append((x, z, a.radius))
    get = load_tiles(); skip = handled_ids(); seen = set(); res = {}; st = {k: 0 for k in ('small', 'handled', 'type', 'rs', 'checked', 'edge', 'thin', 'ambiguous', 'cannot', 'agree', 'fix_t', 'fix_f', 'fix_g')}
    for c in cs:
        run_centre(c[0], c[1], c[2], a.cache, get, skip, seen, res, st, a.all)
        print(f'{c[0]:.0f},{c[1]:.0f} done, {len(res)} entries', flush=True)
    rows = st.pop('rows', [])
    json.dump({'table': res, 'stats': st, 'rows': rows}, open(a.out, 'w'))
    print(json.dumps(st))
if __name__ == "__main__": main()
