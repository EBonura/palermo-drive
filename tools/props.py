"""Fetch street furniture from OpenStreetMap (Overpass) and write props-data.js.

Output is window.PALERMO_PROPS = {...} in the same local metre coordinates as palermo-data.js
(x east, z south, centred on Quattro Canti). Raw dump goes to data/props_osm.json.

Usage: python3 -I tools/props.py            (fetches, then bakes)
       python3 -I tools/props.py --offline  (re-bake from data/props_osm.json)
"""
import json
import math
import os
import re
import sys
import time
import urllib.parse
import urllib.request

LAT0, LON0 = 38.11572, 13.36126
KX = math.cos(math.radians(LAT0)) * 111320.0
KZ = 110540.0
BB = "38.1060,13.3500,38.1240,13.3730"  # s, w, n, e (same as bake.py BBOX)
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
RAW = os.path.join(ROOT, "data", "props_osm.json")
OUT = os.path.join(ROOT, "props-data.js")

QUERY = f"""[out:json][timeout:120];
(
  node["natural"="tree"]({BB});
  way["natural"="tree_row"]({BB});
  node["highway"="street_lamp"]({BB});
  node["amenity"~"^(waste_disposal|waste_basket|recycling|bench|fountain|drinking_water|bicycle_parking|motorcycle_parking|parking_entrance|parking_meter|taxi|post_box|telephone|bicycle_rental|atm|fuel|marketplace|vending_machine|clock)$"]({BB});
  node["vending"="parking_tickets"]({BB});
  way["amenity"~"^(parking|fountain|marketplace|bicycle_parking|motorcycle_parking)$"]({BB});
  node["man_made"]({BB});
  node["barrier"~"^(bollard|cycle_barrier|gate|lift_gate|block)$"]({BB});
  way["barrier"~"^(fence|wall|guard_rail|handrail|bollard)$"]({BB});
  node["highway"~"^(crossing|bus_stop|traffic_signals|stop|give_way|speed_camera)$"]({BB});
  node["traffic_sign"~"^IT:"]({BB});
  node["public_transport"~"^(platform|stop_position)$"]({BB});
  node["shop"]({BB});
  node["amenity"~"^(cafe|bar|restaurant|ice_cream|pub|fast_food)$"]({BB});
  node["tourism"~"^(artwork|attraction|viewpoint|information)$"]({BB});
  node["memorial"]({BB});
  node["historic"]({BB});
  node["leisure"~"^(playground|fitness_station)$"]({BB});
  node["emergency"="fire_hydrant"]({BB});
);
out body;
>;
out skel qt;
"""


def proj(lat, lon):
    return round((lon - LON0) * KX, 1), round(-(lat - LAT0) * KZ, 1)


def fetch():
    data = urllib.parse.urlencode({"data": QUERY}).encode()
    last = None
    for url in ("https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"):
        for attempt in range(3):
            try:
                req = urllib.request.Request(url, data=data, headers={"User-Agent": "palermo-drive-prototype/0.1 (props)"})
                with urllib.request.urlopen(req, timeout=180) as r:
                    raw = r.read()
                json.loads(raw)
                open(RAW, "wb").write(raw)
                return
            except Exception as e:  # noqa: BLE001
                last = e
                print("fetch failed", url, e, file=sys.stderr)
                time.sleep(5 * (attempt + 1))
    raise SystemExit(f"Overpass failed: {last}")


