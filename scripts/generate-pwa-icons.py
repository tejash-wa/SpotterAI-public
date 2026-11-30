"""Generate the SPT-39 PWA/TWA icons from the SPT-32 launcher badge.

Run from the repository root: python scripts/generate-pwa-icons.py (needs Pillow).
Outputs to web/public/icons/. Re-run only when the badge artwork changes.
"""
from pathlib import Path

from PIL import Image

SOURCE = Path('assets/branding/spotterai-icon-foreground.png')
OUT = Path('web/public/icons')
CREAM = (246, 228, 198, 255)  # #F6E4C6, the SPT-32 adaptive-icon background


def badge() -> Image.Image:
    image = Image.open(SOURCE).convert('RGBA')
    alpha = image.getchannel('A').point(lambda value: 255 if value > 128 else 0)
    return image.crop(alpha.getbbox())


def place(art: Image.Image, size: int, fraction: float, background) -> Image.Image:
    canvas = Image.new('RGBA', (size, size), background)
    edge = round(size * fraction)
    scaled = art.resize((edge, edge), Image.LANCZOS)
    offset = (size - edge) // 2
    canvas.alpha_composite(scaled, (offset, offset))
    return canvas


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    art = badge()
    for size in (192, 512):
        place(art, size, 0.96, (0, 0, 0, 0)).save(OUT / f'icon-{size}.png', optimize=True)
        # Maskable icons keep the badge inside the 80% safe zone on the cream background.
        place(art, size, 0.76, CREAM).save(OUT / f'maskable-{size}.png', optimize=True)
    place(art, 180, 0.88, CREAM).convert('RGB').save(OUT / 'apple-touch-icon.png', optimize=True)
    place(art, 48, 1.0, (0, 0, 0, 0)).save(OUT / 'favicon-48.png', optimize=True)


if __name__ == '__main__':
    main()
