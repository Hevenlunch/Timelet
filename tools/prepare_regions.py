"""Pack AreaCity's free level-3 CSV into a compact spatial index."""

import csv
import json
from pathlib import Path
import sys

from shapely.geometry import Polygon
from shapely.validation import make_valid

csv.field_size_limit(100_000_000)
source = Path(sys.argv[1])
target = Path(sys.argv[2])
target.parent.mkdir(parents=True, exist_ok=True)

def polygon_rings(geometry):
    if geometry.geom_type == 'Polygon':
        yield geometry.exterior.coords
    elif hasattr(geometry, 'geoms'):
        for part in geometry.geoms:
            yield from polygon_rings(part)

rows = []
with source.open(encoding='utf-8-sig', newline='') as handle:
    for row in csv.DictReader(handle):
        rings = []
        for raw in row['polygon'].split(';'):
            if not raw or raw == 'EMPTY':
                continue
            points = [tuple(map(float, pair.split())) for pair in raw.split(',')]
            if len(points) < 3:
                continue
            polygon = Polygon(points)
            # Simplification leaves the original place labels unchanged.
            simplified = polygon.simplify(0.003, preserve_topology=True)
            if not simplified.is_valid:
                simplified = make_valid(simplified)
            for coords in polygon_rings(simplified):
                ring = [round(component, 4) for point in list(coords)[:-1] for component in point]
                if len(ring) >= 6:
                    rings.append(ring)
        if not rings:
            continue
        xs = [x for ring in rings for x in ring[::2]]
        ys = [y for ring in rings for y in ring[1::2]]
        bounds = [min(xs), min(ys), max(xs), max(ys)]
        names = list(dict.fromkeys(name for name in row['ext_path'].split() if name not in ('市辖区', '县')))
        rows.append([int(row['deep']), names, bounds, rings])
target.write_text(json.dumps(rows, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(len(rows), target.stat().st_size)

