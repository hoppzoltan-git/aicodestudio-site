# AI Code Studio — website

One-screen site for AI Code Studio. A late-night office rendered live in 3D: a person in a hoodie sits with their back to us at a workstation. Each scroll moves the camera closer; the third one goes over their left shoulder and into the monitor, where the rest of the site lives. On phones and short screens it falls back to snap scrolling.

Plain HTML, CSS and JavaScript. No build step.

## Files

- `index.html` — markup of the six scenes (three in the room, three inside the screen)
- `styles.css` — design tokens from the AI Code Studio design system, layout and animations
- `main.js` — scene switching and the product shelf
- `scene3d.js` — the 3D office (three.js 0.170, loaded from jsDelivr): room, desk, lit monitor with a live editor, the person, lights, bloom and the camera path
- `favicon.svg` — the AI Code Studio mark

## Hosting

Upload everything except `.git`, `.gitignore` and `README.md` into the web folder (usually `public_html`). `.htaccess` (hidden file!) forces https without www, sets security and cache headers and the 404 page.

## Before launch

In `main.js`, replace the `#` links with the real Gumroad URLs:

- `CONFIG.checkout.core / .pro` — the two WP Ship Kit plans (Custom opens an email to aicodestudio01@gmail.com)

## Add a new product

Add one object to the `PRODUCTS` array in `main.js`. The shelf and the terminal pick it up automatically.

## Local preview

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Deploy

Vercel, as a static site (no framework, no build command). Every push to `main` deploys once the repository is connected to the Vercel project.

## WordPress theme

`python3 wp-theme/build.py` turns the static pages into the WordPress theme
`dist/aicodestudio-theme.zip` (front page, legal pages, 404). Edit the HTML
files, not the generated PHP. `wp-theme/htaccess-wordpress` is the `.htaccess`
for the WordPress folder (HTTPS, old .html addresses, headers, WordPress rules).
