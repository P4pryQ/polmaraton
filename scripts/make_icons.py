"""Generuje ikony PWA do public/icons (uruchamiane jednorazowo)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)
BG = (11, 18, 32)
ACC = (251, 146, 60)
FONT = "/usr/share/fonts/opentype/inter/InterDisplay-ExtraBold.otf"


def draw(size, pad_ratio=0.0, rounded=True):
    S = size * 4
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if rounded:
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.22), fill=BG)
    else:
        d.rectangle([0, 0, S, S], fill=BG)
    inner = S * (1 - 2 * pad_ratio)
    off = S * pad_ratio
    # łuk bieżni
    w = int(inner * 0.075)
    box = [off + inner * 0.14, off + inner * 0.14, off + inner * 0.86, off + inner * 0.86]
    d.arc(box, start=150, end=390, fill=(51, 65, 85), width=w)
    d.arc(box, start=150, end=330, fill=ACC, width=w)
    f = ImageFont.truetype(FONT, int(inner * 0.27))
    d.text((S / 2, off + inner * 0.5), "21.1", font=f, fill=(255, 255, 255), anchor="mm")
    f2 = ImageFont.truetype(FONT, int(inner * 0.13))
    d.text((S / 2, off + inner * 0.73), "1:40", font=f2, fill=ACC, anchor="mm")
    return im.resize((size, size), Image.LANCZOS)


draw(192).save(OUT / "icon-192.png")
draw(512).save(OUT / "icon-512.png")
draw(512, pad_ratio=0.1, rounded=False).save(OUT / "icon-maskable-512.png")
draw(180, rounded=False).convert("RGB").save(OUT / "apple-touch-icon.png")

# badge powiadomień: Android bierze z niego tylko przezroczystość, więc biały kształt bez tła
badge = Image.new("RGBA", (384, 384), (255, 255, 255, 0))
bd = ImageDraw.Draw(badge)
bd.arc([32, 48, 352, 368], start=150, end=390, fill=(255, 255, 255, 255), width=44)
bd.polygon([(160, 140), (160, 280), (270, 210)], fill=(255, 255, 255, 255))
badge.resize((96, 96), Image.LANCZOS).save(OUT / "badge-96.png", optimize=True)

(OUT / "favicon.svg").write_text(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0b1220"/>'
    '<path d="M14 44 A22 22 0 1 1 50 44" fill="none" stroke="#fb923c" stroke-width="5" stroke-linecap="round"/>'
    '<text x="32" y="38" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="17" fill="#fff" text-anchor="middle">21.1</text></svg>'
)
print("ok")
