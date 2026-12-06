/* AI Code Studio — a late-night office, rendered live in 3D (three.js).
 *
 * A person in a hoodie sits with their back to us at a desk. The monitor is a
 * real area light; a warm desk lamp and the city outside fill in the rest.
 * Scenes 0–2 move the camera closer and over the left shoulder; scene 3 flies
 * into the screen, where the rest of the site lives.
 *
 * window.SCENE3D.setScene(n)
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { EXRLoader } from "three/addons/loaders/EXRLoader.js";

// CC0 assets (HDRI and normal maps) from pmndrs/assets, served by jsDelivr as base64 modules
const ASSETS = "https://cdn.jsdelivr.net/npm/@pmndrs/assets@1.7.0/";

const canvas = document.getElementById("room");
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const small = () => innerWidth <= 900;

/* ---------- renderer ---------- */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small() ? 1.25 : 1.75));
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
RectAreaLightUniformsLib.init();

const scene = new THREE.Scene();
scene.background = new THREE.Color("#07090d");
scene.fog = new THREE.FogExp2("#07090d", 0.11);

const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.02, 40);

/* ---------- helpers ---------- */
const std = (color, rough = 0.7, metal = 0, extra = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: metal, ...extra });
function add(geo, mat, x = 0, y = 0, z = 0, { cast = true, receive = true, parent = scene } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast; m.receiveShadow = receive;
  parent.add(m);
  return m;
}
const rbox = (w, h, d, r = 0.01, s = 3) => new RoundedBoxGeometry(w, h, d, s, r);
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

/* ---------- materials ---------- */
const woodTex = canvasTex(512, 512, (x, w, h) => {
  x.fillStyle = "#3a2a1f"; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 140; i++) {
    x.strokeStyle = `rgba(${20 + rnd() * 30},${12 + rnd() * 20},${8 + rnd() * 12},${0.25 + rnd() * 0.35})`;
    x.lineWidth = 1 + rnd() * 3;
    const y = rnd() * h;
    x.beginPath(); x.moveTo(0, y);
    for (let k = 0; k <= 8; k++) x.lineTo((w / 8) * k, y + Math.sin(k + rnd()) * 6);
    x.stroke();
  }
}, [2, 1]);
const floorTex = canvasTex(512, 512, (x, w, h) => {
  x.fillStyle = "#1b1714"; x.fillRect(0, 0, w, h);
  for (let r = 0; r < 8; r++) {
    const off = (r % 2) * 160;
    for (let c = -1; c < 3; c++) {
      x.fillStyle = `hsl(25, 18%, ${9 + rnd() * 6}%)`;
      x.fillRect(c * 320 + off + 2, r * 64 + 2, 316, 60);
    }
  }
}, [4, 4]);

