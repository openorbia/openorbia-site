"""Writes public/launches/<slug>/logo-thumb.webp (128x128) next to each non-SVG logo.
Lists and cards show logos at 44-64 px, so they load this small copy; a launch's own page keeps the full logo.
Run: python scripts/make-logo-thumbs.py   (needs Pillow). Re-run after adding or changing a logo."""
import glob, os
from PIL import Image
for logo in sorted(glob.glob('public/launches/*/logo.*')):
    if logo.endswith('.svg'):
        continue
    out = os.path.join(os.path.dirname(logo), 'logo-thumb.webp')
    im = Image.open(logo)
    im = im.convert('RGBA').resize((128, 128), Image.LANCZOS)
    im.save(out, 'WEBP', quality=85, method=6)
    print(out, os.path.getsize(out))
