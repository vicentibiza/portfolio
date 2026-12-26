"""Crea copias ligeras (1000 px) de las imágenes en images/_sm/ para que la web cargue rápido en móvil.
Uso: python3 tools/small-images.py   (necesita Pillow; solo procesa las que falten o hayan cambiado)"""
from pathlib import Path
from PIL import Image
ROOT = Path(__file__).resolve().parent.parent / "images"
for f in sorted(ROOT.rglob("*.webp")):
    if "_sm" in f.parts: continue
    o = ROOT / "_sm" / f.relative_to(ROOT)
    if o.exists() and o.stat().st_mtime >= f.stat().st_mtime: continue
    im = Image.open(f)
    if im.width <= 1100: continue
    o.parent.mkdir(parents=True, exist_ok=True)
    im.convert("RGB").resize((1000, round(im.height * 1000 / im.width)), Image.LANCZOS).save(o, quality=76, method=6)
    print(o.relative_to(ROOT))
