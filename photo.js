// Photoreal office: one photo, a camera that glides through it scene by scene,
// and the monitor's own screen masked out and gently brought to life.
// Everything that moves is a CSS transform or opacity, so it runs on the GPU.
// If the photo can't load, the real-time 3D room (scene3d.js) takes over.

const PHOTO = {
  // Monitor screen corners in the photo, clockwise from top-left, as fractions.
  screen: [[0.2345, 0.2805], [0.5645, 0.2895], [0.5635, 0.627], [0.2350, 0.637]],
  // Camera per scene: point of the photo to centre (fx, fy) and zoom (1 = cover).
  keys: [
    { fx: 0.50, fy: 0.50, z: 1.00 }, // wide: room + person
    { fx: 0.52, fy: 0.50, z: 1.30 }, // closer
    { fx: 0.47, fy: 0.47, z: 1.85 }, // over the left shoulder
    { fx: 0.40, fy: 0.458, z: 2.9 }, // into the screen
  ],
  // Portrait phones see a narrow slice of the photo, so they get their own path.
  keysPortrait: [
    { fx: 0.66, fy: 0.45, z: 1.00 },
    { fx: 0.58, fy: 0.45, z: 1.12 },
    { fx: 0.40, fy: 0.45, z: 1.22 },
    { fx: 0.40, fy: 0.458, z: 1.30 },
  ],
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

// Map a w×h box onto a quad (four [x, y] corners).
function homography(w, h, dst) {
  const src = [[0, 0], [w, 0], [w, h], [0, h]];
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = 0; r < 8; r++) if (r !== c) {
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const [a, b2, c2, d, e, f, g, hh] = b.map((v, i) => v / A[i][i]);
  return [a, d, 0, g, b2, e, 0, hh, 0, 0, 1, 0, c2, f, 0, 1];
}

if (!wrap || !img) fallback();
else {
  let scene = 0, ready = false, W = 0, H = 0;
  const SW = 1000, SH = 1000; // the screen layer's own box; matrix3d warps it onto the monitor

  // Size the photo once to "cover" the viewport; scenes only change a transform.
  function size() {
    const vw = innerWidth, vh = innerHeight;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const cover = Math.max(vw / iw, vh / ih);
    W = Math.round(iw * cover); H = Math.round(ih * cover);
    cam.style.width = W + "px"; cam.style.height = H + "px";
    scr.style.width = SW + "px"; scr.style.height = SH + "px";
    const q = PHOTO.screen.map(([x, y]) => [x * W, y * H]);
    scr.style.transform = `matrix3d(${homography(SW, SH, q).join(",")})`;
    move();
  }

  function move() {
    if (!ready) return;
    const vw = innerWidth, vh = innerHeight;
    const portrait = vh > vw;
    const keys = portrait ? PHOTO.keysPortrait : PHOTO.keys;
    const k = keys[Math.min(scene, keys.length - 1)];
    const s = k.z, sw = W * s, sh = H * s;
    let tx = vw / 2 - k.fx * sw;
    let ty = vh * (portrait && scene < 3 ? 0.5 - PHOTO.mobileShiftY : 0.5) - k.fy * sh;
    tx = Math.min(0, Math.max(vw - sw, tx));
    ty = Math.min(0, Math.max(vh - sh, ty));
    cam.style.transform = `translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,0) scale(${s})`;
    wrap.dataset.scene = String(Math.min(scene, 3));
  }

  function setScene(n) { scene = n; move(); }
  window.SCENE3D = { setScene };

  function start() {
    ready = true;
    document.documentElement.classList.add("has-3d", "has-photo");
    const m = /scene-(\d)/.exec(location.hash);
    scene = m ? +m[1] : 0;
    size();
    requestAnimationFrame(() => wrap.classList.add("on"));
  }
  if (img.complete && img.naturalWidth) start();
  else { img.addEventListener("load", start, { once: true }); img.addEventListener("error", fallback, { once: true }); }

  let rt;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(size, 120); });
}
