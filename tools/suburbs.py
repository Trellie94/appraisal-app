#!/usr/bin/env python3
"""Turns the City of Cape Town "Official Planning Suburbs" GeoJSON download into the small
file the map loads (data/suburbs.json): tidy names, area in hectares, simplified outlines.

Usage: python3 tools/suburbs.py Official_Planning_Suburbs.geojson data/suburbs.json
"""
import json, math, re, sys

TOL = 0.00008      # simplification tolerance in degrees, about 8 m
KEEP_UPPER = {'NU', 'CBD'}


def ring_area_m2(ring):
    lat0 = math.radians(sum(p[1] for p in ring) / len(ring))
    k, s = math.cos(lat0), 0.0
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        s += math.radians(x1) * k * math.radians(y2) - math.radians(x2) * k * math.radians(y1)
    return abs(s) / 2 * 6371008.8 ** 2


def title(name):
    t = ' '.join(w if w in KEEP_UPPER else w.capitalize() for w in name.strip().split())
    return re.sub(r"(['\-/(])([a-z])", lambda m: m.group(1) + m.group(2).upper(), t)


def simplify(pts, tol):
    """Douglas-Peucker on an open line of points."""
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        (x1, y1), (x2, y2) = pts[a], pts[b]
        dx, dy = x2 - x1, y2 - y1
        L = dx * dx + dy * dy
        best, at = -1.0, -1
        for i in range(a + 1, b):
            px, py = pts[i]
            if L == 0:
                d = (px - x1) ** 2 + (py - y1) ** 2
            else:
                t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / L))
                d = (px - x1 - t * dx) ** 2 + (py - y1 - t * dy) ** 2
            if d > best:
                best, at = d, i
        if best > tol * tol:
            keep[at] = True
            stack += [(a, at), (at, b)]
    return [p for p, k in zip(pts, keep) if k]


def simplify_ring(ring, tol):
    pts = [(p[0], p[1]) for p in ring]
    if pts[0] == pts[-1]:
        pts = pts[:-1]
    if len(pts) < 4:
        return None
    # Split the closed ring at its two furthest-apart-ish points so both halves simplify well.
    far = max(range(len(pts)), key=lambda i: (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2)
    out = simplify(pts[:far + 1], tol)[:-1] + simplify(pts[far:] + [pts[0]], tol)
    if len(out) < 4:
        return None
    return [[round(x, 5), round(y, 5)] for x, y in out]


def main(src, dst):
    data = json.load(open(src))
    feats, before, after = [], 0, 0
    for f in data['features']:
        g = f['geometry']
        polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        area, out = 0.0, []
        for poly in polys:
            rings = [[p[:2] for p in r] for r in poly]
            area += ring_area_m2(rings[0]) - sum(ring_area_m2(h) for h in rings[1:])
            before += sum(len(r) for r in rings)
            outer = simplify_ring(rings[0], TOL)
            if not outer:
                continue
            new = [outer] + [h for h in (simplify_ring(r, TOL) for r in rings[1:]) if h]
            after += sum(len(r) for r in new)
            out.append(new)
        if out:
            feats.append({'type': 'Feature', 'properties': {'n': title(f['properties']['OFC_SBRB_NAME']), 'ha': round(area / 1e4, 1)},
                          'geometry': {'type': 'MultiPolygon', 'coordinates': out}})
    feats.sort(key=lambda f: f['properties']['n'])
    json.dump({'type': 'FeatureCollection', 'features': feats}, open(dst, 'w'), separators=(',', ':'))
    print(f'{len(feats)} suburbs, {before} -> {after} points, total {sum(f["properties"]["ha"] for f in feats) / 100:.0f} km2')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