const hairTex = canvasTex(512, 512, (x, w, h) => {
  x.fillStyle = "#2a1f18"; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    const sx0 = rnd() * w, sy0 = rnd() * h, len = 20 + rnd() * 50;
    x.strokeStyle = `rgba(${60 + rnd() * 50},${42 + rnd() * 30},${30 + rnd() * 20},${0.25 + rnd() * 0.4})`;
    x.lineWidth = 0.6 + rnd() * 1.2;
    x.beginPath(); x.moveTo(sx0, sy0); x.quadraticCurveTo(sx0 + (rnd() - 0.5) * 10, sy0 + len / 2, sx0 + (rnd() - 0.5) * 16, sy0 + len); x.stroke();
  }
}, [2, 2]);
const knitTex = canvasTex(256, 256, (x, w, h) => {
  x.fillStyle = "#808080"; x.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4) for (let c = 0; c < w; c += 4) { x.fillStyle = `rgb(${110 + rnd() * 60},${110 + rnd() * 60},${110 + rnd() * 60})`; x.fillRect(c, y, 3, 3); }
}, [8, 8]);
const M = {
  wall: std("#1a1e25", 0.95),
  floor: std("#ffffff", 0.55, 0, { map: floorTex }),
  wood: std("#ffffff", 0.42, 0, { map: woodTex, clearcoat: 0.35, clearcoatRoughness: 0.35 }),
  metal: std("#2a2e35", 0.3, 0.9),
  black: std("#0d0f12", 0.5, 0.2),
  plastic: std("#22262c", 0.6),
  keycap: std("#2b2f36", 0.55),
  fabric: std("#25292f", 0.95, 0, { sheen: 0.6, sheenRoughness: 0.8, sheenColor: new THREE.Color("#5a6270") }),
  hoodie: std("#343a42", 0.95, 0, { bumpMap: knitTex, bumpScale: 0.6, sheen: 0.8, sheenRoughness: 0.7, sheenColor: new THREE.Color("#6b7684") }),
  skin: std("#c89478", 0.55, 0, { sheen: 0.3, sheenColor: new THREE.Color("#e8b8a0"), thickness: 0.4 }),
  hair: std("#8a7564", 0.5, 0, { map: hairTex, bumpMap: hairTex, bumpScale: 1.2, sheen: 1, sheenRoughness: 0.35, sheenColor: new THREE.Color("#8a6a52") }),
  mug: std("#e8e4dc", 0.2, 0, { clearcoat: 1, clearcoatRoughness: 0.1 }),
  leaf: std("#2f5a2c", 0.7, 0, { side: THREE.DoubleSide }),
  pot: std("#6b4a3a", 0.8),
  paper: std("#d9d4c9", 0.9),
};

/* ---------- the room ---------- */
add(new THREE.PlaneGeometry(14, 14), M.floor, 0, 0, 0, { cast: false }).rotation.x = -Math.PI / 2;
add(new THREE.PlaneGeometry(14, 6), M.wall, 0, 3, -1.4, { cast: false });
const leftWall = add(new THREE.PlaneGeometry(14, 6), M.wall, -2.6, 3, 0, { cast: false });
leftWall.rotation.y = Math.PI / 2;

// a window with the city at night, blinds half drawn
const cityTex = canvasTex(1024, 640, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#0b1426"); g.addColorStop(1, "#1e2a44");
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let b = 0; b < 26; b++) {
    const bw = 30 + rnd() * 70, bh = 120 + rnd() * 420, bx = rnd() * w;
    x.fillStyle = `hsl(220, 25%, ${6 + rnd() * 6}%)`;
    x.fillRect(bx, h - bh, bw, bh);
    for (let i = 0; i < bh / 14; i++) for (let j = 0; j < bw / 10; j++) {
      if (rnd() < 0.28) {
        x.fillStyle = rnd() < 0.8 ? `rgba(255,${190 + rnd() * 50},${120 + rnd() * 60},${0.5 + rnd() * 0.5})` : "rgba(150,190,255,.8)";
        x.fillRect(bx + 3 + j * 10, h - bh + 5 + i * 14, 4, 6);
      }
    }
  }
});
add(new THREE.PlaneGeometry(1.6, 1.1), new THREE.MeshBasicMaterial({ map: cityTex, toneMapped: false, color: "#9aa6bd" }), -1.55, 1.65, -1.39, { cast: false, receive: false });
add(rbox(1.72, 0.06, 0.06), M.plastic, -1.55, 2.22, -1.37);
add(rbox(1.72, 0.06, 0.06), M.plastic, -1.55, 1.08, -1.37);
for (let i = 0; i < 14; i++) {
  const slat = add(new THREE.BoxGeometry(1.62, 0.028, 0.004), std("#c9ccd2", 0.6), -1.55, 2.17 - i * 0.034, -1.33, { receive: false });
  slat.rotation.x = 0.9;
}
const moon = new THREE.DirectionalLight("#6f8cc7", 0.35);
moon.position.set(-2.4, 2.6, -1.8); moon.target.position.set(0, 0.8, 0.8);
scene.add(moon, moon.target);

