#!/usr/bin/env python3
"""Builds assets/canyon_town.json: the real streets, buildings and car parks of Twin Falls round the Snake River Canyon, for the canyon level.

Source: OpenStreetMap (ODbL, (c) OpenStreetMap contributors), through the Overpass API. Same area and game coordinates as make_canyon_land.py.
Run it from the repo root:  python3 tools/make_canyon_town.py [saved.json]
"""
import json, math, sys, urllib.request, urllib.parse
EX0, EY1, PX = 704301.1745030334, 4721036.9349332079, (715110.07342346269 - 704301.1745030334) / 1024
C0, C1, R0, R1 = 250, 1001, 60, 291
X0, Y1 = EX0 + C0 * PX, EY1 - R0 * PX
GAME_CELL, OC, OR = 10.5556 / 6 * 3, 170, 97
BB = '42.578,-114.5,42.612,-114.388'

def utm11(lat, lon):
    a, f, k0 = 6378137.0, 1 / 298.257223563, 0.9996
    e2 = f * (2 - f); ep2 = e2 / (1 - e2); la, lo, lo0 = math.radians(lat), math.radians(lon), math.radians(-117)
    N = a / math.sqrt(1 - e2 * math.sin(la) ** 2); T = math.tan(la) ** 2; C = ep2 * math.cos(la) ** 2; A = math.cos(la) * (lo - lo0)
    M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * la - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * math.sin(2 * la)
             + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * math.sin(4 * la) - (35 * e2 ** 3 / 3072) * math.sin(6 * la))
    x = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000
    y = k0 * (M + N * math.tan(la) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720))
    return x, y

def to_game(p):
    x, y = utm11(p['lat'], p['lon']); c, r = (x - X0) / PX, (Y1 - y) / PX
    return [round((c - OC) * GAME_CELL, 1), round((OR - r) * GAME_CELL, 1)]

def thin(pts, tol):   # Douglas-Peucker
    if len(pts) < 3: return pts
    (ax, az), (bx, bz) = pts[0], pts[-1]; dx, dz = bx - ax, bz - az; l = math.hypot(dx, dz) or 1; best, bi = 0, 0
    for i in range(1, len(pts) - 1):
        d = abs((pts[i][0] - ax) * dz - (pts[i][1] - az) * dx) / l
        if d > best: best, bi = d, i
    if best <= tol: return [pts[0], pts[-1]]
    return thin(pts[:bi + 1], tol)[:-1] + thin(pts[bi:], tol)

if __name__ == '__main__':
    if len(sys.argv) > 1: osm = json.load(open(sys.argv[1]))
    else:
        q = (f'[out:json][timeout:120];(way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"]({BB});'
             f'way["building"]({BB});relation["building"]({BB});way["amenity"="parking"]({BB});'
             f'node["highway"="traffic_signals"]({BB});node["name"]["shop"]({BB});node["name"]["amenity"~"^(restaurant|fast_food|cafe|bank|fuel|cinema|pharmacy)$"]({BB});node["name"]["tourism"~"^(hotel|motel|information|attraction)$"]({BB}););out geom;')
        osm = json.loads(urllib.request.urlopen(urllib.request.Request('https://overpass-api.de/api/interpreter', data=urllib.parse.urlencode({'data': q}).encode(),
                                                                       headers={'User-Agent': 'canyon-level-builder'}), timeout=180).read())
    roads, blds, lots, sigs = [], [], [], []
    BX0, BX1, BZ0, BZ1 = (0 - OC) * GAME_CELL + 6, (750 - OC) * GAME_CELL - 6, (OR - 230) * GAME_CELL + 6, OR * GAME_CELL - 6   # the level's ground
    inb = lambda p: BX0 < p[0] < BX1 and BZ0 < p[1] < BZ1
    shops = []
    def ring(e):   # a building made of several outline pieces: join the outer ones end to end
        segs = [[(p['lat'], p['lon']) for p in m['geometry']] for m in e.get('members', []) if m.get('role') != 'inner' and m.get('geometry')]
        if not segs: return None
        out = segs.pop(0)
        while segs and out[0] != out[-1]:
            for i, sg in enumerate(segs):
                if sg[0] == out[-1]: out += sg[1:]; segs.pop(i); break
                if sg[-1] == out[-1]: out += sg[::-1][1:]; segs.pop(i); break
            else: break
        return [{'lat': a, 'lon': b} for a, b in out]
    for e in osm['elements']:
        t = e.get('tags', {}); g = e.get('geometry') or (ring(e) if e['type'] == 'relation' else None)
        if e['type'] == 'node':
            if t.get('highway') == 'traffic_signals':
                q = to_game(e)
                if inb(q) and all(math.hypot(q[0] - o[0], q[1] - o[1]) > 12 for o in sigs): sigs.append([round(q[0], 1), round(q[1], 1)])   # one set of lights per junction
            elif t.get('name'): shops.append((to_game(e), t['name'], t.get('shop') or t.get('amenity') or t.get('tourism')))
            continue
        if not g: continue
        pts = [to_game(p) for p in g]
        if 'highway' in t:
            base = {'k': t['highway'].replace('_link', '')}
            for a, b in (('n', 'name'), ('l', 'lanes'), ('s', 'service'), ('o', 'oneway'), ('b', 'bridge')):
                if t.get(b): base[a] = t[b]
            run = []   # keep the stretches that are on the level's ground
            for q in pts + [None]:
                if q is not None and inb(q): run.append(q); continue
                if len(run) > 1: roads.append(dict(base, p=thin(run, .6)))
                run = []
        elif 'building' in t:
            pts = thin(pts[:-1], .4)
            if len(pts) < 3 or not all(inb(q) for q in pts): continue
            b = {'p': pts, 'k': t.get('shop') or t.get('amenity') or t.get('tourism') or t.get('building')}
            for a, k in (('n', 'name'), ('lv', 'building:levels')):
                if t.get(k): b[a] = t[k]
            blds.append(b)
        else:
            pts = thin(pts[:-1], .5)
            if len(pts) >= 3 and all(inb(q) for q in pts): lots.append(pts)
    def inside(q, poly):
        c = False; n = len(poly)
        for i in range(n):
            (ax, az), (bx, bz) = poly[i], poly[(i + 1) % n]
            if (az > q[1]) != (bz > q[1]) and q[0] < (bx - ax) * (q[1] - az) / (bz - az) + ax: c = not c
        return c
    for q, name, kind in shops:   # a shop mapped as a point names the building it stands in
        for b in blds:
            if inside(q, b['p']):
                if not b.get('n'): b['n'] = name; b['k'] = kind if b['k'] in ('yes', 'retail', 'commercial') else b['k']
                elif name != b['n'] and len(b.setdefault('ns', [])) < 5 and name not in b['ns']: b['ns'].append(name)
                break
    json.dump({'roads': roads, 'buildings': blds, 'lots': lots, 'signals': sigs, 'source': 'OpenStreetMap contributors (ODbL)'}, open('assets/canyon_town.json', 'w'), separators=(',', ':'))
    print('assets/canyon_town.json', len(roads), 'roads ·', len(blds), 'buildings ·', len(lots), 'car parks')
