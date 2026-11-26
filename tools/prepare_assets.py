from pathlib import Path




from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'web' / 'assets'

ASSETS.mkdir(parents=True, exist_ok=True)


references = [Image.open(path).convert('RGB') for path in sorted((ROOT / '软件参考图').glob('*.png'))]
crops = {
    'camellia': (0, (1094, 151, 1438, 479)),
    'cat': (2, (1104, 196, 1429, 325)),
    'cat-square': (0, (190, 586, 343, 692)),
    'ginkgo': (2, (386, 524, 536, 644)),
    'sparrow': (0, (190, 702, 343, 807)),
    'sky': (0, (22, 820, 343, 909)),
    'rose': (2, (553, 324, 703, 444)),
    'hydrangea': (2, (553, 523, 704, 644)),
    'pansy': (2, (386, 725, 536, 842)),
    'red-camellia': (0, (755, 469, 860, 573)),
    'park': (3, (215, 722, 334, 801)),
    'memory': (3, (395, 228, 687, 448)),
}
for name, (reference, box) in crops.items():
    src = references[reference]
    w, h = src.size
    rect = tuple(round(n * (w / 1448 if i % 2 == 0 else h / 1086)) for i, n in enumerate(box))
    src.crop(rect).save(ASSETS / (name + '.webp'), quality=89, method=6)

src = references[0]
w, h = src.size
sprig = src.crop(tuple(round(n * (w / 1448 if i % 2 == 0 else h / 1086))
                       for i, n in enumerate((215, 97, 357, 204)))).convert('RGBA')
for y in range(sprig.height):
    for x in range(sprig.width):
        r, g, b, _ = sprig.getpixel((x, y))
        strength = max(0, min(0.95, (g - b - 7) / 30))
        sprig.putpixel((x, y), (r, g, b, round(strength * 255)))
sprig.save(ASSETS / 'sprig.webp', quality=91)
