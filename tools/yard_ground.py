"""What the open ground between the buildings really is, read off the aerial photo: tarmac or paving, garden, or bare earth, per 5 m vertex of the terrain grid.

    P=tools/.venv/bin/python
    $P -I tools/yard_ground.py fetch --cache DIR          download one picture per built-up tile (0.5 m per pixel, 645 pictures, 300 MB; DIR lies outside the repo)
    $P -I tools/yard_ground.py bake --cache DIR [--tiles i_j,i_j] [--png DIR]    writes `yg` into world/tiles/i_j.json (and the byte sizes in world/manifest.json)
    $P -I tools/yard_ground.py hard                       applies HARD below to the tiles (bake does it too)
    $P -I tools/yard_ground.py copy --src OTHER_WORLD     takes `yg` from another copy of world/ (after a rebake or a merge that lost it)

Source: Regione Siciliana, SITR, Ortofoto ATA 2012-2013, 25 cm regional set, CC BY 4.0: docs/sources/sitr-orthophoto-colours.md. Only the classes derived from the pictures are stored, never imagery.
`yg`: one hex digit per vertex of the 101 x 101 grid of the tile (5 m, row-major from the corner i*500, j*500): bits 0-1 how green the ground round it is, bits 2-3 how much of it is hard
(tarmac, concrete, slabs), each in thirds; what is left is bare earth. Roofs (moved to where the photo shows them), carriageways, cars and shadow are left out and filled from the ground beside them.
Tiles without `yg` keep the guess of src/city/terrain-task.js. THIS PATCHES BAKED TILES, like tools/coast_fix.py: run `copy` again after a tile bake."""
import argparse, functools, json, os, sys, threading, time, urllib.parse
from concurrent.futures import ThreadPoolExecutor
import cv2
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import orthophoto_fetch as F  # noqa: E402
WORLD = os.path.join(HERE, '..', 'world')
T, PAD, RES = 500, 40, 0.5            # metres; the picture is north-up in UTM, the game frame is turned about a degree from it, hence the wide margin
NPX = int((T + 2 * PAD) / RES)
MINB = 6                              # tiles with fewer buildings are country: their land cover polygons say enough
N = 101


# Ground that is all tarmac and concrete on the photo and that the classifier takes for earth (pale concrete) or garden (blue solar canopies, lorries): [x, z, ...] in game metres.
HARD = [
    [114, -1276, 142, -1216, 245, -1000, 330, -1000, 330, -1255, 210, -1262],   # the port's car parks and quay beside Via Crispi
    [28, -1500, 105, -1500, 188, -1310, 210, -1262, 142, -1216, 104, -1276, 84, -1312],   # its lorry and car lots between Via Crispi and the port's own road
]


def harden(k, yg):
    i, j = map(int, k.split('_'))
    m = np.zeros((N, N), np.uint8)
    for q in HARD:
        p = (np.array(q, float).reshape(-1, 2) - [i * T, j * T]) / 5
        cv2.fillPoly(m, [np.round(p).astype(np.int32)], 1)
    return ''.join('c' if h else c for c, h in zip(yg, m.ravel())) if m.any() else yg


def hard(a):   # same length, so the tile sizes in the manifest stay (a waste lot of the map in there turns from dirt into 'hard', a kind the game does not tint)
    for k in json.load(open(os.path.join(WORLD, 'manifest.json')))['tiles']:
        f = os.path.join(WORLD, 'tiles', k + '.json')
        s = open(f).read(); d = json.loads(s)
        t = s.replace(d['yg'], harden(k, d['yg'])) if d.get('yg') else s
        for q in d.get('areas', []):
            c = np.array(q['p'], float).reshape(-1, 2).mean(0)
            if q['k'] == 'dirt' and any(cv2.pointPolygonTest(np.array(h, np.float32).reshape(-1, 1, 2), (float(c[0]), float(c[1])), False) >= 0 for h in HARD):
                o = json.dumps(q, separators=(',', ':'), ensure_ascii=False)
                assert o in t, k
                t = t.replace(o, o.replace('"dirt"', '"hard"', 1))
        if t != s:
            open(f, 'w').write(t); print(k)


def centre(i, j):
    e, n = F.local_to_utm((i + .5) * T, (j + .5) * T)
    return float(e), float(n)