// a shelf and a poster frame so the wall is not empty
add(rbox(0.9, 0.03, 0.22), M.wood, 1.25, 1.75, -1.28);
for (let i = 0; i < 7; i++) add(rbox(0.035, 0.2 + rnd() * 0.06, 0.16), std(`hsl(${200 + rnd() * 160}, 20%, ${18 + rnd() * 18}%)`, 0.8), 0.9 + i * 0.045, 1.87, -1.28);
add(rbox(0.5, 0.66, 0.02), M.black, 1.25, 1.25, -1.38);

/* ---------- desk ---------- */
add(rbox(2.0, 0.04, 0.95, 0.008), M.wood, 0, 0.74, -0.15);
for (const [lx, lz] of [[-0.95, -0.58], [0.95, -0.58], [-0.95, 0.28], [0.95, 0.28]]) add(new THREE.BoxGeometry(0.04, 0.72, 0.04), M.metal, lx, 0.36, lz);

/* ---------- monitor with a live editor on it ---------- */
const SCREEN_W = 0.6, SCREEN_H = 0.34, SCREEN_Y = 1.15, SCREEN_Z = -0.37;
add(rbox(0.625, 0.365, 0.025, 0.008), M.black, 0, SCREEN_Y, SCREEN_Z - 0.014);
add(new THREE.BoxGeometry(0.05, 0.26, 0.03), M.metal, 0, 0.88, SCREEN_Z - 0.06);
add(rbox(0.24, 0.012, 0.16, 0.005), M.metal, 0, 0.765, SCREEN_Z - 0.04);

const sc = document.createElement("canvas"); sc.width = 1600; sc.height = 906;
const sx = sc.getContext("2d");
const screenTex = new THREE.CanvasTexture(sc);
screenTex.colorSpace = THREE.SRGBColorSpace; screenTex.anisotropy = 8;
const screen = add(new THREE.PlaneGeometry(SCREEN_W, SCREEN_H), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }), 0, SCREEN_Y, SCREEN_Z, { cast: false, receive: false });

