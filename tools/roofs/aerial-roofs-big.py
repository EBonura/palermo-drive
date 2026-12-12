#!/usr/bin/env python3
"""Big roofs (footprint over 600 m2, outside the old centre): read the Esri aerial inside each footprint and decide its roof kind and colour, ribbed sheet or not.

  python3 tools/roofs/aerial-roofs-big.py --min-area 600 --min-r 1500 --out big.json [--cache DIR] [--cap-bytes 36000]

Codes (one letter after the id in AERIAL, src/city/roof-fix-aerial.js):
  t tiled terracotta (small enough for the game's pitched roof)
  f flat pale   g flat grey   d flat dark   R flat red or brick   N flat brown or sand
  x y z w   ribbed sheet, ridges along the long side:  red, pale, grey, dark
  X Y Z W   the same with the ridges across the short side
Entries are written only where the game would draw something clearly different (type or colour), the biggest first, until the byte cap.
"""
import argparse, glob, json, math, os, sys, importlib.util
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
spec = importlib.util.spec_from_file_location('ar', os.path.join(os.path.dirname(__file__), 'aerial-roofs.py')); ar = importlib.util.module_from_spec(spec); spec.loader.exec_module(ar)

PAL = {'f': (0.84, 0.83, 0.81), 'g': (0.56, 0.54, 0.51), 'd': (0.37, 0.37, 0.35), 'R': (0.69, 0.31, 0.25), 'N': (0.55, 0.42, 0.32), 't': (0.73, 0.44, 0.31)}

def hsv(a):
    mx = a.max(1); mn = a.min(1); d = mx - mn; s = np.where(mx > 0, d / np.maximum(mx, 1e-6), 0)
    r, g, b = a[:, 0], a[:, 1], a[:, 2]; h = np.zeros(len(a)); dd = np.maximum(d, 1e-6)
    m = (d > 0) & (mx == r); h[m] = ((g - b) / dd % 6)[m]
    m = (d > 0) & (mx == g); h[m] = ((b - r) / dd + 2)[m]
    m = (d > 0) & (mx == b); h[m] = ((r - g) / dd + 4)[m]
    return h * 60, s, mx

def colour_kind(a, area, H0):
    h, s, v = hsv(a)
    shadow = v < 0.2; tree = (h > 65) & (h < 175) & (s > 0.18)
    lit = ~shadow & ~tree
    if tree.mean() > 0.25 or lit.mean() < 0.45: return None, None
    a2 = a[lit]; h = h[lit]; s = s[lit]; v = v[lit]
    mean = a2.mean(0); mh, ms, mv = (x[0] for x in hsv(mean[None]))
    red = (((h < 30) | (h > 345)) & (s > 0.3) & (v > 0.3)).mean()
    if red >= 0.5:
        # terracotta pitched roofs are only drawn small; big ones are flat red sheet or flat tile colour
        return ('t' if (H0 <= 18 and area < 1500 and red >= 0.62) else 'R'), mean
    if (s > 0.30).mean() > 0.35 and not ((h < 50) | (h > 335)).mean() > 0.5: return None, mean      # green, blue and other painted roofs: left alone
    if mv > 0.66: return 'f', mean
    if ms > 0.28 and (((h < 55) | (h > 335)).mean() > 0.6): return 'N', mean
    if mv > 0.42: return 'g', mean
    return 'd', mean

