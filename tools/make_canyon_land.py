#!/usr/bin/env python3
"""Builds assets/canyon_land.png and assets/canyon_golf.json: what the ground of the Snake River Canyon level is covered with, read from real data.

canyon_land.png: one pixel per cell of assets/canyon.bin (751 x 231, row 0 = north), a cartoon colour for each patch of ground.
  Source: USDA NAIP aerial photos (public domain), from the USGS National Map imagery service, over exactly the elevation grid's area.
  Each cell's patch of photo is sorted into a small cartoon palette (sage desert, dry grass, pale scree and dirt, dark lava rock,
  cottonwoods, lawns and fields, roofs and roads), so the game shows the real lay of the land without looking like a photo.
canyon_golf.json: the real Blue Lakes Country Club and Canyon Springs Golf Course, from OpenStreetMap (ODbL, (c) OpenStreetMap contributors):
  every hole's path (tee to pin), the courses' outlines, and the greens, tees, bunkers and ponds, in game coordinates. Fairways, greens, tees and bunkers are painted into canyon_land.png.

Run it from the repo root:  python3 tools/make_canyon_land.py [photo_cache_dir]   (needs Pillow; photo tiles are cached, default tools/.naip)
"""
import io, json, math, os, sys, time, urllib.request, urllib.parse
from PIL import Image, ImageDraw, ImageFilter

# the elevation grid (see make_canyon.py): UTM 11N, 10.5556 m cells, the crop C0..C1 x R0..R1 of a 1024 x 384 export
EX0, EY1, PX = 704301.1745030334, 4721036.9349332079, (715110.07342346269 - 704301.1745030334) / 1024
C0, C1, R0, R1 = 250, 1001, 60, 291
COLS, ROWS = C1 - C0, R1 - R0
X0, Y1 = EX0 + C0 * PX, EY1 - R0 * PX            # the crop's north-west corner
X1, Y0 = X0 + COLS * PX, Y1 - ROWS * PX
K = 4                                              # photo pixels per cell side (about 2.6 m)
W, H = COLS * K, ROWS * K
NX, NY = 8, 4                                      # photo tiles (the service is slow with big requests)
GAME_CELL, OC, OR = 10.5556 / 6 * 3, 170, 97       # the game's ground: CN.CELL, CN.OC, CN.OR in index.html
NAIP = 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage'

def tile_box(i, j):
    a, b, c, d = i * W // NX, (i + 1) * W // NX, j * H // NY, (j + 1) * H // NY
    return a, b, c, d

def fetch_tile(cache, i, j):
    f = os.path.join(cache, f'n{j}{i}.png')
    if os.path.exists(f): return Image.open(f).convert('RGB')
    a, b, c, d = tile_box(i, j)
    bbox = f'{X0 + a * PX / K},{Y1 - d * PX / K},{X0 + b * PX / K},{Y1 - c * PX / K}'
    url = f'{NAIP}?bbox={bbox}&bboxSR=32611&imageSR=32611&size={b - a},{d - c}&format=png&f=image'
    for t in range(8):
        try:
            r = urllib.request.urlopen(url, timeout=90).read()
            if r[:4] == b'\x89PNG':
                open(f, 'wb').write(r); print('photo tile', j, i); return Image.open(io.BytesIO(r)).convert('RGB')
        except Exception as e: print('retry', j, i, e)
        time.sleep(5 + t * 3)
    sys.exit(f'photo tile {j},{i} would not download: run again later')

def utm11(lat, lon):   # WGS84 to UTM zone 11N (Snyder's series), metres
    a, f, k0 = 6378137.0, 1 / 298.257223563, 0.9996
    e2 = f * (2 - f); ep2 = e2 / (1 - e2); la, lo, lo0 = math.radians(lat), math.radians(lon), math.radians(-117)
    N = a / math.sqrt(1 - e2 * math.sin(la) ** 2); T = math.tan(la) ** 2; C = ep2 * math.cos(la) ** 2; A = math.cos(la) * (lo - lo0)
    M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * la - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * math.sin(2 * la)
             + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * math.sin(4 * la) - (35 * e2 ** 3 / 3072) * math.sin(6 * la))
    x = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000
    y = k0 * (M + N * math.tan(la) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720))
    return x, y

def to_px(lat, lon):     # into photo pixels
    x, y = utm11(lat, lon); return (x - X0) / PX * K, (Y1 - y) / PX * K

def to_game(lat, lon):   # into game metres: +x east, +z north, Visitor Center at the origin
    x, y = utm11(lat, lon); c, r = (x - X0) / PX, (Y1 - y) / PX
    return round((c - OC) * GAME_CELL, 1), round((OR - r) * GAME_CELL, 1)

# the cartoon palette: name -> colour
PAL = {'sage': (168, 160, 102), 'dry': (196, 178, 122), 'pale': (214, 200, 160), 'dirt': (190, 160, 112), 'rock': (92, 82, 76), 'dark': (62, 56, 54),
       'trees': (66, 122, 52), 'lawn': (112, 182, 70), 'field': (146, 186, 78), 'plowed': (160, 128, 92), 'roof': (200, 196, 188), 'road': (128, 126, 122),
       'fairway': (104, 196, 72), 'green': (132, 220, 92), 'tee': (116, 206, 80), 'bunker': (236, 220, 174), 'pond': (58, 130, 130), 'rough': (88, 160, 60)}

