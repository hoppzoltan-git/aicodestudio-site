// Photoreal office: one high-resolution photo, a camera that moves through it
// scene by scene, and a live terminal drawn on top of the monitor's screen.
// If the photo can't load, the real-time 3D room (scene3d.js) takes over.

const PHOTO = {
  src: "/office.webp",
  // Monitor screen in the photo, as fractions of the image width/height.
  // Calibrate these to the final photo.
  screen: { x: 0.385, y: 0.215, w: 0.255, h: 0.265 },
  // Camera per scene: point of the photo to centre (fx, fy) and zoom (1 = cover).
  keys: [
    { fx: 0.50, fy: 0.50, z: 1.00 }, // wide: room + person
    { fx: 0.50, fy: 0.44, z: 1.45 }, // closer
    { fx: 0.47, fy: 0.38, z: 2.15 }, // over the left shoulder
    { fx: 0.5125, fy: 0.3475, z: 3.6 }, // into the screen
  ],
  // On narrow portrait screens, keep the subject in the top half.
  mobileShiftY: 0.10,
};

const wrap = document.getElementById("photo");
const cam = wrap && wrap.querySelector(".ph-cam");
const img = wrap && wrap.querySelector("img");
const scr = wrap && wrap.querySelector(".ph-screen");

function fallback() {
  if (wrap) wrap.remove();
  import("/scene3d.js");
}

if (!wrap || !img) fallback();
else {
  let scene = 0, px = 0, py = 0, ready = false;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function layout() {
    if (!ready) return;
    const vw = innerWidth, vh = innerHeight;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const cover = Math.max(vw / iw, vh / ih);
    const k = PHOTO.keys[Math.min(scene, PHOTO.keys.length - 1)];
    const portrait = vh > vw;
    const s = cover * k.z;
    const W = iw * s, H = ih * s;
    // Centre the focal point; on portrait phones push it up a little.
    let tx = vw / 2 - k.fx * W;
    let ty = vh * (portrait && scene < 3 ? 0.5 - PHOTO.mobileShiftY : 0.5) - k.fy * H;
    // Pointer parallax (desktop only, a few px).
    tx += px * 14 * k.z; ty += py * 9 * k.z;
    // Never show past the photo's edges.
    tx = Math.min(0, Math.max(vw - W, tx));
    ty = Math.min(0, Math.max(vh - H, ty));
    cam.style.width = iw + "px";
    cam.style.height = ih + "px";
    cam.style.transform = `translate3d(${tx}px,${ty}px,0) scale(${s})`;
    const sc = PHOTO.screen;
    Object.assign(scr.style, {
      left: sc.x * 100 + "%", top: sc.y * 100 + "%",
      width: sc.w * 100 + "%", height: sc.h * 100 + "%",
    });
    wrap.dataset.scene = String(Math.min(scene, 3));
  }

  // ---- live terminal on the monitor ----
  const ctx = scr.getContext("2d");
  const LINES = [
    ["$ ", "git push origin main"],
    ["", "→ GitHub Actions: deploy.yml"],
    ["", "  ✓ build   ✓ test   ✓ rsync"],
    ["$ ", "wp plugin install seo-kit --activate"],
    ["", "  Success: Activated 1 of 1 plugins."],
    ["$ ", "wp theme activate client-theme"],
    ["", "  Success: Switched to 'Client Theme'."],
    ["", ""],
    ["", "  ● live  https://client-site.com"],
  ];
  let typed = 0, last = 0, typing = false;
  const total = LINES.reduce((a, l) => a + l[1].length + 1, 0);
  function drawScreen(t) {
    const w = scr.width = 960, h = scr.height = Math.round(960 * (PHOTO.screen.h * img.naturalHeight) / (PHOTO.screen.w * img.naturalWidth));
    ctx.fillStyle = "#0b0f14"; ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.7);
    g.addColorStop(0, "rgba(127,166,255,.06)"); g.addColorStop(1, "rgba(0,0,0,.35)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // title bar
    ctx.fillStyle = "#161b22"; ctx.fillRect(0, 0, w, 34);
    ["#ff5f57", "#febc2e", "#28c840"].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(22 + i * 22, 17, 6, 0, 7); ctx.fill(); });
    ctx.fillStyle = "#9aa4b2"; ctx.font = "15px 'Geist Mono', ui-monospace, monospace";
    ctx.fillText("~/client-site — zsh", w / 2 - 70, 22);
    ctx.font = "22px 'Geist Mono', ui-monospace, monospace";
    let left = typed, y = 74;
    for (const [p, txt] of LINES) {
      if (left <= 0) break;
      const n = Math.min(txt.length, left);
      ctx.fillStyle = "#b8f35a"; ctx.fillText(p, 26, y);
      const pw = ctx.measureText(p).width;
      ctx.fillStyle = txt.includes("✓") || txt.includes("Success") || txt.includes("live") ? "#b8f35a" : p ? "#e9edf2" : "#9aa4b2";
      ctx.fillText(txt.slice(0, n), 26 + pw, y);
      if (n < txt.length || left === txt.length + 1) {
        if (Math.floor(t / 450) % 2 === 0) { ctx.fillStyle = "#b8f35a"; ctx.fillRect(28 + pw + ctx.measureText(txt.slice(0, n)).width, y - 18, 11, 22); }
      }
      left -= txt.length + 1; y += 36;
    }
  }
  function tick(t) {
    if (typing && typed < total && t - last > 38) { typed++; last = t; }
    drawScreen(t);
    requestAnimationFrame(tick);
  }

  function setScene(n) {
    scene = n;
    if (n >= 2 && !typing) { typing = true; typed = 0; }
    layout();
  }
  window.SCENE3D = { setScene };

  function start() {
    ready = true;
    document.documentElement.classList.add("has-3d", "has-photo");
    const m = /scene-(\d)/.exec(location.hash);
    setScene(m ? +m[1] : 0);
    requestAnimationFrame(tick);
    requestAnimationFrame(() => wrap.classList.add("on"));
  }
  if (img.complete && img.naturalWidth) start();
  else { img.addEventListener("load", start, { once: true }); img.addEventListener("error", fallback, { once: true }); }

  addEventListener("resize", layout);
  if (!reduce && matchMedia("(pointer: fine)").matches) {
    addEventListener("pointermove", (e) => {
      px = (e.clientX / innerWidth - 0.5); py = (e.clientY / innerHeight - 0.5);
      layout();
    }, { passive: true });
  }
}
