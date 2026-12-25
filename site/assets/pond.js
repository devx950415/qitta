'use strict';
// The living background: koi below the surface of a pond, lily pads and flowers floating on it. Plain WebGL2, no libraries.
// Positions are CSS pixels with y pointing down. "World" positions stay with the water, which scrolls slower than the page.
// Texts that stand directly on the water are marked data-calm: flowers and koi keep clear of them, and the water is darker there.
// Parts of the page without cards are marked data-open: koi like to swim there, where they can be seen.
window.POND = (() => {
  const canvas = document.getElementById('pond');
  const { FLOWERS, NAMES, COLOURS, TINTS, ring, disc, spin, at } = FLORA;
  const TAU = Math.PI * 2, DEPTH = .62, CELL = 8, STEP = 1 / 60; // DEPTH: how far the water moves per scrolled pixel
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

  // ---- shaders ----
  const HEAD = '#version 300 es\nprecision highp float;\n';
  const PLACE = 'vec4 place(vec2 p, vec2 size) { return vec4(p.x / size.x * 2. - 1., 1. - p.y / size.y * 2., 0., 1.); }\n';
  const NOISE = `
    float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f);
      return mix(mix(rnd(i), rnd(i + vec2(1, 0)), f.x), mix(rnd(i + vec2(0, 1)), rnd(i + 1.), f.x), f.y); }\n`;

  const WATER_V = HEAD + 'void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }';
  const WATER_F = HEAD + NOISE + `
    uniform sampler2D uWaves, uKoi, uShade;
    uniform vec3 uDeep, uMid, uLine;
    uniform vec4 uCalm[2]; // boxes behind texts: the water is deeper there, so they always read well
    uniform vec2 uSize, uGrid;
    uniform float uPx, uTime, uScroll;
    out vec4 o;
    // Lines of light on the bottom: the borders between moving cells.
    float web(vec2 p, float t) {
      vec2 n = floor(p), f = fract(p); float a = 8., b = 8.;
      for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
        vec2 g = vec2(x, y), c = n + g, h = vec2(rnd(c), rnd(c + 71.7)), r = g + .5 + .42 * sin(t + 6.2831 * h) - f;
        float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
      return sqrt(b) - sqrt(a);
    }
    float wave(vec2 w) { return texture(uWaves, w / uGrid).r; }
    void main() {
      vec2 s = vec2(gl_FragCoord.x / uPx, uSize.y - gl_FragCoord.y / uPx), w = s + vec2(0, uScroll);
      vec2 g = vec2(wave(w + vec2(${CELL}, 0)) - wave(w - vec2(${CELL}, 0)), wave(w + vec2(0, ${CELL})) - wave(w - vec2(0, ${CELL})));
      vec2 bend = g * 46.;
      vec2 q = (w + bend) / 100.;
      float calm = 0.;
      for (int i = 0; i < 2; i++) { vec2 e = max(uCalm[i].xy - s, s - uCalm[i].zw); calm = max(calm, 1. - smoothstep(0., 150., length(max(e, 0.)))); }

      float d = noise(q * .32 + uTime * .03) * .62 + noise(q * .85 - uTime * .045) * .38;
      vec2 warp = vec2(noise(q * .9 + uTime * .09), noise(q * .9 + 40. - uTime * .08)) * .9;
      float thick = mix(.035, .2, noise(q * .7 + 9. + uTime * .05));
      float l1 = 1. - smoothstep(thick * .35, thick, web(q * .74 + warp, uTime * .42));
      float l2 = 1. - smoothstep(.0, .14, web(q * 1.3 - warp * 1.25 + 17., uTime * .55));
      float light = (l1 * .78 + l2 * .17) * mix(.35, 1., d) * (1. - .72 * calm);

      vec3 c = mix(uDeep, uMid, smoothstep(.22, .8, d) * (1. - .55 * calm));
      c = mix(c, uLine, light * .5);
      vec2 uv = vec2(s.x + bend.x, uSize.y - s.y - bend.y) / uSize;
      float shade = texture(uShade, uv + vec2(-18., 26.) / uSize).a;
      c = mix(c, uDeep * .45, shade * .62);
      vec4 k = texture(uKoi, uv);
      vec3 fish = mix(k.rgb, mix(uMid, uDeep, calm) * k.a, .1 + .66 * calm) + uLine * light * .16 * k.a; // koi dive below a text
      c = c * (1. - k.a) + fish;

      float slope = dot(g, vec2(-.62, -.78));
      c *= 1. + clamp(slope, -.5, .5) * .9;
      float glint = smoothstep(.034, .05, slope) * (1. - smoothstep(.07, .1, slope)); // thin lines of light on the flanks of a wave
      c = mix(c, vec3(1), (glint * .5 + smoothstep(.1, .3, slope) * .14) * (1. - .75 * calm));
      o = vec4(c, 1);
    }`;

  const KOI_V = HEAD + PLACE + `
    layout(location = 0) in vec4 aPos; // position, distance along the body, distance from the middle line
    layout(location = 1) in vec2 aMore; // light on this side, part (0 body, 1 fin)
    uniform vec2 uSize; out vec2 vAt; out vec2 vMore;
    void main() { vAt = aPos.zw; vMore = aMore; gl_Position = place(aPos.xy, uSize); }`;
  const KOI_F = HEAD + NOISE + `
    in vec2 vAt; in vec2 vMore; uniform float uLen, uSeed; uniform vec3 uBase, uPatch, uInk; uniform vec2 uMix; // uMix: how much patch and ink colour
    out vec4 o;
    float girth(float u) { return .235 * sqrt(max(u, 0.)) * pow(max(1. - u, 0.), .85) + .017 * smoothstep(0., .22, u); }
    float cut(float d) { return clamp(.5 - d * uLen, 0., 1.); } // crisp edge, one device pixel wide
    void main() {
      float u = vAt.x, s = vAt.y, side = abs(s);
      if (vMore.y > .5) { // side fin: a fan with rays
        float edge = max(side - .46 * sqrt(max(u, 0.)) * sqrt(max(1. - u, 0.)) - .06 * u, u - .97);
        float a = clamp(.5 - edge * uLen * .2, 0., 1.), ray = smoothstep(.2, .5, abs(fract(s / (u + .16) * 7.) - .5));
        o = vec4(mix(uBase, vec3(1), .45) * mix(.82, 1., ray), 1) * a * mix(.92, .5, u); return;
      }
      float w = girth(u), body = u < 0. ? cut(length(vAt)) : u > 1. ? 0. : cut(side - w);
      // tail: two lobes with rays
      float t = (u - .93) / .4, tw = mix(.012, .155, pow(clamp(t, 0., 1.), .85)), across = side / tw;
      float tail = t < 0. ? 0. : cut(side - tw) * cut((t - mix(.5, 1., smoothstep(0., .9, across))) * .4);
      float ray = smoothstep(.15, .45, abs(fract(s / tw * 4.5) - .5));
      vec3 fin = mix(uBase, vec3(1), .4) * mix(.8, 1., ray);
      // pattern: large crisp patches, then smaller ink marks
      float aa = 1.6 / uLen * 6.;
      float n = noise(vec2(u * 3.4 + uSeed * 17., s * 5.5 + uSeed * 5.)) * .75 + noise(vec2(u * 9. + uSeed * 31., s * 13.)) * .25;
      float m = noise(vec2(u * 6.2 + uSeed * 71., s * 9. + 3.)) * .8 + noise(vec2(u * 17., s * 21. + uSeed * 9.)) * .2;
      vec3 c = mix(uBase, uPatch, smoothstep(-aa, aa, n - 1. + uMix.x) * smoothstep(.02, .05, u));
      c = mix(c, uInk, smoothstep(-aa, aa, m - 1. + uMix.y));
      if (uMix.x < 0.) c = mix(c, uPatch, cut(length(vec2(u - .155, s)) - .052)); // one red spot on the head
      // scales, a line along the back, roundness
      vec2 g = vec2(u * 34., s * 58.); g.y += .5 * mod(floor(g.x), 2.);
      float scale = smoothstep(.36, .5, length(fract(g) - vec2(.15, .5))) * smoothstep(.2, .26, u) * smoothstep(.95, .8, u);
      c *= 1. - scale * .11 * smoothstep(110., 190., uLen);
      c = mix(c, c * .72, cut(side - .0055) * smoothstep(.3, .34, u) * smoothstep(.74, .7, u));
      float r = clamp(s / max(w, .001), -1., 1.);
      c *= 1. + .17 * r * vMore.x - .26 * smoothstep(.5, 1., abs(r));
      c = mix(c, vec3(.05, .05, .09), cut(length(vec2(u - .085, side - .047)) - .0095)); // eyes
      o = mix(vec4(fin, 1) * tail * mix(.95, .55, clamp(t, 0., 1.)), vec4(c, 1), body);
    }`;

  const LEAF_V = HEAD + PLACE + `
    layout(location = 0) in vec4 aPos; // position, half size, turn
    layout(location = 1) in vec4 aLook; // atlas cell, colour row, shadow (0 or 1), opacity
    uniform vec2 uSize; out vec2 vUv; out vec2 vOff; flat out vec3 vLook;
    void main() {
      vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; float a = cos(aPos.w), b = sin(aPos.w);
      vec2 r = vec2(c.x * a - c.y * b, c.x * b + c.y * a);
      vUv = (vec2(mod(aLook.x, 4.), floor(aLook.x / 4.)) + .5 + c * .5) / 4.; vOff = r; vLook = aLook.yzw;
      gl_Position = place(aPos.xy + r * aPos.z, uSize);
    }`;
  const LEAF_F = HEAD + `
    in vec2 vUv; in vec2 vOff; flat in vec3 vLook; uniform sampler2D uAtlas, uTones; uniform vec3 uDeep; uniform float uNight;
    out vec4 o;
    vec3 tone(int i) { return texelFetch(uTones, ivec2(i, int(vLook.x)), 0).rgb; }
    void main() {
      if (vLook.y > .5) { o = vec4(uDeep * .32, 1) * texture(uAtlas, vUv, 2.6).a * .5 * vLook.z; return; }
      vec4 t = texture(uAtlas, vUv, -.6); if (t.a < .004) discard;
      vec2 k = t.rg / t.a;
      vec3 petal = k.x < .5 ? mix(tone(0), tone(1), k.x * 2.) : mix(tone(1), tone(2), k.x * 2. - 1.);
      vec3 c = mix(petal, mix(tone(3), tone(4), k.x), clamp(k.y, 0., 1.));
      c *= 1. - .1 * dot(vOff, vec2(.6, .8)) - uNight * .14;
      o = vec4(c, 1) * t.a * vLook.z;
    }`;

  // ---- state ----
  let gl, flat, water, koi, leaf, W = 0, H = 0, px = 1, quality = 1, cols, rows, cur, prev, pulled, time = 0, frame = 0, resting, stocked;
  let colours, floating = [], drift = [], wanted = [], food = [], paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
  try { const saved = localStorage.getItem('motion'); if (saved) paused = saved === 'off'; } catch { /* storage may be blocked */ }
  const fish = [], world = () => scrollY * DEPTH;
  function openWater() { // top and bottom, on screen
    for (const el of document.querySelectorAll('[data-open]')) { const r = el.getBoundingClientRect(), t = Math.max(r.top, 0), b = Math.min(r.bottom, H); if (b - t > 200) return [t, b]; }
    return [0, H];
  }
  const calmBoxes = () => [...document.querySelectorAll('[data-calm]')].slice(0, 2).map((el) => { const r = el.getBoundingClientRect(); return [r.left - 14, r.top - 6, r.right + 14, r.bottom + 6]; });

  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    }
    gl.linkProgram(p);
    const u = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
    return { p, u, vao: gl.createVertexArray(), buf: gl.createBuffer() };
  }
  function texture(min = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, min === gl.NEAREST ? min : gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  function target() {
    const tex = texture(), fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fbo, resize(w, h) { this.w = w; this.h = h; gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); } };
  }

  // ---- atlas: flowers, two lily pads and a loose petal, stored as tones so that any colour can be applied ----
  const PAD = NAMES.length, PETAL = PAD + 2;
  function pad(notch, n) {
    const open = notch / 2, wedge = (TAU - notch) / n;
    const sector = (a, b) => `M${at(0, -10, 0)}L${at(0, -96, a)}A96 96 0 0 1 ${at(0, -96, b)}Z`;
    const every = (k) => Array.from({ length: n }, (_, i) => sector(open + i * wedge + k * wedge / 2, open + (i + .5) * wedge + k * wedge / 2)).join('');
    const rim = (r) => `M${at(0, -10, 0)}L${at(0, -r, open)}A${r} ${r} 0 1 1 ${at(0, -r, -open)}Z`;
    return [[rim(99), 1], [rim(96), .5], [every(0), .62], [every(1), .34], [disc(0, 0, 9), .9]];
  }
  const PADS = [pad(.34, 11), pad(.2, 15)];
  function drawAtlas() {
    const size = 512, c = Object.assign(document.createElement('canvas'), { width: size * 4, height: size * 4 }), x = c.getContext('2d');
    const cells = [...NAMES.map((n) => FLOWERS[n]), ...PADS, ring('notch', 1, -70, 78, 46, 1, .6)];
    cells.forEach((layers, i) => {
      x.setTransform(size * .0043, 0, 0, size * .0043, (i % 4 + .5) * size, ((i >> 2) + .5) * size);
      for (const [d, tone, centre] of layers) { x.fillStyle = `rgb(${Math.round(tone * 255)} ${centre ? 255 : 0} 0)`; x.fill(new Path2D(d)); }
    });
    return c;
  }
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const GREENS = [['#0a6b4a', '#1f9e63', '#5fd08a', '#0a6b4a', '#a5ecb4'], ['#1b7d2f', '#49b33c', '#9fe05a', '#1b7d2f', '#d6f59a']];

  function start() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
    if (!gl) return null;
    water = program(WATER_V, WATER_F); koi = program(KOI_V, KOI_F); leaf = program(LEAF_V, LEAF_F);
    gl.bindVertexArray(koi.vao); gl.bindBuffer(gl.ARRAY_BUFFER, koi.buf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16);
    gl.bindVertexArray(leaf.vao); gl.bindBuffer(gl.ARRAY_BUFFER, leaf.buf);
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); }
    leaf.atlas = texture(gl.LINEAR_MIPMAP_LINEAR);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, drawAtlas()); gl.generateMipmap(gl.TEXTURE_2D);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    const tones = [...TINTS.map((n) => COLOURS[n].slice(0, 5)), ...GREENS];
    leaf.tones = texture(gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 5, tones.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(tones.flat().flatMap((h) => [...hex(h), 255])));
    water.waves = texture(gl.LINEAR, gl.REPEAT); koi.view = target(); koi.shade = target();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return gl;
  }

  // ---- layout ----
  function readColours() { // the water's colours live in style.css
    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    colours = ['--water-deep', '--water', '--water-line'].map((name) => {
      canvas.style.color = `var(${name})`; probe.fillStyle = getComputedStyle(canvas).color; probe.fillRect(0, 0, 1, 1);
      return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255);
    });
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    const first = !W, wider = w !== W, c = Math.ceil(w / CELL) + 1, r = Math.ceil(h / CELL) + 24;
    W = w; H = h; px = Math.min(devicePixelRatio || 1, 2) * quality;
    canvas.width = Math.round(W * px); canvas.height = Math.round(H * px);
    if (c !== cols || r !== rows) { cols = c; rows = r; [cur, prev, pulled] = [0, 1, 2].map(() => new Float32Array(c * r)); }
    if (gl) {
      koi.view.resize(canvas.width, canvas.height); koi.shade.resize(Math.ceil(W / 7), Math.ceil(H / 7));
      gl.bindTexture(gl.TEXTURE_2D, water.waves); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, c, r, 0, gl.RED, gl.FLOAT, cur);
    }
    if (first) { stock(); arrange(); } else if (wider) { // rearrange when the window has come to rest
      clearTimeout(resting); resting = setTimeout(() => { if (Math.abs(W / stocked - 1) > .25) stock(); arrange(); }, 160);
    }
    draw();
  }

  // Repeatable random numbers, so that a page always gets the same arrangement.
  const dice = (seed) => () => { seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 1831565813 | 0; return ((seed ^ (seed >>> 14)) >>> 0) / 4294967296; };

  // Bouquets: each has an anchor; its flowers are packed around it, largest first.
  function arrange() {
    if (!W) return;
    const small = W < 700, page = Math.max(document.documentElement.scrollHeight, H), end = (page - H) * DEPTH + H, random = dice(7 + wanted.length);
    const k = small ? .58 : clamp(W / 1500, .78, 1.12);
    // Where the texts stand when they are on screen: the heading with the page at the top, the footer with the page at the end.
    const free = calmBoxes().map(([l, t, r, b], i) => { const up = scrollY - (i ? page - H : 0), lift = i ? end - H : 0; return [l, t + up + lift, r, b + up + lift]; });
    const gap = small ? 10 : 20; // room to drift without touching a text
    const clear = (x, y, r) => { r += gap; return free.every((f) => x + r < f[0] || x - r > f[2] || y + r < f[1] || y - r > f[3]); };
    const anchors = small // x, y, number of flowers
      ? [[W * .95, 118, 5], [W * .04, 34, 3], [W * .99, H * .46, 3], [W * .03, end - 70, 3], [W * .97, end - 96, 4]]
      : [[W * .86, H * .19, 14], [W * .7, H * .02, 4], [W * .985, H * .47, 4], [W * .012, H * .5, 4], [W * .13, end - 170, 7], [W * .88, end - 210, 9]];
    for (let y = H * .95, i = 0; y < end - 460; y += small ? 330 : 270, i++) anchors.push([i % 2 ? W * .005 : W * .995, y, 3]);
    const seats = anchors.flatMap(([x, y, n], i) => Array.from({ length: n }, (_, j) => [j / n + i * .013, x, y])).sort((a, b) => a[0] - b[0]);
    const float = (cell, row, x, y, r, wait, pad) => ({ cell, row, hx: x, hy: y, x, y, r, a: random() * TAU, vx: 0, vy: 0, va: 0, grow: 0, wait, seed: random() * 99, pad });
    const flowers = [], pads = [];
    [...wanted].sort((a, b) => b.size - a.size).slice(0, seats.length).forEach((f, i) => {
      const r = (24 + 92 * f.size) * k, turn = random() * TAU;
      for (let n = 0; n < 260; n++) { // walk outwards on a spiral until the flower fits
        const a = turn + n * 2.39996, d = 9 * Math.sqrt(n) * (1 + n / 120), x = seats[i][1] + d * Math.cos(a) * 1.15, y = seats[i][2] + d * Math.sin(a) * .95;
        if (!clear(x, y, r) || flowers.some((o) => Math.hypot(o.hx - x, o.hy - y) < (o.r + r) * .88)) continue;
        flowers.push(float(NAMES.indexOf(f.name), TINTS.indexOf(f.tint), x, y, r, .05 + i * .028, false)); break;
      }
    });
    const pick = dice(3), before = new Map(floating.filter((f) => f.pad && !f.closing).map((f) => [`${f.hx} ${f.hy}`, f]));
    for (const [x, y, n] of anchors) for (let i = 0; i < Math.ceil(n / 2.6) + 1; i++) { // lily pads; those that keep their place stay as they are
      const r = (58 + 62 * pick()) * k, a = pick() * TAU, d = (40 + 34 * Math.sqrt(n) * pick()) * k, hx = x + Math.cos(a) * d * 1.3, hy = y + Math.sin(a) * d, round = pick() < .5 ? 1 : 0, green = pick() < .6 ? 0 : 1;
      if (clear(hx, hy, r)) pads.push(before.get(`${hx} ${hy}`) ?? float(PAD + round, TINTS.length + green, hx, hy, r, i * .05, true));
    }
    const closing = paused ? [] : floating.filter((f) => f.grow > .05 && !pads.includes(f)).map((f) => ({ ...f, closing: true })); // the old close while the new open
    floating = [...pads, ...closing, ...flowers];
    if (paused) settle();
  }
  function settle() { for (const f of floating) f.grow = 1; floating = floating.filter((f) => !f.closing); draw(); }

  // Koi and loose petals.
  const KINDS = [ // base, patches, ink, how much of each (patches below 0: only a red spot on the head)
    [[1, .97, .93], [.95, .2, .07], [.08, .08, .13], .47, 0], [[1, .66, .12], [1, .8, .36], [.08, .08, .13], .42, 0], [[1, .97, .94], [.93, .16, .06], [.07, .07, .12], .4, .3],
    [[1, .98, .95], [.93, .12, .05], [.08, .08, .13], -1, 0], [[.98, .36, .08], [1, .55, .2], [.08, .08, .13], .35, 0], [[.1, .1, .16], [.95, .24, .08], [1, .96, .92], .44, .3]];
  function stock() {
    const random = dice(91), small = W < 700, n = small ? 3 : clamp(Math.round(W * H / 230000), 4, 7), len = clamp(W * .125, 104, 214);
    fish.length = 0; drift = []; stocked = W;
    for (let i = 0; i < n; i++) {
      const L = len * (.78 + .34 * random()), a = random() * TAU, x = W * (small ? .2 + .6 * random() : .42 + .5 * random()), y = H * (.08 + .8 * random()) + world();
      fish.push({ kind: KINDS[i % KINDS.length], L, a, v: 40, seed: random(), beat: random() * 9, body: Array.from({ length: 36 }, (_, j) => [x - Math.cos(a) * j * L * .039, y - Math.sin(a) * j * L * .039]) });
    }
    for (let i = 0, box = calmBoxes(), open = openWater(); i < 260; i++) swim(fish[i % n], .08, world(), box, open); // natural poses from the first frame on
    cur.fill(0); prev.fill(0); pulled.fill(0);
    for (let i = 0; i < (small ? 12 : 26); i++) {
      let x, y; do { x = W * random(); y = H * random(); } while (calmBoxes().some(([l, t, r, b]) => x > l && x < r && y > t && y < b));
      drift.push({ x, y: y + world(), r: (small ? 7 : 8) + 9 * random(), a: random() * TAU, row: [0, 1, 4, 1, 3, 9][i % 6], vx: 0, vy: 0, seed: random() * 99 });
    }
  }

  // ---- motion ----
  const cellAt = (x, y) => clamp(Math.round(x / CELL), 1, cols - 2) + (((Math.round(y / CELL) % rows) + rows) % rows) * cols;
  function slope(x, y) { const i = cellAt(x, y), n = cols * rows; return [cur[i + 1] - cur[i - 1], cur[(i + cols) % n] - cur[(i - cols + n) % n]]; }
  function press(x, y, r, force) { // push the surface down in a soft circle; the ring around it follows from the wave step
    const k = Math.ceil(r / CELL);
    for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) {
      const d = Math.hypot(i, j) * CELL / r; if (d < 1 && x + i * CELL > 0 && x + i * CELL < W) cur[cellAt(x + i * CELL, y + j * CELL)] -= force * (.5 + .5 * Math.cos(d * Math.PI));
    }
  }
  function ripple() {
    for (let r = 0; r < rows; r++) {
      const o = r * cols, up = ((r + rows - 1) % rows) * cols, dn = ((r + 1) % rows) * cols;
      for (let c = 1; c < cols - 1; c++) {
        const i = o + c, v = cur[i], pull = cur[i - 1] + cur[i + 1] + cur[up + c] + cur[dn + c] - 4 * v;
        prev[i] = v + (v - prev[i]) * .98 + .2 * pull + .07 * (pull - pulled[i]); // the last term smooths out waves smaller than the grid can carry
        pulled[i] = pull;
      }
      prev[o] = prev[o + 1]; prev[o + cols - 1] = prev[o + cols - 2];
    }
    [cur, prev] = [prev, cur];
  }
  const flow = (x, y, s) => [Math.sin(y * .0042 + time * .16 + s) * 7 + Math.sin(x * .0026 - time * .1) * 5, Math.cos(x * .0036 + time * .13 + s) * 6 + Math.sin(y * .003 + time * .09) * 4];

  function step(dt) {
    time += dt;
    const top = world(), box = calmBoxes(), open = openWater();
    if (Math.random() < dt * .55) press(Math.random() * W, top + Math.random() * H, 16 + Math.random() * 8, .3 + Math.random() * .3);
    for (const f of floating) {
      if (f.closing) { f.grow -= dt * 3.4; continue; }
      if (f.wait > 0) { f.wait -= dt; continue; }
      if (f.grow < 1) f.grow = Math.min(1, f.grow + dt * 1.25);
      if (f.y < top - 260 || f.y > top + H + 260) { f.x += (f.hx - f.x) * .05; f.y += (f.hy - f.y) * .05; f.vx = f.vy = 0; continue; }
      const [gx, gy] = slope(f.x, f.y), [cx, cy] = flow(f.x, f.y, f.seed), heavy = f.pad ? .45 : 1;
      f.vx += ((f.hx - f.x) * .55 + cx * 1.5 - gx * 620 * heavy - f.vx * 1.5) * dt; f.vy += ((f.hy - f.y) * .55 + cy * 1.5 - gy * 620 * heavy - f.vy * 1.5) * dt;
      for (const [l, t, r, b] of box) { // a text pushes away what drifts over it
        const ox = f.x - clamp(f.x, l, r), oy = f.y - top - clamp(f.y - top, t, b), d = Math.hypot(ox, oy); if (d >= f.r) continue;
        const push = (f.r - d) * 40 * dt; if (d) { f.vx += ox / d * push; f.vy += oy / d * push; } else f.vx += f.x * 2 > l + r ? push : -push;
      }
      f.x += f.vx * dt; f.y += f.vy * dt;
      f.va += ((Math.sin(time * .21 + f.seed) * .055 + (gx - gy) * 1.6 * heavy) - f.va) * dt * 1.4; f.a += f.va * dt;
    }
    floating = floating.filter((f) => !f.closing || f.grow > 0);
    for (const p of drift) {
      const [gx, gy] = slope(p.x, p.y), [cx, cy] = flow(p.x, p.y, p.seed * .02);
      p.vx += (cx * 1.6 + 7 - gx * 900 - p.vx) * dt * 1.8; p.vy += (cy * 1.6 + 3 - gy * 900 - p.vy) * dt * 1.8;
      for (const [l, t, r, b] of box) { // around the texts, by the shorter way
        const y = p.y - top; if (p.x < l - 16 || p.x > r + 16 || y < t - 16 || y > b + 16) continue;
        if (r - p.x < Math.min(y - t, b - y) * 2) p.vx += 90 * dt; else p.vy += (y - t < b - y ? -90 : 90) * dt;
      }
      p.x += p.vx * dt; p.y += p.vy * dt; p.a += (Math.sin(time * .3 + p.seed) * .3 + p.vx * .01) * dt;
      if (p.x > W + 30) p.x = -30; else if (p.x < -30) p.x = W + 30;
      const span = H + 80; if (p.y > top + H + 40) p.y -= span; else if (p.y < top - 40) p.y += span;
    }
    for (const k of fish) swim(k, dt, top, box, open);
    food = food.filter((f) => (f.left -= dt) > 0);
  }

  function swim(k, dt, top, box, open) {
    const head = k.body[0], [x, y] = head, sy = y - top, L = k.L, edge = Math.min(110, (open[1] - open[0]) * .3);
    let hx = Math.cos(k.a), hy = Math.sin(k.a);
    const wander = Math.sin(time * .31 + k.seed * 40) * .6 + Math.sin(time * .53 + k.seed * 17) * .5;
    let dx = hx - hy * wander * .5, dy = hy + hx * wander * .5;
    dx += smooth(W * .12, -20, x) * 2.4 - smooth(W * .88, W + 20, x) * 2.4;
    dy += (smooth(open[0] + edge, open[0] - edge, sy) - smooth(open[1] - edge, open[1] + edge, sy)) * 2;
    const m = L * .35;
    for (const [l, t, r, b] of box) if (x > l - m && x < r + m && sy > t - m && sy < b + m) { // keep clear of the texts
      const ox = x - (l + r) / 2, oy = sy - (t + b) / 2, d = Math.hypot(ox, oy) || 1; dx += ox / d * 2.2; dy += oy / d * 2.2;
    }
    for (const o of fish) if (o !== k) { const ox = x - o.body[6][0], oy = y - o.body[6][1], d = Math.hypot(ox, oy); if (d < L * .8) { dx += ox / d * (1 - d / L / .8) * 1.9; dy += oy / d * (1 - d / L / .8) * 1.9; } }
    let speed = L * (.24 + .1 * Math.sin(time * .4 + k.seed * 30));
    const bite = food.filter((f) => Math.hypot(f.x - x, f.y - y) < 620).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    if (bite) {
      const ox = bite.x - x, oy = bite.y - y, d = Math.hypot(ox, oy) || 1; dx += ox / d * 3.4; dy += oy / d * 3.4; speed = L * clamp(d / 160, .3, .95);
      if (d < 16) { bite.left = 0; press(x, y, 22, .8); }
    }
    let turn = Math.atan2(dy, dx) - k.a; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    k.a += clamp(turn * 1.7, -1.5, 1.5) * dt; k.v += (speed - k.v) * dt * 2.2;
    k.beat += dt * (2.2 + k.v / L * 5.4);
    hx = Math.cos(k.a); hy = Math.sin(k.a); head[0] += hx * k.v * dt; head[1] += hy * k.v * dt;
    const seg = L * .039;
    for (let i = 1; i < k.body.length; i++) { // each joint follows the one before it and may only bend a little
      const p = k.body[i - 1], q = k.body[i]; let a = Math.atan2(q[1] - p[1], q[0] - p[0]);
      const before = i > 1 ? Math.atan2(p[1] - k.body[i - 2][1], p[0] - k.body[i - 2][0]) : k.a + Math.PI;
      let bend = a - before; bend = Math.atan2(Math.sin(bend), Math.cos(bend)); a = before + clamp(bend, -.13, .13);
      q[0] = p[0] + Math.cos(a) * seg; q[1] = p[1] + Math.sin(a) * seg;
    }
    const jump = H + 2 * L + 200, far = y - top < -L - 100 ? jump : y - top > H + L + 100 ? -jump : 0;
    if (far) for (const p of k.body) p[1] += far;
    if (Math.random() < dt * k.v / L * 2.4) press(k.body[26][0], k.body[26][1], 15, .1 + k.v / L * .16);
  }

  // ---- drawing ----
  const ROWS = 36, MARGIN = .17, mesh = new Float32Array((ROWS * 2 + 8) * 6);
  function shape(k, top) { // body and tail as one ribbon along the spine, plus two fins
    const { body, L } = k, pts = [];
    for (let i = 0; i < ROWS; i++) {
      const u = (i - 1) * .039, j = Math.max(0, i - 1), a = body[Math.max(0, j - 1)], b = body[Math.min(ROWS - 1, j + 1)];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d;
      const sway = (.012 + .062 * Math.max(0, u - .12) ** 1.6) * Math.sin(k.beat - u * 4.6) * L * (.75 + k.v / L * .5);
      const ox = i ? 0 : (body[0][0] - body[1][0]), oy = i ? 0 : (body[0][1] - body[1][1]);
      pts.push([body[j][0] + ox + nx * sway, body[j][1] + oy + ny * sway - top, nx, ny, u]);
    }
    let o = 0; const put = (...v) => { mesh.set(v, o); o += 6; };
    for (const s of [-1, 1]) {
      const p = pts[7], back = Math.atan2(pts[9][1] - p[1], pts[9][0] - p[0]), a = back - s * (.82 + .24 * Math.sin(k.beat * .55 + s)), fl = L * .235, fw = L * .235;
      const bx = p[0] + p[2] * s * L * .07, by = p[1] + p[3] * s * L * .07, c = Math.cos(a), e = Math.sin(a);
      for (const [u, v] of [[0, -.5], [0, .5], [1, -.5], [1, .5]]) put(bx + c * fl * u - e * fw * v, by + e * fl * u + c * fw * v, u, v, 0, 1);
    }
    for (const [x, y, nx, ny, u] of pts) for (const s of [-1, 1]) put(x + nx * s * MARGIN * L, y + ny * s * MARGIN * L, u, s * MARGIN, -(nx * .62 + ny * .78), 0);
  }
  function drawFish(top) {
    gl.useProgram(koi.p); gl.bindVertexArray(koi.vao); gl.uniform2f(koi.u.uSize, W, H);
    for (const to of [koi.view, koi.shade]) { gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo); gl.viewport(0, 0, to.w, to.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.bindBuffer(gl.ARRAY_BUFFER, koi.buf);
    for (const k of fish) {
      const y = k.body[8][1] - top; if (y < -k.L * 1.5 || y > H + k.L * 1.5) continue;
      shape(k, top); gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.DYNAMIC_DRAW);
      const [base, patch, ink, a, b] = k.kind; gl.uniform1f(koi.u.uSeed, k.seed); gl.uniform3fv(koi.u.uBase, base); gl.uniform3fv(koi.u.uPatch, patch); gl.uniform3fv(koi.u.uInk, ink); gl.uniform2f(koi.u.uMix, a, b);
      for (const to of [koi.view, koi.shade]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo); gl.viewport(0, 0, to.w, to.h); gl.uniform1f(koi.u.uLen, k.L * to.w / W);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.drawArrays(gl.TRIANGLE_STRIP, 4, 4); gl.drawArrays(gl.TRIANGLE_STRIP, 8, ROWS * 2);
      }
    }
  }
  const spring = (t) => t >= 1 ? 1 : 1 - Math.cos(t * 4.2) * Math.exp(-4.6 * t) * (1 - t);
  const quads = new Float32Array(8 * 1200);
  function drawFlowers(top) {
    let n = 0; const put = (...v) => { quads.set(v, n * 8); n++; };
    const show = (f, lift) => {
      const y = f.y - top, size = f.closing ? smooth(0, 1, f.grow) : f.grow <= 0 ? 0 : spring(f.grow), r = f.r * 1.163 * size;
      if (r < 1 || y < -r - 40 || y > H + r + 40 || n > 1190) return;
      const bob = 1 + clamp(cur[cellAt(f.x, f.y)], -.6, .6) * .09, a = f.a - (1 - size) * 1.4;
      put(f.x + lift * .62, y + lift, r * bob, a, f.cell, f.row, 1, 1); put(f.x, y, r * bob, a, f.cell, f.row, 0, 1);
    };
    for (const f of floating) if (f.pad) show(f, 9);
    for (const p of drift) { const y = p.y - top; put(p.x + 3, y + 5, p.r, p.a, PETAL, p.row, 1, 1); put(p.x, y, p.r, p.a, PETAL, p.row, 0, 1); }
    for (const f of floating) if (!f.pad) show(f, 8 + f.r * .1);
    gl.useProgram(leaf.p); gl.bindVertexArray(leaf.vao); gl.bindBuffer(gl.ARRAY_BUFFER, leaf.buf); gl.bufferData(gl.ARRAY_BUFFER, quads.subarray(0, n * 8), gl.DYNAMIC_DRAW);
    gl.uniform2f(leaf.u.uSize, W, H); gl.uniform3fv(leaf.u.uDeep, colours[0]); gl.uniform1f(leaf.u.uNight, dark.matches ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, leaf.atlas); gl.uniform1i(leaf.u.uAtlas, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, leaf.tones); gl.uniform1i(leaf.u.uTones, 1);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }
  function draw() {
    if (!W || !colours) return;
    if (!gl) { picture(); return; }
    if (gl.isContextLost()) return;
    const top = world(), boxes = [...calmBoxes(), [-999, -999, -999, -999], [-999, -999, -999, -999]].slice(0, 2);
    drawFish(top);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(water.p); gl.bindVertexArray(water.vao);
    [water.waves, koi.view.tex, koi.shade.tex].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(water.u[['uWaves', 'uKoi', 'uShade'][i]], i); });
    gl.activeTexture(gl.TEXTURE0); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RED, gl.FLOAT, cur);
    ['uDeep', 'uMid', 'uLine'].forEach((u, i) => gl.uniform3fv(water.u[u], colours[i]));
    gl.uniform4fv(water.u['uCalm[0]'], boxes.flat()); gl.uniform2f(water.u.uSize, W, H); gl.uniform2f(water.u.uGrid, cols * CELL, rows * CELL);
    gl.uniform1f(water.u.uPx, px); gl.uniform1f(water.u.uTime, time + 20); gl.uniform1f(water.u.uScroll, top);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    drawFlowers(top);
  }
  function picture() { // without WebGL2: the same arrangement as a still picture
    const css = (c) => `rgb(${c.map((v) => Math.round(v * 255))})`, top = world(), back = flat.createLinearGradient(0, 0, canvas.width, canvas.height);
    back.addColorStop(0, css(colours[0])); back.addColorStop(1, css(colours[1]));
    flat.setTransform(1, 0, 0, 1, 0, 0); flat.fillStyle = back; flat.fillRect(0, 0, canvas.width, canvas.height);
    const mix = (a, b, t) => css(hex(a).map((v, i) => (v + (hex(b)[i] - v) * t) / 255));
    for (const f of floating) {
      if (f.y - top < -f.r || f.y - top > H + f.r) continue;
      const c = f.pad ? GREENS[f.row - TINTS.length] : COLOURS[TINTS[f.row]], z = f.r / 100 * px;
      flat.setTransform(z * Math.cos(f.a), z * Math.sin(f.a), -z * Math.sin(f.a), z * Math.cos(f.a), f.x * px, (f.y - top) * px);
      for (const [d, tone, centre] of f.pad ? PADS[f.cell - PAD] : FLOWERS[NAMES[f.cell]]) {
        flat.fillStyle = centre ? mix(c[3], c[4], tone) : tone < .5 ? mix(c[0], c[1], tone * 2) : mix(c[1], c[2], tone * 2 - 1); flat.fill(new Path2D(d));
      }
    }
  }

  // ---- clock ----
  let last = 0, owed = 0, times = [], before = 0, fixed = false;
  function tick(now) {
    frame = 0; if (paused || document.hidden) return;
    const dt = (now - last) / 1000 || STEP; last = now; owed = Math.min(owed + dt, .1);
    while (owed >= STEP) { ripple(); step(STEP); owed -= STEP; }
    draw(); frame = requestAnimationFrame(tick);
    if (!fixed && times.push(dt) >= 70) { judge(times.sort((a, b) => a - b)[35]); times = []; }
  }
  // Slow computers get fewer pixels; if that is not enough, a still picture.
  function judge(typical) {
    if (before && typical > before * .92) { quality /= .75; fixed = true; resize(); } // fewer pixels did not help, so the limit is elsewhere
    else if (typical > .023 && quality > .45) { before = typical; quality *= .75; resize(); }
    else before = 0;
    if (typical > .12 && (fixed || quality < .6)) { api.pause(true); api.onchange?.(); }
  }
  const wake = () => { if (gl && !frame && !paused && !document.hidden) { last = performance.now(); times = []; frame = requestAnimationFrame(tick); } };

  function init() {
    try { gl = start(); } catch (e) { console.warn('The pond stays a still picture:', e.message); }
    if (!gl) { flat = canvas.getContext('2d'); paused = true; }
  }
  const api = {
    get live() { return !!gl; }, get paused() { return paused; }, onchange: null,
    pause(on) { paused = on; if (on) settle(); else wake(); },
    set(list, turn = 0) { // the flowers of the page on show; turn: -1 or 1 when paging, which sends a current through the pond
      wanted = list; arrange(); if (paused || !turn) return;
      for (const f of floating) f.vx -= turn * (90 + 150 * Math.random()) * (f.pad ? .5 : 1);
      for (const p of drift) p.vx -= turn * (260 + 260 * Math.random());
    },
    drop(x, y, force, r) { if (!paused) press(x, y + world(), r, force); },
    feed(x, y) { if (paused) return; press(x, y + world(), 26, 1.3); food.push({ x, y: y + world(), left: 7 }); }, // koi come to where the water is touched
    nudge({ left, right, top, bottom }) { // a card dips into the water
      if (paused) return;
      const y0 = top + world(), y1 = bottom + world(), soft = 28;
      for (let y = Math.max(y0, world()) - soft; y < Math.min(y1, world() + H) + soft; y += CELL) for (let x = Math.max(left, 0) - soft; x < Math.min(right, W) + soft; x += CELL) {
        const d = Math.abs(Math.max(left - x, x - right, y0 - y, y - y1)) / soft; if (d < 1) cur[cellAt(x, y)] -= .34 * (.5 + .5 * Math.cos(d * Math.PI));
      }
    },
  };
  init(); readColours(); resize(); wake();
  new ResizeObserver(() => { if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize(); }).observe(canvas);
  document.addEventListener('visibilitychange', wake);
  dark.addEventListener('change', () => { readColours(); draw(); });
  addEventListener('scroll', () => { if (paused) draw(); }, { passive: true });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(frame); frame = 0; });
  canvas.addEventListener('webglcontextrestored', () => { start(); W = 0; resize(); wake(); });
  return api;
})();
