/* AI Code Studio — a human skull rendered live from code characters.
 *
 * Pass 1 ray-marches a signed-distance skull at one ray per character cell.
 * Pass 2 turns each cell's brightness into a glyph from a code-character ramp.
 * No models, no images: the skull is pure math, the picture is pure text.
 *
 * window.SKULL.setScene(n) moves, scales and animates it per scene.
 */
(() => {
  const canvas = document.getElementById("skull");
  if (!canvas) return;
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) { canvas.remove(); return; }

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const RAMP = " .,:;~-=+<>!?/(){}[]*$#@";
  const CELL_W = 7, CELL_H = 12; // CSS px per character

  /* ---------- shaders ---------- */
  const VERT = `#version 300 es
  in vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }`;

  const MARCH = `#version 300 es
  precision highp float;
  uniform vec2 uRes;      // cells
  uniform float uAspect;  // screen width / height
  uniform vec2 uOffset;   // in half-screen units
  uniform float uScale;
  uniform vec2 uRot;      // yaw, pitch
  uniform float uJaw;
  out vec4 o;

  mat2 r2(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
  float smin(float a,float b,float k){ float h=clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h)-k*h*(1.-h); }
  float smax(float a,float b,float k){ return -smin(-a,-b,k); }
  float sdE(vec3 p, vec3 r){ float k0=length(p/r), k1=length(p/(r*r)); return k0*(k0-1.)/k1; }
  float sdB(vec3 p, vec3 b, float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }

  float eyes(vec3 p){ vec3 q=p; q.x=abs(q.x); return sdE(vec3(q.x-.31,q.y+.04,q.z-.86), vec3(.22,.19,.32)); }

  float map(vec3 p){
    vec3 q=p; q.x=abs(q.x);
    float d = sdE(p-vec3(0.,.3,-.05), vec3(.84,.8,.98));                       // cranium
    d = smax(d, -sdE(vec3(q.x-.98,p.y-.05,p.z-.15), vec3(.3,.42,.45)), .12);    // temples
    d = smin(d, sdB(p-vec3(0.,-.25,.36), vec3(.56,.3,.42), .2), .24);         // face
    d = smin(d, sdE(vec3(q.x-.56,p.y+.14,p.z-.45), vec3(.2,.13,.26)), .1);       // cheekbones
    d = smin(d, sdE(vec3(q.x-.3,p.y-.13,p.z-.78), vec3(.24,.09,.12)), .08);     // brow ridge
    d = smax(d, -eyes(p), .06);                                                  // eye sockets
    d = smax(d, -sdE(p-vec3(0.,-.3,.92), vec3(.08,.14,.3)), .04);               // nasal cavity
    // upper teeth along an arc
    float t = 1e5;
    for(int i=0;i<8;i++){ float a=(float(i)-3.5)*.17;
      t = min(t, sdB(p-vec3(sin(a)*.46,-.63,cos(a)*.46+.36), vec3(.034,.07,.03), .014)); }
    d = min(d, t);
    // mandible, hinged near the ears
    vec3 j = p-vec3(0.,-.45,-.05); j.yz = r2(-uJaw)*j.yz;
    float jaw = sdB(j-vec3(0.,-.36,.48), vec3(.46,.09,.3), .09);
    jaw = smin(jaw, sdB(vec3(abs(j.x)-.49,j.y+.14,j.z-.05), vec3(.05,.22,.12), .04), .1);
    jaw = smin(jaw, sdE(j-vec3(0.,-.42,.76), vec3(.16,.09,.09)), .08);
    float lt = 1e5;
    for(int i=0;i<8;i++){ float a=(float(i)-3.5)*.16;
      lt = min(lt, sdB(j-vec3(sin(a)*.43,-.23,cos(a)*.43+.38), vec3(.03,.055,.028), .012)); }
    jaw = min(jaw, lt);
    return min(d, jaw);
  }
  float occ(vec3 p, vec3 n){ float o=0., w=1.;
    for(int i=1;i<=5;i++){ float h=.04*float(i); o+=w*(h-map(p+n*h)); w*=.6; }
    return clamp(1.-3.*o, 0., 1.); }
  vec3 nrm(vec3 p){ const vec2 k=vec2(1,-1)*.0015;
    return normalize(k.xyy*map(p+k.xyy)+k.yyx*map(p+k.yyx)+k.yxy*map(p+k.yxy)+k.xxx*map(p+k.xxx)); }

  void main(){
    vec2 uv = gl_FragCoord.xy/uRes*2.-1.;
    uv.x *= uAspect;
    uv -= uOffset*vec2(uAspect,1.);
    uv /= uScale;
    vec3 ro = vec3(0.,0.,3.2), rd = normalize(vec3(uv,-2.3));
    // rotate the ray into the skull's space
    mat3 Ry = mat3(cos(uRot.x),0.,-sin(uRot.x), 0.,1.,0., sin(uRot.x),0.,cos(uRot.x));
    mat3 Rx = mat3(1.,0.,0., 0.,cos(uRot.y),sin(uRot.y), 0.,-sin(uRot.y),cos(uRot.y));
    mat3 R = Ry*Rx;
    ro = R*ro; rd = R*rd;
    float t=0., d; int i; bool hit=false;
    for(i=0;i<80;i++){ d=map(ro+rd*t); if(d<.002){hit=true;break;} t+=d; if(t>7.) break; }
    if(!hit){ o=vec4(0.); return; }
    vec3 p = ro+rd*t, n = nrm(p);
    vec3 L = R*normalize(vec3(-.35,.55,.9));
    float dif = max(dot(n,L),0.);
    float rim = pow(1.-max(dot(n,-rd),0.),2.);
    float ao = occ(p,n);
    float lum = clamp((.1 + .75*dif + .3*rim)*ao, 0., 1.);
    lum = pow(lum, 1.15);
    vec3 e = vec3(abs(p.x)-.31, p.y+.04, p.z-.7);
    float glow = (eyes(p) < .03 && p.z < .8 && length(e.xy) < .12) ? 1. : 0.;
    o = vec4(lum, glow, 1., 1.);
  }`;

  const GLYPH = `#version 300 es
  precision highp float;
  uniform sampler2D uCells, uAtlas;
  uniform vec2 uCellPx, uCells2;
  uniform float uN, uOpacity, uGlitch, uTime, uPulse;
  uniform vec3 uInk, uSignal, uBeam;
  out vec4 o;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
  void main(){
    vec2 px = gl_FragCoord.xy;
    vec2 cell = floor(px/uCellPx);
    // glitch: shift rows sideways while switching scenes
    float row = cell.y;
    cell.x += floor((h(vec2(row, floor(uTime*20.)))-.5) * 14. * uGlitch * step(.7, h(vec2(row, floor(uTime*9.)))));
    vec4 c = texture(uCells, (cell+.5)/uCells2);
    float lum = c.r;
    float idx = c.b > .5 ? max(1., floor(lum*(uN-1.)+.5)) : 0.;
    vec3 col = mix(uInk*.55, uSignal, smoothstep(.2,.95,lum));
    // scramble cells while switching scenes
    float r = h(cell + floor(uTime*24.));
    if (r < uGlitch*.55) { idx = floor(h(cell*1.7+uTime)*(uN-1.))+1.; col = uBeam; }
    if (c.g > .5) { col = mix(uSignal, vec3(1.), .35*uPulse); idx = uN-1.; }
    vec2 f = fract(px/uCellPx);
    float a = texture(uAtlas, vec2((idx+f.x)/uN, 1.-f.y)).r;
    a *= uOpacity;
    o = vec4(col*a, a);
  }`;

  function prog(fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
    return { p, u };
  }
  let march, glyph;
  try { march = prog(MARCH); glyph = prog(GLYPH); } catch (e) { console.warn(e); canvas.remove(); return; }

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  /* ---------- glyph atlas ---------- */
  const atlasTex = gl.createTexture();
  function buildAtlas(dpr) {
    const w = Math.round(CELL_W * dpr), hgt = Math.round(CELL_H * dpr);
    const c = document.createElement("canvas"); c.width = w * RAMP.length; c.height = hgt;
    const x = c.getContext("2d");
    x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle";
    x.font = `500 ${Math.round(11 * dpr)}px "Geist Mono", ui-monospace, monospace`;
    [...RAMP].forEach((ch, i) => x.fillText(ch, i * w + w / 2, hgt / 2 + dpr));
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /* ---------- low-res cell target ---------- */
  const cellTex = gl.createTexture(), fbo = gl.createFramebuffer();
  let cols = 0, rows = 0, dpr = 1;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
    cols = Math.ceil(canvas.width / (CELL_W * dpr)); rows = Math.ceil(canvas.height / (CELL_H * dpr));
    gl.bindTexture(gl.TEXTURE_2D, cellTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, cellTex, 0);
    buildAtlas(dpr);
    if (reduced) requestAnimationFrame(frame);
  }
  addEventListener("resize", resize);
  if (document.fonts) document.fonts.ready.then(() => buildAtlas(dpr));

  /* ---------- per-scene staging ---------- */
  const narrow = () => innerWidth <= 900;
  const STAGES = [
    { x: .5, y: 0, s: .8, o: 1, talk: 0 },   // hero: big, right of the headline
    { x: 0, y: 0, s: 1.45, o: .16, talk: 0 },    // shelf: huge and faint behind the cards
    { x: .55, y: 0, s: .78, o: 1, talk: 1 },   // free kit: it talks
    { x: .62, y: .3, s: .45, o: .8, talk: 0 },   // principles: small, top right
  ];
  const cur = { x: .5, y: -.02, s: .95, o: 0, talk: 0 };
  let target = STAGES[0], glitch = 0, pulse = 0;
  function setScene(n) {
    target = STAGES[n] || STAGES[0];
    if (!reduced) glitch = 1;
    if (reduced) requestAnimationFrame(frame);
  }

  /* ---------- mouse ---------- */
  let mx = 0, my = 0, smx = 0, smy = 0;
  addEventListener("pointermove", (e) => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; });

  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const INK = hex("#E9EDF2"), SIGNAL = hex("#B8F35A"), BEAM = hex("#7FA6FF");

  /* ---------- loop ---------- */
  let last = performance.now(), yaw = -.5;
  function frame(now = performance.now()) {
    const dt = Math.min((now - last) / 1000, .05); last = now;
    const k = reduced ? 1 : 1 - Math.pow(.02, dt);
    const tg = narrow() ? { x: 0, y: .25, s: .7, o: Math.min(target.o, .2), talk: target.talk } : target;
    for (const key of ["x", "y", "s", "o", "talk"]) cur[key] += (tg[key] - cur[key]) * k;
    glitch = Math.max(0, glitch - dt * 1.6);
    smx += (mx - smx) * (reduced ? 1 : .06); smy += (my - smy) * (reduced ? 1 : .06);
    if (!reduced) yaw += dt * .35;
    const t = now / 1000;
    const jaw = reduced ? 0 : cur.talk * Math.max(0, Math.sin(t * 7) * .5 + Math.sin(t * 3.1) * .3) * .35;
    pulse = .5 + .5 * Math.sin(t * 2.4);

    // pass 1: ray-march into the cell texture
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, cols, rows);
    gl.useProgram(march.p);
    gl.uniform2f(march.u.uRes, cols, rows);
    gl.uniform1f(march.u.uAspect, canvas.width / canvas.height);
    gl.uniform2f(march.u.uOffset, cur.x, cur.y);
    gl.uniform1f(march.u.uScale, cur.s);
    gl.uniform2f(march.u.uRot, yaw + smx * .7, -.12 + smy * .35);
    gl.uniform1f(march.u.uJaw, jaw);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // pass 2: cells to glyphs
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(glyph.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cellTex); gl.uniform1i(glyph.u.uCells, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, atlasTex); gl.uniform1i(glyph.u.uAtlas, 1);
    gl.uniform2f(glyph.u.uCellPx, CELL_W * dpr, CELL_H * dpr);
    gl.uniform2f(glyph.u.uCells2, cols, rows);
    gl.uniform1f(glyph.u.uN, RAMP.length);
    gl.uniform1f(glyph.u.uOpacity, cur.o);
    gl.uniform1f(glyph.u.uGlitch, glitch);
    gl.uniform1f(glyph.u.uTime, t);
    gl.uniform1f(glyph.u.uPulse, pulse);
    gl.uniform3fv(glyph.u.uInk, INK); gl.uniform3fv(glyph.u.uSignal, SIGNAL); gl.uniform3fv(glyph.u.uBeam, BEAM);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (!reduced) requestAnimationFrame(frame);
  }

  resize();
  window.SKULL = { setScene };
  requestAnimationFrame(frame);
})();