SIGN_CODES = {
    "stop": ("priority.stop", None), "stop_sign": ("priority.stop", None),
    "37": ("priority.stop", None), "ii_37": ("priority.stop", None), "fig_ii_37": ("priority.stop", None),
    "give_way": ("priority.give-way", None), "giveway": ("priority.give-way", None), "yield": ("priority.give-way", None),
    "36": ("priority.give-way", None), "ii_36": ("priority.give-way", None), "fig_ii_36": ("priority.give-way", None),
    "no_entry": ("prohibition.no-entry", None), "noentry": ("prohibition.no-entry", None),
    "divieto_di_accesso": ("prohibition.no-entry", None), "47": ("prohibition.no-entry", None), "ii_47": ("prohibition.no-entry", None),
    "no_parking": ("prohibition.no-parking", None), "divieto_di_sosta": ("prohibition.no-parking", None),
    "ii_74": ("prohibition.no-parking", None), "fig_ii_74": ("prohibition.no-parking", None),
    "no_stopping": ("prohibition.no-stopping", None), "no_stop": ("prohibition.no-stopping", None),
    "divieto_di_fermata": ("prohibition.no-stopping", None), "75": ("prohibition.no-stopping", None),
    "ii_75": ("prohibition.no-stopping", None), "fig_ii_75": ("prohibition.no-stopping", None),
    "no_vehicles": ("prohibition.no-vehicles", None), "vehicles_prohibited": ("prohibition.no-vehicles", None),
    "divieto_di_transito": ("prohibition.no-vehicles", None), "46": ("prohibition.no-vehicles", None),
    "ii_46": ("prohibition.no-vehicles", None), "fig_ii_46": ("prohibition.no-vehicles", None),
    "no_overtaking": ("prohibition.no-overtaking", None), "overtaking_prohibited": ("prohibition.no-overtaking", None),
    "48": ("prohibition.no-overtaking", None), "ii_48": ("prohibition.no-overtaking", None), "fig_ii_48": ("prohibition.no-overtaking", None),
    "end_speed_limit": ("prohibition.end-speed-limit", None), "speed_limit_end": ("prohibition.end-speed-limit", None),
    "end_of_speed_limit": ("prohibition.end-speed-limit", None), "fine_limite_velocita": ("prohibition.end-speed-limit", None),
    "71": ("prohibition.end-speed-limit", None), "ii_71": ("prohibition.end-speed-limit", None), "fig_ii_71": ("prohibition.end-speed-limit", None),
    "turn_left": ("mandatory.left", None), "mandatory_left": ("mandatory.left", None),
    "turn_right": ("mandatory.right", None), "mandatory_right": ("mandatory.right", None),
    "straight_ahead": ("mandatory.straight", None), "mandatory_straight": ("mandatory.straight", None),
    "keep_left": ("mandatory.keep-left", None), "keep_right": ("mandatory.keep-right", None),
    "roundabout": ("mandatory.roundabout", None), "rotatoria": ("mandatory.roundabout", None),
    "pedestrian_crossing": ("warning.pedestrian-crossing", None), "attraversamento_pedonale": ("warning.pedestrian-crossing", None),
    "ii_13": ("warning.pedestrian-crossing", None), "fig_ii_13": ("warning.pedestrian-crossing", None),
    "parking": ("information.parking", None), "parking_sign": ("information.parking", None),
    "bus_stop": ("information.bus-stop", None), "busstop": ("information.bus-stop", None),
    "one_way": ("information.one-way", None), "oneway": ("information.one-way", None), "senso_unico": ("information.one-way", None),
}

PROP_TAGS = (("species", "sp"), ("genus", "ge"), ("leaf_type", "lt"), ("leaf_cycle", "lc"), ("height", "h"),
             ("name", "n"), ("shop", "shop"), ("direction", "dir"), ("lamp_mount", "mount"), ("support", "support"),
             ("denotation", "den"), ("crossing", "cr"), ("traffic_signals", "ts"), ("lamp_type", "ltype"),
             ("waste", "waste"), ("backrest", "back"), ("seats", "seats"), ("capacity", "cap"),
             ("artwork_type", "art"), ("amenity", "am"), ("outdoor_seating", "out"), ("memorial", "mem"),
             ("tourism", "tour"), ("man_made", "mm"))


def sign_data(tags):
    """Return compact catalog/provenance fields for an explicitly mapped Italian sign node."""
    highway = tags.get("highway")
    sid = None
    raw = ""
    speed = None
    value = tags.get("traffic_sign") or ""
    raw = f"traffic_sign={value}" if value else ""
    for token in value.split(";"):
        code = token.strip()
        if code[:3].upper() != "IT:":
            continue
        code = code[3:].lower()
        normalized = re.sub(r"[^a-z0-9]+", "_", code).strip("_")
        normalized = re.sub(r"^(?:figura_|fig_)", "", normalized)
        match = re.fullmatch(r"(?:speed_limit_|limit_)?(\d{1,3})(?:_?kmh|_?km_h)?", normalized)
        if match:
            value = int(match.group(1))
            if 5 <= value <= 150 and value % 5 == 0:
                sid, speed = "prohibition.speed-limit", value
                break
        mapped = SIGN_CODES.get(normalized)
        if mapped:
            sid = mapped[0]
            break
    if not sid:
        sid = {"stop": "priority.stop", "give_way": "priority.give-way"}.get(highway)
        if sid:
            raw = f"highway={highway}"
    if not sid:
        return None
    out = {"sid": sid, "tag": raw, "prov": "mapped"}
    if speed is not None:
        out["v"] = speed
    return out