def fetch(a):
    os.makedirs(a.cache, exist_ok=True)
    man = json.load(open(os.path.join(WORLD, 'manifest.json')))['tiles']
    todo = [k for k, v in man.items() if (k in a.tiles.split(',') if a.tiles else v['b'] >= MINB) and not os.path.exists(os.path.join(a.cache, k + '.jpg'))]
    print(len(todo), 'pictures', flush=True)
    gate, bad = threading.Lock(), []

    def one(k):
        with gate:
            time.sleep(0.3)
        i, j = map(int, k.split('_'))
        e, n = centre(i, j)
        h = T / 2 + PAD
        q = urllib.parse.urlencode({'bbox': f'{e-h},{n-h},{e+h},{n+h}', 'bboxSR': F.EPSG, 'imageSR': F.EPSG, 'size': f'{NPX},{NPX}', 'format': 'jpg', 'f': 'image'})
        try:
            body, ct = F.http(f"{F.REST}/{F.SERVICES['25']}/MapServer/export?{q}")
            if not ct.startswith('image/') or len(body) < 8000:
                raise RuntimeError(f'{ct} {len(body)} bytes')
            p = os.path.join(a.cache, k + '.jpg')
            open(p + '.part', 'wb').write(body)
            os.replace(p + '.part', p)
        except Exception as err:
            bad.append(k)
            print(k, err, flush=True)
    with ThreadPoolExecutor(3) as ex:
        list(ex.map(one, todo))
    print('failed', bad)


def poly(mask, rings, v, x0, z0):
    pts = [np.round((np.asarray(r, float).reshape(-1, 2) - (x0, z0)) / RES).astype(np.int32) for r in rings if len(r) >= 6]
    if pts:
        cv2.fillPoly(mask, pts, v)


@functools.lru_cache(60)
def rings(k):
    p = os.path.join(WORLD, 'tiles', k + '.json')
    if not os.path.exists(p):
        return None
    d = json.load(open(p))
    return [[b['p']] + (b.get('holes') or []) for b in d['buildings']], d['streets'].get('asphalt') or []


def local_picture(img, i, j):
    """The picture resampled onto the game frame: pixel (c, r) is x = i*T - PAD/2 + c*RES, z likewise."""
    m = int((T + PAD) / RES)
    c, r = np.meshgrid(np.arange(m), np.arange(m))
    x, z = i * T - PAD / 2 + c * RES, j * T - PAD / 2 + r * RES
    e, n = F.local_to_utm(x, z)
    ce, cn = centre(i, j)
    h = T / 2 + PAD
    return cv2.remap(img, ((e - (ce - h)) / RES - .5).astype(np.float32), (((cn + h) - n) / RES - .5).astype(np.float32), cv2.INTER_LINEAR)


def classify(img, road, roof):
    """Per pixel: green, hard, earth, shadow. The pictures are pale and each flight strip has its own cast, so warmth is counted from the tarmac of the tile's own streets (road: the asphalt mask).
    Sunlit concrete is as warm as dust: beside a building (roof: the footprints) pale ground is taken for concrete unless it is clearly brown, out in the open for dust."""
    a = cv2.GaussianBlur(img, (0, 0), 1.6).astype(np.float32)
    b, g, r = a[..., 0], a[..., 1], a[..., 2]
    s = r + g + b + 1
    exg, warm, lum = (2 * g - r - b) / s, (r - b) / s, s / 3
    lit = (road > 0) & (lum > 90) & (exg < 0.04)
    w0 = float(np.median(warm[lit])) if lit.sum() > 2000 else 0.0
    dark = lum < 62
    green = (exg > 0.05) | ((exg > 0.025) & (lum < 95) & (warm < w0 + 0.03))
    far = np.clip((cv2.distanceTransform(1 - roof, cv2.DIST_L2, 3) * RES - 14) / 12, 0, 1)
    brown = warm - w0
    earth = ~green & ~dark & ((brown > 0.048 - 0.03 * far) | ((lum < 140) & (brown > 0.028 - 0.01 * far)))
    hard = ~green & ~earth & ~dark
    return green, hard, earth, dark & ~green


