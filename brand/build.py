#!/usr/bin/env python3
"""Build the AI Code Studio logo and favicon set.

The mark is the one already used on the site: a rounded square with a prompt
chevron and a rising line. Text is converted to outlines (Geist SemiBold), so
the SVGs look the same everywhere without the font installed.

Usage: python3 brand/build.py   (from the repository root)
Output: brand/out/  (logos, avatar, favicons, preview.png)
"""
import io
import json
import shutil
from pathlib import Path

import cairosvg
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "brand" / "out"

SURFACE = "#0E1116"   # --surface
INK = "#E9EDF2"       # --ink
SIGNAL = "#B8F35A"    # --signal
NAME = "AI Code Studio"

# The mark's strokes on a 64x64 grid (same paths as the site header).
STROKES = '<path d="M19 22l10 10-10 10"/><path d="M33 44h8l6-8"/><path d="M42 36h5v5"/>'
FRAME = '<rect x="6" y="6" width="52" height="52" rx="12"/>'


def stroke_group(color, width=5, extra=""):
    return (f'<g fill="none" stroke="{color}" stroke-width="{width}" '
            f'stroke-linecap="round" stroke-linejoin="round"{extra}>')


def mark(color=SIGNAL):
    """Outline mark, transparent background (as on the site)."""
    return stroke_group(color) + FRAME + STROKES + "</g>"


def tile(bg=SURFACE, fg=SIGNAL, rx=14):
    """App icon / avatar: the outline mark on a dark tile, scaled to 75 % so a
    circular crop (Gumroad, Reddit, GitHub) never cuts the frame's corners."""
    return (f'<rect width="64" height="64" rx="{rx}" fill="{bg}"/>'
            + stroke_group(fg, 5, ' transform="translate(32 32) scale(0.75) translate(-32 -32)"')
            + FRAME + STROKES + "</g>")


def favicon_tile(bg=SURFACE, fg=SIGNAL):
    """Favicon: no frame (the tile is the square), strokes larger so they stay
    readable at 16-32 px."""
    return (f'<rect width="64" height="64" rx="14" fill="{bg}"/>'
            + stroke_group(fg, 5.5, ' transform="translate(32 33) scale(1.2) translate(-33 -33)"')
            + STROKES + "</g>")


def svg(w, h, body, bg=None):
    back = f'<rect width="{w}" height="{h}" fill="{bg}"/>' if bg else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:g} {h:g}" '
            f'width="{w:g}" height="{h:g}">{back}{body}</svg>\n')


def text_path(text, size, letter_spacing=-0.02):
    """Return (svg path d, width, cap height) for text set in Geist SemiBold."""
    font = TTFont(ROOT / "fonts" / "Geist-Variable.woff2")
    font = instantiateVariableFont(font, {"wght": 600})
    gs, cmap = font.getGlyphSet(), font.getBestCmap()
    upm = font["head"].unitsPerEm
    scale = size / upm
    pen = SVGPathPen(gs)
    x = 0.0
    for ch in text:
        g = cmap[ord(ch)]
        # Flip y (font units point up) and place the glyph.
        gs[g].draw(TransformPen(pen, (scale, 0, 0, -scale, x, 0)))
        x += gs[g].width * scale + letter_spacing * size
    x -= letter_spacing * size
    cap = font["OS/2"].sCapHeight * scale
    return pen.getCommands(), x, cap


def lockup(mark_body, text_color):
    """Mark + name, proportions as in the site header (30 px mark, 18 px text, 10 px gap)."""
    k = 64 / 30
    d, tw, cap = text_path(NAME, 18 * k)
    gap = 10 * k
    w, h = 64 + gap + tw, 64
    baseline = h / 2 + cap / 2
    body = mark_body + f'<path d="{d}" fill="{text_color}" transform="translate({64 + gap:.2f} {baseline:.2f})"/>'
    return w, h, body


