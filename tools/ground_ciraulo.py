"""Verify Via Ciraulo and Via Papa Giovanni XXIII, or --apply after a fresh bake.

The two roads straddle a steep bank. Smooth the shared 5 m cells without
moving the perimeter or changing building heights by more than 10 cm.
"""

import argparse
import json
import math
from pathlib import Path

from ground_luparello import fit_grade, profile
from ground_monreale import weights, height


def zone(x, z):
    u = min(1, max(0, ((x + 4086) * 46 - (z - 5817) * 30) / (46**2 + 30**2)))
    return math.hypot(x + 4086 - 46 * u, z - 5817 + 30 * u) / 22


def process(folder, apply):
    path = folder / "-9_11.json"
    raw = path.read_text()
    tile = json.loads(raw)
    g = tile["near"]
    assert (g["x0"], g["z0"], g["s"], g["nx"], g["nz"]) == (-4500, 5500, 5, 101, 101)
    roads = [
        r
        for r in tile["roads"]
        if r.get("n") == "Via Ciraulo"
        or any(zone(x, z) < 1.4 for x, z in zip(r["p"][::2], r["p"][1::2]))
    ]
    limits = {
        "Via Ciraulo": (0.27, 0.29, 0.61),
        "Via Papa Giovanni XXIII": (0.27, 0.32, 0.73),
        None: (0.46, 0.61, 0.38),
    }
    assert len(roads) == 3 and {r.get("n") for r in roads} == limits.keys()

    def grades(h):
        return [
            value - bound
            for r in roads
            for value, bound in zip(profile(g, h, r, zone), limits[r.get("n")])
        ]

    old = g["h"]
    before = grades(old)
    if max(before) <= 0:
        return
    if not apply:
        raise SystemExit("Check the bank between the two lanes.")
    fixed, idx = fit_grade(dict(tile, roads=roads), zone, 1.5)
    for i in idx:
        assert 0 < i % 101 < 100 and 0 < i // 101 < 100
        fixed[i] = round(fixed[i], 1)
        assert abs(fixed[i] - old[i]) <= 1.05
    after = grades(fixed)
    assert max(after) <= 0 and all(b <= a for a, b in zip(before, after))
    for b in tile["buildings"]:
        for x, z in zip(b["p"][::2], b["p"][1::2]):
            w = weights(g, x, z)
            assert abs(height(old, w) - height(fixed, w)) < 0.1
    g["h"] = fixed
    text = raw.replace(
        json.dumps(old, separators=(",", ":")),
        json.dumps(fixed, separators=(",", ":")),
        1,
    )
    assert json.loads(text) == tile
    path.write_text(text)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--tiles",
        type=Path,
        default=Path(__file__).resolve().parents[1] / "world/tiles",
    )
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    process(args.tiles, args.apply)
