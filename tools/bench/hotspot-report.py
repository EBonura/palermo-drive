"""Validate and compare a frozen set of production and staging drives."""
import csv
import json
import math
import sys
from pathlib import Path


def summary(gaps):
    return (round(1000 * len(gaps) / sum(gaps), 2),
            round(sorted(gaps)[math.ceil(len(gaps) * .95) - 1], 2))


def report(folder, keys):
    routes = json.loads((folder / 'routes.json').read_text())
    field = {(int(c['x']), int(c['z'])): c for c in json.loads((folder / 'cells.json').read_text())}
    writer = csv.writer(sys.stdout)
    writer.writerow(['road', 'x', 'z', 'phone_visits', 'field_fps', 'prod_fps', 'prod_p95_ms',
                     'stg_fps', 'stg_p95_ms', 'fps_delta', 'stg_building_checks', 'canvas_pixels'])
    pooled = [[], []]
    checks = 0
    for key in keys:
        _, x, z = key.split('_')
        cell = int(x), int(z)
        pair = []
        for i, site in enumerate(('production', 'staging')):
            run = json.loads((folder / f'{site}-{key}' / 'pace.json').read_text())
            quality = run['buildings']
            if (run['route'] != key or run['why'] != 'end of route' or run['errors']
                    or not quality['checked'] or quality['missingBase'] or quality['missingDetail']
                    or not any((a // 500, b // 500) == cell for a, b, *_ in run['samples'])):
                raise ValueError(f'Incomplete drive or missing geometry in {site} {key}')
            profile = [run[p] for p in ('phone','cpu','dpr','net','speed','nitro','pixels','seed')]
            if i and profile != baseline:
                raise ValueError(f'Unmatched benchmark settings in {key}')
            baseline = profile
            pooled[i].extend(run['intervals'])
            pair.extend(summary(run['intervals']))
        checks += quality['checked']
        writer.writerow([routes[key]['name'], x, z, field[cell]['visits'], field[cell]['fps'],
                         *pair, round(pair[2]-pair[0], 2), quality['checked'], run['pixels']])
    a, b = map(summary, pooled)
    writer.writerow(['All measured intervals', '', '', '', '', *a, *b, round(b[0]-a[0], 2), checks, ''])


if __name__ == '__main__':
    report(Path(sys.argv[1]), sys.argv[2:])
