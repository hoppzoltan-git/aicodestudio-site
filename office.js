/* AI Code Studio — an office at night, rendered live from code characters.
 *
 * A person sits with their back to us at a workstation; the monitor is the
 * only real light. Scenes 0–2 move the camera closer, over the left shoulder,
 * and scene 3 flies into the screen. From there the site lives "inside" it.
 *
 * Pass 1 ray-marches a signed-distance scene at one ray per character cell.
 * Pass 2 turns each cell into a glyph; the monitor shows procedural code.
 * No models, no images: the room is math, the picture is text.
 *
 * window.SCENE3D.setScene(n)
 */
(() => {
  const canvas = document.getElementById("room");
  if (!canvas) return;
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) { canvas.remove(); document.documentElement.classList.add("no-3d"); return; }

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const RAMP = " .,:;~-=+<>!?/(){}[]*$#@";
  const CODE = "abcdefghijklmnopqrstuvwxyz{}()[];:=<>/+-*.,_$#&|!?'\"0123456789";
  const CELL_W = 6, CELL_H = 10; // CSS px per character

  /* ---------- camera path: wide → closer → over the left shoulder → into the screen ---------- */
  const KEYS = [
    { pos: [0.5, 1.58, 2.55], tgt: [-0.42, 1.05, 0.0], fov: 0.6 },
    { pos: [0.18, 1.48, 1.85], tgt: [-0.3, 1.15, -0.1], fov: 0.56 },
    { pos: [-0.3, 1.44, 1.42], tgt: [0.02, 1.2, -0.17], fov: 0.55 },
    { pos: [0.0, 1.2, 0.2], tgt: [0.0, 1.2, -0.17], fov: 0.5 },
  ];

  const VERT = `#version 300 es
  in vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }`;

  const MARCH = `#version 300 es
  precision highp float;
  uniform vec2 uRes;
  uniform float uAspect, uFov, uTime;
  uniform vec3 uCam, uTgt;
  out vec4 o;

  float smin(float a,float b,float k){ float h=clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h)-k*h*(1.-h); }
  float sdE(vec3 p, vec3 r){ float k0=length(p/r), k1=length(p/(r*r)); return k0*(k0-1.)/k1; }
  float sdB(vec3 p, vec3 b, float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
  float sdC(vec3 p, vec3 a, vec3 b, float r){ vec3 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h)-r; }
  float sdCyl(vec3 p, float r, float h){ vec2 d=abs(vec2(length(p.xz),p.y))-vec2(r,h); return min(max(d.x,d.y),0.)+length(max(d,0.)); }

  float person(vec3 p){
    vec3 q = p; q.x = abs(q.x);
    float d = sdE(p-vec3(0.,1.37,.98), vec3(.1,.125,.11));                 // head
    d = smin(d, sdC(p, vec3(0.,1.19,1.), vec3(0.,1.29,.99), .045), .04);    // neck
    float torso = sdB(p-vec3(0.,.93,1.03), vec3(.19,.2,.11), .09);
    torso = smin(torso, sdC(p, vec3(-.2,1.12,1.), vec3(.2,1.12,1.), .075), .08); // shoulders
    d = smin(d, torso, .05);
    float arm = sdC(q, vec3(.21,1.1,1.), vec3(.24,.88,.78), .055);         // upper arms
    arm = smin(arm, sdC(q, vec3(.24,.88,.78), vec3(.13,.8,.3), .045), .04); // forearms
    arm = smin(arm, sdE(q-vec3(.12,.795,.25), vec3(.04,.02,.05)), .03);     // hands
    d = smin(d, arm, .05);
    float leg = sdC(q, vec3(.1,.55,1.), vec3(.12,.55,.6), .075);
    leg = smin(leg, sdC(q, vec3(.12,.55,.6), vec3(.12,.08,.62), .055), .04);
    return smin(d, leg, .05);
  }
  float chair(vec3 p){
    float d = sdB(p-vec3(0.,.48,1.), vec3(.25,.04,.24), .03);
    d = min(d, sdB(p-vec3(0.,.86,1.25), vec3(.24,.3,.035), .04));
    d = min(d, sdB(p-vec3(0.,.25,1.), vec3(.025,.22,.025), .01));
    return min(d, sdE(p-vec3(0.,.04,1.), vec3(.3,.02,.3)));
  }
  float desk(vec3 p){
    float d = sdB(p-vec3(0.,.74,-.1), vec3(1.,.025,.5), .01);
    vec3 q = p; q.x = abs(q.x); q.z = abs(q.z+.1);
    d = min(d, sdB(q-vec3(.95,.37,.44), vec3(.025,.37,.025), .005));
    // keyboard, mouse, mug
    d = min(d, sdB(p-vec3(0.,.775,.18), vec3(.22,.012,.07), .005));
    d = min(d, sdE(p-vec3(.33,.775,.2), vec3(.03,.015,.05)));
    d = min(d, sdCyl(p-vec3(-.42,.81,.12), .04, .06));
    // plant
    d = min(d, sdB(p-vec3(-.8,.85,-.35), vec3(.08,.1,.08), .02));
    d = min(d, sdE(p-vec3(-.8,1.06,-.35), vec3(.15,.15,.15)) + .02*sin(30.*p.x)*sin(30.*p.y)*sin(30.*p.z));
    // lamp
    d = min(d, sdE(p-vec3(.8,.77,-.3), vec3(.08,.015,.08)));
    d = min(d, sdC(p, vec3(.8,.77,-.3), vec3(.74,1.25,-.26), .012));
    d = min(d, sdE(p-vec3(.62,1.24,-.2), vec3(.11,.05,.08)));
    return d;
  }
  float monitor(vec3 p){
    float d = sdB(p-vec3(0.,1.2,-.2), vec3(.47,.28,.03), .015);
    d = min(d, sdB(p-vec3(0.,.93,-.24), vec3(.03,.18,.02), .005));
    return min(d, sdB(p-vec3(0.,.77,-.2), vec3(.14,.01,.09), .01));
  }
  float room(vec3 p){ return min(min(p.y, p.z+1.4), p.x+2.6); }

  float map(vec3 p){
    return min(min(min(person(p), chair(p)), min(desk(p), monitor(p))), room(p));
  }
  vec3 nrm(vec3 p){ const vec2 k=vec2(1,-1)*.0015;
    return normalize(k.xyy*map(p+k.xyy)+k.yyx*map(p+k.yyx)+k.yxy*map(p+k.yxy)+k.xxx*map(p+k.xxx)); }
  float occ(vec3 p, vec3 n){ float s=0., w=1.;
    for(int i=1;i<=3;i++){ float h=.05*float(i); s+=w*(h-map(p+n*h)); w*=.6; }
    return clamp(1.-2.5*s,0.,1.); }

  void main(){
    vec2 uv = gl_FragCoord.xy/uRes*2.-1.; uv.x *= uAspect;
    vec3 f = normalize(uTgt-uCam), r = normalize(cross(f, vec3(0.,1.,0.))), u = cross(r, f);
    vec3 rd = normalize(f + (uv.x*r + uv.y*u)*uFov), ro = uCam;
    float t=0.; bool hit=false;
    for(int i=0;i<120;i++){ float d=map(ro+rd*t); if(d<.0012*max(t,1.)){hit=true;break;} t+=d*.9; if(t>12.) break; }
    if(!hit){ o=vec4(0.); return; }
    vec3 p = ro+rd*t, n = nrm(p);
    // the monitor face is the screen
    if (n.z > .9 && p.z > -.18 && p.z < -.16 && abs(p.x) < .45 && abs(p.y-1.2) < .26) {
      o = vec4(1., 1., (p.x+.45)/.9, (p.y-.94)/.52); return;
    }
    // a window on the back wall, blinds half drawn
    if (p.z < -1.39 && p.x > -2.3 && p.x < -1. && p.y > 1. && p.y < 2.2) {
      float blind = step(.5, fract(p.y*22.));
      o = vec4(.25 + .35*blind, .5, 0., 1.); return;
    }
    float dP = person(p), dC = chair(p), dR = room(p);
    float e2 = .006*max(t,1.);
    float mat = dP < e2 ? .4 : (dC < e2 ? .3 : (dR < e2 ? .15 : 0.));
    vec3 Lm = vec3(0.,1.2,-.05);                      // light from the screen
    vec3 ld = Lm-p; float dist = length(ld); ld /= dist;
    float screen = max(dot(n,ld),0.) * clamp(1.4/(1.+dist*dist*1.6),0.,1.) * step(-.17, p.z+.0001*0.);
    float fill = max(dot(n, normalize(vec3(-.6,.7,.5))),0.)*.22;  // moonlight from the window side
    float rim = pow(1.-max(dot(n,-rd),0.),2.)*(mat > .35 ? .9 : .3);  // the screen backlights the person
    float lum = (.06 + screen + fill + rim) * occ(p,n);
    // fade the far room into darkness
    lum *= clamp(1.25 - t*.09, .25, 1.);
    o = vec4(clamp(lum,0.,1.), mat, 0., 1.);
  }`;

  const GLYPH = `#version 300 es
  precision highp float;
  uniform sampler2D uCells, uAtlas, uCode;
  uniform vec2 uCellPx, uCells2;
  uniform float uN, uNC, uTime, uScreen, uGlitch;
  uniform vec3 uInk, uSignal, uBeam;
  out vec4 o;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
  float glyphA(sampler2D tex, float n, float idx, vec2 f){ return texture(tex, vec2((idx+f.x)/n, 1.-f.y)).r; }
  void main(){
    vec2 px = gl_FragCoord.xy, f = fract(px/uCellPx);
    vec2 cell = floor(px/uCellPx);
    cell.x += floor((h(vec2(cell.y, floor(uTime*20.)))-.5)*10.*uGlitch*step(.75, h(vec2(cell.y, floor(uTime*9.)))));
    vec4 c = texture(uCells, (cell+.5)/uCells2);
    vec3 col; float a;
    if (c.g > .75) {
      // the screen: an editor full of code that keeps scrolling
      float rows = 22., cols = 46.;
      float scroll = floor(uTime*1.6);
      // far away the code grid follows the screen; once we are inside it follows the character cells
      float inside = step(uScreen, .5);
      float rowIdx = mix(floor((1.-c.a)*rows), floor((uCells2.y-cell.y)/1.), inside);
      rows = mix(rows, uCells2.y, inside);
      float line = rowIdx + scroll;
      float ch = mix(floor(c.b*cols), cell.x - 6., inside);
      float indent = floor(h(vec2(line,1.))*4.)*2.;
      float len = 6. + floor(h(vec2(line,2.))*30.);
      float blank = step(h(vec2(line,3.)), .14);
      float typing = (rowIdx >= rows-1.) ? floor(fract(uTime*1.6)*len) : len;
      float on = step(indent, ch) * step(ch, indent+min(len,typing)) * (1.-blank);
      float gutter = step(ch, 2.) * step(-3., ch);
      float tk = h(vec2(line, floor((ch-indent)/5.)));
      col = tk < .18 ? uBeam : (tk < .34 ? uSignal : uInk*.85);
      float gi = floor(h(vec2(line*3.1, ch))*uNC);
      a = on * glyphA(uCode, uNC, gi, f);
      if (gutter > .5) { col = uInk*.4; a = glyphA(uCode, uNC, mod(line,10.)+52., f); }
      a = max(a, .07*(1.-on));           // the screen's own faint glow
      a *= uScreen;
    } else if (c.g > .55) {
      col = uBeam*.7; a = glyphA(uAtlas, uN, floor(c.r*(uN-1.)), f) * .8;
    } else if (c.g > .35 && c.a > .5) {
      // the person: a solid silhouette, edges lit green by the screen
      float l = max(c.r, .3);
      col = mix(uBeam*.45, uSignal, smoothstep(.45,.95,c.r));
      a = glyphA(uAtlas, uN, max(4., floor(l*(uN-1.))), f);
    } else if (c.g > .1 && c.g < .2 && c.a > .5) {
      // walls and floor stay almost empty so the scene reads
      float l = c.r*.4;
      col = uInk*.3;
      a = l < .1 ? 0. : glyphA(uAtlas, uN, max(1., floor(l*(uN-1.))), f);
    } else if (c.a > .5) {
      float idx = max(1., floor(pow(c.r,.9)*(uN-1.)+.5));
      col = mix(uInk*.38, uInk, smoothstep(.15,.9,c.r));
      col = mix(col, uSignal, smoothstep(.55,1.,c.r)*.35);   // the brightest spots catch the screen's green
      a = glyphA(uAtlas, uN, idx, f);
    } else { a = 0.; col = vec3(0.); }
    if (h(cell + floor(uTime*24.)) < uGlitch*.4) { col = uBeam; a = glyphA(uAtlas, uN, floor(h(cell+uTime)*(uN-1.))+1., f); }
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
  try { march = prog(MARCH); glyph = prog(GLYPH); }
  catch (e) { console.warn(e); canvas.remove(); document.documentElement.classList.add("no-3d"); return; }

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  /* ---------- glyph atlases ---------- */
  function atlas(tex, chars, dpr) {
    const w = Math.round(CELL_W * dpr), hgt = Math.round(CELL_H * dpr);
    const c = document.createElement("canvas"); c.width = w * chars.length; c.height = hgt;
    const x = c.getContext("2d");
    x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle";
    x.font = `500 ${Math.round(9.5 * dpr)}px "Geist Mono", ui-monospace, monospace`;
    [...chars].forEach((ch, i) => x.fillText(ch, i * w + w / 2, hgt / 2 + dpr));
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  const rampTex = gl.createTexture(), codeTex = gl.createTexture();
  const buildAtlases = () => { atlas(rampTex, RAMP, dpr); atlas(codeTex, CODE, dpr); };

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
    buildAtlases();
    if (reduced) requestAnimationFrame(frame);
  }
  addEventListener("resize", resize);
  if (document.fonts) document.fonts.ready.then(buildAtlases);

  /* ---------- camera animation ---------- */
  let camT = 0, camTarget = 0, glitch = 0, screenA = 1, screenTarget = 1;
  const lerp = (a, b, k) => a + (b - a) * k;
  const lerp3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  const ease = (x) => x * x * (3 - 2 * x);
  function camAt(tt) {
    const i = Math.min(Math.floor(tt), KEYS.length - 2), k = ease(Math.min(1, tt - i));
    const A = KEYS[i], B = KEYS[i + 1];
    return { pos: lerp3(A.pos, B.pos, k), tgt: lerp3(A.tgt, B.tgt, k), fov: lerp(A.fov, B.fov, k) };
  }
  function setScene(n) {
    const prev = camTarget;
    camTarget = Math.min(n, KEYS.length - 1);
    screenTarget = n >= 3 ? 0.22 : 1;               // inside the screen the code dims behind the content
    if (!reduced && n >= 3 && prev >= 3) glitch = .8; // switching pages "on the screen"
    if (reduced) { camT = camTarget; screenA = screenTarget; requestAnimationFrame(frame); }
  }

  let mx = 0, my = 0, smx = 0, smy = 0;
  addEventListener("pointermove", (e) => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; });

  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const INK = hex("#E9EDF2"), SIGNAL = hex("#B8F35A"), BEAM = hex("#7FA6FF");

  let last = performance.now();
  function frame(now = performance.now()) {
    const dt = Math.min((now - last) / 1000, .05); last = now;
    if (!reduced) {
      // critically damped glide toward the target scene
      camT += (camTarget - camT) * (1 - Math.pow(.04, dt));
      if (Math.abs(camTarget - camT) < .001) camT = camTarget;
      screenA += (screenTarget - screenA) * (1 - Math.pow(.02, dt));
      glitch = Math.max(0, glitch - dt * 1.8);
      smx += (mx - smx) * .05; smy += (my - smy) * .05;
    }
    const cam = camAt(camT);
    if (innerWidth <= 900) cam.tgt = [0, cam.tgt[1], cam.tgt[2]]; // phones: keep the desk centred
    const sway = camT < 2.9 ? 1 - camT / 3 : 0;      // a little parallax from the mouse, less as we get closer
    const t = now / 1000;
    const pos = [cam.pos[0] + smx * .25 * sway + Math.sin(t * .4) * .02 * sway, cam.pos[1] - smy * .12 * sway, cam.pos[2]];

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, cols, rows);
    gl.useProgram(march.p);
    gl.uniform2f(march.u.uRes, cols, rows);
    gl.uniform1f(march.u.uAspect, canvas.width / canvas.height);
    gl.uniform1f(march.u.uFov, cam.fov);
    gl.uniform3fv(march.u.uCam, pos);
    gl.uniform3fv(march.u.uTgt, cam.tgt);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(glyph.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cellTex); gl.uniform1i(glyph.u.uCells, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, rampTex); gl.uniform1i(glyph.u.uAtlas, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, codeTex); gl.uniform1i(glyph.u.uCode, 2);
    gl.uniform2f(glyph.u.uCellPx, CELL_W * dpr, CELL_H * dpr);
    gl.uniform2f(glyph.u.uCells2, cols, rows);
    gl.uniform1f(glyph.u.uN, RAMP.length);
    gl.uniform1f(glyph.u.uNC, CODE.length);
    gl.uniform1f(glyph.u.uTime, t);
    gl.uniform1f(glyph.u.uScreen, screenA);
    gl.uniform1f(glyph.u.uGlitch, glitch);
    gl.uniform3fv(glyph.u.uInk, INK); gl.uniform3fv(glyph.u.uSignal, SIGNAL); gl.uniform3fv(glyph.u.uBeam, BEAM);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (!reduced) requestAnimationFrame(frame);
  }

  resize();
  window.SCENE3D = { setScene };
  requestAnimationFrame(frame);
})();
