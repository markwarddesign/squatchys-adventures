#!/usr/bin/env python3
"""Adds the real footpaths (the Canyon Rim Trail and the rest) and viewpoints to assets/canyon_town.json, as 'paths' and 'views'.

Source: OpenStreetMap (ODbL, (c) OpenStreetMap contributors), through the Overpass API. Same area and game coordinates as make_canyon_town.py.
Run it from the repo root:  python3 tools/make_canyon_paths.py [saved.json]
"""
import json, sys, urllib.request, urllib.parse, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_canyon_town import BB, to_game, thin, GAME_CELL, OC, OR

if __name__ == '__main__':
    if len(sys.argv) > 1: osm = json.load(open(sys.argv[1]))
    else:
        q = (f'[out:json][timeout:120];(way["highway"~"^(footway|path|cycleway|pedestrian|steps)$"]({BB});node["tourism"="viewpoint"]({BB});way["tourism"="viewpoint"]({BB}););out geom;')
        osm = json.loads(urllib.request.urlopen(urllib.request.Request('https://overpass-api.de/api/interpreter', data=urllib.parse.urlencode({'data': q}).encode(),
                                                                       headers={'User-Agent': 'canyon-level-builder'}), timeout=180).read())
        json.dump(osm, open('/tmp/canyon_paths_osm.json', 'w')) if os.environ.get('KEEP') else None
    BX0, BX1, BZ0, BZ1 = (0 - OC) * GAME_CELL + 6, (750 - OC) * GAME_CELL - 6, (OR - 230) * GAME_CELL + 6, OR * GAME_CELL - 6
    inb = lambda p: BX0 < p[0] < BX1 and BZ0 < p[1] < BZ1
    paths, views = [], []
    for e in osm['elements']:
        t = e.get('tags', {})
        if e['type'] == 'node':
            p = to_game(e)
            if inb(p): views.append({'p': p, **({'n': t['name']} if t.get('name') else {})})
            continue
        g = e.get('geometry')
        if not g: continue
        pts = [to_game(p) for p in g]
        if t.get('tourism') == 'viewpoint':
            cx, cz = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
            if inb([cx, cz]): views.append({'p': [round(cx, 1), round(cz, 1)], 'o': thin(pts, .4), **({'n': t['name']} if t.get('name') else {})})
            continue
        run = []
        def flush():
            if len(run) > 1:
                d = {'p': thin(run[:], .5), 'k': t['highway']}
                for a, b in (('name', 'n'), ('surface', 's'), ('bridge', 'br'), ('tunnel', 'tu'), ('layer', 'ly'), ('footway', 'f'), ('covered', 'cv')):
                    if t.get(a): d[b] = t[a]
                paths.append(d)
        for p in pts:
            if inb(p): run.append(p)
            else: flush(); run = []
        flush()
    d = json.load(open('assets/canyon_town.json')); d['paths'], d['views'] = paths, views
    json.dump(d, open('assets/canyon_town.json', 'w'), separators=(',', ':'))
    print(len(paths), 'paths,', len(views), 'viewpoints')
