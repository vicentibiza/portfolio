"""Turn the renders of projector.py into the five pictures the home page loads.
Usage: python pack.py RENDERS OUT   (OUT is media/projector)
Every picture stores the square root of linear light, already multiplied by its coverage, so the page can add the passes up."""
import sys, json, os
import numpy as np
from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)

def load(name):
    a = np.asarray(Image.open(f'{SRC}/{name}.png')).astype(np.float64)
    a /= 65535.0 if a.max() > 255 else 255.0
    rgb, al = a[..., :3], a[..., 3:4]
    lin = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    return np.sqrt(np.clip(lin * al, 0, 1)), al

def save(name, rgb, al=None, q=90):
    a = np.concatenate([rgb, al], -1) if al is not None else rgb
    Image.fromarray((a * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=q, method=6)

meta = json.load(open(f'{SRC}/meta.json')); sc = meta['scale']
meta['reels'] = [max(meta['reels'][0], meta['rect'][0]), max(meta['reels'][1], meta['rect'][1]), min(meta['reels'][2], meta['rect'][2]), min(meta['reels'][3], meta['rect'][3])]
rgb, al = load('full-amb'); save('body-room', rgb, al)
rows = np.where(al[..., 0].max(1) > 0.02)[0]; meta['top'] = [meta['rect'][1] + rows[0] / sc]   # where the projector really starts
assert abs(rgb.shape[1] - (meta['rect'][2] - meta['rect'][0]) * sc) < 2, rgb.shape
for p in ('screen', 'lamp'): save(f'body-{p}', load(f'full-{p}')[0])
n = meta['frames']
for p in ('amb', 'screen'):
    fr = [load(f'reel-{p}-{k:02d}') for k in range(n)]
    h, w = fr[0][0].shape[:2]; assert abs(w - (meta['reels'][2] - meta['reels'][0]) * sc) < 2, (w, meta['reels']); sheet = np.zeros((h * 3, w * 4, 4))
    for k, (rgb, al) in enumerate(fr):
        y, x = (k // 4) * h, (k % 4) * w; sheet[y:y + h, x:x + w, :3] = rgb; sheet[y:y + h, x:x + w, 3:] = al
    save('reels-room' if p == 'amb' else 'reels-screen', sheet[..., :3], sheet[..., 3:] if p == 'amb' else None, q=86)
json.dump({k: [round(v, 2) for v in meta[k]] for k in ('rect', 'reels', 'lens', 'top')}, open(f'{OUT}/kit.json', 'w'))
print({f: os.path.getsize(f'{OUT}/{f}') for f in sorted(os.listdir(OUT))})