def kind_of(t):
    """Map OSM tags to one of our prop kinds, or None."""
    n = t.get("natural")
    if n == "tree":
        return "tree"
    h = t.get("highway")
    if sign_data(t):
        return "sign"
    if h == "street_lamp":
        return "lamp"
    if h == "crossing":
        return "crossing"
    if h in ("bus_stop",) or t.get("public_transport") == "platform":
        return "busstop"
    if h == "traffic_signals":
        return "signal"
    a = t.get("amenity")
    if a == "parking_meter" or t.get("vending") == "parking_tickets":
        return "meter"
    if a in ("waste_disposal", "recycling"):
        return "bin_big"
    if a == "waste_basket":
        return "bin_small"
    if a == "bench":
        return "bench"
    if a == "fountain":
        return "fountain"
    if a == "drinking_water":
        return "water"
    if a in ("bicycle_parking", "motorcycle_parking"):
        return "bikepark"
    if a in ("cafe", "bar", "restaurant", "ice_cream", "pub", "fast_food"):
        return "cafe"
    if a == "post_box":
        return "postbox"
    if a == "telephone":
        return "phone"
    if a == "fuel":
        return "fuel"
    if t.get("emergency") == "fire_hydrant":
        return "hydrant"
    b = t.get("barrier")
    if b in ("bollard", "block", "cycle_barrier", "lift_gate"):
        return "bollard"
    if t.get("tourism") == "artwork" or t.get("memorial") or t.get("historic") in ("memorial", "monument", "wayside_cross", "wayside_shrine"):
        return "monument"
    if t.get("man_made") in ("flagpole", "street_cabinet", "surveillance", "utility_pole", "pole"):
        return t["man_made"]
    if t.get("shop"):
        return "shop"
    return None


def node_item(e):
    """Normalize one OSM node to the compact props-data/tile item schema."""
    if e.get("type") != "node":
        return None
    tags = e.get("tags")
    if not tags:
        return None
    kind = kind_of(tags)
    if not kind:
        return None
    lat, lon = e.get("lat"), e.get("lon")
    if lat is None or lon is None:
        return None
    x, z = proj(lat, lon)
    item = {"k": kind, "x": x, "z": z}
    for source, target in PROP_TAGS:
        if tags.get(source):
            item[target] = tags[source]
    if kind == "sign":
        sign = sign_data(tags)
        oid = e.get("id")
        if not sign or oid is None:
            return None
        item.update(sign)
        item["oid"] = oid
    elif kind == "meter":
        oid = e.get("id")
        if oid is None:
            return None
        item.update(oid=oid, prov="mapped")
    return item


def node_items(elements):
    """Yield normalized nodes while keeping the first occurrence of each mapped sign or meter ID."""
    seen_ids = set()
    for element in elements:
        item = node_item(element)
        if not item:
            continue
        if item["k"] in ("sign", "meter"):
            oid = item["oid"]
            if oid in seen_ids:
                continue
            seen_ids.add(oid)
        yield item


def main():
    if "--offline" not in sys.argv:
        fetch()
    els = json.load(open(RAW))["elements"]
    nodes = {e["id"]: e for e in els if e["type"] == "node"}
    out = {"attribution": "Street furniture: OpenStreetMap contributors, ODbL", "items": [], "areas": [], "counts": {}}
    counts = out["counts"]
    for it in node_items(els):
        out["items"].append(it)
        counts[it["k"]] = counts.get(it["k"], 0) + 1

    for e in els:
        t = e.get("tags")
        if not t:
            continue
        if e["type"] == "way":
            a = t.get("amenity")
            pts = [proj(nodes[n]["lat"], nodes[n]["lon"]) for n in e.get("nodes", []) if n in nodes]
            if len(pts) < 2:
                continue
            flat = [c for p in pts for c in p]
            if t.get("natural") == "tree_row":
                out["areas"].append({"k": "tree_row", "p": flat})
                counts["tree_row"] = counts.get("tree_row", 0) + 1
            elif a in ("parking", "bicycle_parking", "motorcycle_parking"):
                out["areas"].append({"k": "parking" if a == "parking" else "bikepark", "p": flat,
                                     "ptype": t.get("parking", ""), "access": t.get("access", ""), "cap": t.get("capacity", "")})
                counts["parking_area"] = counts.get("parking_area", 0) + 1
            elif a == "marketplace":
                out["areas"].append({"k": "market", "p": flat})
                counts["market_area"] = counts.get("market_area", 0) + 1
            elif a == "fountain":
                out["areas"].append({"k": "fountain", "p": flat})
                counts["fountain_area"] = counts.get("fountain_area", 0) + 1
            elif t.get("barrier") in ("fence", "guard_rail", "handrail", "bollard"):
                out["areas"].append({"k": "fence", "p": flat, "b": t["barrier"]})
                counts["fence"] = counts.get("fence", 0) + 1
    with open(OUT, "w") as f:
        f.write("window.PALERMO_PROPS = " + json.dumps(out, separators=(",", ":"), ensure_ascii=False) + ";\n")
    print("wrote", OUT, counts)


if __name__ == "__main__":
    main()
