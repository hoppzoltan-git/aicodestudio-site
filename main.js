/* AI Code Studio — one-screen site
 * Wheel, arrow keys, swipe or the dots switch between scenes.
 * Phones and short screens fall back to normal snap scrolling.
 *
 * TODO before launch: replace the "#" links below with the real Gumroad URLs.
 */
const CONFIG = {
  // Gumroad links of the WP Ship Kit plans (Custom is a quote by email)
  checkout: { core: "https://codestudio1.gumroad.com/l/wp-ship-kit-core", pro: "https://codestudio1.gumroad.com/l/wp-ship-kit-pro" },
};

const PRODUCTS = [
  {
    id: "wp-ship-kit", name: "WP Ship Kit", status: "early access", live: true, price: "from $49.99",
    tagline: "Build and hand over client WordPress sites with AI, git and one-click deploys. Written for complete beginners.",
    features: ["61 tested prompts", "Scripts + GitHub template", "AI chatbot module", "Client negotiation playbook"],
    out: ["61 prompts", "scripts + github template", "ai chatbot module", "client playbook"],
    result: "ready: your first client site this weekend.",
    cta: "See the plans", href: "#pricing", go: 4,
    note: "Core $49.99 · Pro $99.99 · Custom on request",
  },
  {
    id: "ai-video-workflow", name: "AI Video Workflow", status: "in the lab", live: false, price: "",
    tagline: "Make tutorial and social videos with AI voice, AI avatars and screen capture, then sell video to your clients.",
    features: ["Script prompts", "AI voice setup", "Avatar intros", "Client video offer"],
    out: ["script prompts", "ai voice presets", "avatar intros"],
    result: "status: in the lab.",
    note: "",
  },
  {
    id: "client-kit", name: "Client Kit", status: "planned", live: false, price: "",
    tagline: "Discovery questions, proposals and objection replies for freelancers who hate selling.",
    features: ["Discovery call script", "Proposal prompts", "Objection replies", "Practice with AI"],
    out: ["discovery script", "proposal prompts", "objection replies"],
    result: "status: planned.",
    note: "",
  },
];

const root = document.documentElement;
root.classList.add("js");
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
// every screen size uses scene-by-scene paging; plain scrolling is only the no-JavaScript fallback
const stageQuery = matchMedia("all");
const scenes = [...document.querySelectorAll(".scene")];
// Scene from the address: #pricing etc.; old #scene-4 links still work.
const sceneFromHash = () => {
  const h = decodeURIComponent(location.hash.slice(1));
  const i = scenes.findIndex((s) => s.id === h);
  if (i >= 0) return i;
  const m = /^scene-(\d)$/.exec(h);
  return m ? Math.min(+m[1], scenes.length - 1) : 0;
};
const dots = [...document.querySelectorAll(".dots button")];
const hudCount = document.getElementById("hudCount");
const hudCmd = document.getElementById("hudCmd");
const hint = document.getElementById("hint");
let current = -1;
let locked = false;

/* ---------- typing helper ---------- */
let hudTimer;
function typeInto(el, text) {
  clearInterval(hudTimer);
  if (reduced) { el.textContent = text; return; }
  let i = 0; el.textContent = "";
  hudTimer = setInterval(() => { el.textContent = text.slice(0, ++i); if (i >= text.length) clearInterval(hudTimer); }, 35);
}
const pad = (n) => String(n).padStart(2, "0");

/* ---------- scenes ---------- */
function go(n, { fromScroll = false } = {}) {
  n = Math.max(0, Math.min(scenes.length - 1, n));
  if (n === current) return;
  const stage = root.classList.contains("stage-mode");
  const prev = current;
  current = n;
  document.body.dataset.scene = n;
  if (window.SCENE3D) window.SCENE3D.setScene(n);
  scenes.forEach((s, i) => {
    s.classList.toggle("active", i === n);
    s.classList.toggle("leaving-up", stage && i === prev && n > prev);
    if (stage) s.inert = i !== n; else s.inert = false;
  });
  dots.forEach((d, i) => d.setAttribute("aria-current", i === n ? "true" : "false"));
  hudCount.textContent = `${pad(n + 1)} / ${pad(scenes.length)}`;
  typeInto(hudCmd, scenes[n].dataset.cmd);
  if (n > 0) hint.classList.add("gone");
  if (stage) history.replaceState(null, "", n === 0 ? location.pathname : `#${scenes[n].id}`);
  else if (!fromScroll) scenes[n].scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
}
const step = (d) => { if (locked) return; locked = true; go(current + d); setTimeout(() => (locked = false), 850); };

/* wheel */
let wheelAcc = 0, wheelReset;
addEventListener("wheel", (e) => {
  if (!root.classList.contains("stage-mode")) return;
  e.preventDefault();
  wheelAcc += e.deltaY;
  clearTimeout(wheelReset); wheelReset = setTimeout(() => (wheelAcc = 0), 180);
  if (Math.abs(wheelAcc) > 40) { step(wheelAcc > 0 ? 1 : -1); wheelAcc = 0; }
}, { passive: false });

