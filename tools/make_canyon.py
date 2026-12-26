#!/usr/bin/env python3
"""Builds assets/canyon.bin, the real ground of the Snake River Canyon at Twin Falls, Idaho, for the canyon level.

Source: USGS 3D Elevation Program (3DEP), public domain, fetched from the National Map elevation service.
The area runs from west of Perrine Coulee Falls to past Dierkes Lake and Shoshone Falls, in UTM zone 11N, about 10.56 m per sample.
Output: a little-endian Uint16 grid, COLS x ROWS, row 0 = north, value = (elevation_m - 900) * 200.
Run it from the repo root:  python3 tools/make_canyon.py [saved.tif]   (stdlib only, no numpy; pass a saved export if the service is busy)
"""
import struct, urllib.request, os, sys
URL = ('https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?'
       'bbox=-114.500,42.578,-114.388,42.612&bboxSR=4326&imageSR=32611&size=1024,384&format=tiff&pixelType=F32'
       '&interpolation=RSP_BilinearInterpolation&compression=None&f=image')
C0, C1, R0, R1 = 250, 1001, 60, 291   # the crop of the 1024 x 384 export that the level uses (columns west to east, rows north to south)

def read_tiff(f):
    bo = '<'; off = struct.unpack(bo + 'I', f[4:8])[0]; n = struct.unpack(bo + 'H', f[off:off + 2])[0]; tags = {}
    for i in range(n):
        e = f[off + 2 + i * 12: off + 14 + i * 12]; tag, typ, cnt = struct.unpack(bo + 'HHI', e[:8])
        size = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 11: 4, 12: 8, 16: 8}.get(typ, 1) * cnt
        data = e[8:8 + size] if size <= 4 else f[struct.unpack(bo + 'I', e[8:12])[0]:][:size]
        fmt = {3: 'H', 4: 'I', 11: 'f', 12: 'd', 16: 'Q'}.get(typ)
        tags[tag] = struct.unpack(bo + fmt * cnt, data) if fmt else data
    W, H = tags[256][0], tags[257][0]
    if 273 in tags:
        raw = b''.join(f[o:o + c] for o, c in zip(tags[273], tags[279])); return W, H, list(struct.unpack(bo + 'f' * (W * H), raw[:W * H * 4]))
    tw, th = tags[322][0], tags[323][0]; tx = (W + tw - 1) // tw; vals = [0.0] * (W * H)
    for k, (o, c) in enumerate(zip(tags[324], tags[325])):
        t = struct.unpack(bo + 'f' * (tw * th), f[o:o + tw * th * 4]); r0, c0 = (k // tx) * th, (k % tx) * tw
        for y in range(th):
            if r0 + y >= H: break
            for x in range(tw):
                if c0 + x < W: vals[(r0 + y) * W + c0 + x] = t[y * tw + x]
    return W, H, vals

if __name__ == '__main__':
    W, H, v = read_tiff(open(sys.argv[1], 'rb').read() if len(sys.argv) > 1 else urllib.request.urlopen(URL, timeout=90).read())
    out = bytearray()
    for r in range(R0, R1):
        for c in range(C0, C1): out += struct.pack('<H', max(0, min(65535, round((v[r * W + c] - 900) * 200))))
    os.makedirs('assets', exist_ok=True); open('assets/canyon.bin', 'wb').write(out)
    print('assets/canyon.bin', C1 - C0, 'x', R1 - R0, len(out), 'bytes')