def ribbing(I, mk, u0, v0, pts_world):
    """Return None or (ridge axis 'long'|'short', period in px). I: aerial window (float RGB), mk: eroded footprint mask in window pixels, pts_world: footprint corners in window pixels."""
    P = np.array(pts_world); best = None
    for d in range(0, 90, 3):
        a = math.radians(d); c, s = math.cos(a), math.sin(a)
        u = P[:, 0] * c + P[:, 1] * s; v = -P[:, 0] * s + P[:, 1] * c
        A = (u.max() - u.min()) * (v.max() - v.min())
        if best is None or A < best[0]: best = (A, a)
    a = best[1]; c, s = math.cos(a), math.sin(a)
    ys, xs = np.nonzero(mk)
    if len(xs) < 600: return None
    lum = I[ys, xs].mean(1)
    u = xs * c + ys * s; v = -xs * s + ys * c
    Lu = u.max() - u.min(); Lv = v.max() - v.min()
    out = []
    for name, t, L in (('u', u, Lu), ('v', v, Lv)):
        n = int(L) + 1
        if n < 40: out.append((0, 0)); continue
        idx = np.clip((t - t.min()).astype(int), 0, n - 1)
        cnt = np.bincount(idx, minlength=n); prof = np.bincount(idx, weights=lum, minlength=n) / np.maximum(cnt, 1)
        ok = cnt > 6
        if ok.sum() < 30: out.append((0, 0)); continue
        prof = np.where(ok, prof, np.nan); k = 15; prof = prof[~np.isnan(prof)]
        sm = np.convolve(prof, np.ones(k) / k, mode='same'); dt = (prof - sm)[k:-k] if len(prof) > 2 * k + 10 else None
        if dt is None or len(dt) < 40: out.append((0, 0)); continue
        sd = dt.std() / max(prof.mean(), 1e-3)
        dt = dt - dt.mean(); den = (dt * dt).sum() or 1
        ac = [(dt[:-l] * dt[l:]).sum() / den for l in range(3, 20)]
        j = int(np.argmax(ac)); out.append((ac[j] * (sd > 0.025), j + 3))
    (au, pu), (av, pv) = out
    # ridges run along the axis whose profile across them ripples
    if max(au, av) < 0.45 or abs(au - av) < 0.15: return None
    ripple_u = au > av          # luminance varies along u: the ridges run across u, along v
    ridges_along = 'v' if ripple_u else 'u'
    long_u = Lu >= Lv
    return ('long' if (ridges_along == 'u') == long_u else 'short'), (pu if ripple_u else pv)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--min-area', type=float, default=600); ap.add_argument('--min-r', type=float, default=1500); ap.add_argument('--out', required=True)
    ap.add_argument('--cache', default=os.path.expanduser('~/.cache/palermo-drive/outskirts/est/roofs/tc')); ap.add_argument('--cap-bytes', type=int, default=30000); ap.add_argument('--only', nargs=4, type=float); ap.add_argument('--all', action='store_true')
    a = ap.parse_args(); os.makedirs(a.cache, exist_ok=True)
    skip = ar.handled_ids()
    cand = []
    for f in sorted(glob.glob(f'{ar.ROOT}/world/tiles/*.json')):
        try: bs = json.load(open(f)).get('buildings', [])
        except Exception: continue
        for b in bs:
            p = b['p']; ar_ = ar.area_of(p)
            if ar_ < a.min_area: continue
            xs, zs = p[0::2], p[1::2]; bx, bz = sum(xs) / len(xs), sum(zs) / len(zs)
            if math.hypot(bx, bz) <= a.min_r or b['id'] in skip: continue
            if a.only and not (a.only[0] <= bx <= a.only[2] and a.only[1] <= bz <= a.only[3]): continue
            if b.get('t') in ('church', 'cathedral', 'chapel', 'religious', 'ruins', 'roof', 'greenhouse', 'construction'): continue
            cand.append((b, ar_, bx, bz))
    print(len(cand), 'candidates', flush=True)
    need = set()
    for b, ar_, bx, bz in cand:
        pts = [ar.px(b['p'][2*k], b['p'][2*k+1]) for k in range(len(b['p']) // 2)]
        for tx in range(int(min(q[0] for q in pts) - 4) // 256, int(max(q[0] for q in pts) + 4) // 256 + 1):
            for ty in range(int(min(q[1] for q in pts) - 4) // 256, int(max(q[1] for q in pts) + 4) // 256 + 1): need.add((tx, ty))
    print(len(need), 'tiles', flush=True)
    with ThreadPoolExecutor(16) as ex: list(ex.map(lambda t: ar.tile(a.cache, *t), sorted(need)))
    print('downloaded', flush=True)
    cache = {}
    def T(tx, ty):
        if (tx, ty) not in cache:
            if len(cache) > 400: cache.clear()
            cache[(tx, ty)] = np.asarray(ar.tile(a.cache, tx, ty)).astype(np.float32) / 255
        return cache[(tx, ty)]
    rows = []; st = {'cand': len(cand), 'rs': 0, 'amb': 0, 'agree': 0, 'edge': 0}
    for n, (b, ar_, bx, bz) in enumerate(cand):
        p = b['p']; pts = [ar.px(p[2*k], p[2*k+1]) for k in range(len(p) // 2)]
        x0 = int(min(q[0] for q in pts)) - 3; x1 = int(max(q[0] for q in pts)) + 4; y0 = int(min(q[1] for q in pts)) - 3; y1 = int(max(q[1] for q in pts)) + 4
        if x1 - x0 > 900 or y1 - y0 > 900: st['edge'] += 1; continue
        I = np.zeros((y1 - y0, x1 - x0, 3), np.float32)
        for tx in range(x0 // 256, x1 // 256 + 1):
            for ty in range(y0 // 256, y1 // 256 + 1):
                t = T(tx, ty); ax0, ay0 = max(x0, tx * 256), max(y0, ty * 256); ax1, ay1 = min(x1, tx * 256 + 256), min(y1, ty * 256 + 256)
                I[ay0 - y0:ay1 - y0, ax0 - x0:ax1 - x0] = t[ay0 - ty * 256:ay1 - ty * 256, ax0 - tx * 256:ax1 - tx * 256]
        m = Image.new('L', (x1 - x0, y1 - y0), 0); wp = [(q[0] - x0, q[1] - y0) for q in pts]
        ImageDraw.Draw(m).polygon(wp, fill=255); m = m.filter(ImageFilter.MinFilter(7)); mk = np.asarray(m) > 0
        if mk.sum() < 150: st['edge'] += 1; continue
        H0 = b.get('h', 10)
        kind, mean = colour_kind(I[mk], ar_, H0)
        if kind is None: st['amb'] += 1; continue
        rib = ribbing(I, mk, x0, y0, wp) if kind != 't' else None
        code = kind
        if rib:
            code = {'R': 'x', 'N': 'x', 'f': 'y', 'g': 'z', 'd': 'w'}[kind]
            if rib[0] == 'short': code = code.upper()
        w = ar.want(b, ar_, H0)
        rc = b.get('rc'); cd = 9
        if rc:
            n_ = int(rc, 16); g = np.array([(n_ >> 16 & 255) / 255, (n_ >> 8 & 255) / 255, (n_ & 255) / 255]); cd = float(np.abs(g - mean).max())
        # what the game draws: flat unless roofWant says tiled; colour from rc. Skip if nothing would change.
        same_type = (kind == 't' and w == 1) or (kind != 't' and w == -1)
        if not rib and same_type and cd < 0.14 and not a.all: st['agree'] += 1; continue
        rows.append((ar_, b['id'], code, round(bx), round(bz), round(ar_), H0, rc, w, round(cd, 2), 1 if rib else 0))
        if n % 500 == 0: print(n, len(rows), flush=True)
    rows.sort(reverse=True)
    out = {}; size = 0
    for r in rows:
        e = len(r[1]) + 2
        if size + e > a.cap_bytes: break
        out[r[1]] = r[2]; size += e
    kinds = {}
    for c in out.values(): kinds[c] = kinds.get(c, 0) + 1
    st.update(rows=len(rows), written=len(out), bytes=size, kinds=kinds)
    json.dump({'table': out, 'stats': st, 'rows': rows}, open(a.out, 'w'))
    print(json.dumps(st))
if __name__ == '__main__': main()
