#!/usr/bin/env python3
"""Build the WordPress theme "aicodestudio" from the static site.

The static HTML files stay the single source. This script copies the assets
into the theme and turns each HTML page into a PHP template:
  index.html        -> front-page.php
  terms.html        -> page-terms.php
  privacy.html      -> page-privacy.php
  legal-notice.html -> page-legal-notice.php
  404.html          -> 404.php (also used by index.php for anything else)

Usage: python3 wp-theme/build.py   (from the repository root)
Output: dist/aicodestudio/ and dist/aicodestudio-theme.zip
"""
import re
import shutil
import zipfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC_THEME = ROOT / "wp-theme" / "src"
DIST = ROOT / "dist"
OUT = DIST / "aicodestudio"

ASSETS = ["styles.css", "legal.css", "main.js", "photo.js", "scene3d.js",
          "favicon.svg", "favicon.ico", "apple-touch-icon.png", "icon-192.png",
          "icon-512.png", "site.webmanifest", "office-bg.webp", "office-fg.webp", "og.jpg"]
PAGES = {
    "index.html": "front-page.php",
    "terms.html": "page-terms.php",
    "privacy.html": "page-privacy.php",
    "legal-notice.html": "page-legal-notice.php",
    "404.html": "404.php",
}
LEGAL = {"terms": "terms", "privacy": "privacy", "legal-notice": "legal-notice"}

URI = "<?php echo esc_url( AICS_URI ); ?>"


def home(path=""):
    return f"<?php echo esc_url( home_url( '/{path}' ) ); ?>"


def templatize(html: str) -> str:
    # Absolute site URL used in canonical / og:url.
    html = html.replace('"https://aicodestudio.eu/og.jpg"', f'"{URI}/og.jpg"')
    html = html.replace('"https://aicodestudio.eu/"', f'"{home()}"')
    # Links to the legal pages: /terms.html -> /terms/
    for name, slug in LEGAL.items():
        html = html.replace(f'href="/{name}.html"', f'href="{home(slug + "/")}"')
    # Home links, with or without an anchor.
    html = re.sub(r'href="/(#[^"]*)?"', lambda m: f'href="{home(m.group(1) or "")}"', html)
    # Theme assets: /styles.css, /fonts/..., /office-bg.webp ...
    html = re.sub(r'(href|src)="/([^"/][^"]*)"', lambda m: f'{m.group(1)}="{URI}/{m.group(2)}"', html)
    # WordPress hooks so plugins (e.g. the chat widget) can add their code.
    html = html.replace("</head>", "<?php wp_head(); ?>\n</head>", 1)
    html = re.sub(r"(<body[^>]*>)", r"\1\n<?php wp_body_open(); ?>", html, count=1)
    html = html.replace("</body>", "<?php wp_footer(); ?>\n</body>", 1)
    leftover = re.findall(r'(?:href|src)="/[^"]*"', html)
    assert not leftover, leftover
    return "<?php defined( 'ABSPATH' ) || exit; ?>\n" + html


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    shutil.copytree(SRC_THEME, OUT, dirs_exist_ok=True)
    for name in ASSETS:
        shutil.copy2(ROOT / name, OUT / name)
    shutil.copytree(ROOT / "fonts", OUT / "fonts")
    for src, dst in PAGES.items():
        (OUT / dst).write_text(templatize((ROOT / src).read_text()))

    # Theme screenshot (1200x900) from the social image.
    og = Image.open(ROOT / "og.jpg").convert("RGB")
    shot = Image.new("RGB", (1200, 900), (14, 17, 22))
    shot.paste(og, (0, (900 - og.height) // 2))
    shot.save(OUT / "screenshot.png", optimize=True)

    zpath = DIST / "aicodestudio-theme.zip"
    zpath.unlink(missing_ok=True)
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(OUT.rglob("*")):
            if f.is_file():
                z.write(f, f.relative_to(DIST))
    print("built", zpath)


if __name__ == "__main__":
    main()
