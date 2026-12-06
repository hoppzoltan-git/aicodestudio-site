# AI Code Studio — website

One-screen site for AI Code Studio. On desktop, the wheel, arrow keys, swipe or the dots switch between four scenes with animation; on phones and short screens it falls back to snap scrolling.

Plain HTML, CSS and JavaScript. No build step.

## Files

- `index.html` — markup of the four scenes
- `styles.css` — design tokens from the AI Code Studio design system, layout and animations
- `main.js` — scene switching and the product shelf
- `skull.js` — the hero: a human skull ray-marched in WebGL and drawn in code characters (no images or 3D models)
- `favicon.svg` — the AI Code Studio mark

## Before launch

In `main.js`, replace the `#` links with the real Gumroad URLs:

- `CONFIG.freeKitUrl` — the free ($0) starter kit
- `PRODUCTS[0].href` — WP Ship Kit

## Add a new product

Add one object to the `PRODUCTS` array in `main.js`. The shelf and the terminal pick it up automatically.

## Local preview

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Deploy

Vercel, as a static site (no framework, no build command). Every push to `main` deploys once the repository is connected to the Vercel project.
