# Step 3 of tools/schools_bake.py: src/landmarks/schools-data.js and src/buildings/schools-ids.js (schools, then the hospitals of step 5).
import json, sys
s = json.load(open(sys.argv[1])); out = []
for r in s:
    o = {'k': r['kind'], 'n': r['names'], 'x': r['x'], 'z': r['z'], 'osm': r['osm'][0]}
    if r['ground']: o['gr'] = 1
    for k in ('gate', 'road', 'rdir', 'rw', 'wall', 'bh', 'street', 'rail', 'rk', 'wb', 'dropF'):
        if k in r: o[k] = r[k]
    if r.get('tags', {}).get('operator:type') == 'private' or 'parit' in str(r.get('tags', {}).get('operator', '')).lower(): o['pv'] = 1
    out.append(o)
# the hospitals (tools/schools_bake.py step 4, hospitals_data.py): already in this shape
if len(sys.argv) > 4: out += json.load(open(sys.argv[4]))
hdr = ("// Every school, kindergarten, liceo, istituto and university site of the map, and the hospitals (k hosp, ps [x,z,nx,nz,len] the front of the pronto soccorso), baked by tools/schools_bake.py from the OSM extract (data/city/isole-latest.osm.pbf)\n"
       "// and the world tiles: k kind (school | asilo | uni | music), n names, x z site centre, gr 1 for a site OSM maps as grounds (amenity on the plot, not the building),\n"
       "// gate [x,z] the point of the site nearest its street, road [x,z] the street there, rdir its direction, rw its width, wall [x,z,nx,nz,len] the street front of the main building,\n"
       "// bh its height, wb its building id, rail the outline runs that get a school railing (not along a building or an OSM fence already drawn), dropF {tile: first points} of the OSM fences along the outline that the railing replaces, osm the first OSM id. Generated: do not edit by hand.\n")
open(sys.argv[2], 'w').write(hdr + 'export const SCHOOLS = [\n' + ',\n'.join(json.dumps(o, ensure_ascii=False, separators=(',', ':')) for o in out) + '\n];\n')

# the buildings of the school and kindergarten plots, for src/buildings/buildings.js (school ground floors)
sites = json.load(open(sys.argv[1]))
ids = sorted({i for x in sites for i in x['bids'] if x['kind'] != 'uni'} | ({i for x in json.load(open(sys.argv[5])) for i in x['bids']} if len(sys.argv) > 5 else set()))
open(sys.argv[3], 'w').write("// The world tiles' buildings that stand on a school, kindergarten or hospital plot (src/landmarks/schools-data.js, tools/schools_bake.py): src/buildings/buildings.js gives them school ground floors\n// (windows, doors, blank wall: no shops or garages). Generated: do not edit by hand.\nexport const SCHOOL_IDS = new Set(" + json.dumps(ids, separators=(',', ':')) + ");\n")
