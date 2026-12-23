#!/usr/bin/env python3
"""A closer look at the samples tools/perf/loadtime.mjs --prof 1 --keep wrote: where a stretch of the load went.

  loadprof.py <x-samples.json> [--from ms] [--to ms] [--under function] [--depth n] [--min ms]

Prints a tree of inclusive times (milliseconds of the page's clock) between the two moments, starting at every outermost call of --under (everything when left out).
"""
import argparse, json
a = argparse.ArgumentParser(); a.add_argument('file'); a.add_argument('--from', dest='t0', type=float, default=0); a.add_argument('--to', dest='t1', type=float, default=1e12)
a.add_argument('--under'); a.add_argument('--depth', type=int, default=3); a.add_argument('--min', type=float, default=60); o = a.parse_args()
d = json.load(open(o.file)); N = {n[0]: n for n in d['nodes']}; parent = {c: n[0] for n in d['nodes'] for c in n[3]}
own, t = {}, d['wall']
for s, dt in zip(d['samples'], d['deltas']):
    t += dt / 1000
    if o.t0 <= t <= o.t1: own[s] = own.get(s, 0) + dt / 1000
def path(i):
    p = []
    while i is not None: p.append(i); i = parent.get(i)
    return p[::-1]
tree = {}
for i, ms in own.items():
    p = [N[k][1] + ' [' + N[k][2] + ']' for k in path(i)]
    if o.under:
        k = next((k for k, f in enumerate(p) if f.split(' [')[0] == o.under or f == o.under), None)
        if k is None: continue
        p = p[k:]
    at = tree
    for f in p:
        e = at.setdefault(f, [0, {}]); e[0] += ms; at = e[1]
def show(at, depth, ind):
    for f, (ms, kids) in sorted(at.items(), key=lambda x: -x[1][0]):
        if ms < o.min: continue
        print(f"{'  ' * ind}{ms:8.0f}  {f}")
        if depth > 1: show(kids, depth - 1, ind + 1)
show(tree, o.depth, 0)