/* touch (stage mode on large touch screens) */
let touchY = null;
addEventListener("touchstart", (e) => { touchY = e.touches[0].clientY; }, { passive: true });
addEventListener("touchend", (e) => {
  if (!root.classList.contains("stage-mode") || touchY === null) return;
  const dy = touchY - e.changedTouches[0].clientY;
  if (Math.abs(dy) > 50) step(dy > 0 ? 1 : -1);
  touchY = null;
});

/* stop the page itself from scrolling or bouncing on touch screens */
addEventListener("touchmove", (e) => { if (root.classList.contains("stage-mode")) e.preventDefault(); }, { passive: false });
if (matchMedia("(pointer: coarse)").matches) hint.textContent = "swipe up";

/* keys */
addEventListener("keydown", (e) => {
  if (!root.classList.contains("stage-mode")) return;
  const t = e.target;
  if (t.closest && t.closest('[role="tablist"]') && /Arrow/.test(e.key)) return; // tabs handle their own arrows
  const typing = t.matches && t.matches("input, textarea, button, a");
  if (["ArrowDown", "PageDown"].includes(e.key) || (e.key === " " && !typing)) { e.preventDefault(); step(1); }
  else if (["ArrowUp", "PageUp"].includes(e.key)) { e.preventDefault(); step(-1); }
  else if (e.key === "Home") { e.preventDefault(); go(0); }
  else if (e.key === "End") { e.preventDefault(); go(scenes.length - 1); }
});

/* links and dots with data-go */
document.addEventListener("click", (e) => {
  const a = e.target.closest("[data-go]");
  if (!a) return;
  e.preventDefault();
  go(Number(a.dataset.go));
});

/* flow mode: scenes activate as they scroll into view */
const io = new IntersectionObserver((entries) => {
  if (root.classList.contains("stage-mode")) return;
  entries.forEach((en) => { if (en.isIntersecting) go(scenes.indexOf(en.target), { fromScroll: true }); });
}, { threshold: 0.45 });
scenes.forEach((s) => io.observe(s));

function applyMode() {
  const stage = stageQuery.matches;
  root.classList.toggle("stage-mode", stage);
  const start = sceneFromHash();
  current = -1;
  go(stage ? start : Math.max(0, current), { fromScroll: true });
  if (!stage) scenes.forEach((s) => (s.inert = false));
}
stageQuery.addEventListener("change", applyMode);
// typed or Back/Forward to another #address on the same page
addEventListener("hashchange", () => go(sceneFromHash()));

/* ---------- product shelf ---------- */
const list = document.getElementById("pkgList");
const detail = document.getElementById("pkgDetail");
let selected = 0;

function renderList() {
  list.innerHTML = "";
  PRODUCTS.forEach((p, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "pkg"; b.setAttribute("role", "tab");
    b.id = `tab-${p.id}`;
    b.setAttribute("aria-selected", i === selected ? "true" : "false");
    b.tabIndex = i === selected ? 0 : -1;
    b.innerHTML = `<span class="pkg-top"><span class="pkg-name"></span><span class="badge${p.live ? " live" : ""}"></span></span><span class="pkg-cmd"></span>`;
    b.querySelector(".pkg-name").textContent = p.name;
    b.querySelector(".badge").textContent = p.status;
    b.querySelector(".pkg-cmd").textContent = `aics install ${p.id}`;
    b.addEventListener("click", () => select(i));
    b.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); select((i + 1) % PRODUCTS.length, true); }
      if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); select((i - 1 + PRODUCTS.length) % PRODUCTS.length, true); }
    });
    list.appendChild(b);
  });
}
function renderDetail() {
  const p = PRODUCTS[selected];
  detail.setAttribute("aria-labelledby", `tab-${p.id}`);
  detail.innerHTML = `
    <div class="detail-head"><h3></h3><span class="price"></span></div>
    <p></p>
    <ul class="feats"></ul>
    <div class="row"><a class="btn btn-primary"></a><span class="mono note"></span></div>`;
  detail.querySelector("h3").textContent = p.name;
  detail.querySelector(".price").textContent = p.price;
  detail.querySelector("p").textContent = p.tagline;
  const ul = detail.querySelector(".feats");
  p.features.forEach((f) => { const li = document.createElement("li"); li.textContent = f; ul.appendChild(li); });
  const a = detail.querySelector("a");
  if (p.cta) {
    a.textContent = p.cta; a.href = p.href;
    if (p.go !== undefined) a.dataset.go = p.go;
    else a.rel = "noopener";
  } else {
    // not out yet: a plain "coming soon" label, no sign-up
    const s = document.createElement("span");
    s.className = "soon mono"; s.textContent = "Coming soon";
    a.replaceWith(s);
  }
  detail.querySelector(".note").textContent = p.note;
  detail.classList.remove("swap"); void detail.offsetWidth; detail.classList.add("swap");
}
function select(i, focus) {
  selected = i; renderList(); renderDetail();
  if (focus) list.children[i].focus();
}

/* ---------- boot ---------- */
document.querySelectorAll("[data-plan]").forEach((a) => { a.href = CONFIG.checkout[a.dataset.plan]; });
renderList(); renderDetail();
applyMode();
