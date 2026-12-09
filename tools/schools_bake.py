"""Every school of the map, for src/landmarks/lmc-schools.js. Run from the repo root (needs osmium and shapely):
    python3 tools/schools_bake.py
1. tools/schools_extract.py: every education feature of data/city/isole-latest.osm.pbf inside the world's bbox (amenity school/kindergarten/college/university/
   music_school/childcare, building school/university/college/kindergarten), nodes and areas, in game metres -> data/schools_osm.json
2. tools/schools_sites.py: groups them into sites (a plot OSM maps as grounds takes the buildings and nodes inside it; same-named buildings within 25 m join),
   ties each to the world tiles' buildings, finds its street, gate, the street front of its main building, the railing runs and the OSM fences they replace -> data/schools_sites.json
4. the hospitals the same way (schools_extract_hosp.py, schools_sites.py), then schools_hospitals.py: the pronto soccorso front of each
5. tools/schools_data.py: writes src/landmarks/schools-data.js (schools and hospitals) and src/buildings/schools-ids.js
The world tiles must be baked first (the sites read their buildings, roads and fences)."""
import subprocess, sys, os
T = os.path.dirname(os.path.abspath(__file__))
run = lambda *a: subprocess.run([sys.executable, *a], check=True)
run(os.path.join(T, 'schools_extract.py'), 'data/city/isole-latest.osm.pbf', 'data/schools_osm.json')
run(os.path.join(T, 'schools_sites.py'), '.', 'data/schools_osm.json', 'data/schools_sites.json')
run(os.path.join(T, 'schools_extract_hosp.py'), 'data/city/isole-latest.osm.pbf', 'data/hosp_osm.json')
run(os.path.join(T, 'schools_sites.py'), '.', 'data/hosp_osm.json', 'data/hosp_sites.json')
run(os.path.join(T, 'schools_hospitals.py'), '.', 'data/hosp_sites.json', 'data/hosp_osm.json', 'data/hosp_entries.json')
run(os.path.join(T, 'schools_data.py'), 'data/schools_sites.json', 'src/landmarks/schools-data.js', 'src/buildings/schools-ids.js', 'data/hosp_entries.json', 'data/hosp_sites.json')
