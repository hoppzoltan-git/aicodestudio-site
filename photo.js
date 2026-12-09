// Photoreal office in two depth layers: the room, and the person + chair in front.
// Scrolling moves a camera through the photo; the near layer moves further than
// the room, so the shot has real depth (parallax). On desktop the mouse adds a
// gentle look-around. Only transforms move, so the GPU does the work.
// If the photo can't load, the real-time 3D room (scene3d.js) takes over.

const PHOTO = {
  // Where the foreground cut-out sits in the full photo (fractions).
  fg: { x0: 0.37625, y0: 0.0514665, x1: 0.9375, y1: 1.0 },
  // Camera per scene: point of the photo to centre (fx, fy) and zoom (1 = cover).
  keys: [
    { fx: 0.50, fy: 0.50, z: 1.00 }, // wide: room + person
    { fx: 0.52, fy: 0.50, z: 1.30 }, // closer
    { fx: 0.47, fy: 0.47, z: 1.85 }, // over the left shoulder
    { fx: 0.40, fy: 0.458, z: 2.9 }, // into the screen
  ],
  keysPortrait: [
    { fx: 0.66, fy: 0.45, z: 1.00 },
    { fx: 0.58, fy: 0.45, z: 1.12 },
    { fx: 0.40, fy: 0.45, z: 1.22 },
    { fx: 0.40, fy: 0.458, z: 1.30 },
  ],
  // Extra move of the near layer per scene, as fractions of the photo (dx, dy)
  // and scale: as the camera pushes past the shoulder, the person slides out of
  // frame faster than the room behind.
  depth: [
    { dx: 0.000, dy: 0.000, s: 1.00 },
    { dx: 0.012, dy: 0.008, s: 1.03 },
    { dx: 0.028, dy: 0.022, s: 1.06 },
    { dx: 0.090, dy: 0.060, s: 1.16 },
  ],
  mobileShiftY: 0.10,
  pointer: { bg: 6, fg: 22 }, // px of mouse look-around per layer
};

const wrap = document.getElementById("photo");
const cam = wrap && wrap.querySelector(".ph-cam");
const bgw = wrap && wrap.querySelector(".ph-bgw");
const fgw = wrap && wrap.querySelector(".ph-fgw");
const fgp = wrap && wrap.querySelector(".ph-fgp");
const bg = wrap && wrap.querySelector(".ph-bg");
const fg = wrap && wrap.querySelector(".ph-fg");

function fallback() {
  if (wrap) wrap.remove();
  import("./scene3d.js");
}

const loaded = (img) => new Promise((res, rej) => {
  if (img.complete && img.naturalWidth) return res();
  img.addEventListener("load", res, { once: true });
  img.addEventListener("error", rej, { once: true });
});

if (!wrap || !bg || !fg) fallback();
else {
  let scene = 0, ready = false, W = 0, H = 0;

  function size() {
    const vw = innerWidth, vh = innerHeight;
    const iw = bg.naturalWidth, ih = bg.naturalHeight;
    const cover = Math.max(vw / iw, vh / ih);
    W = Math.round(iw * cover); H = Math.round(ih * cover);
    cam.style.width = W + "px"; cam.style.height = H + "px";
    const b = PHOTO.fg;
    Object.assign(fg.style, {
      left: b.x0 * W + "px", top: b.y0 * H + "px",
      width: (b.x1 - b.x0) * W + "px", height: (b.y1 - b.y0) * H + "px",
    });
    move();
  }

  function move() {
    if (!ready) return;
    const vw = innerWidth, vh = innerHeight;
    const portrait = vh > vw;
    const keys = portrait ? PHOTO.keysPortrait : PHOTO.keys;
    const i = Math.min(scene, keys.length - 1);
    const k = keys[i];
    const s = k.z, sw = W * s, sh = H * s;
    let tx = vw / 2 - k.fx * sw;
    let ty = vh * (portrait && scene < 3 ? 0.5 - PHOTO.mobileShiftY : 0.5) - k.fy * sh;
    tx = Math.min(0, Math.max(vw - sw, tx));
    ty = Math.min(0, Math.max(vh - sh, ty));
    cam.style.transform = `translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,0) scale(${s})`;
    const d = PHOTO.depth[i];
    fgw.style.transform = `translate3d(${(d.dx * W).toFixed(1)}px,${(d.dy * H).toFixed(1)}px,0) scale(${d.s})`;
    wrap.dataset.scene = String(i);
  }

  function setScene(n) { scene = n; move(); }
  window.SCENE3D = { setScene };

  Promise.all([loaded(bg), loaded(fg)]).then(() => {
    ready = true;
    document.documentElement.classList.add("has-3d", "has-photo");
    scene = +document.body.dataset.scene || 0; // set by main.js from the address
    size();
    requestAnimationFrame(() => wrap.classList.add("on"));
  }, fallback);

  let rt;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(size, 120); });

  // Mouse look-around (desktop only): eased in one rAF loop that sleeps when still.
  if (matchMedia("(pointer: fine)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    let tx = 0, ty = 0, x = 0, y = 0, running = false;
    const step = () => {
      x += (tx - x) * 0.08; y += (ty - y) * 0.08;
      const P = PHOTO.pointer;
      bgw.style.transform = `translate3d(${(-x * P.bg).toFixed(2)}px,${(-y * P.bg).toFixed(2)}px,0)`;
      fgp.style.transform = `translate3d(${(-x * P.fg).toFixed(2)}px,${(-y * P.fg * 0.6).toFixed(2)}px,0)`;
      if (Math.abs(tx - x) + Math.abs(ty - y) > 0.001) requestAnimationFrame(step); else running = false;
    };
    addEventListener("pointermove", (e) => {
      tx = e.clientX / innerWidth - 0.5; ty = e.clientY / innerHeight - 0.5;
      if (!running) { running = true; requestAnimationFrame(step); }
    }, { passive: true });
  }
}