const CODE = [
  ["c", "// wp-ship-kit · deploy.yml"],
  ["k", "name", "p", ": ", "s", "Deploy to hosting"],
  ["k", "on", "p", ":"],
  ["p", "  push: { branches: [", "s", "main", "p", "] }"],
  ["k", "jobs", "p", ":"],
  ["p", "  deploy:"],
  ["p", "    runs-on: ", "s", "ubuntu-latest"],
  ["p", "    steps:"],
  ["p", "      - uses: ", "s", "actions/checkout@v4"],
  ["p", "      - name: ", "s", "Sync theme over SSH"],
  ["p", "        run: ", "f", "rsync", "p", " -az ./wp-content/ $HOST"],
  ["p", "      - name: ", "s", "Flush cache"],
  ["p", "        run: ", "f", "wp", "p", " cache flush --ssh=$HOST"],
  ["c", "      # one push. live in 40 seconds."],
];
const TERM = [
  "$ aics install wp-ship-kit",
  "resolving wp-ship-kit@latest …",
  "+ 61 prompts",
  "+ scripts + github template",
  "+ ai chatbot module",
  "+ client playbook",
  "ready: your first client site this weekend.",
];
const COLORS = { c: "#5c6675", k: "#7FA6FF", s: "#B8F35A", f: "#f2c46d", p: "#c9d1db" };
let termProgress = 0; // characters of the terminal typed so far
function drawScreen(t) {
  const W = sc.width, H = sc.height;
  sx.fillStyle = "#0b0e13"; sx.fillRect(0, 0, W, H);
  // title bar and tabs
  sx.fillStyle = "#11151b"; sx.fillRect(0, 0, W, 44);
  [["#ff5f57", 24], ["#febc2e", 48], ["#28c840", 72]].forEach(([c, x]) => { sx.fillStyle = c; sx.beginPath(); sx.arc(x, 22, 7, 0, 7); sx.fill(); });
  sx.font = "500 20px 'Geist Mono', ui-monospace, monospace";
  sx.fillStyle = "#9AA4B2"; sx.fillText("deploy.yml — wp-ship-kit", 640, 29);
  // file tree
  sx.fillStyle = "#0e1217"; sx.fillRect(0, 44, 270, H - 44);
  ["▾ wp-ship-kit", "  ▸ prompts", "  ▸ scripts", "  ▾ .github", "     deploy.yml", "  ▸ theme", "  README.md"].forEach((l, i) => {
    sx.fillStyle = i === 4 ? "#B8F35A" : "#7d8796"; sx.fillText(l, 18, 86 + i * 34);
  });
  // code with line numbers
  sx.font = "500 23px 'Geist Mono', ui-monospace, monospace";
  CODE.forEach((tokens, i) => {
    const y = 88 + i * 36;
    sx.fillStyle = "#3b4350"; sx.fillText(String(i + 1).padStart(2, " "), 290, y);
    let x = 350;
    for (let k = 0; k < tokens.length; k += 2) { sx.fillStyle = COLORS[tokens[k]]; sx.fillText(tokens[k + 1], x, y); x += sx.measureText(tokens[k + 1]).width; }
  });
  // the line being edited, with a caret
  sx.fillStyle = "rgba(127,166,255,.08)"; sx.fillRect(270, 88 + 13 * 36 - 26, W - 270, 36);
  // terminal pane
  const ty = 600;
  sx.fillStyle = "#080a0e"; sx.fillRect(270, ty, W - 270, H - ty);
  sx.fillStyle = "#1c2129"; sx.fillRect(270, ty, W - 270, 2);
  sx.font = "500 22px 'Geist Mono', ui-monospace, monospace";
  let left = termProgress;
  TERM.forEach((line, i) => {
    if (left <= 0) return;
    const shown = line.slice(0, left); left -= line.length;
    sx.fillStyle = i === 0 ? "#E9EDF2" : line.startsWith("+") ? "#B8F35A" : line.startsWith("ready") ? "#E9EDF2" : "#7d8796";
    if (i === 0) { sx.fillStyle = "#7FA6FF"; sx.fillText("$", 300, ty + 42); sx.fillStyle = "#E9EDF2"; sx.fillText(shown.slice(1), 316, ty + 42); }
    else sx.fillText(shown, 300, ty + 42 + i * 36);
  });
  if (Math.floor(t * 2) % 2 === 0) {
    const lines = Math.min(TERM.length, TERM.reduce((n, l, i) => (termProgress > TERM.slice(0, i).join("").length ? i + 1 : n), 1));
    sx.fillStyle = "#B8F35A"; sx.fillRect(300, ty + 24 + (lines - 1) * 36 + (termProgress >= TERM.join("").length ? 36 : 0), 12, 24);
  }
  screenTex.needsUpdate = true;
}

// the screen lights the room
const screenLight = new THREE.RectAreaLight("#bcd6ff", 9, SCREEN_W, SCREEN_H);
screenLight.position.set(0, SCREEN_Y, SCREEN_Z + 0.01);
screenLight.lookAt(0, SCREEN_Y, 2);
scene.add(screenLight);
const screenFill = new THREE.PointLight("#9cc0ff", 0.6, 2.5, 2); // a soft spill so the person catches some light
screenFill.position.set(0, SCREEN_Y, SCREEN_Z + 0.25);
scene.add(screenFill);

