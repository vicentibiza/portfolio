{
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const EASE = "cubic-bezier(.72,0,.12,1)";
  const store = (k, v) => { try { return v === undefined ? sessionStorage.getItem(k) : sessionStorage.setItem(k, v); } catch { return null; } };
  const slug = (url) => (url ? new URL(url).pathname.replace(/index\.html$/, "").split("/").filter(Boolean).pop() || "" : "");
  const here = slug(location.href);

  // ---------- Moving images ----------
  let paused = calm || store("paused") === "1", busy = false, beat = 0;
  const seen = new WeakSet();
  const io = new IntersectionObserver((es) => es.forEach((e) => { e.isIntersecting ? seen.add(e.target) : seen.delete(e.target); film(e.target); }), { rootMargin: "80px" });
  const waits = (m) => !!m.closest(".card:not(:hover)"); // on the work page, a still cover
  const film = (m) => { const v = $("video", m); if (v) paused || !seen.has(m) || waits(m) ? v.pause() : v.play().catch(() => {}); };
  const play = () => {
    root.classList.toggle("play", !paused);
    $$(".med").forEach(film);
  };
  $$(".med").forEach((m) => io.observe(m));
  // The cover stays until its film is really playing
  $$(".med > video").forEach((v) => { const m = v.parentNode; if (v.readyState < 3 || v.paused) m.classList.add("wait"); v.addEventListener("playing", () => m.classList.remove("wait")); });
  if (matchMedia("(hover: hover)").matches) $$(".card").forEach((c) => ["pointerenter", "pointerleave"].forEach((e) => c.addEventListener(e, () => { const m = $(".med", c), v = $("video", m); if (!v) return show(m, 0); if (e === "pointerleave") { m.classList.add("wait"); v.pause(); } else { v.currentTime = 0; film(m); } })));
  // Stills after the first one load once the page is ready
  const fill = () => $$("img[data-src]").forEach((i) => { if (i.dataset.srcset) i.srcset = i.dataset.srcset; i.src = i.dataset.src; delete i.dataset.src; });
  document.readyState === "complete" ? fill() : addEventListener("load", fill);
  const show = (m, n) => $$("img", m).forEach((f, i) => f.classList.toggle("on", i === n));
  setInterval(() => {
    if (paused || busy || document.hidden) return;
    beat++;
    $$(".med").forEach((m, q) => {
      const f = $$("img", m);
      if (f.length < 2 || (beat + q) % 2 || !seen.has(m) || waits(m)) return;
      const n = (f.findIndex((x) => x.classList.contains("on")) + 1) % f.length;
      if (f[n].complete && f[n].naturalWidth) show(m, n);
    });
  }, 1400);

  // ---------- Home: the projector ----------
  const hz = () => {
  const sec = $('.hz');
  const pin = sec.querySelector('.hzpin'), cv = pin.querySelector('canvas'), fb = pin.querySelector('.fb'), open = pin.querySelector('.open'), stop = pin.querySelector('.stop'), see = pin.querySelector('.see'), foot = pin.querySelector('.hzfoot'), bar = document.querySelector('.bar');
  const items = [...pin.querySelectorAll('.hznames button')].map(b => ({ b, d: b.dataset, u: b.dataset.u, t: b.dataset.t })), N = items.length, still = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (gl) fb.hidden = true; else cv.hidden = true;
  const VS = `#version 300 es
  in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
  const HEAD = `#version 300 es
  precision highp float; out vec4 o; uniform sampler2D a, b; uniform vec4 F; uniform vec2 L, res; uniform float px, f, on, time, wv, ak; uniform int ns;
  const float GAP = .055; const vec3 WARM = vec3(1., .93, .82);
  // The strip in the gate: film a, a black frame line, film b
  vec3 strip(vec2 uv, float lod){ float y = uv.y + wv + f * (1. + GAP); vec3 c = vec3(0.);
    if (y <= 1.) c = textureLod(a, vec2(uv.x, y), lod).rgb; else if (y >= 1. + GAP) c = textureLod(b, vec2(uv.x, y - 1. - GAP), lod).rgb; return c; }
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){ vec2 i = floor(p), u = fract(p); u = u * u * (3. - 2. * u); return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), u.x), u.y); }
  float fbm(vec2 p){ float v = 0., k = .5; for (int i = 0; i < 3; i++) { v += k * noise(p); p = p * 2.03 + 17.; k *= .5; } return v; }
  vec2 P(){ return vec2(gl_FragCoord.x, res.y * px - gl_FragCoord.y) / px; }`;
  // The beam: every slice of the air between lens and screen carries the same picture, only smaller, and the smoke in the room shows it
  const BEAM = HEAD + `
  void main(){ vec2 p = P(); vec3 c = vec3(0.); const int M = 64; float Mf = float(ns); float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(time * 7.) * 37., vec2(.06711056, .00583715))));
    vec2 drift = vec2(time * .035, -time * .022); float warp = fbm(p * .006 + drift * .6);
    for (int i = 0; i < M; i++) { if (i >= ns) break; float s = (float(i) + j) / Mf; s = .02 + .98 * s; vec2 q = L + (p - L) / s, uv = (q - F.xy) / F.zw;
      float w = min(.16, .011 / s); vec2 e = smoothstep(vec2(-w), vec2(w), uv) * smoothstep(vec2(-w), vec2(w), 1. - uv); float in_ = e.x * e.y; if (in_ <= 0.) continue;
      vec3 t = strip(clamp(uv, .002, .998), 3.6); t *= t;
      float n = fbm(p * .0045 / (.45 + s) + drift + warp * .7 + s * 3.1), smoke = .12 + 2.8 * n * n;
      c += (t * 1.5 + .025) * in_ * smoke * exp(-1.2 * (1. - s)) / (s + .22); }
    c *= 1.9 / Mf;
    // Light the screen throws back on the wall around it
    vec2 d = max(vec2(0.), abs(p - F.xy - F.zw * .5) - F.zw * .5); float g = length(d) / F.w; vec2 n = clamp((p - F.xy) / F.zw, .04, .96);
    vec3 amb = strip(n, 7.5) * .6 + strip(mix(n, vec2(.5), .5), 8.5) * .4; amb *= amb; c += mix(amb, WARM * dot(amb, vec3(.3, .6, .1)), .25) * ak / (1. + 34. * g * g);
    c = c * on; o = vec4(sqrt(1. - exp(-c * 1.5)), 1.); }`;
  const MAIN = HEAD + `
  uniform sampler2D s; uniform float vel, bar, nk, rot, fy, sc; uniform vec4 N;
  float box(vec2 p, vec2 c, vec2 h, float r){ vec2 q = abs(p - c) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
  // Dust hangs in the room at three depths and only shows where the light catches it
  float dust(vec2 p, float k, float r, float soft, float sp){ vec2 g = p / k + vec2(sin(time * .07 + k) * .3 + time * .012 * sp, -time * .02 * sp), i = floor(g), u = fract(g) - .5; float h = hash(i + k); if (h < .78) return 0.; vec2 w = vec2(h * 7.3, hash(i + 7.3 + k)); w = fract(w) * .7 - .35; return smoothstep(r, r * soft, length(u - w) * k); }
  // The room, in metres: the viewer stands 9 m from the screen wall. It is lit by the picture itself
  uniform sampler2D kA, kS, kL, rA, rS; uniform vec4 SP, RR; uniform vec3 CAM; uniform float rf, kit;
  const float WY = 9., LX = -2.88, RX = 5.4, CZ = 4.86, EZ = 2.3; const vec4 SQ = vec4(-2.453, .276, 5.098, 4.52);
  vec3 film(vec2 uv, float lod){ vec3 t = strip(clamp(uv, .01, .99), lod); return t * t; }
  vec2 onScreen(vec3 Q){ return vec2((Q.x - SQ.x) / (SQ.z - SQ.x), (SQ.w - Q.z) / (SQ.w - SQ.y)); }
  // Light from the screen on a point of the room: six patches of the picture, each a small lamp
  vec3 spill(vec3 Q, vec3 n){ vec3 c = vec3(0.); for (int i = 0; i < 6; i++) { vec2 u = (vec2(float(i % 3), float(i / 3)) + .5) / vec2(3., 2.); vec3 l = vec3(mix(SQ.x, SQ.z, u.x), WY, mix(SQ.w, SQ.y, u.y)) - Q; float r2 = dot(l, l); l /= sqrt(r2);
      c += film(u, 7.) * max(dot(n, l), 0.) * (.15 + .85 * max(l.y, 0.)) / (r2 + 1.5); } return c * 5.; }
  vec3 room(vec2 p){ vec3 d = vec3((p.x - CAM.x) / CAM.z, 1., -(p.y - CAM.y) / CAM.z); float tb = WY, tl = d.x < 0. ? LX / d.x : 1e9, tr = d.x > 0. ? RX / d.x : 1e9, tf = d.z < 0. ? -EZ / d.z : 1e9, tc = d.z > 0. ? (CZ - EZ) / d.z : 1e9, t = min(min(tb, min(tl, tr)), min(tf, tc));
    vec3 Q = vec3(0., 0., EZ) + d * t, c = vec3(0.);
    if (t == tf) { // the floor: dark boards running to the screen, and the picture lying on their varnish
      float bx = Q.x / .19, id = floor(bx), seam = smoothstep(.0, .035, abs(fract(bx) - .5) * 2. - .93), tone = .75 + .5 * hash(vec2(id, 3.)), rough = noise(vec2(Q.x * 3., Q.y * .6) + id) ;
      c = spill(Q, vec3(0., 0., 1.)) * .05 * tone * (1. - .6 * seam);
      vec3 r = vec3(d.x, d.y, -d.z); vec3 H = Q + r * ((WY - Q.y) / r.y); vec2 u = onScreen(H); float far = WY - Q.y, fres = .045 + .5 * pow(1. - abs(d.z) / length(d), 4.), w = .03 + far * .012;
      float in_ = smoothstep(-w, w, u.x) * smoothstep(-w, w, 1. - u.x) * smoothstep(-w, w, u.y) * smoothstep(-w, w, 1. - u.y);
      c += film(u + vec2((rough - .5) * .02, 0.), 3. + far * .45 + rough) * fres * in_ * (1. - .5 * seam) * (.7 + .3 * tone); }
    else if (t == tc) { // the ceiling: beams across the room
      float by = Q.y / 1.8, bm_ = smoothstep(.06, .0, abs(fract(by) - .5) - .42); c = spill(Q, vec3(0., 0., -1.)) * .035 * (1. - .55 * bm_); }
    else if (t == tb) { // the screen wall: black masking, and curtains drawn back at the sides
      vec2 u = onScreen(Q); vec2 e = max(vec2(0.), abs(u - .5) - .5) * vec2(SQ.z - SQ.x, SQ.w - SQ.y); float g = length(e);
      float side = step(.5, abs(u.x - .5)), fold = .5 + .5 * sin(Q.x * 34. + sin(Q.z * 1.1 + Q.x * 3.) * 1.2), folds = mix(1., .25 + 1.1 * fold * fold, side);
      c = film(clamp(u, .05, .95), 7.5) * .02 / (1. + 6. * g * g) * folds * smoothstep(.0, .12, g); }
    else { // the side walls: fabric panels between dark battens
      float s_ = t == tl ? 1. : -1.; float py = Q.y / 1.2, batten = smoothstep(.0, .02, abs(fract(py) - .5) * 2. - .9), weave = .85 + .3 * noise(vec2(Q.y * 90., Q.z * 90.)), dado = smoothstep(1.02, 1.0, Q.z);
      c = spill(Q, vec3(s_, 0., 0.)) * .075 * weave * (1. - .7 * batten) * (1. - .45 * dado) * (1. - .8 * smoothstep(.012, .0, abs(Q.z - 1.02))); }
    return c * on; }
  void main(){ vec2 p = P(), uv = (p - F.xy) / F.zw, fc = gl_FragCoord.xy / (res * px), tx = 1.2 / (res * px);
    vec3 bm = (texture(s, fc + tx * vec2(1., .5)).rgb + texture(s, fc + tx * vec2(-.5, 1.)).rgb + texture(s, fc + tx * vec2(-1., -.5)).rgb + texture(s, fc + tx * vec2(.5, -1.)).rgb) * .25; bm *= bm;
    vec2 h = F.zw * .5, d2 = abs(p - F.xy - h) - h; float d = length(max(d2, 0.)) + min(max(d2.x, d2.y), 0.), m = 1. - smoothstep(-.6, .6, d);
    vec3 c = bm; if (sc > 0.) c += room(p);
    // Upright screens keep the plain floor line
    float dy = (p.y - fy) / F.w; if (dy > 0.) { vec2 r = vec2(uv.x, 1. - dy * 1.6); float in_ = smoothstep(-.12, .04, r.x) * smoothstep(-.12, .04, 1. - r.x) * step(0., r.y);
      vec3 fl = (strip(clamp(r, .01, .99), 6.) * 2. + strip(clamp(r + vec2(.05, 0.), .01, .99), 6.5) + strip(clamp(r - vec2(.05, 0.), .01, .99), 6.5)) * .25; fl *= fl; c = c * .55 + fl * .1 * exp(-dy * 4.) * in_ * on; }
    c += bm * .25 * smoothstep(1.4, 0., abs(p.y - fy));
    float lum = dot(bm, vec3(.3, .6, .1)), ds = dust(p, 64., 1.1, .35, 1.) + dust(p + 31., 118., 2.4, .2, 1.6) * .6 + dust(p + 77., 270., 6.5, .75, 2.4) * .014; c += bm * ds * 6. * smoothstep(.004, .03, lum) * (1. - m);
    float mk = 0.;
    if (m > 0.) { vec3 t = vec3(0.); float B = abs(vel) * .9; if (B < .003) t = strip(uv, 0.); else { float j = hash(gl_FragCoord.xy); for (int i = 0; i < 14; i++) t += strip(vec2(uv.x, clamp(uv.y + ((float(i) + j) / 14. - .5) * B, 0., 1.)), 1.); t /= 14.; }
      t *= t; float vig = 1. - .16 * dot(uv - .5, uv - .5) * 2.; t *= vig * on; c = mix(c, t + bm * .04, m); }
    vec2 l = p - L, z = l / sc; vec3 tint = strip(vec2(.5), 8.); float tl = dot(tint * tint, vec3(.3, .6, .1)); tint = mix(WARM, tint * tint * 2.2, .35);
    // The projector itself: path traced once under three lights, and relit here by the picture on the screen
    vec2 q = (p - SP.xy) / SP.zw; float core = 1.;
    if (kit > 0. && q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) { vec4 A = texture(kA, q); vec3 S = texture(kS, q).rgb, Lm = texture(kL, q).rgb; vec2 e = (q - RR.xy) / RR.zw, gx = dFdx(q) / RR.zw / vec2(4., 3.), gy2 = dFdy(q) / RR.zw / vec2(4., 3.);
      if (e.x > 0. && e.x < 1. && e.y > 0. && e.y < 1.) { e = clamp(e, .012, .988); float k0 = floor(rf), k1 = mod(k0 + 1., 12.), fr = rf - k0; vec2 u0 = (vec2(mod(k0, 4.), floor(k0 / 4.)) + e) / vec2(4., 3.), u1 = (vec2(mod(k1, 4.), floor(k1 / 4.)) + e) / vec2(4., 3.);
        A = mix(textureGrad(rA, u0, gx, gy2), textureGrad(rA, u1, gx, gy2), fr); S = mix(textureGrad(rS, u0, gx, gy2).rgb, textureGrad(rS, u1, gx, gy2).rgb, fr); }
      float fade = smoothstep(1., .9, q.y) * smoothstep(0., .03, q.x); vec3 mean = film(vec2(.5), 8.) * .75 + film(vec2(.25, .5), 7.) * .25;
      c = c * (1. - A.a * fade) + (A.rgb * A.rgb * 1.5 + S * S * (mean * 2.4 + .05) * on + Lm * Lm * (.8 + .2 * on) * 1.1) * fade; core = 0.; }
    float r = length(l); c += tint * on * (2.2 * smoothstep(5.5, 2.5, r) * core + (.2 + .3 * core) * exp(-r * .09) + .07 * exp(-r * .018) + (.1 + .5 * tl) * exp(-abs(l.y) * .7) * exp(-abs(l.x) * .022));
    if (bar > 0.) c *= smoothstep(bar * .75, bar * 2.1, p.y); vec2 nd = max(vec2(0.), abs(p - N.xy - N.zw * .5) - N.zw * .5); c *= 1. - nk * smoothstep(70., 0., length(nd));
    if (sc > 0.) { vec2 vq = (p / res - .5) * vec2(1., .82); c *= mix(1. - .36 * smoothstep(.38, .8, length(vq)), 1., m); c = c / (1. + .22 * c * (1. - m)); c *= 1. - .7 * smoothstep(res.y - 200., res.y - 96., p.y); }
    c = sqrt(max(c, 0.)); float gy = dot(c, vec3(.3, .6, .1)); c += (hash(gl_FragCoord.xy + fract(time * .7) * 91.) - .5) * (.01 + .016 * (1. - m) * smoothstep(0., .25, gy) * smoothstep(.9, .3, gy)); vec3 base = mix(vec3(.039, .031, .027), vec3(.0784, .0667, .0549), smoothstep(.72, 1., p.y / res.y)); o = vec4(max(c, base * (1. - m) * (1. - mk)), 1.); }`;
  const prog = f => { const p = gl.createProgram(); [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, f]].forEach(([t, s]) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
  const tex = mip => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, t); const P = (a, b) => gl.texParameteri(gl.TEXTURE_2D, a, b); P(gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); P(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); P(gl.TEXTURE_MAG_FILTER, gl.LINEAR); P(gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); return t; };
  let PB, PM, fbo, ft, bw, bh, q = 1, ql = matchMedia('(pointer: coarse)').matches ? 1 : 0, slow = 0;
  if (gl) { PB = prog(BEAM); PM = prog(MAIN); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); ft = tex(false); fbo = gl.createFramebuffer(); cv.addEventListener('webglcontextlost', () => location.reload()); }

  let SC = 0, FY = 1e5, rot = 0, wv = 0, chg = 0, CAM = [0, 0, 1], SP = [0, 0, 1, 1], RRu = [0, 0, 1, 1], kit = null, NR = [0, 0, 0, 0], hdH = 56, lim = null, up = null, W = 1, H = 1, F = [0, 0, 1, 1], L0 = [0, 0], L = null, mouse = null;
  const put = (e, s) => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, e.tx); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, s); gl.generateMipmap(gl.TEXTURE_2D); };
  // A film has a loop and its poster; photographs are stills, shown whole on a frame of the screen's shape
  const pics = e => e.d.s ? ((up && e.d.sm) || e.d.s).split('|') : null, poster = e => pics(e)?.[0] || (up && e.d.pm) || e.d.p;
  const frame = (e, im) => { const c = e.c || (e.c = document.createElement('canvas')), [w, h] = up ? [810, 1440] : [1600, 900], k = Math.min(w / im.naturalWidth, h / im.naturalHeight), x = c.getContext('2d'); c.width = w; c.height = h; x.fillStyle = '#0a0807'; x.fillRect(0, 0, w, h); x.drawImage(im, (w - im.naturalWidth * k) / 2, (h - im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k); return c; };
  const load = e => { if (e.v) { e.v.pause(); e.v.removeAttribute('src'); e.v.load(); e.v = null; } e.ready = e.live = false; e.ims = null; e.n = 0; const im = e.im = new Image(); im.src = poster(e); im.decode().then(() => { if (e.im !== im || !gl || e.live) return; if (!e.tx) e.tx = tex(true); put(e, pics(e) ? frame(e, im) : im); e.ready = true; }).catch(() => {}); };
  const film = e => { if (still.matches || !gl) return; if (pics(e)) { if (!e.ims) e.ims = pics(e).map((u, i) => { if (!i) return e.im; const m = new Image(); m.src = u; return m; }); return; } if (e.v) return; const v = e.v = document.createElement('video'); v.muted = v.loop = v.playsInline = true; v.preload = 'auto'; v.src = (up && e.d.vm) || e.d.v; };
  // Stills cut like film: the next photograph every second and a half
  const cut = (e, now) => { if (!e.ims || !e.ready || now - (e.at || (e.at = now)) < 1600) return; const m = e.ims[(e.n + 1) % e.ims.length]; if (!m.complete || !m.naturalWidth) return; e.n = (e.n + 1) % e.ims.length; e.at = now; put(e, frame(e, m)); };
  // The rendered projector: three light passes and the reels turning, loaded once the films are on their way
  const KIT = JSON.parse(sec.dataset.m || 'null');
  const fetchKit = () => { if (kit || !gl || !KIT) return; kit = sec.dataset.k.split('|').map((u, i) => { const k = { ok: false }, im = new Image(); im.src = u; im.decode().then(() => { const x = tex(true); gl.activeTexture(gl.TEXTURE3 + i); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); k.ok = true; }).catch(() => {}); return k; }); };
  const size = () => {
    const was = up; up = innerWidth <= innerHeight; W = pin.clientWidth; H = pin.clientHeight; const hd = hdH = bar.offsetHeight; sec.classList.remove('tight', 'solo'); const nm = pin.querySelector('.hznames'); nm.style.bottom = ''; let ft_ = foot.offsetHeight;
    // Large text on a small screen: the sentence steps out of the room so the film keeps its place
    const tight = H - hd - ft_ - (up ? 150 : 64) < (up ? 170 : 150); if (tight) { sec.classList.add('tight'); ft_ = foot.offsetHeight; }
    // When the whole list does not fit beside the screen, only the film that is showing keeps its name
    const solo = !up && nm.offsetHeight > H - hd - ft_ - 40; if (solo) sec.classList.add('solo'); if (up || solo) nm.style.bottom = ft_ + 6 + 'px';
    if (up) { const top = hd + (tight ? 52 : 84), h = Math.max(60, Math.min(H - top - ft_ - 70, (W - 36) * 16 / 9, 1440 / 2)), w = h * 9 / 16; F = [(W - w) / 2, top, w, h]; L0 = [W / 2, hd + (tight ? 22 : 40)]; SC = 0; FY = 1e5; const n = pin.querySelector('.hznames').getBoundingClientRect(), pr = pin.getBoundingClientRect(); NR = [W * .2, n.top - pr.top + 16, W * .6, n.height - 32]; }
    else { const top = hd + 34, room = Math.max(80, H - top - ft_ - (solo ? 84 : 30)), w = Math.min(W * .72, room * 16 / 9, 1440 / (devicePixelRatio > 1.5 ? 1.5 : 1)), h = w * 9 / 16, p = parseFloat(getComputedStyle(foot).paddingLeft); F = [W - p - w, top + Math.max(0, (room - h) * .5), w, h]; const nb = pin.querySelector('.hznames').getBoundingClientRect(), pr = pin.getBoundingClientRect(); lim = { x: nb.right - pr.left + 14, y: nb.top - pr.top - 10 }; NR = [nb.left - pr.left, nb.top - pr.top, nb.width * .7, nb.height]; const s = w / 1037, cx = F[0] + 337 * s, cy = F[1] + 305 * s, K = KIT || { rect: [0, 0, 1, 1], reels: [0, 0, 1, 1], lens: [207, 300], top: [0] }, tp = hd + 6, nat = cy + (K.top[0] - 450) * s, need = (K.lens[1] - K.top[0] + 84) * s, avail = nb.top - pr.top - 12 - tp, ps = s * Math.min(1, avail / need), fits = ps === s && nat >= tp;
      // The projector stands where the room plan puts it; in a low window it comes down and gets smaller so it clears the bar and the names
      lim = null; SC = ps; CAM = [cx, cy, 1236 * s]; L0 = [Math.max(fits ? cx + (K.lens[0] - 720) * s : 0, (K.lens[0] - K.rect[0]) * ps + 2), fits ? cy + (K.lens[1] - 450) * s : tp + (K.lens[1] - K.top[0]) * ps];
      SP = [L0[0] + (K.rect[0] - K.lens[0]) * ps, L0[1] + (K.rect[1] - K.lens[1]) * ps, (K.rect[2] - K.rect[0]) * ps, (K.rect[3] - K.rect[1]) * ps]; RRu = [(K.reels[0] - K.rect[0]) / (K.rect[2] - K.rect[0]), (K.reels[1] - K.rect[1]) / (K.rect[3] - K.rect[1]), (K.reels[2] - K.reels[0]) / (K.rect[2] - K.rect[0]), (K.reels[3] - K.reels[1]) / (K.rect[3] - K.rect[1])]; FY = 1e5; }
    L = null; [[open, 0], [fb, 0]].forEach(([e]) => Object.assign(e.style, { left: F[0] + 'px', top: F[1] + 'px', width: F[2] + 'px', height: F[3] + 'px' }));
    q = Math.min(devicePixelRatio || 1, 1.5); cv.width = W * q; cv.height = H * q; bw = Math.round(cv.width / [2, 2.6, 3.4][ql] / (q > 1 ? 1.3 : 1)); bh = Math.round(bw * cv.height / cv.width);
    if (gl) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, ft); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, bw, bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ft, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
    if (was !== up) items.forEach(load); if (!up) fetchKit();
  };
  const paint = (t, vel, on, now) => {
    const i = clamp(Math.floor(t + 1e-5), 0, N - 1), j = Math.min(i + 1, N - 1), f = clamp(t - i, 0, 1), A = items[i], B = items[j], lead = f < .5 ? A : B; if (!gl || !A.ready || !B.ready) return lead;
    const live = e => { if (e.v && e.v.readyState >= 2 && (!e.v.paused || !e.live) && e.v.currentTime !== e.at) { e.at = e.v.currentTime; put(e, e.v); e.live = true; } };
    live(A); if (f > .001) live(B);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A.tx); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, B.tx);
    const go = (P, w, h) => { gl.viewport(0, 0, w, h); gl.useProgram(P.p); const u = P.u; gl.uniform1i(u.a, 0); gl.uniform1i(u.b, 1); gl.uniform4f(u.F, ...F); gl.uniform2f(u.L, ...L); gl.uniform2f(u.res, W, H); gl.uniform1f(u.px, w / W); gl.uniform1f(u.f, f); gl.uniform1f(u.on, on); gl.uniform1f(u.time, now / 1000 % 1000); gl.uniform1f(u.wv, wv); gl.uniform1f(u.ak, up ? .05 : .016); gl.uniform1i(u.ns, [56, 40, 28][ql]); if (u.s) gl.uniform1i(u.s, 2); if (u.vel) gl.uniform1f(u.vel, vel); if (u.N) { gl.uniform1f(u.bar, up ? hdH : 0); gl.uniform4f(u.N, ...NR); gl.uniform1f(u.nk, up ? .72 : .4); gl.uniform1f(u.fy, FY); gl.uniform1f(u.sc, SC); gl.uniform3f(u.CAM, ...CAM); gl.uniform4f(u.SP, ...SP); gl.uniform4f(u.RR, ...RRu); gl.uniform1f(u.rf, (rot / (2 * Math.PI / 3) % 1) * 12); gl.uniform1f(u.kit, kit && kit.every(k => k.ok) && !up ? 1 : 0); ['kA', 'kS', 'kL', 'rA', 'rS'].forEach((n, i) => gl.uniform1i(u[n], 3 + i)); } gl.drawArrays(gl.TRIANGLES, 0, 3); };
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); go(PB, bw, bh); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, ft); go(PM, cv.width, cv.height);
    return lead;
  };

  const stepPx = () => innerHeight * .72, secTop = () => sec.getBoundingClientRect().top + scrollY, target = () => clamp((scrollY - secTop()) / stepPx(), 0, N - 1), inside = () => { const y = scrollY - secTop(); return y >= 0 && y < (N - 1) * stepPx() + 2; };
  let finger = false, cur = null, lastN = 0, lastP = 0, t0 = 0, seen = true, glide = null, idle = 0, active = null, swing = 0;
  const to = (i, ms = 620) => { const a = scrollY, b = secTop() + clamp(i, 0, N - 1) * stepPx(); glide = still.matches ? (scrollTo(0, b), null) : { a, b, s: performance.now(), ms }; };
  const set = e => { if (e === active) return; active = e; open.href = e.u; open.setAttribute('aria-label', 'See the work: ' + e.t); see.href = e.u; items.forEach(o => o.b.setAttribute('aria-current', o === e)); fb.src = poster(e); };
  const DUR = 3200, first = !store('seen'); store('seen', '1'); // the strip runs through every work on the first visit only
  const tick = now => {
    requestAnimationFrame(tick); const raw = now - lastN, dt = Math.min(.05, raw / 1000); lastN = now; if (!seen) return;
    if (raw < 200 && window.__hold == null && !window.__keep) { if (raw > 24) { if (++slow > 24 && ql < 2) { ql++; slow = 0; size(); } } else if (raw < 18) slow = Math.max(0, slow - 1); }
    bar.classList.toggle('solid', sec.getBoundingClientRect().bottom < innerHeight * .8);
    if (glide) { const f = clamp((now - glide.s) / glide.ms, 0, 1), k = f < .5 ? 4 * f ** 3 : 1 - (-2 * f + 2) ** 3 / 2; scrollTo(0, glide.a + (glide.b - glide.a) * k); if (f === 1) glide = null; idle = now; }
    const T = target(); if (cur === null) { cur = T; if (T < .05 && !still.matches && first) t0 = now; }
    cur += (T - cur) * (still.matches ? 1 : 1 - Math.exp(-dt * 13)); if (Math.abs(T - cur) < 2e-4) cur = T;
    // The gate always stops on a whole frame
    if (!glide && !finger && !still.matches && inside() && now - idle > 240 && Math.abs(T - Math.round(T)) * stepPx() > 3) to(Math.round(T), 480);
    let t = cur, on = 1;
    if (t0) { const f = Math.min(1, (now - t0) / DUR), k = 1 - (1 - sm(.1, 1, f)) ** 2.2; t = cur + (N - 1 - cur) * (1 - k); on = sm(.04, .3, f) * (f < .3 ? .72 + .28 * Math.sin(now * .05) * Math.sin(now * .031) : 1); if (f === 1) t0 = 0; }
    if (still.matches) t = Math.round(t); else on *= 1 - .025 * (.5 + .5 * Math.sin(now * .021) * Math.sin(now * .0137)); if (window.__hold != null) { t = window.__hold; on = 1; }
    const vel = still.matches || window.__hold != null ? 0 : clamp((t - lastP) * .7, -.5, .5); lastP = t;
    const gx = mouse && !up ? clamp((mouse[0] / W - .5) * 2, -1, 1) : Math.sin(now / 5200) * .5, gy = mouse && !up ? clamp((mouse[1] / H - .5) * 2, -1, 1) : Math.cos(now / 6900) * .5, g = still.matches || !up ? [0, 0] : [gx * 46, 0];
    const goal = [L0[0] + g[0], L0[1] + g[1]]; if (lim && !up && F[0] - lim.x > 40) { const bx = F[0], by = F[1] + F[3]; goal[1] = Math.max(hdH + 46 + 62 * SC, Math.min(goal[1], by - (by - lim.y) * (bx - goal[0]) / (bx - lim.x))); } if (!L) L = goal; else { const k = 1 - Math.exp(-dt * 3.2); L = [L[0] + (goal[0] - L[0]) * k, L[1] + (goal[1] - L[1]) * k]; }
    // A change of film: the lamp dips and comes back a little too bright, the shutter flickers, the picture weaves in the gate and the reels run
    const lead = items[clamp(Math.round(t), 0, N - 1)]; if (lead !== active && active && !t0) chg = now;
    if (!still.matches && window.__hold == null) { const x = (now - chg) / 180, run = Math.min(1, Math.abs(vel) * 30); if (chg) on *= x < 1 ? .4 + .72 * sm(0, 1, x) : 1 + .12 * Math.exp(-(x - 1) * 2.5); on *= 1 + .08 * run * Math.sign(Math.sin(now * .39)); wv = (Math.sin(now * .083) * .0014 + Math.sin(now * .031) * .0008) * Math.max(run, chg ? Math.exp(-(now - chg) / 300) : 0); if (!paused) rot += dt * (.5 + Math.abs(vel) * 60); } else wv = 0;
    set(paint(t, vel, on, now));
    const i = Math.floor(t + 1e-5), near = t0 ? [0] : [i, t - i > .02 ? i + 1 : i];
    items.forEach((e, n) => { if (near.includes(n) || (!t0 && Math.abs(n - t) < 1.1)) film(e); const go = near.includes(n) && !paused; if (go) cut(e, now); else e.at = 0; if (!e.v) return; if (go && e.v.paused) e.v.play().catch(() => {}); else if (!go && !e.v.paused) e.v.pause(); });
  };
  addEventListener('touchstart', () => { finger = true; }, { passive: true }); ['touchend', 'touchcancel'].forEach(n => addEventListener(n, () => { finger = false; idle = performance.now(); }, { passive: true }));
  addEventListener('scroll', () => { if (!glide) idle = performance.now(); }, { passive: true });
  ['wheel', 'touchstart', 'keydown'].forEach(n => addEventListener(n, () => { glide = null; idle = performance.now(); if (t0) { t0 = 0; } }, { passive: true, capture: true }));
  items.forEach((e, i) => e.b.addEventListener('click', () => { if (t0) { t0 = 0; } if (Math.abs(i - target()) < .1) location.href = e.u; else to(i, 480 + 150 * Math.abs(i - target())); }));
  const say = () => { stop.textContent = paused ? 'Play' : 'Pause'; }; say();
  stop.addEventListener('click', () => { paused = !paused; store('paused', paused ? '1' : '0'); say(); });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (!seen) { items.forEach(o => o.v && o.v.pause()); bar.classList.add('solid'); } }).observe(sec);
  addEventListener('resize', size); document.fonts && document.fonts.ready.then(size); size(); requestAnimationFrame(tick);
  };
  if ($('.hz')) hz();
  play();

  // ---------- Page to page: the pressed image grows into the case ----------
  const name = (e, n) => { if (e) e.style.viewTransitionName = n; };
  const clear = () => $$(".med").forEach((m) => name(m, ""));
  const pick = (id) => {
    const hero = $(".hero .med");
    if (hero && id === here) return hero;
    const t = $$(".card, .nxt").find((e) => e.dataset.id === id);
    const m = t && $(".med", t), r = m?.getBoundingClientRect();
    return r && r.bottom > 0 && r.top < innerHeight ? m : null;
  };
  const isCase = (u) => !!u && /\/(work\/[^/]+|photography)\//.test(new URL(u).pathname);
  addEventListener("pageswap", (e) => {
    if (!e.viewTransition) return;
    e.viewTransition.ready.catch(() => {}); e.viewTransition.finished.catch(() => {});
    clear();
    const to = e.activation?.entry?.url, m = isCase(to) ? pick(slug(to)) : $(".hero .med");
    if (!m || m.getBoundingClientRect().bottom < innerHeight * .25) return;
    name(m, "film");
    const v = $("video", m);
    store("at", JSON.stringify({ id: isCase(to) ? slug(to) : here, t: v ? v.currentTime : $$("img", m).findIndex((x) => x.classList.contains("on")) }));
  });
  addEventListener("pagereveal", (e) => {
    const from = window.navigation?.activation?.from?.url;
    e.viewTransition?.ready.catch(() => {}); // a skipped transition is fine
    if (!e.viewTransition) return;
    clear();
    const id = isCase(location.href) ? here : slug(from), m = pick(id);
    if (!m) return;
    const at = JSON.parse(store("at") || "null"), v = $("video", m);
    if (at?.id === id && at.t >= 0) { if (v) v.currentTime = at.t; else if ($$("img", m)[at.t]?.src) show(m, at.t); }
    name(m, "film");
    e.viewTransition.finished.catch(() => {}).then(() => { clear(); play(); });
  });
  addEventListener("pageshow", (e) => { if (e.persisted) { clear(); play(); } });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("dialog[open]")) $("[data-close]")?.click(); });

  // ---------- Work filter ----------
  const filters = $$("button[data-f]");
  if (filters.length) filters[0].parentNode.hidden = false;
  filters.forEach((b) => b.addEventListener("click", () => {
    filters.forEach((x) => x.setAttribute("aria-pressed", x === b));
    const go = () => $$(".card").forEach((c) => (c.hidden = b.dataset.f !== "all" && !c.dataset.tags.split(" ").includes(b.dataset.f)));
    document.startViewTransition && !calm ? document.startViewTransition(go) : go();
  }));

  // ---------- Viewer ----------
  const shots = $$("a[data-lb]"), films = $$("a[data-film]");
  const viewer = (label) => { const d = document.createElement("dialog"); d.setAttribute("aria-label", label); document.body.append(d); d.addEventListener("click", (e) => { if (e.target.dataset.q === "0") d.close(); }); d.addEventListener("close", () => { root.style.overflow = ""; }); return d; };
  const plain = (e) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.button);
  if (shots.length) {
    let d, i = 0;
    const go = (n) => { i = (n + shots.length) % shots.length; const s = shots[i], im = $("img", d); im.src = s.href; im.alt = $("img", s).alt; $("p", d).textContent = s.dataset.cap || ""; };
    shots.forEach((s, n) => s.addEventListener("click", (e) => {
      if (!plain(e)) return;
      e.preventDefault();
      if (!d) {
        d = viewer("Image");
        d.innerHTML = '<div class="bar"><button data-q="0" autofocus>Close</button><div><button data-q="-1">Previous</button><button data-q="1">Next</button></div></div><img alt=""><p aria-live="polite"></p>';
        d.addEventListener("click", (x) => { const q = +x.target.dataset.q; if (q) go(i + q); });
        d.addEventListener("keydown", (x) => { if (x.key === "ArrowRight") go(i + 1); if (x.key === "ArrowLeft") go(i - 1); });
        let x0 = null;
        d.addEventListener("pointerdown", (x) => (x0 = x.pointerType === "touch" ? x.clientX : null));
        d.addEventListener("pointerup", (x) => { const k = x0 === null ? 0 : x.clientX - x0; if (Math.abs(k) > 50) go(i - Math.sign(k)); x0 = null; });
      }
      go(n); d.showModal(); root.style.overflow = "hidden";
    }));
  }
  films.forEach((a) => a.addEventListener("click", (e) => {
    if (!plain(e)) return;
    e.preventDefault();
    const d = viewer("Film"), embed = a.dataset.kind === "embed";
    d.innerHTML = '<div class="bar"><button data-q="0">Close</button></div><div class="scr"></div>';
    const v = document.createElement(embed ? "iframe" : "video");
    if (embed) { v.allow = "autoplay; fullscreen; picture-in-picture"; v.title = "Film"; } else { v.controls = v.playsInline = true; }
    v.src = a.dataset.film; ["--r", "--mw"].forEach((k) => v.style.setProperty(k, a.style.getPropertyValue(k)));
    $(".scr", d).append(v);
    d.addEventListener("close", () => d.remove());
    d.showModal(); root.style.overflow = "hidden";
    if (!embed) v.play().catch(() => {});
  }));
}