def classify(px):
    """A cell's photo pixels -> a palette name."""
    n = len(px); g = dk = br = gy = 0; sr = sg = sb = 0
    for r, gg, b in px:
        sr += r; sg += gg; sb += b; l = (r + gg + b) / 3
        if gg > r + 6 and gg > b + 4 and gg > 60: g += 1
        if l < 62: dk += 1
        if l > 168: br += 1
        if max(r, gg, b) - min(r, gg, b) < 12 and 112 < l < 175: gy += 1
    r, gg, b = sr / n, sg / n, sb / n; l = (r + gg + b) / 3; vg = g / n
    if vg > .45:
        if l < 80: return 'trees'
        return 'lawn' if gg - r > 22 else 'field'
    if vg > .25 and l < 95: return 'trees'
    if dk / n > .5: return 'dark'
    if l < 92: return 'rock'
    if br / n > .5: return 'roof' if max(r, gg, b) - min(r, gg, b) < 20 else 'pale'
    if gy / n > .8: return 'road'
    if l > 150: return 'pale'
    if r - b > 42 and l < 135: return 'plowed'
    return 'dry' if l > 128 else 'sage'

if __name__ == '__main__':
    cache = sys.argv[1] if len(sys.argv) > 1 else 'tools/.naip'; os.makedirs(cache, exist_ok=True)
    photo = Image.new('RGB', (W, H))
    for j in range(NY):
        for i in range(NX):
            a, b, c, d = tile_box(i, j); photo.paste(fetch_tile(cache, i, j), (a, c))
    pix = photo.load()
    cls = [[classify([pix[cc * K + u, rr * K + v] for u in range(K) for v in range(K)]) for cc in range(COLS)] for rr in range(ROWS)]
    # smooth away specks: a cell takes its 3x3 neighbourhood's commonest kind, unless it is a strong kind (trees, lawns, roofs, roads)
    keep = {'trees', 'lawn', 'roof', 'field'}   # (roads are thin: a lone grey speck in the sagebrush is smoothed away)
    sm = [row[:] for row in cls]
    for rr in range(1, ROWS - 1):
        for cc in range(1, COLS - 1):
            if cls[rr][cc] in keep: continue
            cnt = {}
            for v in (-1, 0, 1):
                for u in (-1, 0, 1): k = cls[rr + v][cc + u]; cnt[k] = cnt.get(k, 0) + 1
            best = max(cnt, key=cnt.get)
            if cnt[best] >= 5: sm[rr][cc] = best
    # the golf courses from OpenStreetMap, painted over the photo at photo resolution, then shrunk with the rest
    q = '[out:json][timeout:60];(way["golf"](42.578,-114.5,42.612,-114.388);way["leisure"="golf_course"](42.578,-114.5,42.612,-114.388););out geom tags;'
    osm = json.loads(urllib.request.urlopen(urllib.request.Request('https://overpass-api.de/api/interpreter', data=urllib.parse.urlencode({'data': q}).encode(),
                                                                   headers={'User-Agent': 'squatchys-adventures map tool'}), timeout=120).read())
    golf = Image.new('L', (W, H), 0); dr = ImageDraw.Draw(golf); code = {'rough': 1, 'fairway': 2, 'tee': 3, 'green': 4, 'bunker': 5, 'pond': 6}
    holes = []; courses = {}; polys = {}
    order = ['golf_course', 'fairway', 'tee', 'green', 'water_hazard', 'bunker']
    for kind in order:
        for e in osm['elements']:
            t = e.get('tags', {}); k = 'golf_course' if t.get('leisure') == 'golf_course' else t.get('golf')
            if k != kind or 'geometry' not in e: continue
            pts = [to_px(p['lat'], p['lon']) for p in e['geometry']]
            if kind == 'golf_course':
                courses[t.get('name', '')] = [to_game(p['lat'], p['lon']) for p in e['geometry'][::max(1, len(e['geometry']) // 40)]]
                dr.polygon(pts, fill=code['rough']); continue
            dr.polygon(pts, fill=code['pond' if kind == 'water_hazard' else kind])
            if kind in ('green', 'bunker', 'tee', 'water_hazard'): polys.setdefault(kind, []).append([list(to_game(p['lat'], p['lon'])) for p in e['geometry'][:-1]])
    for e in osm['elements']:
        t = e.get('tags', {})
        if t.get('golf') == 'hole' and 'geometry' in e:
            g = e['geometry']; holes.append({'ref': t.get('ref', ''), 'par': t.get('par', ''), 'tee': list(to_game(g[0]['lat'], g[0]['lon'])), 'pin': list(to_game(g[-1]['lat'], g[-1]['lon'])),
                                             'path': [list(to_game(p['lat'], p['lon'])) for p in g]})
    gp = golf.load()
    out = Image.new('RGB', (COLS, ROWS)); op = out.load()
    names = {v: k for k, v in code.items()}
    for rr in range(ROWS):
        for cc in range(COLS):
            cnt = {}
            for v in range(K):
                for u in range(K): k = gp[cc * K + u, rr * K + v]; cnt[k] = cnt.get(k, 0) + 1
            k = max((k for k in cnt if k), key=lambda k: (cnt[k] * (3 if k >= 4 else 1), k), default=0)   # greens and bunkers are small: let them win their cell
            name = sm[rr][cc]
            if k and (k != 1 or name in ('lawn', 'field', 'trees')): name = names[k] if not (k == 1 and name == 'trees') else 'trees'
            op[cc, rr] = PAL[name]
    out.save('assets/canyon_land.png', optimize=True)
    json.dump({'holes': holes, 'courses': courses, 'polys': polys, 'source': 'OpenStreetMap contributors (ODbL)'}, open('assets/canyon_golf.json', 'w'), separators=(',', ':'))
    print('assets/canyon_land.png', COLS, 'x', ROWS, '·', len(holes), 'golf holes ·', ', '.join(courses))