/* ---------- things on the desk ---------- */
// keyboard with real keys
add(rbox(0.44, 0.018, 0.15, 0.006), M.plastic, -0.02, 0.769, 0.02);
const keyGeo = rbox(0.022, 0.01, 0.022, 0.003, 2);
const keys = new THREE.InstancedMesh(keyGeo, M.keycap, 15 * 5);
const dummy = new THREE.Object3D(); let ki = 0;
for (let r = 0; r < 5; r++) for (let c = 0; c < 15; c++) {
  dummy.position.set(-0.02 - 0.19 + c * 0.0275, 0.782, 0.02 - 0.055 + r * 0.0275); dummy.updateMatrix(); keys.setMatrixAt(ki++, dummy.matrix);
}
keys.castShadow = true; keys.receiveShadow = true; scene.add(keys);
// mouse, mug, notebook
const mouse = add(new THREE.SphereGeometry(0.03, 24, 16), M.plastic, 0.32, 0.77, 0.04); mouse.scale.set(0.9, 0.45, 1.4);
add(new THREE.CylinderGeometry(0.04, 0.036, 0.1, 32), M.mug, -0.46, 0.81, -0.05);
const handle = add(new THREE.TorusGeometry(0.025, 0.007, 12, 24, Math.PI), M.mug, -0.5, 0.815, -0.05); handle.rotation.z = Math.PI / 2;
const note = add(rbox(0.16, 0.012, 0.22, 0.003), M.paper, 0.6, 0.765, -0.1); note.rotation.y = 0.35;
// plant
add(new THREE.CylinderGeometry(0.075, 0.06, 0.15, 24), M.pot, -0.78, 0.835, -0.42);
for (let i = 0; i < 22; i++) {
  const leaf = add(new THREE.PlaneGeometry(0.05, 0.22), M.leaf, -0.78, 0.98, -0.42);
  leaf.rotation.set(-0.3 - rnd() * 0.8, rnd() * Math.PI * 2, 0, "YXZ");
  leaf.translateY(0.08);
}
// desk lamp with a warm pool of light
const lampMat = std("#1d2026", 0.4, 0.6);
add(new THREE.CylinderGeometry(0.08, 0.09, 0.02, 32), lampMat, 0.78, 0.77, -0.45);
const arm = add(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 12), lampMat, 0.74, 1.01, -0.4); arm.rotation.z = 0.2;
const shade = add(new THREE.ConeGeometry(0.08, 0.12, 32, 1, true), std("#1d2026", 0.5, 0.5, { side: THREE.DoubleSide }), 0.66, 1.24, -0.32);
shade.rotation.z = 0.7;
add(new THREE.SphereGeometry(0.02, 16, 12), new THREE.MeshBasicMaterial({ color: "#ffd9a0" }), 0.65, 1.21, -0.31, { cast: false, receive: false });
const lamp = new THREE.SpotLight("#ffbe7a", 5, 3, 0.75, 0.6, 2);
lamp.position.set(0.65, 1.2, -0.31); lamp.target.position.set(0.45, 0.74, -0.05);
lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -0.0005; lamp.shadow.radius = 6;
scene.add(lamp, lamp.target);

/* ---------- office chair ---------- */
const chair = new THREE.Group(); chair.position.set(0, 0, 0.98); scene.add(chair);
add(rbox(0.5, 0.07, 0.48, 0.03), M.fabric, 0, 0.48, 0, { parent: chair });
const back = add(rbox(0.46, 0.62, 0.06, 0.04, 4), M.fabric, 0, 0.88, 0.27, { parent: chair }); back.rotation.x = -0.12;
add(new THREE.BoxGeometry(0.06, 0.32, 0.03), M.metal, 0, 0.6, 0.27, { parent: chair });
add(new THREE.CylinderGeometry(0.025, 0.025, 0.3, 16), M.metal, 0, 0.3, 0, { parent: chair });
for (let i = 0; i < 5; i++) {
  const a = (i / 5) * Math.PI * 2;
  const spoke = add(new THREE.BoxGeometry(0.3, 0.03, 0.04), M.black, Math.cos(a) * 0.15, 0.08, Math.sin(a) * 0.15, { parent: chair });
  spoke.rotation.y = -a;
  add(new THREE.SphereGeometry(0.03, 12, 8), M.black, Math.cos(a) * 0.3, 0.035, Math.sin(a) * 0.3, { parent: chair });
}
for (const s of [-1, 1]) add(rbox(0.05, 0.03, 0.26, 0.012), M.black, s * 0.27, 0.68, 0.0, { parent: chair });