def bake(a):
    man = json.load(open(os.path.join(WORLD, 'manifest.json')))
    names = a.tiles.split(',') if a.tiles else [k for k, v in man['tiles'].items() if v['b'] >= MINB]
    tot = np.zeros(3)
    for k in names:
        pic = os.path.join(a.cache, k + '.jpg')
        if not os.path.exists(pic):
            print('no picture', k)
            continue
        i, j = map(int, k.split('_'))
        im = local_picture(cv2.imread(pic), i, j)
        m = im.shape[0]
        x0, z0 = i * T - PAD / 2, j * T - PAD / 2
        bm, sm = np.zeros((m, m), np.uint8), np.zeros((m, m), np.uint8)
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                d = rings(f'{i+di}_{j+dj}')
                if d is None:
                    continue
                for q in d[0]:
                    poly(bm, q, 1, x0, z0)
                for q in d[1]:
                    poly(sm, q, 1, x0, z0)
        green, hard, earth, dark = classify(im, sm, bm)
        if not im.any():
            continue
        bm = cv2.dilate(bm, np.ones((5, 5), np.uint8))   # a roof leans a metre or two over the ground beside it
        use = (bm == 0) & (sm == 0) & ~dark & (im.sum(2) > 0)
        small = lambda q: cv2.resize(q.astype(np.float32), None, fx=.2, fy=.2, interpolation=cv2.INTER_AREA)   # 2.5 m
        gs, hs, us = small(green & use), small(hard & use), small(use)
        w = lambda q, s: cv2.GaussianBlur(q, (0, 0), s / RES / 5)
        G = H = W = None
        for s in (2.2, 5, 11, 24):     # the ground within a couple of metres; where that is all roof, shadow or road, what lies further out
            gg, hh, ww = w(gs, s), w(hs, s), w(us, s)
            if G is None:
                G, H, W = gg, hh, ww
            else:
                t = np.clip((0.12 - W) / 0.12, 0, 1)
                q = np.maximum(W, 1e-6); q2 = np.maximum(ww, 1e-6)
                G, H, W = G / q * (1 - t) + gg / q2 * t, H / q * (1 - t) + hh / q2 * t, np.maximum(W, t * np.minimum(ww * 4, .2))
                G, H = G * W, H * W
        W = np.maximum(W, 1e-6)
        at = (PAD / 2 / RES / 5 + np.arange(N) * 5 / RES / 5).astype(int)
        g, h = np.clip((G / W)[np.ix_(at, at)], 0, 1), np.clip((H / W)[np.ix_(at, at)], 0, 1)
        qg = np.round(g * 3).astype(int)
        qh = np.minimum(np.round(h * 3).astype(int), 3 - qg)
        yg = ''.join('%x' % v for v in (qg | qh << 2).ravel())
        o = use[::10, ::10]
        tot += [green[::10, ::10][o].sum(), hard[::10, ::10][o].sum(), earth[::10, ::10][o].sum()]
        if a.png:
            os.makedirs(a.png, exist_ok=True)
            v = np.zeros((m, m, 3), np.uint8); v[green] = (60, 150, 60); v[hard] = (150, 140, 135); v[earth] = (90, 160, 215); v[bm > 0] = (30, 30, 90); v[sm > 0] = (40, 40, 40)
            u = np.stack([60 + qg * 0, 60 + qg * 55, 60 + (3 - qg - qh) * 55], -1).astype(np.uint8); u[..., 0] = 60 + qh * 55
            cv2.imwrite(os.path.join(a.png, k + '.jpg'), np.hstack([im, v, cv2.resize(u, (m, m), interpolation=cv2.INTER_NEAREST)]))
        if not a.dry:
            f = os.path.join(WORLD, 'tiles', k + '.json')
            d = json.load(open(f)); d['yg'] = harden(k, yg)
            open(f, 'w').write(json.dumps(d, separators=(',', ':'), ensure_ascii=False))
            man['tiles'][k]['bytes'] = os.path.getsize(f)
    if not a.dry:
        open(os.path.join(WORLD, 'manifest.json'), 'w').write(json.dumps(man, separators=(',', ':'), ensure_ascii=False))
    print('green, hard, earth', np.round(tot / tot.sum(), 3))


def copy(a):
    man = json.load(open(os.path.join(WORLD, 'manifest.json'))); n = 0
    for k in man['tiles']:
        s, f = os.path.join(a.src, 'tiles', k + '.json'), os.path.join(WORLD, 'tiles', k + '.json')
        yg = json.load(open(s)).get('yg') if os.path.exists(s) else None
        d = json.load(open(f))
        if yg and d.get('yg') != yg:
            d['yg'] = yg; n += 1
            open(f, 'w').write(json.dumps(d, separators=(',', ':'), ensure_ascii=False))
            man['tiles'][k]['bytes'] = os.path.getsize(f)
    open(os.path.join(WORLD, 'manifest.json'), 'w').write(json.dumps(man, separators=(',', ':'), ensure_ascii=False))
    print(n, 'tiles')


ap = argparse.ArgumentParser()
ap.add_argument('cmd', choices=['fetch', 'bake', 'hard', 'copy'])
for o in ('--cache', '--tiles', '--png', '--src'):
    ap.add_argument(o)
ap.add_argument('--dry', action='store_true')
A = ap.parse_args()
{'fetch': fetch, 'bake': bake, 'hard': hard, 'copy': copy}[A.cmd](A)
