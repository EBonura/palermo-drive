"""python3 hotspots.py cells.json > drives.json. Feed the JSON result of hotspots.sql.
Use the SAME output for both builds. No player traces, just the actual game's roads.
"""
import collections, json, math, sys
from pathlib import Path
from mkroutes import chain, R

def route(cx, cz):
    ways = collections.defaultdict(list)
    for x in range(cx-1, cx+2):
        for z in range(cz-1, cz+2):
            path = Path(R) / f'{x}_{z}.json'
            if not path.exists():
                continue
            for r in json.loads(path.read_text())['roads']:
                if not r.get('n') or r['k'] not in ('primary','secondary','tertiary','residential','trunk','unclassified','motorway'):
                    continue
                if r.get('w',7)<5:
                    continue
                p = r['p']
                ways[r['n']].append(list(zip(p[::2],p[1::2])))
    best = 0
    result = None
    def inside(p):
        return p[0]//500==cx and p[1]//500==cz
    for name, pieces in ways.items():
        if not any(inside(a) for part in pieces for a in part):
            continue
        for start in sorted(set(p[0] for p in pieces if inside(p[0]) or math.dist(p[0],(500*cx+250,500*cz+250))<390)):
            line, _ = chain(pieces,start_pt=start,maxlen=600)
            pts = [start]
            dist = local = 0
            for a,b in zip(line,line[1:]):
                length = math.dist(a,b)
                if not length:
                    continue
                steps = math.ceil(length/10)
                for i in range(1,steps+1):
                    pos = tuple(round(s+(t-s)*i/steps,2) for s,t in zip(a,b))
                    dist += length/steps
                    local += length/steps if inside(pos) else 0
                    pts.append(pos)
                if dist>=530:
                    break
            score = local + min(dist,500)*0.3
            if score>best and local>=140 and dist>=260:
                best = score
                result = dict(name=name,len=round(dist),local=round(local),pts=pts)
    return result

if __name__=='__main__':
    out = {}
    for c in json.loads(Path(sys.argv[1]).read_text()):
        x,z=int(c['x']),int(c['z'])
        r=route(x,z)
        if r:
            out[f'cell_{x}_{z}']=r
            print(x,z,r['name'],r['local'],r['len'],file=sys.stderr)
    print(json.dumps(out))