/* ---------- the person, in a hoodie, headphones on ---------- */
const person = new THREE.Group(); person.position.set(0, 0, 0.95); scene.add(person);
// torso: a lathe profile, flattened front to back
const torsoProfile = [[0.0, 0.48], [0.15, 0.5], [0.19, 0.6], [0.2, 0.78], [0.21, 0.92], [0.2, 1.02], [0.15, 1.1], [0.07, 1.14], [0.0, 1.15]].map(([r, y]) => new THREE.Vector2(r, y));
const torso = add(new THREE.LatheGeometry(torsoProfile, 48), M.hoodie, 0, 0, 0, { parent: person });
torso.scale.set(1.12, 1, 0.7); torso.rotation.x = -0.1;
// shoulders and hood
for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.085, 24, 16), M.hoodie, s * 0.19, 1.06, 0.03, { parent: person });
const hood = add(new THREE.TorusGeometry(0.085, 0.034, 16, 32), M.hoodie, 0, 1.15, 0.05, { parent: person }); hood.rotation.x = Math.PI / 2 - 0.35; hood.scale.set(1.2, 1, 1.05);
// neck, head, ears, hair
add(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 20), M.skin, 0, 1.18, 0.02, { parent: person });
const head = add(new THREE.SphereGeometry(0.1, 40, 32), M.skin, 0, 1.33, 0.0, { parent: person }); head.scale.set(0.95, 1.18, 1.05);
const hair = add(new THREE.SphereGeometry(0.106, 40, 32, 0, Math.PI * 2, 0, Math.PI * 0.7), M.hair, 0, 1.34, 0.01, { parent: person });
hair.scale.set(0.98, 1.17, 1.07); hair.rotation.x = 0.55;
for (const s of [-1, 1]) { const ear = add(new THREE.SphereGeometry(0.022, 16, 12), M.skin, s * 0.094, 1.32, 0.0, { parent: person }); ear.scale.set(0.5, 1, 0.8); }
// headphones
const band = add(new THREE.TorusGeometry(0.11, 0.009, 12, 48, Math.PI), M.black, 0, 1.34, 0.0, { parent: person }); band.scale.set(1, 1.15, 1);
for (const s of [-1, 1]) { const cup = add(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 32), M.plastic, s * 0.107, 1.32, 0.0, { parent: person }); cup.rotation.z = Math.PI / 2; }
// arms reaching for the keyboard
function limb(a, b, r, mat) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const m = add(new THREE.CapsuleGeometry(r, len, 8, 16), mat, 0, 0, 0, { parent: person });
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return m;
}
for (const s of [-1, 1]) {
  limb([s * 0.21, 1.04, 0.03], [s * 0.25, 0.84, -0.2], 0.05, M.hoodie);
  limb([s * 0.25, 0.84, -0.2], [s * 0.13, 0.8, -0.82], 0.042, M.hoodie);
  const hand = add(new THREE.SphereGeometry(0.035, 16, 12), M.skin, s * 0.12, 0.79, -0.9, { parent: person }); hand.scale.set(1, 0.5, 1.4);
  limb([s * 0.1, 0.52, 0.0], [s * 0.12, 0.54, -0.42], 0.07, std("#1b2230", 0.85));
  limb([s * 0.12, 0.54, -0.42], [s * 0.12, 0.08, -0.38], 0.055, std("#1b2230", 0.85));
}

/* ---------- dust in the screen light ---------- */
const dustGeo = new THREE.BufferGeometry();
const dustPos = new Float32Array(500 * 3);
for (let i = 0; i < 500; i++) { dustPos[i * 3] = (rnd() - 0.5) * 0.9; dustPos[i * 3 + 1] = 0.8 + rnd() * 0.7; dustPos[i * 3 + 2] = -0.3 + rnd() * 0.7; }
dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: "#b8cfff", size: 0.0025, transparent: true, opacity: 0.1, depthWrite: false }));
scene.add(dust);

