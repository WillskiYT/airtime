"""Turns NASA's Deep Star Maps 2020 into the two files the game loads. Needs ffmpeg, numpy and Pillow.

    python3 tools/sky.py DIR

DIR holds milkyway_2020_4k.exr and hiptyc_2020_8k.exr from https://svs.gsfc.nasa.gov/4851/ (celestial coordinates).
Writes assets/sky/milkyway.webp, the glow of the Milky Way, and assets/sky/stars.bin, the brightest stars as points, so
they stay sharp at any resolution. A star is five 16-bit numbers: direction x, y, z, brightness and packed colour.
"""
import subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image

COUNT = 9000
src, out = Path(sys.argv[1]), Path(__file__).resolve().parent.parent / 'assets' / 'sky'
out.mkdir(parents=True, exist_ok=True)

def exr(name, w, h):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(src / name), '-f', 'rawvideo', '-pix_fmt', 'gbrpf32le', '-'], capture_output=True, check=True).stdout
    g, b, r = np.frombuffer(raw, '<f4').reshape(3, h, w)
    return np.nan_to_num(np.stack([r, g, b], -1))

# The glow: exposed so the core sits below white, then given the usual screen curve.
m = exr('milkyway_2020_4k.exr', 4096, 2048)
lum = m.mean(-1)
print('milky way: median', np.median(lum), '99.9%', np.quantile(lum, 0.999), 'max', lum.max())
v = m / np.quantile(lum, 0.9995)
v = v / (1 + v * 0.35) * 1.35
srgb = np.where(v <= 0.0031308, v * 12.92, 1.055 * np.clip(v, 0.0031308, None) ** (1 / 2.4) - 0.055)
Image.fromarray((np.clip(srgb, 0, 1) * 255 + 0.5).astype('u1')).save(out / 'milkyway.webp', quality=72, method=6)

# The stars: every local peak of the bright star map, weighed over a small window around it.
W, H = 8192, 4096
s = exr('hiptyc_2020_8k.exr', W, H)
lum = s.sum(-1)
pad = np.pad(lum, ((1, 1), (0, 0)))
pad = np.concatenate([pad[:, -1:], pad, pad[:, :1]], 1)
peak = lum > 0
for dy in (-1, 0, 1):
    for dx in (-1, 0, 1):
        if dy or dx:
            n = pad[1 + dy:1 + dy + H, 1 + dx:1 + dx + W]
            peak &= (lum > n) if (dy, dx) > (0, 0) else (lum >= n)
ys, xs = np.nonzero(peak)
pick = np.argsort(-lum[ys, xs])[:60000]
ys, xs = ys[pick], xs[pick]
o = np.arange(-2, 3)
yy, xx = np.clip(ys[:, None, None] + o[None, :, None], 0, H - 1), (xs[:, None, None] + o[None, None, :]) % W
win = s[yy, xx]
flux = win.sum((1, 2)) * np.cos((0.5 - (ys + 0.5) / H) * np.pi)[:, None]
wl = win.sum(-1)
wt = wl.sum((1, 2))
cy = (wl * o[None, :, None]).sum((1, 2)) / wt + ys + 0.5
cx = (wl * o[None, None, :]).sum((1, 2)) / wt + xs + 0.5
f = flux.sum(-1)
order, kept, grid = np.argsort(-f), [], {}
for i in order:                                       # one entry per star, even where a bright one has several peaks
    if any(abs(cy[i] - cy[j]) < 5 and abs(cx[i] - cx[j]) < 5 for a in (-1, 0, 1) for b in (-1, 0, 1) for j in grid.get((int(cy[i]) // 5 + a, int(cx[i]) // 5 + b), ())):
        continue
    grid.setdefault((int(cy[i]) // 5, int(cx[i]) // 5), []).append(i)
    kept.append(i)
    if len(kept) == COUNT:
        break
k = np.array(kept)
dec, ra = (0.5 - cy[k] / H) * np.pi, (0.5 - cx[k] / W) * 2 * np.pi
d = np.stack([np.cos(dec) * np.cos(ra), np.sin(dec), -np.cos(dec) * np.sin(ra)], -1)
mag = 2.5 * np.log10(f[k] / f[k].min())               # magnitudes above the faintest one kept
col = flux[k] / flux[k].max(-1, keepdims=True)
c = (np.round(col[:, 0] * 31).astype(int) << 11) | (np.round(col[:, 1] * 63).astype(int) << 5) | np.round(col[:, 2] * 31).astype(int)
rec = np.zeros((len(k), 5), '<u2')
rec[:, :3] = np.round(d * 32767).astype('<i2').view('<u2')
rec[:, 3] = np.clip(np.round(mag * 4000), 0, 65535)
rec[:, 4] = c
(out / 'stars.bin').write_bytes(rec.tobytes())
print('stars', len(k), 'magnitude span', mag.max())
for n in range(8):
    print(f'  RA {np.degrees(ra[n]) % 360 / 15:5.2f}h  Dec {np.degrees(dec[n]):6.2f}  colour {np.round(col[n], 2)}')
