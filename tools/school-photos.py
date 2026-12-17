"""Build local Mapillary reference sheets, never ship thumbnails in the game.

Run at repo root: python3 tools/school-photos.py path/to/mapillary_token [--gate]
Pillow + Node required. Each .json records the photo ID, direction and author.
Coordinates and headings only produce candidates. Review each image manually.
"""

import json
import math
import sys
import urllib.request
import io
import concurrent.futures as cf
import subprocess
from pathlib import Path
from PIL import Image

tok = Path(sys.argv[1]).read_text().strip()
P = Path("data/reconstruction/photos72")
gates = "--gate" in sys.argv
if gates:
    P = P / "gate"
P.mkdir(parents=True, exist_ok=True)


def fetch(url):
    return urllib.request.urlopen(
        urllib.request.Request(
            url,
            headers={"Authorization": "OAuth " + tok}
            if url.startswith("https://graph.mapillary.com/")
            else {},
        ),
        timeout=13,
    ).read()


def scan(row):
    i, name, x, z, u, v, gate = row
    if gates and gate:
        x, z = gate
    target = P / (i + ".json")
    if target.exists():
        return
    try:
        a, b = 13.36126 + x / 87586, 38.11572 - z / 110540
        box = f"{a-.00074},{b-.00059},{a+.00074},{b+.00059}"
        data = json.loads(
            fetch(
                "https://graph.mapillary.com/images?bbox="
                + box
                + "&fields=id,computed_geometry,computed_compass_angle,is_pano&limit=1300"
            )
        )["data"]
        opts = []
        for item in data:
            if (
                "computed_geometry" not in item
                or item.get("computed_compass_angle") is None
            ):
                continue
            A, B = item["computed_geometry"]["coordinates"][:2]
            X = (A - 13.36126) * 87586
            Z = (38.11572 - B) * 110540
            L = math.hypot(X - x, Z - z)
            if not 6 < L < 68:
                continue
            yaw = math.degrees(math.atan2(x - X, Z - z)) % 360
            turn = ((yaw - item["computed_compass_angle"] + 180) % 360) - 180
            if abs(turn) > 45 and not item.get("is_pano"):
                continue
            face = ((X - x) * u + (Z - z) * v) / L
            score = (
                abs(L - 24) * 0.56
                + max(0, 1 - face) * 25
                + (2 if item.get("is_pano") else abs(turn))
            )
            opts.append((score, item["id"], X, Z, yaw, turn, item.get("is_pano")))
        out = []
        for score, j, X, Z, yaw, turn, pano in sorted(opts):
            if any(math.hypot(m["x"] - X, m["z"] - Z) < 10 for m in out):
                continue
            try:
                meta = json.loads(
                    fetch(
                        "https://graph.mapillary.com/"
                        + j
                        + "?fields=thumb_1024_url,creator,thumb_2048_url"
                    )
                )
                im = Image.open(
                    io.BytesIO(
                        fetch(meta["thumb_2048_url" if pano else "thumb_1024_url"])
                    )
                ).convert("RGB")
                if pano:
                    w, h = im.size
                    mid = int((0.5 + turn / 360) * w)
                    crop = Image.new("RGB", (w // 4, w // 5))
                    for off in (-w, 0, w):
                        crop.paste(im, (off - mid + w // 8, w // 10 - h // 2))
                    im = crop
                im.thumbnail((590, 420))
                im.save(P / (i + ".jpg"), quality=91)
                out.append(
                    dict(
                        j=j,
                        x=round(X, 2),
                        z=round(Z, 2),
                        yaw=yaw,
                        turn=turn,
                        pano=pano,
                        author=(meta.get("creator") or {}).get("username", ""),
                    )
                )
                if len(out) >= 1:
                    break
            except Exception as e:
                print(i, "img", type(e).__name__, getattr(e, "code", ""))
        target.write_text(json.dumps(out))
        print(i, name, len(data), len(out), flush=True)
    except Exception as e:
        print("err", i, type(e).__name__, getattr(e, "code", ""), flush=True)


if __name__ == "__main__":
    js = """import {SCHOOLS} from './src/landmarks/schools-data.js';import {ADDITIONS} from './src/landmarks/school-additions.js';
 console.log(JSON.stringify([...SCHOOLS, ...ADDITIONS].filter(a=>a.k!='hosp').map(a=>[
   a.osm,a.n.join('|'),...(a.wall||[a.x,a.z,0,0]).slice(0,4),a.gate
 ])))"""
    sites = json.loads(
        subprocess.check_output(["node", "--input-type=module", "-e", js])
    )
    (P / "sites.json").write_text(json.dumps(sites, ensure_ascii=False))
    if gates and (P.parent / "evidence.json").exists():
        old = json.loads((P.parent / "evidence.json").read_text())
        sites = [
            r
            for r in sites
            if old.get(r[0], {}).get("status") != "verified"
            and r[-1]
            and math.dist(r[2:4], r[-1]) > 7
        ]
    with cf.ThreadPoolExecutor(6) as pool:
        list(pool.map(scan, sites))