scene.add(new THREE.HemisphereLight("#2a3550", "#0a0806", 0.5));
// a cool light from the open door behind us, so the hoodie and hair read against the dark
const doorLight = new THREE.DirectionalLight("#9fb3d9", 1.4);
doorLight.position.set(1.2, 2.4, 3.5); doorLight.target.position.set(0, 1.0, 0.9);
scene.add(doorLight, doorLight.target);
// a thin rim on the right edge of the person, as if from the screen's spill
const rimLight = new THREE.PointLight("#b8f35a", 0.35, 1.6, 2);
rimLight.position.set(0.45, 1.35, 0.55);
scene.add(rimLight);

/* ---------- image-based light: a real apartment HDRI, dimmed for night ---------- */
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environmentIntensity = 0.08;
import(ASSETS + "hdri/apartment.exr.js").then(({ default: url }) => {
  new EXRLoader().load(url, (tex) => {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = pmrem.fromEquirectangular(tex).texture;
    tex.dispose();
  });
}).catch(() => {});

/* ---------- surface detail: CC0 normal maps ---------- */
const texLoader = new THREE.TextureLoader();
function normalMap(id, mats, repeat, scale = 1) {
  import(ASSETS + `normals/${id}.webp.js`).then(({ default: url }) => {
    texLoader.load(url, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
      for (const m of mats) { m.normalMap = t; m.normalScale.set(scale, scale); m.needsUpdate = true; }
    });
  }).catch(() => {});
}
normalMap("0004", [M.wood], 3, 0.35);       // wood grain
normalMap("0012", [M.floor], 6, 0.4);       // floor boards
normalMap("0014", [M.hoodie], 2, 0.8);      // crumpled cotton
normalMap("0027", [M.fabric], 10, 0.6);     // chair mesh
normalMap("0016", [M.hair], 4, 0.9);        // hair strands
normalMap("0020", [M.wall], 4, 0.25);       // plaster