def png(svg_text, size_w, path, size_h=None):
    cairosvg.svg2png(bytestring=svg_text.encode(), write_to=str(path),
                     output_width=size_w, output_height=size_h or size_w)


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "favicon").mkdir(parents=True)

    files = {}
    # Marks and icon
    files["mark.svg"] = svg(64, 64, mark())
    files["mark-dark.svg"] = svg(64, 64, mark(SURFACE))
    files["icon.svg"] = svg(64, 64, tile())
    # Horizontal logos, padded by 8 units so they don't touch the edge
    for name, mbody, tcolor in (("logo-on-dark.svg", mark(), INK),
                                ("logo-on-light.svg", mark(SURFACE), SURFACE)):
        w, h, body = lockup(mbody, tcolor)
        files[name] = svg(w + 16, h + 16, f'<g transform="translate(8 8)">{body}</g>')
    for name, text in files.items():
        (OUT / name).write_text(text)

    # PNGs: avatar (Gumroad, Reddit, GitHub) and logos at 2x for documents
    png(files["icon.svg"], 1024, OUT / "avatar-1024.png")
    png(files["icon.svg"], 512, OUT / "avatar-512.png")
    for name in ("logo-on-dark", "logo-on-light"):
        s = files[name + ".svg"]
        w = float(s.split('width="')[1].split('"')[0])
        h = float(s.split('height="')[1].split('"')[0])
        png(s, round(w * 8), OUT / f"{name}.png", round(h * 8))

    # Favicons
    fav = OUT / "favicon"
    small = svg(64, 64, favicon_tile())
    (fav / "favicon.svg").write_text(small)
    imgs = []
    for size in (16, 32, 48):
        buf = io.BytesIO()
        cairosvg.svg2png(bytestring=small.encode(), write_to=buf, output_width=size, output_height=size)
        imgs.append(Image.open(io.BytesIO(buf.getvalue())).convert("RGBA"))
    imgs[-1].save(fav / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)], append_images=imgs[:-1])
    # Apple touch icon: square, no transparency (iOS rounds the corners itself)
    apple = svg(64, 64, tile(rx=0))
    png(apple, 180, fav / "apple-touch-icon.png")
    png(svg(64, 64, favicon_tile()), 192, fav / "icon-192.png")
    png(apple, 512, fav / "icon-512.png")
    (fav / "site.webmanifest").write_text(json.dumps({
        "name": NAME, "short_name": NAME, "start_url": "/", "display": "browser",
        "background_color": SURFACE, "theme_color": SURFACE,
        "icons": [{"src": "icon-192.png", "sizes": "192x192", "type": "image/png"},
                  {"src": "icon-512.png", "sizes": "512x512", "type": "image/png"}],
    }, indent=2) + "\n")

    # Preview sheet: dark page, mid band (icons), light page
    sheet = Image.new("RGB", (1200, 840), SURFACE)
    sheet.paste(Image.new("RGB", (1200, 300), "#252B34"), (0, 200))
    sheet.paste(Image.new("RGB", (1200, 340), "#F4F6F8"), (0, 500))

    def fit(p, h):
        im = Image.open(p)
        return (round(im.width * h / im.height), h)

    def put(p, xy, size=None):
        im = Image.open(p).convert("RGBA")
        if size:
            im = im.resize(size, Image.LANCZOS)
        sheet.paste(im, xy, im)

    put(OUT / "logo-on-dark.png", (60, 52), fit(OUT / "logo-on-dark.png", 96))
    put(OUT / "avatar-512.png", (60, 240), (220, 220))
    # circular crop preview
    av = Image.open(OUT / "avatar-512.png").convert("RGBA").resize((220, 220), Image.LANCZOS)
    m = Image.new("L", (220, 220), 0)
    from PIL import ImageDraw
    ImageDraw.Draw(m).ellipse((0, 0, 219, 219), fill=255)
    sheet.paste(av, (320, 240), m)
    put(fav / "apple-touch-icon.png", (580, 260), (180, 180))
    for i, s_ in enumerate((16, 32, 48, 96)):
        put(fav / "icon-192.png" if s_ == 96 else fav / "favicon.ico", (820 + i * 80, 350 - s_ // 2), (s_, s_))
    put(OUT / "logo-on-light.png", (60, 560), fit(OUT / "logo-on-light.png", 96))
    for i, s_ in enumerate((16, 32, 48)):
        put(fav / "favicon.ico", (60 + i * 80, 740 - s_ // 2), (s_, s_))
    sheet.save(OUT / "preview.png")
    print("built", OUT)


if __name__ == "__main__":
    main()