/* ---------- post-processing: AO, bloom, depth of field, film ---------- */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const heavy = !small();
let gtao = null, bokeh = null;
if (heavy) {
  gtao = new GTAOPass(scene, camera, innerWidth, innerHeight);
  gtao.output = GTAOPass.OUTPUT.Default;
  gtao.blendIntensity = 0.9;
  gtao.updateGtaoMaterial({ radius: 0.12, distanceExponent: 1.5, thickness: 1, scale: 1 });
  composer.addPass(gtao);
}
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.5, 0.8);
composer.addPass(bloom);
if (heavy) {
  bokeh = new BokehPass(scene, camera, { focus: 2.2, aperture: 0.0018, maxblur: 0.006 });
  composer.addPass(bokeh);
}
composer.addPass(new OutputPass());
const film = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.05 }, uVig: { value: 0.55 }, uCA: { value: 0.0025 } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uGrain, uVig, uCA; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTime*13.)*43758.5453); }
    void main(){
      vec2 d = vUv - .5;
      vec3 c = vec3(texture2D(tDiffuse, vUv + d*uCA).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - d*uCA).b);
      c *= 1. - uVig*dot(d,d)*1.6;
      c += (h(vUv*1000.) - .5) * uGrain;
      gl_FragColor = vec4(c, 1.);
    }`,
});
composer.addPass(film);

/* ---------- camera path: wide → closer → over the left shoulder → into the screen ---------- */
const KEYS = [
  { pos: [0.85, 1.6, 3.1], tgt: [-0.25, 1.0, -0.2], fov: 42 },
  { pos: [0.35, 1.45, 2.15], tgt: [-0.1, 1.08, -0.3], fov: 40 },
  { pos: [-0.52, 1.56, 1.88], tgt: [0.06, 1.1, SCREEN_Z], fov: 34 },
  { pos: [0.0, SCREEN_Y, SCREEN_Z + 0.36], tgt: [0.0, SCREEN_Y, SCREEN_Z], fov: 50 },
];
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (x) => x * x * (3 - 2 * x);
function camAt(tt) {
  const i = Math.min(Math.floor(tt), KEYS.length - 2), k = ease(Math.min(1, tt - i));
  const A = KEYS[i], B = KEYS[i + 1];
  return {
    pos: A.pos.map((v, j) => lerp(v, B.pos[j], k)),
    tgt: A.tgt.map((v, j) => lerp(v, B.tgt[j], k)),
    fov: lerp(A.fov, B.fov, k),
  };
}
let camT = 0, camTarget = Math.min(Number(document.body.dataset.scene) || 0, 3);
function setScene(n) {
  camTarget = Math.min(n, KEYS.length - 1);
  if (reduced) camT = camTarget;
}

let mx = 0, my = 0, smx = 0, smy = 0;
addEventListener("pointermove", (e) => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; });

function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small() ? 1.25 : 1.75));
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setSize(innerWidth, innerHeight);
  if (gtao) gtao.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener("resize", resize);

/* ---------- loop ---------- */
let last = performance.now(), screenClock = 0;
const totalTerm = TERM.join("").length;
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  const t = now / 1000;
  if (!reduced) {
    camT += (camTarget - camT) * (1 - Math.pow(0.05, dt));
    if (Math.abs(camTarget - camT) < 0.001) camT = camTarget;
    smx += (mx - smx) * 0.04; smy += (my - smy) * 0.04;
  } else camT = camTarget;

  // the terminal types the install command once we are close enough to read it
  const wantTerm = camT > 1.6 ? totalTerm : 0;
  termProgress = reduced ? wantTerm : Math.min(wantTerm, termProgress + (wantTerm > termProgress ? dt * 38 : -totalTerm));
  termProgress = Math.max(0, Math.floor(termProgress * 100) / 100);
  screenClock += dt;
  if (screenClock > 0.06) { drawScreen(t); screenClock = 0; }

  const cam = camAt(camT);
  const sway = Math.max(0, 1 - camT / 2.6);
  if (small()) { cam.tgt[0] = 0; cam.fov += 22 * sway; cam.tgt[1] -= 0.28 * sway; } // phones: wider, subject in the top half
  camera.position.set(cam.pos[0] + smx * 0.18 * sway + Math.sin(t * 0.35) * 0.015 * sway, cam.pos[1] - smy * 0.08 * sway + Math.sin(t * 0.5) * 0.006 * sway, cam.pos[2]);
  camera.lookAt(cam.tgt[0], cam.tgt[1], cam.tgt[2]);
  if (camera.fov !== cam.fov) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }

  // breathing, a little typing, floating dust
  person.position.y = Math.sin(t * 1.6) * 0.003;
  head.rotation.y = Math.sin(t * 0.3) * 0.05;
  dust.rotation.y = t * 0.01;
  const p = dustGeo.attributes.position;
  for (let i = 0; i < p.count; i++) { let y = p.getY(i) + dt * 0.006; if (y > 1.7) y = 0.75; p.setY(i, y); }
  p.needsUpdate = true;

  // keep the subject sharp: focus on the person, then on the screen
  if (bokeh) {
    const focusPoint = camT < 2.4 ? new THREE.Vector3(0, 1.2, 0.95) : new THREE.Vector3(0, SCREEN_Y, SCREEN_Z);
    bokeh.uniforms.focus.value = camera.position.distanceTo(camT > 1.6 && camT < 2.4 ? new THREE.Vector3(0, SCREEN_Y, SCREEN_Z) : focusPoint);
  }
  film.uniforms.uTime.value = t % 100;

  composer.render();
  requestAnimationFrame(frame);
}

drawScreen(0);
if (document.fonts) document.fonts.ready.then(() => drawScreen(0));
window.SCENE3D = { setScene };
document.documentElement.classList.add("has-3d");
requestAnimationFrame(frame);
