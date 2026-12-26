'use strict';
/* Under the Stone — moteur de rendu de la fourmilière (version 3.0, piste A du cahier des charges).
   PixiJS (vendor/pixi-gl.min.js, licence MIT) fait dessiner le nid par la carte graphique du téléphone : lumière du jour qui
   descend par l'ouverture, ombres, poussière du creusement, pluie, neige, jour et nuit à l'heure réelle (game/sky.js).
   Les illustrations Canva sont gardées. Tout est dans le téléphone : rien ne vient du réseau.
   La vie de la colonie (qui va où) reste dans game/scene.js, qui sait aussi dessiner sans carte graphique en cas de besoin. */
const GLR = (() => {
  const LIB = 'vendor/pixi-gl.min.js', PXU = 4, MW = NEST.w, MH = NEST.h + SKY_H, ENT = NEST.entrance;
  let PX = null, R = null, cv = null, root = null, ui = null, world = null, U = null, bat = null, P0 = null, lost = false;
  const has = k => typeof k === 'string' && !!GSRC[k];

  /* ---------- démarrage ---------- */
  const script = src => new Promise((ok, ko) => { if (window.PIXI) return ok(); const s = document.createElement('script'); s.src = src; s.onload = () => ok(); s.onerror = () => ko(new Error('bibliothèque absente')); document.head.appendChild(s); });
  function supported() {
    try { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return false; const ok = g.getParameter(g.MAX_TEXTURE_SIZE) >= 4096, e = g.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); return ok; } catch (e) { return false; }
  }
  function init() {
    return P0 || (P0 = (async () => {
      if (!supported()) throw new Error('WebGL 2 absent');
      await script(LIB); PX = window.PIXI;
      await new Promise((ok, ko) => gReady(NEED_IMG, ok, () => ko(new Error('image absente'))));
      cv = document.createElement('canvas'); cv.id = 'cv';
      R = new PX.WebGLRenderer();
      await R.init({canvas: cv, width: 360, height: 400, resolution: 1, antialias: false, backgroundColor: 0x120c08, backgroundAlpha: 1, powerPreference: 'default', preferWebGLVersion: 2, hello: false, skipExtensionImports: true, gcActive: false});
      cv.addEventListener('webglcontextlost', () => { lost = true; });
      cv.addEventListener('webglcontextrestored', () => { lost = false; });
      root = new PX.Container(); ui = new PX.Container();
      noiseTex(); atlasTex(); worldMesh(); bat = batch(5200);
      root.addChild(world, bat.mesh);
      return true;
    })());
  }
  const NEED_IMG = ['nest', 'top', 'minor', 'major', 'queen', 'minor_b', 'major_b', 'queen_b', 'eggs', 'larva', 'cocoon', 'seed', 'drop', 'fly', ...Object.keys(NEST.layers).map(k => 'n_' + k)];

  /* ---------- textures ---------- */
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  let texNoise, texAtlas, texNest, texMap;
  const source = (resource, o) => new PX.CanvasSource({resource, scaleMode: 'linear', addressMode: 'clamp-to-edge', ...o});
  /* bruit qui se raccorde (256 × 256) : r nuages, g grain fin, b traînées de lumière, a deuxième couche de nuages */
  function noiseTex() {
    const n = 256, out = new Uint8Array(n * n * 4);
    const layer = (per, seed) => { const g = new Float32Array(per * per); for (let i = 0; i < g.length; i++) g[i] = h2(i, seed, 7.31); return (x, y) => {
      const fx = x / n * per, fy = y / n * per, x0 = Math.floor(fx), y0 = Math.floor(fy), u = fx - x0, v = fy - y0, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), G2 = (i, j) => g[((j % per + per) % per) * per + (i % per + per) % per];
      return (G2(x0, y0) * (1 - a) + G2(x0 + 1, y0) * a) * (1 - b) + (G2(x0, y0 + 1) * (1 - a) + G2(x0 + 1, y0 + 1) * a) * b; }; };
    const oct = (p0, seed, k) => { const L = Array.from({length: k}, (_, i) => layer(p0 << i, seed + i * 3)); return (x, y) => { let s = 0, a = .5; for (const f of L) { s += a * f(x, y); a *= .5; } return s / (1 - Math.pow(.5, k)); }; };
    const A = oct(4, 1, 6), B = oct(8, 40, 5), C = layer(128, 80), D = layer(64, 90), E = oct(16, 120, 3);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; out[i] = A(x, y) * 255; out[i + 1] = (C(x, y) * .6 + D(x, y) * .4) * 255; out[i + 2] = E(x, y) * 255; out[i + 3] = B(x, y) * 255; }
    texNoise = new PX.BufferImageSource({resource: out, width: n, height: n, format: 'rgba8unorm', alphaMode: 'no-premultiply-alpha', scaleMode: 'linear', addressMode: 'repeat', autoGenerateMipmaps: true, mipmapFilter: 'linear'});
  }
  /* planche des petites images : corps, pattes, antennes, couvain, nourriture, particules */
  const REG = {}, AW = 1536, AH = 1024;
  function atlasTex() {
    const c = canvas(AW, AH), x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    let px = 0, py = 0, row = 0; const PAD = 14;
    const put = (k, w, h, f) => { if (px + w + 2 * PAD > AW) { px = 0; py += row; row = 0; } x.save(); x.translate(px + PAD, py + PAD); f(x, w, h); x.restore(); REG[k] = {u0: (px + PAD) / AW, v0: (py + PAD) / AH, u1: (px + PAD + w) / AW, v1: (py + PAD + h) / AH, w, h}; px += w + 2 * PAD; row = Math.max(row, h + 2 * PAD); };
    const img = (k, name, sx, sy, sw, sh) => put(k, sw, sh, g => g.drawImage(gImg(name), sx, sy, sw, sh, 0, 0, sw, sh));
    img('queen', 'queen_b', 0, 0, 432, 158); img('major', 'major_b', 0, 18, 378, 130); img('minor', 'minor_b', 0, 0, 300, 102);
    /* ombres portées : silhouettes entières, floues */
    const sil = (k, name, flip) => { const im = gImg(name), W = 128, H = Math.round(W * im.naturalHeight / im.naturalWidth); put(k, W, H, g => { const s = canvas(32, Math.round(32 * H / W)), q = s.getContext('2d'); if (flip) { q.translate(32, 0); q.scale(-1, 1); } q.drawImage(im, 1.5, 1.5, 29, s.height - 3); q.globalCompositeOperation = 'source-in'; q.setTransform(1, 0, 0, 1, 0, 0); q.fillStyle = '#000'; q.fillRect(0, 0, 32, 99); g.drawImage(s, 0, 0, W, H); }); };
    sil('s_queen', 'queen', true); sil('s_major', 'major'); sil('s_minor', 'minor');
    img('larva', 'larva', 0, 0, 140, 175); img('cocoon', 'cocoon', 0, 0, 110, 227); img('seed', 'seed', 0, 0, 90, 130); img('drop', 'drop', 0, 0, 90, 90); img('fly', 'fly', 0, 0, 120, 90);
    /* un œuf seul, pris dans la grappe peinte */
    put('egg', 62, 54, g => { g.save(); g.beginPath(); g.ellipse(31, 27.5, 28.5, 25.5, -0.12, 0, 7); g.clip(); g.drawImage(gImg('eggs'), 32, 1, 62, 54, 0, 0, 62, 54); g.restore(); });
    limbs(put); parts(put);
    texAtlas = source(c, {autoGenerateMipmaps: true, mipmapFilter: 'linear', lodMaxClamp: 4});
  }
  /* pattes et antennes peintes en gris clair (la couleur vient au dessin) : volume arrondi, reflet, soies */
  function limbs(put) {
    const paint = (k, w, h, prof, extra) => put(k, w, h, g => {
      const m = h / 2, top = [], bot = []; for (let i = 0; i <= 40; i++) { const u = i / 40, t = prof(u) * (m - 3); top.push([5 + u * (w - 10), m - t]); bot.push([5 + u * (w - 10), m + t]); }
      g.beginPath(); top.concat(bot.reverse()).forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath();
      const gr = g.createLinearGradient(0, 3, 0, h - 3); gr.addColorStop(0, '#6e6e6e'); gr.addColorStop(.26, '#ffffff'); gr.addColorStop(.5, '#a8a8a8'); gr.addColorStop(1, '#3a3a3a');
      g.fillStyle = gr; g.fill(); g.lineWidth = 1; g.strokeStyle = 'rgba(20,20,20,.55)'; g.stroke(); if (extra) extra(g, w, h, m); });
    const hair = (g, w, h, m, n, len, a0, a1) => { g.strokeStyle = 'rgba(210,200,180,.55)'; g.lineWidth = .9; for (let i = 0; i < n; i++) { const u = a0 + (a1 - a0) * i / n, x = 5 + u * (w - 10), s = i % 2 ? 1 : -1; g.beginPath(); g.moveTo(x, m + s * m * .42); g.lineTo(x + len * .7, m + s * (m * .42 + len)); g.stroke(); } };
    paint('fem', 132, 34, u => .42 + .58 * Math.sin(Math.PI * Math.min(1, .12 + u * .86)) ** .9, (g, w, h, m) => hair(g, w, h, m, 9, 4, .2, .9));
    paint('tib', 132, 28, u => .46 + .40 * Math.sin(Math.PI * Math.min(1, .2 + u * .72)), (g, w, h, m) => { hair(g, w, h, m, 16, 5, .15, .95); g.strokeStyle = '#d8c8a8'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(w - 12, m + 4); g.lineTo(w - 3, m + 12); g.stroke(); });
    const beads = (k, w, h, n, prof) => put(k, w, h, g => { const m = h / 2; for (let i = 0; i < n; i++) { const u = (i + .5) / n, x = 4 + u * (w - 8), r = prof(u) * (m - 1.5), l = (w - 8) / n * .62; const gr = g.createLinearGradient(0, m - r, 0, m + r); gr.addColorStop(0, '#8a8a8a'); gr.addColorStop(.3, '#ffffff'); gr.addColorStop(1, '#383838'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, m, l, r, 0, 0, 7); g.fill(); } });
    beads('tar', 84, 16, 5, u => .95 - .45 * u); beads('fun', 120, 16, 10, u => .55 + .35 * u); paint('sca', 100, 16, u => .55 + .3 * u);
  }
  function parts(put) {
    const rad = (k, s, st) => put(k, s, s, g => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); st.forEach(([o, a]) => r.addColorStop(o, `rgba(255,255,255,${a})`)); g.fillStyle = r; g.fillRect(0, 0, s, s); });
    rad('dot', 32, [[0, 1], [.35, .75], [1, 0]]); rad('glow', 128, [[0, 1], [.2, .62], [.5, .2], [1, 0]]); rad('blob', 64, [[0, 1], [.45, .8], [1, 0]]);
    put('puff', 64, 64, g => { for (let i = 0; i < 16; i++) { const a = h2(i, 1, 5) * 6.3, d = h2(i, 2, 5) * 17, r = 8 + h2(i, 3, 5) * 9, q = g.createRadialGradient(32 + Math.cos(a) * d, 32 + Math.sin(a) * d, 0, 32 + Math.cos(a) * d, 32 + Math.sin(a) * d, r); q.addColorStop(0, 'rgba(255,255,255,.26)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); } });
    put('ring', 128, 128, g => { g.strokeStyle = '#fff'; g.lineWidth = 5; g.shadowColor = '#fff'; g.shadowBlur = 9; g.beginPath(); g.arc(64, 64, 50, 0, 7); g.stroke(); });
    put('streak', 8, 72, g => { const q = g.createLinearGradient(0, 0, 0, 72); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(.75, 'rgba(255,255,255,.75)'); q.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = q; g.beginPath(); g.moveTo(4, 0); g.lineTo(6, 68); g.quadraticCurveTo(4, 73, 2, 68); g.closePath(); g.fill(); });
    put('flake', 40, 40, g => { g.translate(20, 20); const q = g.createRadialGradient(0, 0, 0, 0, 0, 17); q.addColorStop(0, 'rgba(255,255,255,.95)'); q.addColorStop(.45, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(-20, -20, 40, 40); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.6; for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 15); g.moveTo(0, 9); g.lineTo(4, 13); g.moveTo(0, 9); g.lineTo(-4, 13); g.stroke(); } });
    put('crumb', 24, 24, g => { g.beginPath(); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, r = 7.5 + h2(i, 4, 9) * 4; i ? g.lineTo(12 + Math.cos(a) * r, 12 + Math.sin(a) * r) : g.moveTo(12 + r, 12); } g.closePath(); const q = g.createLinearGradient(0, 2, 0, 22); q.addColorStop(0, '#ffffff'); q.addColorStop(.5, '#b0b0b0'); q.addColorStop(1, '#4c4c4c'); g.fillStyle = q; g.fill(); });
    put('dash', 24, 10, g => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(12, 5, 11, 3.2, 0, 0, 7); g.fill(); });
    put('splash', 48, 24, g => { g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 2; g.beginPath(); g.ellipse(24, 17, 18, 4.5, 0, 0, 7); g.stroke(); g.fillStyle = '#fff'; [[12, 9], [24, 4], [36, 8]].forEach(([a, b]) => { g.beginPath(); g.arc(a, b, 1.9, 0, 7); g.fill(); }); });
    /* bouchon de terre de la fondation : un morceau de la vraie terre peinte, arrondi et ombré */
    put('plug', 96, 76, g => { g.save(); g.beginPath(); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, r = 1 - h2(i, 6, 3) * .12; const X = 48 + Math.cos(a) * 45 * r, Y = 38 + Math.sin(a) * 35 * r; i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.closePath(); g.clip(); g.drawImage(gImg('nest'), 960, 560, 192, 152, 0, 0, 96, 76);
      const q = g.createRadialGradient(40, 24, 4, 48, 38, 50); q.addColorStop(0, 'rgba(255,226,180,.38)'); q.addColorStop(.55, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(12,6,2,.72)'); g.fillStyle = q; g.fillRect(0, 0, 96, 76); g.restore(); });
  }

  /* ---------- le nid peint : fond, ciel découpé, chambres creusées (refait seulement quand le chantier avance) ---------- */
  const NW = NEST.w * PXU, NH = (NEST.h + SKY_H) * PXU;
  let nestCv = null, nestKey = '', mapKey = '', dig = null;
  function bake(S) {
    const m = S.m, on = S.revealed(), B = m.build && !S.built(m.build.id) ? m.build : null, step = B ? Math.round(B.pct * 60) : 0;
    const key = [...on].join(',') + '|' + (B ? B.id + step : '');
    if (key === nestKey && texNest) return;
    nestKey = key;
    const c = nestCv || (nestCv = canvas(NW, NH)), x = c.getContext('2d'), oy = SKY_H * PXU;
    x.clearRect(0, 0, NW, NH); x.imageSmoothingQuality = 'high';
    x.drawImage(gImg('nest'), 0, 250, 1440, 2310, 0, oy + 250, 1440, 2310);
    x.drawImage(gImg('top'), 0, 0);
    const lay = k => { const L = NEST.layers[k], im = gImg('n_' + k); x.drawImage(im, L[0] * PXU, L[1] * PXU + oy, L[2] * PXU, L[3] * PXU); };
    for (const k of S.ORDER) if (on.has(k)) lay(k);
    dig = B ? digField(S, B, on) : null;
    if (dig) for (const k of S.ORDER) if (S.NEED[B.id].includes(k) && !on.has(k)) {
      const L = NEST.layers[k], t = canvas(L[2] * PXU, L[3] * PXU), g = t.getContext('2d');
      g.drawImage(gImg('n_' + k), 0, 0, t.width, t.height); g.globalCompositeOperation = 'destination-in';
      g.drawImage(dig.cv, (dig.x - L[0]) * PXU, (dig.y - L[1]) * PXU, dig.w * PXU, dig.h * PXU); x.drawImage(t, L[0] * PXU, L[1] * PXU + oy);
    }
    if (!texNest) { texNest = source(c, {autoGenerateMipmaps: true, mipmapFilter: 'linear'}); world.shader.resources.uNest = texNest; } else texNest.update();
    const mk = key; if (mk !== mapKey) { mapKey = mk; lightMap(S, on, B); }
  }
  /* chantier : on creuse depuis la galerie, d'abord le passage, puis la chambre ; le front est irrégulier, comme une vraie paroi */
  const DIG_PATH = {guard: ['S2', 'guard'], store: ['S2', 'S3a', 'store'], midden: ['S2', 'S3a', 'S3b', 'midden'], deep: ['S2', 'S3a', 'S3b', 'S4', 'deep'], nursery: ['nursery'], gate: ['gate']};
  const LAY_OF = {S2: 'S2', S3a: 'S3', S3b: 'S3', S4: 'S4'};
  function digField(S, B, on) {
    const id = B.id, C = NEST.rooms[id], port = (NEST.port[id] || {})[id] || [C[0], C[1]], pts = [];
    for (const k of DIG_PATH[id] || []) if (!LAY_OF[k] || !on.has(LAY_OF[k])) for (const p of NEST.paths[k]) { pts.push(p); if (k === id && Math.hypot(p[0] - port[0], p[1] - port[1]) < 6) break; }
    pts.push(port); const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const plen = cum[cum.length - 1], far = Math.max(Math.hypot(C[0] + C[2] - port[0], C[1] - port[1]), Math.hypot(C[0] - C[2] - port[0], C[1] - port[1])) + 16, tot = plen * .8 + far, q = Math.max(.05, Math.min(1, B.pct)) * tot * 1.06;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const k of S.NEED[id]) if (!on.has(k)) { const L = NEST.layers[k]; x0 = Math.min(x0, L[0]); y0 = Math.min(y0, L[1]); x1 = Math.max(x1, L[0] + L[2]); y1 = Math.max(y1, L[1] + L[3]); }
    const w = x1 - x0, h = y1 - y0, c = canvas(w, h), g = c.getContext('2d'), D = g.createImageData(w, h), front = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const X = x0 + i + .5, Y = y0 + j + .5, inR = ((X - C[0]) / (C[2] + 14)) ** 2 + ((Y - C[1]) / (C[3] + 14)) ** 2;
      let d = 1e9;
      if (inR < 1) d = plen * .8 + Math.hypot(X - port[0], Y - port[1]);
      for (let s = 1; s < pts.length; s++) { const [ax, ay] = pts[s - 1], bx = pts[s][0] - ax, by = pts[s][1] - ay, l = bx * bx + by * by || 1, u = Math.max(0, Math.min(1, ((X - ax) * bx + (Y - ay) * by) / l)), e = Math.hypot(X - ax - u * bx, Y - ay - u * by); if (e < 34) d = Math.min(d, (cum[s - 1] + u * (cum[s] - cum[s - 1])) * .8 + Math.max(0, e - 12) * .7); }
      const n = (vnoise(X * .22, Y * .22) - .5) * 15 + (vnoise(X * .61, Y * .61) - .5) * 6, a = clamp01((q - d - n) / 3.4 + .5);
      const o = (j * w + i) * 4; D.data[o] = D.data[o + 1] = D.data[o + 2] = 255; D.data[o + 3] = a * 255;
      if (a > .25 && a < .8 && (((X - C[0]) / (C[2] * .96)) ** 2 + ((Y - C[1]) / (C[3] * .96)) ** 2 < 1 || d < plen * .8) && (i * 7 + j * 13) % 5 === 0) front.push([X, Y]);
    }
    g.putImageData(D, 0, 0);
    const n = Math.min(80, front.length), F = []; for (let i = 0; i < n; i++) F.push(front[Math.floor(i * front.length / n)]);
    return {cv: c, x: x0, y: y0, w, h, front: F, id, port, room: q > plen * .8 + 8, reach: q - plen * .8};
  }
  const vnoise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (h2(i, j, 5.7) * (1 - a) + h2(i + 1, j, 5.7) * a) * (1 - b) + (h2(i, j + 1, 5.7) * (1 - a) + h2(i + 1, j + 1, 5.7) * a) * b; };

  /* ---------- carte de lumière : où la terre est creuse, et ce qui reste du jour après avoir suivi les galeries ----------
     r : creux ; g : lumière du jour, qui baisse avec le chemin parcouru depuis l'ouverture ; b : lueur des chambres ; a : là où la neige tient */
  let MAP = null;
  const TUN = {S1: [['S1'], 5, 9.5], royal: [[[250, 197.5], [238.8, 198.8]], 5.5, 5.5], LRN: [[[167, 197.5], [135, 196.5]], 5, 5], LG: [[[250, 197.5], [265.5, 195.5]], 7, 8], S2: [['S2'], 11, 12], GB: [[[233.8, 258.8], [238.8, 272.5], [246, 288]], 8, 9],
    S3: [['S3a', 'S3b'], 10, 11], store: [[[186.2, 375], [178, 392]], 9, 9], MB: [[[197.5, 397.5], [220, 410], [238, 423]], 8, 8], S4: [['S4'], 10, 12], deep: [[[187.5, 490], [186, 512]], 12, 14]};
  function lightMap(S, on, B) {
    const N = MW * MH, cav = new Float32Array(N), glow = new Float32Array(N), oy = SKY_H;
    const each = (x0, y0, x1, y1, f) => { for (let y = Math.max(0, Math.floor(y0 + oy)); y < Math.min(MH, Math.ceil(y1 + oy)); y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(MW, Math.ceil(x1)); x++) f(x + .5, y + .5 - oy, y * MW + x); };
    const room = (id, k) => { const [cx, cy, rx, ry] = NEST.rooms[id]; each(cx - rx - 4, cy - ry - 4, cx + rx + 4, cy + ry + 4, (x, y, i) => { const e = Math.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2), m = k ? k(x, y) : 1; cav[i] = Math.max(cav[i], clamp01((1.03 - e) * Math.min(rx, ry) / 3.5) * m); glow[i] = Math.max(glow[i], Math.exp(-(((x - cx) / (rx * .85)) ** 2 + ((y - cy - ry * .12) / (ry * .85)) ** 2) * 1.5) * m); }); };
    const tube = (pts, r0, r1, k) => { let L = 0; const seg = []; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push([pts[i - 1], pts[i], L, l]); L += l; }
      for (const [a, b, s0, l] of seg) { const R0 = Math.max(r0, r1) + 3; each(Math.min(a[0], b[0]) - R0, Math.min(a[1], b[1]) - R0, Math.max(a[0], b[0]) + R0, Math.max(a[1], b[1]) + R0, (x, y, i) => { const u = l ? Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / (l * l))) : 0, d = Math.hypot(x - a[0] - u * (b[0] - a[0]), y - a[1] - u * (b[1] - a[1])), r = r0 + (r1 - r0) * (s0 + u * l) / L; const v = clamp01((r - d) / 3 + .5) * (k ? k(x, y) : 1); if (v > cav[i]) cav[i] = v; }); } };
    const ptsOf = L => L.flatMap(p => typeof p === 'string' ? NEST.paths[p] : [p]);
    const masks = k => (x, y) => { if (!dig) return 0; const i = Math.floor(x - dig.x), j = Math.floor(y - dig.y); return i < 0 || j < 0 || i >= dig.w || j >= dig.h ? 0 : dig.al[(j * dig.w + i) * 4 + 3] / 255; };
    if (dig && !dig.al) dig.al = dig.cv.getContext('2d').getImageData(0, 0, dig.w, dig.h).data;
    const part = B ? new Set(S.NEED[B.id]) : new Set();
    for (const k in TUN) { const full = k === 'royal' || on.has(k) || (NEST.rooms[k] && S.built(k)); if (full) tube(ptsOf(TUN[k][0]), TUN[k][1], TUN[k][2]); else if (part.has(k)) tube(ptsOf(TUN[k][0]), TUN[k][1], TUN[k][2], masks(k)); }
    for (const id in NEST.rooms) if (S.built(id)) room(id); else if (B && B.id === id) room(id, masks(id));
    /* chemin de la lumière : le plus court à travers les galeries ; la terre l'arrête presque aussitôt */
    const INF = 1e9, LIM = 4600, dist = new Int32Array(N).fill(INF), Q = Array.from({length: 160}, () => []), W4 = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [-1, 1, 14], [1, -1, 14], [-1, -1, 14]];
    each(ENT[0] - 5, ENT[1] - 3, ENT[0] + 5, ENT[1] + 1, (x, y, i) => { dist[i] = 0; Q[0].push(i); });
    for (let d = 0, idle = 0; d < LIM && idle < 160; d++) {
      const b = Q[d % 160]; if (!b.length) { idle++; continue; } idle = 0;
      for (let n = 0; n < b.length; n++) { const i = b[n]; if (dist[i] !== d) continue; const x = i % MW, y = (i - x) / MW;
        for (const [dx, dy, c] of W4) { const X = x + dx, Y = y + dy; if (X < 0 || Y < oy + 90 || X >= MW || Y >= MH) continue; const j = Y * MW + X, cst = d + (cav[j] > .35 ? c : c * 11); if (cst < dist[j] && cst < LIM) { dist[j] = cst; Q[cst % 160].push(j); } } }
      b.length = 0;
    }
    const snow = snowMask(), out = new Uint8Array(N * 4);
    for (let i = 0; i < N; i++) { out[i * 4] = cav[i] * 255; out[i * 4 + 1] = dist[i] >= LIM ? 0 : 255 * Math.exp(-dist[i] / 900); out[i * 4 + 2] = glow[i] * 255; out[i * 4 + 3] = snow[i]; }
    MAP = out;
    if (!texMap) { texMap = new PX.BufferImageSource({resource: out, width: MW, height: MH, format: 'rgba8unorm', alphaMode: 'no-premultiply-alpha', scaleMode: 'linear', addressMode: 'clamp-to-edge'}); world.shader.resources.uMap = texMap; }
    else { texMap.resource = out; texMap.update(); }
  }
  let SNOW = null;
  function snowMask() {
    if (SNOW) return SNOW;
    const HS = 190, z = canvas(MW, HS), zq = z.getContext('2d'), g8 = v => `rgb(${v},${v},${v})`; zq.fillStyle = '#000'; zq.fillRect(0, 0, MW, HS);
    const layer = (blur, f) => { const c = canvas(MW, HS), x = c.getContext('2d'); x.translate(0, SKY_H); f(x); if ('filter' in zq) { zq.filter = `blur(${blur}px)`; zq.drawImage(c, 0, 0); zq.filter = 'none'; return; }
      const k = 1 / Math.max(1.2, blur * 1.3), q = canvas(Math.ceil(MW * k), Math.ceil(HS * k)), y = q.getContext('2d'); y.imageSmoothingQuality = zq.imageSmoothingQuality = 'high'; y.drawImage(c, 0, 0, q.width, q.height); zq.drawImage(q, 0, 0, MW, HS); };   // sans filtre (iPhone) : réduit puis agrandi
    const gra = (x, x0, y0, x1, y1, a, b) => { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, g8(a)); g.addColorStop(1, g8(b)); x.fillStyle = g; x.fillRect(x0, y0, x1 - x0, y1 - y0); };
    const pol = (x, p, v) => { x.fillStyle = g8(v); x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fill(); };
    layer(6, x => { gra(x, -20, 33, 380, 50, 118, 138); gra(x, -20, 46, 380, 68, 150, 172); gra(x, -20, 64, 380, 114, 190, 186); });
    layer(5, x => { gra(x, -20, 22, 84, 100, 170, 70); gra(x, 286, -SKY_H - 10, 380, 90, 160, 60); });
    layer(1.6, x => { pol(x, [[64, 83], [68, 79], [80, 75], [80, 60.5], [110, 60], [205, 60], [235, 62.5], [264, 68.5], [270, 73], [264, 79], [232, 86.5], [190, 84.5], [140, 86.5], [100, 84.5]], 246); });
    layer(2.4, x => { pol(x, [[60, 87], [100, 90], [140, 92], [190, 90], [233, 92], [264, 85], [266, 93], [236, 113], [180, 115], [100, 114], [60, 109], [57, 99]], 58); });
    const D = zq.getImageData(0, 0, MW, HS).data, O = new Uint8Array(MW * MH); for (let i = 0; i < MW * HS; i++) O[i] = D[i * 4];
    return (SNOW = O);
  }

  /* ---------- nuanceur du monde : ciel, surface, terre, chambres ---------- */
  const VS = `in vec2 aPosition; out vec2 vP; uniform mat3 uProjectionMatrix, uWorldTransformMatrix, uTransformMatrix;
void main() { vP = aPosition; gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0); }`;
  const FS = `precision highp float; in vec2 vP; out vec4 finalColor;
uniform sampler2D uNest, uMap, uNoise;
uniform vec4 uT, uSun, uMoon, uWx, uMi, uView; uniform vec3 uZen, uHor, uCl, uCd, uAmb, uEnt;
float lum(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 sky(vec2 p) {
  float h = clamp((${SKY_HZ.toFixed(1)} - p.y) / 88., 0., 1.); vec3 c = mix(uHor, uZen, pow(h, .62));
  float veil = 1. - uWx.y * .9;
  vec2 cell = floor(p / 3.2), f = p / 3.2 - cell; float r = hash(cell);
  if (uMi.x > .02 && r > .80) { vec2 q = vec2(hash(cell + 3.1), hash(cell + 7.7)) * .7 + .15; float d = length((f - q) * 3.2), tw = .65 + .35 * sin(uT.x * (1.2 + r * 3.) + r * 60.); c += vec3(.95, .93, .86) * smoothstep(.42 + (r - .8) * 1.6, 0., d) * tw * uMi.x * veil * smoothstep(0., .25, h) * (.35 + (r - .8) * 3.2); }
  float dm = length(p - uMoon.xy), rm = 5.2;
  if (uMi.x > .02 && dm < 60.) { c += vec3(.42, .50, .68) * exp(-dm * dm / 260.) * .30 * uMoon.z * uMi.x * veil;
    vec2 q = (p - uMoon.xy) / rm; float in_ = smoothstep(1.04, .94, length(q)); float z = sqrt(max(0., 1. - dot(q, q))); float ph = acos(clamp(1. - 2. * uMoon.z, -1., 1.)); vec3 ld = vec3(sin(ph) * uMoon.w, 0., -cos(ph)); float li = smoothstep(-.06, .22, dot(vec3(q, z), ld));
    float mar = texture(uNoise, q * .12 + .4).r; c = mix(c, mix(c * 1.12 + .02, vec3(.96, .94, .87) * (.70 + .42 * mar), li), in_ * uMi.x * (1. - uWx.y * .8)); }
  float ds = length(p - uSun.xy); vec3 sc = mix(vec3(1., .52, .22), vec3(1., .94, .80), smoothstep(-2., 14., uSun.z));
  float vis = smoothstep(-5., 1., uSun.z); c += sc * (exp(-ds * ds / 2600.) * .34 + exp(-ds * ds / 240.) * .42) * vis * veil; c = mix(c, mix(vec3(1.9, 1.15, .62), vec3(2.3, 2.2, 2.0), smoothstep(0., 12., uSun.z)), smoothstep(6.4, 4.9, ds) * vis * veil);
  float dr = uT.x * (.0006 + uT.y * .0022); vec2 q = vec2(p.x * .0031 + dr, p.y * .0100); float n = texture(uNoise, q).r * .64 + texture(uNoise, q * 2.6 + vec2(.31 + dr, .17)).a * .36;
  float th = 1.02 - uWx.x * .80, cov = smoothstep(th - .10, th + .22, n * 1.32), den = smoothstep(th, th + .5, n * 1.32);
  vec2 tw = normalize(vec2((uSun.x - 180.) * .003, -1.)); float n2 = texture(uNoise, q + tw * vec2(.010, .022)).r * .64 + texture(uNoise, q * 2.6 + vec2(.31 + dr, .17) + tw * .03).a * .36;
  float li = clamp(.62 + (n - n2) * 3.4 - den * .45, 0., 1.); vec3 cc = mix(uCd, uCl, li) + sc * exp(-ds * ds / 900.) * .25 * vis;
  c = mix(c, cc, cov * mix(.90, .97, uWx.y)); c = mix(c, uHor, smoothstep(.16, 0., h) * .55 * (1. - cov * .5));
  return c + vec3(.40, .44, .56) * uT.z * (.35 + .65 * cov);
}
void main() {
  vec2 p = vP; float y = p.y;
  /* le vent dans le thym, le romarin et les herbes sèches */
  float w = 0.;
  if (y < 96.) { float gust = sin(uT.x * 1.7 + p.x * .05) * .6 + sin(uT.x * .73 + p.x * .021 + 1.3) * .8 + sin(uT.x * 3.9 + p.x * .11) * .18;
    float th = smoothstep(94., 86., p.x) * pow(clamp((95. - y) / 70., 0., 1.), 1.6) * .75, ro = smoothstep(280., 288., p.x) * pow(clamp((88. - y) / 118., 0., 1.), 1.5) * 2.1, he = smoothstep(84., 100., p.x) * smoothstep(300., 285., p.x) * clamp((57. - y) / 16., 0., 1.) * .32 * step(38., y);
    w = (th + ro + he) * gust * (.25 + uT.y); }
  vec2 uv = vec2((p.x + w) / ${NEST.w}., (y + ${SKY_H}.) / ${NEST.h + SKY_H}.);
  if (uMi.y > 0. && y < 60.) uv.x += sin(y * 1.9 + uT.x * 5.) * .0016 * uMi.y * smoothstep(20., 48., y);
  vec4 a = texture(uNest, uv, -.55), m = texture(uMap, vec2(p.x / ${NEST.w}., uv.y)); vec4 g = texture(uNoise, p * .034); float fine = texture(uNoise, p * .13).g;
  vec3 alb = a.rgb * (1. + (fine - .5) * .24 * uMi.z * smoothstep(100., 125., y));
  float day = uSun.w, night = uMi.x, open = 1. - uT.w, reach = m.g;
  /* le haut de la galerie est peint en noir bleuté : la terre éclairée y reprend sa couleur */
  alb = mix(alb, lum(alb) * vec3(1.22, 1., .74), smoothstep(.18, .60, m.g) * m.r * .85);
  /* lumière de chaque endroit */
  float under = smoothstep(100., 146., y + (g.r - .5) * 14.), deep = smoothstep(110., 640., y);
  vec3 soil = mix(vec3(.90, .87, .84), vec3(.60, .565, .55), deep) * mix(1., .80, night);
  vec3 L = mix(uAmb, soil, under);
  vec3 room = vec3(1.02, .96, .88) * (.84 + .36 * m.b) * mix(1., .84, night);
  L = mix(L, room, m.r);
  float k = reach * open; L += uEnt * (k * .42 + k * k * k * 1.15) * smoothstep(92., 112., y);
  /* mouillé, puis couvert de neige */
  float surf = 1. - under;
  alb *= 1. - .30 * uWx.w * surf * a.a;
  vec3 col = alb * L;
  col += uWx.w * surf * pow(lum(a.rgb), 2.2) * mix(uHor, uZen, .4) * (.5 + .5 * fine) * .55;
  if (uWx.z > .01 && y < 118.) { float l0 = lum(a.rgb), e = l0 - lum(texture(uNest, uv + vec2(0., .0030)).rgb), l1 = lum(texture(uNest, uv, 1.5).rgb);
    float s = smoothstep(0., .20, m.a * .96 + e * 1.3 + (g.r - .5) * .46 + (fine - .5) * .20 - (1.05 - uWx.z * .74)) * a.a;
    float gl = step(.988, hash(floor(p * 2.4))) * max(0., sin(uT.x * 2.2 + p.x * 3.)); vec3 sn = vec3(.90, .945, 1.) * uAmb * (.46 + .52 * smoothstep(.10, .72, l1) + (l0 - l1) * .55 + .08 * fine + gl * .5);
    col = mix(col, sn * a.a, s * .93); }
  /* brume sur les collines */
  if (y < 50. && a.a > .01) { vec4 hz = texture(uNest, uv + vec2(0., .003), 2.2); float far = smoothstep(49., 40., y) * smoothstep(.36, .20, lum(hz.rgb) / max(hz.a, .05)) * (1. - smoothstep(.02, .09, (a.g - a.b) / a.a)); col = mix(col, uHor * a.a * .82, far * (.34 + .30 * uWx.y)); }
  /* rayon qui descend dans la galerie : la poussière le rend visible */
  if (reach > .04 && m.r > .01) { vec2 e = p - vec2(${ENT[0]}., ${ENT[1]}.); float cr = dot(e, vec2(.957, .29)), al = dot(e, vec2(-.29, .957));
    float st = texture(uNoise, vec2(cr * .022 + uT.x * .0035, al * .0024 - uT.x * .005)).b, st2 = texture(uNoise, vec2(cr * .061 - uT.x * .0026, al * .004 + .4)).b; float ray = smoothstep(.32, .74, st * .62 + st2 * .38);
    float leak = smoothstep(.52, .72, st * .5 + st2 * .5) * uT.w * pow(reach, 1.4) * .5; col += uEnt * m.r * pow(reach, 1.45) * ((.17 + .42 * ray) * open + leak); }
  if (a.a < .996) { vec3 s = sky(p); col = col + s * (1. - a.a); }
  col += a.rgb * vec3(.42, .48, .66) * uT.z * (surf + reach * open * 1.2 * m.r);
  /* bords assombris : l'œil va au nid */
  vec2 v = (p - uView.xy) / uView.zw; col *= 1. - .40 * smoothstep(.62, 1.42, length(v * vec2(.92, 1.)));
  col = mix(col, vec3(lum(col)), -.06); col = max(col, 0.); col = col / (1. + max(col - .82, 0.) * .55);
  finalColor = vec4(col + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
}`;
  function worldMesh() {
    const v = new Float32Array([0, -SKY_H, NEST.w, -SKY_H, NEST.w, NEST.h, 0, NEST.h]);
    const geometry = new PX.Geometry({attributes: {aPosition: {buffer: new PX.Buffer({data: v, usage: PX.BufferUsage.VERTEX | PX.BufferUsage.COPY_DST}), format: 'float32x2', stride: 8, offset: 0}}, indexBuffer: new PX.Buffer({data: new Uint16Array([0, 1, 2, 0, 2, 3]), usage: PX.BufferUsage.INDEX | PX.BufferUsage.COPY_DST})});
    const v4 = () => ({value: new Float32Array(4), type: 'vec4<f32>'}), v3 = () => ({value: new Float32Array(3), type: 'vec3<f32>'});
    const shader = PX.Shader.from({gl: {vertex: VS, fragment: FS, name: 'monde', preferredFragmentPrecision: 'highp'}, resources: {uNest: texNoise, uMap: texNoise, uNoise: texNoise, u: {uT: v4(), uSun: v4(), uMoon: v4(), uWx: v4(), uMi: v4(), uView: v4(), uZen: v3(), uHor: v3(), uCl: v3(), uCd: v3(), uAmb: v3(), uEnt: v3()}}});
    world = new PX.Mesh({geometry, shader}); U = shader.resources.u.uniforms;
  }

  /* ---------- lot d'images : tout ce qui bouge part en un seul envoi, dans l'ordre du dessin ---------- */
  let n = 0, nMax = 0, F = null, I = null, mA = 1, mB = 0, mC = 0, mD = 1, mX = 0, mY = 0;
  function batch(cap) {
    F = new Float32Array(cap * 20); I = new Uint32Array(F.buffer); nMax = cap;
    const idx = new Uint32Array(cap * 6); for (let i = 0; i < cap; i++) idx.set([0, 1, 2, 0, 2, 3].map(k => k + i * 4), i * 6);
    const vb = new PX.Buffer({data: F, usage: PX.BufferUsage.VERTEX | PX.BufferUsage.COPY_DST, shrinkToFit: false}), ib = new PX.Buffer({data: idx, usage: PX.BufferUsage.INDEX | PX.BufferUsage.COPY_DST});
    const geometry = new PX.Geometry({attributes: {aPosition: {buffer: vb, format: 'float32x2', stride: 20, offset: 0}, aUV: {buffer: vb, format: 'float32x2', stride: 20, offset: 8}, aColor: {buffer: vb, format: 'unorm8x4', stride: 20, offset: 16}}, indexBuffer: ib, indexCount: 6});
    const shader = PX.Shader.from({gl: {name: 'lot', vertex: `in vec2 aPosition, aUV; in vec4 aColor; out vec2 vUV; out vec4 vC; uniform mat3 uProjectionMatrix, uWorldTransformMatrix, uTransformMatrix;
void main() { vUV = aUV; vC = aColor; gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0); }`, fragment: `in vec2 vUV; in vec4 vC; out vec4 finalColor; uniform sampler2D uTex; void main() { finalColor = texture(uTex, vUV, -.45) * vec4(vC.rgb * 2., vC.a); }`}, resources: {uTex: texAtlas}});
    const mesh = new PX.Mesh({geometry, shader});
    return {mesh, vb, geometry};
  }
  /* couleur déjà multipliée par l'opacité, rangée à demi-valeur : la lumière peut doubler l'image ; add = 1 : lumière qui s'ajoute */
  const by = x => x <= 0 ? 0 : x >= 2 ? 255 : x * 127.5 | 0;
  const col = (r, g, b, a, add) => (add ? 0 : a >= 1 ? 255 : a <= 0 ? 0 : a * 255 | 0) << 24 | by(b * a) << 16 | by(g * a) << 8 | by(r * a);
  const place = (x, y, ang, sx, sy) => { const c = Math.cos(ang), s = Math.sin(ang); mA = c * sx; mB = s * sx; mC = -s * sy; mD = c * sy; mX = x; mY = y; };
  const unplace = () => { mA = mD = 1; mB = mC = mX = mY = 0; };
  function v(o, x, y, u, w, c) { F[o] = mA * x + mC * y + mX; F[o + 1] = mB * x + mD * y + mY; F[o + 2] = u; F[o + 3] = w; I[o + 4] = c; }
  function q4(ax, ay, bx, by, cx, cy, dx, dy, u0, v0, u1, v1, c) { if (n >= nMax) return; const o = n++ * 20; v(o, ax, ay, u0, v0, c); v(o + 5, bx, by, u1, v0, c); v(o + 10, cx, cy, u1, v1, c); v(o + 15, dx, dy, u0, v1, c); }
  /* image k centrée en (x, y), largeur w, tournée */
  function spr(k, x, y, w, h, rot, c, ax = .5, ay = .5) {
    const r = REG[k], x0 = -ax * w, x1 = x0 + w, y0 = -ay * h, y1 = y0 + h; let co = 1, si = 0; if (rot) { co = Math.cos(rot); si = Math.sin(rot); }
    q4(x + x0 * co - y0 * si, y + x0 * si + y0 * co, x + x1 * co - y0 * si, y + x1 * si + y0 * co, x + x1 * co - y1 * si, y + x1 * si + y1 * co, x + x0 * co - y1 * si, y + x0 * si + y1 * co, r.u0, r.v0, r.u1, r.v1, c);
  }
  /* membre de (x0, y0) à (x1, y1) */
  function limb(k, x0, y0, x1, y1, th, c) {
    const r = REG[k], dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1e-3, ux = dx / l, uy = dy / l, e = l * .055, nx = -uy * th / 2, ny = ux * th / 2; x0 -= ux * e; y0 -= uy * e; x1 += ux * e; y1 += uy * e;
    const f = ux < 0 ? 1 : 0;                                            // le reflet reste en haut
    q4(x0 - nx, y0 - ny, x1 - nx, y1 - ny, x1 + nx, y1 + ny, x0 + nx, y0 + ny, r.u0, f ? r.v1 : r.v0, r.u1, f ? r.v0 : r.v1, c);
  }

  /* ---------- fourmi : corps peint qui plie au cou et au pétiole, six pattes à trois segments, antennes coudées ---------- */
  const RIG3 = {
    minor: {w: 360, h: 171, b0: .045, b1: .805, crop: [0, 0, 300, 102], fy: .77, neck: [.637, .20], pet: [.312, .28], cox: [[.452, .355], [.515, .375], [.572, .345]], foot: [.20, .49, .73], fem: [.235, .15, .185], tib: [.255, .165, .2], tar: [.085, .065, .07], ant: [.752, .135], mouth: [.80, .335],
      cF: [.58, .23, .15], cT: [.50, .22, .14], cR: [.72, .42, .25], cA: [.30, .22, .18]},
    major: {w: 420, h: 240, b0: .012, b1: .88, crop: [0, 18, 378, 130], fy: .79, neck: [.648, .27], pet: [.338, .345], cox: [[.445, .452], [.525, .455], [.582, .45]], foot: [.15, .47, .73], fem: [.225, .145, .165], tib: [.25, .155, .18], tar: [.075, .055, .06], ant: [.812, .215], mouth: [.86, .47],
      cF: [.56, .18, .13], cT: [.48, .17, .12], cR: [.74, .40, .24], cA: [.26, .21, .19]},
    queen: {w: 480, h: 252, b0: .005, b1: .885, crop: [0, 0, 432, 158], fy: .815, neck: [.686, .27], pet: [.322, .36], cox: [[.437, .425], [.51, .43], [.585, .425]], foot: [.19, .475, .75], fem: [.195, .135, .16], tib: [.215, .15, .175], tar: [.095, .07, .08], ant: [.845, .235], mouth: [.865, .43],
      cF: [.45, .18, .135], cT: [.34, .20, .155], cR: [.60, .37, .22], cA: [.28, .23, .20]}
  };
  const STN = .56;
  function foot(u, x0, st, lf) { u = ((u % 1) + 1) % 1; if (u < STN) return [x0 + st * (.5 - u / STN), 0]; const k = (u - STN) / (1 - STN); return [x0 + st * (k - .5), -lf * Math.sin(Math.PI * k)]; }
  /* o : x, y, L, ang, up, ph, walk, t, seed, carry, li [r, v, b], a (opacité), look (cou), act */
  function ant(caste, o) {
    const G3 = RIG3[caste], L = o.L, w = L / (G3.b1 - G3.b0), h = w * G3.h / G3.w, bcx = (G3.b0 + G3.b1) / 2 * w, fy = G3.fy * h, t = o.t, sd = o.seed || 0, al = o.a == null ? 1 : o.a, li = o.li;
    const walk = o.walk, ph = o.ph || 0, bob = walk ? Math.abs(Math.sin(ph * 6.283)) * L * .014 : (Math.sin(t * 1.7 + sd) + 1) * L * .005;
    place(o.x, o.y, o.ang, o.sx == null ? 1 : o.sx, o.up);
    const C = (c, k) => col(c[0] * li[0] * k, c[1] * li[1] * k, c[2] * li[2] * k, al);
    /* angles du corps : la tête regarde, l'abdomen respire */
    const tH = (o.look || 0) + (walk ? Math.sin(ph * 6.283) * .035 : Math.sin(t * .63 + sd * 2.1) * .09 + Math.sin(t * 1.9 + sd) * .035) + (o.eat ? Math.sin(t * 7) * .05 : 0), tG = walk ? Math.sin(ph * 6.283 + 1) * .03 : Math.sin(t * 1.15 + sd) * .022;
    const nx = G3.neck[0] * w - bcx, ny = G3.neck[1] * h - fy - bob, gx = G3.pet[0] * w - bcx, gy = G3.pet[1] * h - fy - bob, cH = Math.cos(tH), sH = Math.sin(tH), cG = Math.cos(tG), sG = Math.sin(tG);
    const head = (x, y) => [nx + (x - nx) * cH - (y - ny) * sH, ny + (x - nx) * sH + (y - ny) * cH];
    const legs = far => { const kF = far ? .52 : 1, st = L * .165, lf = L * .055;
      for (let i = 0; i < 3; i++) {
        const off = ((i === 1) !== far) ? .5 : 0, u = walk ? ph + off : .25, hx = G3.cox[i][0] * w - bcx + (far ? L * .018 : 0), hy = G3.cox[i][1] * h - fy - bob - (far ? L * .02 : 0);
        const jit = walk ? 0 : Math.sin(t * .4 + sd * 3 + i * 2 + (far ? 1 : 0)) > .985 ? L * .02 : 0; let [fx, fz] = foot(u, G3.foot[i] * w - bcx + (far ? L * .035 * (i - 1) + L * .02 : 0), walk ? st : 0, walk ? lf : 0); fz -= jit;
        const [kx, ky] = knee(hx, hy, fx, fz, G3.fem[i] * L, G3.tib[i] * L), dir = i === 0 ? -1 : i === 1 ? -.35 : 1, tx = fx + dir * G3.tar[i] * L, ty = fz + L * .004;
        limb('fem', hx, hy, kx, ky, L * (far ? .050 : .058), C(G3.cF, kF)); limb('tib', kx, ky, fx, fz, L * (far ? .036 : .042), C(G3.cT, kF)); limb('tar', fx, fz, tx, ty, L * .024, C(G3.cR, kF));
      } };
    const ante = far => { const [bx, by] = head(G3.ant[0] * w - bcx - (far ? L * .014 : 0), G3.ant[1] * h - fy - bob + (far ? -L * .012 : 0)), s = Math.sin(t * 3.1 + sd * 1.7 + (far ? 1.3 : 0)), s2 = Math.sin(t * 5.3 + sd + (far ? .7 : 0)), k = far ? .6 : 1;
      const a1 = -.80 + s * .16 + tH + (far ? -.16 : 0), l1 = L * .165, ex = bx + Math.cos(a1) * l1, ey = by + Math.sin(a1) * l1, a2 = a1 + 1.02 + s2 * .22, l2 = L * .125, mx = ex + Math.cos(a2) * l2, my = ey + Math.sin(a2) * l2, a3 = a2 + .30 + s2 * .16, zx = mx + Math.cos(a3) * l2, zy = my + Math.sin(a3) * l2;
      limb('sca', bx, by, ex, ey, L * .021, C(G3.cA, k)); const f = REG.fun; limb('fun', ex, ey, mx, my, L * .020, C(G3.cA, k * 1.1)); limb('fun', mx, my, zx, zy, L * .022, C(G3.cA, k * 1.1)); };
    ante(true); legs(true);
    const r = REG[caste], [sx, sy, sw, sh] = G3.crop, c = col(li[0], li[1], li[2], al), NX = 9, y0 = sy / G3.h * h - fy - bob, y1 = (sy + sh) / G3.h * h - fy - bob; let P = null;
    for (let i = 0; i <= NX; i++) {
      const u = sx / G3.w + sw / G3.w * i / NX, X = u * w - bcx, kh = clamp01((u - G3.neck[0]) / .035 + .5), kg = clamp01((G3.pet[0] - u) / .05 + .5);
      const T = (X2, Y2) => { let a = X2, b = Y2; if (kh > 0) { const [p, q] = head(X2, Y2); a += (p - X2) * kh; b += (q - Y2) * kh; } if (kg > 0) { const p = gx + (X2 - gx) * cG - (Y2 - gy) * sG, q = gy + (X2 - gx) * sG + (Y2 - gy) * cG; a += (p - X2) * kg; b += (q - Y2) * kg; } return [a, b]; };
      const A = T(X, y0), B = T(X, y1), uu = r.u0 + (r.u1 - r.u0) * i / NX;
      if (P) q4(P.A[0], P.A[1], A[0], A[1], B[0], B[1], P.B[0], P.B[1], P.u, r.v0, uu, r.v1, c);
      P = {A, B, u: uu};
    }
    legs(false); ante(false);
    if (o.carry) { const [mx, my] = head(G3.mouth[0] * w - bcx, G3.mouth[1] * h - fy - bob), it = o.carry === 'prey' ? 'fly' : o.carry === 'eggs' ? 'egg' : o.carry;
      if (it === 'soil') spr('crumb', mx + L * .05, my + L * .02, L * .2, L * .18, sd, col(.62 * li[0], .43 * li[1], .28 * li[2], al)); else if (REG[it]) { const s = L * ({fly: .42, drop: .24, larva: .34, egg: .2, seed: .27}[it] || .28), g = REG[it]; spr(it, mx + s * .28, my + s * .12, s, s * g.h / g.w, it === 'larva' ? .5 : 0, col(li[0], li[1], li[2], al)); } }
    unplace();
  }
  /* lumière reçue par une fourmi ou un objet, lue sur la même carte que le décor */
  function lightAt(x, y, T) {
    if (!MAP) return [1, 1, 1];
    const i = (Math.max(0, Math.min(MH - 1, Math.round(y + SKY_H))) * MW + Math.max(0, Math.min(MW - 1, Math.round(x)))) * 4, cav = MAP[i] / 255, k = MAP[i + 1] / 255 * T.open, glow = MAP[i + 2] / 255, out = clamp01((112 - y) / 10) * (1 - cav);
    const day = k * .55 + k * k * k * 1.2, r = (.92 + .34 * glow) * (1 - .13 * T.night);
    return [0, 1, 2].map(j => Math.min(1.7, (r * [1.06, 1.0, .93][j]) * (1 - out) + T.amb[j] * 1.08 * out + T.ent[j] * day * (1 - out)));
  }

  /* ---------- particules ---------- */
  let PT = [], rain = [], flakes = [], motes = [], flash = 0, nextFlash = 6, seal = -1, T0 = null, lookT = 0, LK = null, blink = 0;
  const rn = Math.random, puff = (x, y, k = 1) => PT.push({k: 'puff', x, y, vx: (rn() - .5) * 7, vy: -2.5 - rn() * 4, g: -1, life: 0, max: 1.1 + rn() * .9, s0: 3 * k, s1: 11 * k, c: [.72, .56, .40], a: .44, r: rn() * 6, vr: (rn() - .5) * .8});
  const crumb = (x, y, up = 1) => PT.push({k: 'crumb', x, y, vx: (rn() - .5) * 26, vy: -(8 + rn() * 20) * up, g: 95, life: 0, max: .9 + rn() * .7, s0: 1 + rn() * 1.5, s1: 1, c: [.60, .42, .28], a: 1, r: rn() * 6, vr: (rn() - .5) * 12, floor: y + 3 + rn() * 7});
  /* endroit de la surface où tombe une goutte ou un flocon */
  function landY(x) { return x > 62 && x < 268 ? 62 + rn() * 24 : x <= 62 ? 92 + rn() * 18 : 74 + rn() * 34; }
  const QUAL = {n: 1, dpr: 3, slow: 0, frames: 0};
  /* téléphone réglé pour réduire les animations : pas d'éclair */
  const CALM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- une image ---------- */
  /* perdue : l'événement arrive un peu après la perte elle-même, on interroge donc aussi la carte */
  const gone = () => lost || !R || R.gl.isContextLost();
  function draw(S) {
    if (gone()) return;
    const m = S.m, t = S.t, dt = S.dt, cam = S.cam;
    bake(S);
    /* le ciel ne change que lentement : recalculé toutes les deux secondes */
    if (!LK || t - lookT > 2 || t < lookT || LK.k !== m.wx) { LK = skyLook(m.ts || gNow(), m.wxo || {k: m.wx || 'sun', t: 12, rain: 0}); LK.k = m.wx; lookT = t; }
    const K = LK, want = m.sealed ? 1 : 0; if (seal < 0) seal = want; else if (seal > want) { seal = Math.max(want, seal - dt / 3.2); if (rn() < dt * 26) { crumb(ENT[0] + (rn() - .5) * 12, ENT[1] + 10, .8); if (rn() < .4) puff(ENT[0], ENT[1] + 8, 1.2); } } else seal = Math.min(want, seal + dt);
    if (K.storm && !CALM) { nextFlash -= dt; if (nextFlash <= 0) { flash = 1; nextFlash = 5 + rn() * 14; blink = .16; } } flash = Math.max(0, flash - dt * 2.6); if (blink > 0) { blink -= dt; if (blink <= 0) flash = .8; }
    const T = {open: 1 - seal * .93, night: K.night, amb: K.amb, ent: K.ent};
    const set = (u, ...a) => { for (let i = 0; i < a.length; i++) u[i] = a[i]; };
    const vw = S.cssW / cam.s / 2, vh = S.cssH / cam.s / 2;
    set(U.uT, t % 5000, K.wind, flash, seal); set(U.uSun, K.sun.x, K.sun.y, K.sun.alt, K.day); set(U.uMoon, K.moon.x, K.moon.y, K.moon.lit, K.moon.wax); set(U.uWx, K.cloud, K.grey, K.cover, K.wet); set(U.uMi, K.night * (K.moon.alt > -6 ? 1 : 1), K.heat ? K.day : 0, smooth(3.2, 8, cam.s * S.dpr), 0); set(U.uView, cam.x, cam.y, vw, vh);
    for (const [a, b] of [['uZen', 'zen'], ['uHor', 'hor'], ['uCl', 'cl'], ['uCd', 'cd'], ['uAmb', 'amb'], ['uEnt', 'ent']]) U[a].set(K[b]);
    n = 0; unplace();
    const vis = (x, y, r) => Math.abs(x - cam.x) < vw + r && Math.abs(y - cam.y) < vh + r;
    things(S, T, t, dt, vis); weather(S, K, T, dt, t); marks(S, t);
    bat.vb.update(Math.max(1, n) * 80); bat.geometry.indexCount = Math.max(1, n) * 6; if (!n) F.fill(0, 0, 20);
    const k = cam.s * S.dpr; root.scale.set(k); root.position.set(S.dpr * (S.cssW / 2 - cam.x * cam.s), S.dpr * (S.cssH / 2 - cam.y * cam.s));
    labels(S);
    R.render({container: stage()}); QUAL.frames++;
  }
  let ST = null; const stage = () => { if (!ST) { ST = new PX.Container(); ST.addChild(root, ui); } return ST; };

  /* ---------- ce qui vit dans le nid ---------- */
  const W1 = col(1, 1, 1, 1);
  function things(S, T, t, dt, vis) {
    const m = S.m, list = [];
    if (seal > .02) { const s = 1 - (1 - seal) * .75, l = lightAt(ENT[0], ENT[1] + 2, T).map(v => v * .5 + K0(T) * .5); spr('plug', ENT[0] - .5, ENT[1] + 12 + (1 - seal) * 9, 15 * s, 12 * s, .5 + (1 - seal), col(l[0], l[1], l[2], Math.min(1, seal * 1.6))); }
    /* nourriture : un tas de graines et de gouttes de miellat dans la réserve */
    if (S.built('store')) heap(S, T, t);
    if (S.built('midden')) refuse(S, T);
    for (const b of S.brood) if (vis(b.x, b.y, 12)) list.push([b.y, 0, b]);
    for (const a of S.A) { if ((a.node === 'out' && !a.path) || a.x > NEST.w + 12 || !vis(a.x, a.y, 24)) continue; list.push([S.antY(a), 1, a]); }
    if (S.q) list.push([S.q.y + .4, 2, S.q]);
    list.sort((a, b) => a[0] - b[0]);
    /* ombres d'abord : au sol, et sur la paroi du fond */
    for (const [y, k, o] of list) {
      if (k === 0) { spr('blob', o.x + .4, o.y + .2, o.w * 1.25, o.w * .42, 0, col(.03, .015, .01, .42)); continue; }
      const L = k === 2 ? S.queenL : S.size(o), c = k === 2 ? 'queen' : o.caste, up = k === 2 ? (Math.cos(o.ang) < 0 ? -1 : 1) : S.upOf(o), flat = k === 2 || (o.ny > .8 && Math.abs(Math.sin(o.ang)) < .45);
      const g = RIG3[c], w = L / (g.b1 - g.b0), h = w * g.h / g.w, d = 1.1 + L * .055;
      place(o.x + d * .9, y + d * .62, o.ang, o.sx == null ? 1 : o.sx, up); spr('s_' + c, ((g.b0 + g.b1) / 2 - .5) * -w, -h * .46, w * 1.04, h * 1.04, 0, col(.02, .01, .005, .40)); unplace();
      if (flat) spr('blob', o.x, y + .3, L * 1.05, L * .20, 0, col(.02, .01, .005, .46));
    }
    for (const [y, k, o] of list) {
      if (k === 0) { brood(o, T, t); continue; }
      const li = lightAt(o.x, y - 4, T);
      if (k === 2) { spr('glow', o.x, y - 9, 62, 40, 0, col(1, .74, .36, .10, 1)); ant('queen', {x: o.x, y, L: S.queenL, ang: o.ang, up: Math.cos(o.ang) < 0 ? -1 : 1, ph: o.ph, walk: !!o.walk, t, seed: 3, li: li.map(v => v * 1.10), look: o.look || 0, eat: o.eat}); continue; }
      const hurt = o.hurt, L = S.size(o), sel = S.sel && o.id === S.sel, w = o.wait <= 0 && !!o.path;
      if (sel) { const p = .5 + .5 * Math.sin(t * 3); spr('glow', o.x, y - L * .2, L * 2.4, L * 1.7, 0, col(1, .80, .42, .30 + .08 * p, 1)); }
      else if (o.q > 0) spr('glow', o.x, y - L * .2, L * 2, L * 1.3, 0, col(1, .80, .40, .15, 1));
      ant(o.caste, {x: o.x, y, L: L * (1 + ((o.lz || .5) - .5) * .14 * (o.lk || 0)), ang: o.ang, sx: o.sx, up: S.upOf(o), ph: o.ph, walk: w, t: t * (m.hib ? .25 : 1), seed: o.seed, carry: o.digging > 0 ? null : o.carry, eat: o.digging > 0, li: hurt ? li.map(v => v * .82) : li});
    }
  }
  const K0 = T => (T.amb[0] + T.amb[1] + T.amb[2]) / 3;
  /* œuf, larve ou cocon : la larve ondule, l'œuf brille, le cocon mûr tressaille */
  function brood(b, T, t) {
    const l = lightAt(b.x, b.y - 2, T), k = b.cls === 'frail' ? .78 : 1, g = REG[b.k], h = b.w * g.h / g.w, m0 = b.k === 'cocoon' ? .86 : .78, c = col(l[0] * m0 * k, l[1] * m0 * .945 * k, l[2] * m0 * .84 * k, 1), sd = b.i || 0;
    if (b.cls === 'strong' || b.maj) spr('glow', b.x, b.y - h * .4, b.w * 3, b.w * 2.4, 0, col(1, .78, .34, .20 + .06 * Math.sin(t * 2 + sd), 1));
    if (b.k === 'egg') { spr('egg', b.x, b.y, b.w, h, b.rot, c, .5, .92); const s = Math.pow(.5 + .5 * Math.sin(t * .9 + sd * 2.4), 14); if (s > .05) spr('dot', b.x - b.w * .16, b.y - h * .62, 1.5, 1.5, 0, col(1, 1, .95, s * .8, 1)); }
    else if (b.k === 'larva') { const s = Math.sin(t * 1.25 + sd * 1.9), r = b.rot + s * .07, e = 1 + Math.sin(t * 2.1 + sd) * .025; spr('larva', b.x, b.y, b.w * e, h / e, r, c, .52, .93); }
    else { const tw = b.p > .85 ? Math.max(0, Math.sin(t * .9 + sd) - .86) * 7 * Math.sin(t * 34) * .10 : 0; spr('cocoon', b.x, b.y, b.w, h, b.rot + tw, c, .5, .5); }
    if (b.wait) { const p = .5 + .5 * Math.sin(t * 2.6 + sd); spr('ring', b.x, b.y - h * .45, b.w * 2.5 + p, b.w * 2.5 + p, 0, col(1, .82, .42, .55 + .3 * p)); }
    if (S1 && S1.sel === 'b' + b.i) { const p = .5 + .5 * Math.sin(t * 3); spr('ring', b.x, b.y - h * .42, b.w * 2.6 + p * 1.5, b.w * 2.6 + p * 1.5, 0, col(1, .86, .5, .9)); }
  }
  let S1 = null;
  function heap(S, T, t) {
    const [cx, cy, rx, ry] = NEST.rooms.store, m = S.m, k = Math.round(Math.min(1, m.food / Math.max(1, m.cap)) * 74); if (!k) return;
    const P = []; let i = 0; for (let r = 0; i < k; r++) { const w = Math.max(3, Math.round(15 * Math.min(1, .35 + k / 74)) - r * 2), n2 = Math.min(w, k - i); for (let j = 0; j < n2; j++, i++) P.push([cx - rx * .12 + (j - (w - 1) / 2) * 7.1 + (h2(i, 1, 21) - .5) * 3, r * 4.6 + h2(i, 2, 21) * 1.6, i]); if (r > 12) break; }
    for (const [x, up, j] of P.reverse()) { const y = S.floorY('store', x) + 3 - up, l = lightAt(x, y, T), d = j % 4 === 2, s = d ? 6.4 : 6.2, g = REG[d ? 'drop' : 'seed']; if (up < 5) spr('blob', x, y + .4, s * 1.4, 2, 0, col(.03, .015, .01, .4)); spr(d ? 'drop' : 'seed', x, y, s, s * g.h / g.w, (h2(j, 3, 77) - .5) * 1.7, col(l[0] * .82, l[1] * .80, l[2] * .76, 1), .5, .9); if (d) { const p = Math.pow(.5 + .5 * Math.sin(t * .8 + j), 10); spr('glow', x, y - 3, 13, 13, 0, col(1, .72, .2, .10 + .12 * p, 1)); } }
  }
  function refuse(S, T) {
    const [cx, cy, rx, ry] = NEST.rooms.midden;
    for (let i = 0; i < 34; i++) { const x = cx + (h2(i, 1, 31) + h2(i, 2, 31) - 1) * rx * .72, y = S.floorY('midden', x) + 2 - h2(i, 3, 31) * 5, l = lightAt(x, y, T), c = i % 3 ? [.30, .20, .13] : [.62, .50, .38], s = 2 + h2(i, 4, 31) * 3.2; spr('crumb', x, y, s * 1.3, s, h2(i, 5, 31) * 6, col(c[0] * l[0], c[1] * l[1], c[2] * l[2], 1)); }
    for (const [dx, r, s] of [[.2, 2.7, 10], [-.28, -2.8, 8], [.02, .4, 9]]) { const x = cx + rx * dx, y = S.floorY('midden', x), l = lightAt(x, y, T); spr('fly', x, y - 1, s, s * .75, r, col(l[0] * .8, l[1] * .8, l[2] * .8, 1)); }
  }

  /* ---------- poussière, pluie, neige ---------- */
  function weather(S, K, T, dt, t) {
    const m = S.m, B = m.build, q = QUAL.n;
    /* creusement : miettes et nuages de poussière au front de taille */
    if (dig && dig.front.length && B && B.id === dig.id) { if (rn() < dt * 14 * q) { const [x, y] = dig.front[Math.floor(rn() * dig.front.length)]; crumb(x, y, .5); if (rn() < .35) puff(x, y, .9); } }
    else if (B && S.built(B.id) && rn() < dt * 5 * q) { const [cx, cy, rx, ry] = NEST.rooms[B.id], a = rn() * 6.28, x = cx + Math.cos(a) * rx * .9, y = cy + Math.sin(a) * ry * .85; crumb(x, y, .3); if (rn() < .4) puff(x, y, .8); }
    for (const a of S.A) if (a.digging > 0 && rn() < dt * 7) { const x = a.x + Math.cos(a.ang) * S.size(a) * .5, y = S.antY(a) - 3; crumb(x, y, .7); if (rn() < .3) puff(x, y, .7); }
    for (const p of PT) { p.life += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; if (p.floor && p.y > p.floor) { p.y = p.floor; p.vy *= -.25; p.vx *= .5; p.vr *= .4; } const u = p.life / p.max, a = p.a * (p.k === 'puff' ? Math.sin(Math.PI * Math.min(1, u)) : Math.min(1, (1 - u) * 3)); if (a <= 0 || u >= 1) continue; const l = lightAt(p.x, p.y, T), s = p.s0 + (p.s1 - p.s0) * u; if (p.add) spr(p.k, p.x, p.y, s, s, p.r, col(p.c[0], p.c[1], p.c[2], a, 1)); else spr(p.k, p.x, p.y, s, s, p.r, col(p.c[0] * l[0], p.c[1] * l[1], p.c[2] * l[2], a)); }
    PT = PT.filter(p => p.life < p.max); if (PT.length > 240) PT.splice(0, PT.length - 240);
    /* poussière en suspension : elle ne se voit que dans la lumière */
    const want = Math.round(46 * q);
    while (motes.length < want) { const inS = rn() < .5, ids = S.IDS.filter(S.built); if (inS) { const P = NEST.paths.S1, i = Math.floor(rn() * (P.length - 1)), u = rn(); motes.push({x: P[i][0] + (P[i + 1][0] - P[i][0]) * u + (rn() - .5) * 12, y: P[i][1] + (P[i + 1][1] - P[i][1]) * u, vx: (rn() - .5) * 1.6, vy: .5 + rn() * 1.8, life: 0, max: 5 + rn() * 7, s: .7 + rn() * 1.1}); } else { const C = NEST.rooms[ids[Math.floor(rn() * ids.length)]]; motes.push({x: C[0] + (rn() - .5) * C[2] * 1.5, y: C[1] + (rn() - .6) * C[3] * 1.2, vx: (rn() - .5) * 2, vy: -.5 - rn(), life: 0, max: 5 + rn() * 7, s: .6 + rn() * .8}); } }
    for (const p of motes) { p.life += dt; p.x += (p.vx + Math.sin(t * .7 + p.max * 9) * .8) * dt; p.y += p.vy * dt; const i = (Math.max(0, Math.min(MH - 1, Math.round(p.y + SKY_H))) * MW + Math.max(0, Math.min(MW - 1, Math.round(p.x)))) * 4; if (!MAP || MAP[i] < 60) continue; const d = MAP[i + 1] / 255 * T.open, a = Math.sin(Math.PI * Math.min(1, p.life / p.max)) * (.16 + 1.1 * d); spr('dot', p.x, p.y, p.s, p.s, 0, col(1, .86, .62, Math.min(.95, a), 1)); }
    motes = motes.filter(p => p.life < p.max);
    /* pluie : traits penchés par le vent, éclaboussures sur la pierre et le gravier ; quelques gouttes dans la galerie */
    const nr = Math.round((K.rain > .8 ? 150 : K.rain > 0 ? 85 : 0) * q), sl = -.16 - K.wind * .22, br = .35 + .65 * K.day;
    while (rain.length < nr) rain.push({x: rn() * 400, y: -SKY_H - rn() * 120, v: 210 + rn() * 90, to: 0, s: .7 + rn() * .6}); if (rain.length > nr) rain.length = nr;
    for (const d of rain) { if (!d.to) d.to = landY(d.x + sl * 120); d.y += d.v * dt; d.x += d.v * sl * dt; if (d.y >= d.to) { if (d.to > 0 && rn() < .7) PT.push({k: 'splash', x: d.x, y: d.to, vx: 0, vy: 0, g: 0, life: 0, max: .24, s0: 1.6, s1: 5, c: [.95 * br, 1 * br, 1.1 * br], a: .55, r: 0, vr: 0}); d.y = -SKY_H - rn() * 30; d.x = rn() * 420; d.to = landY(d.x + sl * 120); } spr('streak', d.x, d.y, 1 * d.s, 12 * d.s, Math.atan(-sl), col(.86 * br, .93 * br, 1.04 * br, .58), .5, 1); }
    if (K.rain > 0 && seal < .1 && rn() < dt * 2.2) PT.push({k: 'dot', x: ENT[0] + (rn() - .5) * 5, y: ENT[1] + 4, vx: -7, vy: 20, g: 60, life: 0, max: 1.5, s0: 1.5, s1: 1.5, c: [.75, .88, 1], a: .7, r: 0, vr: 0});
    /* neige : flocons lents qui tournent, dans tout le ciel */
    const nf = Math.round(130 * K.snow * q); while (flakes.length < nf) flakes.push({x: rn() * 380 - 10, y: -SKY_H + rn() * 150, v: 9 + rn() * 13, s: 1 + rn() * 2.2, r: rn() * 6, p: rn() * 9, to: landY(rn() * 360)}); if (flakes.length > nf) flakes.length = nf;
    for (const f of flakes) { f.y += f.v * dt; f.x += (Math.sin(t * .9 + f.p) * 5 - 6 * K.wind) * dt; f.r += dt * .8; if (f.y > f.to) { f.y = -SKY_H - rn() * 10; f.x = rn() * 380 - 5; f.to = landY(f.x); } if (f.x < -8) f.x += 376; const b = .30 + .70 * K.day, e = Math.min(1, (f.to - f.y) / 6); spr('flake', f.x, f.y, f.s, f.s, f.r, col(b, b, b * 1.05, .92 * e)); }
  }
  /* repères : chambres à creuser */
  function marks(S, t) {
    const m = S.m, p = .42 + Math.sin(t * 2.2) * .18;
    for (const id of S.IDS) { if (S.built(id) || !m.unlocked[id] || (m.build && m.build.id === id)) continue; const [cx, cy, rx, ry] = NEST.rooms[id], N = Math.round((rx + ry) * .42); for (let i = 0; i < N; i++) { const a = (i + t * .25) / N * 6.2832, x = cx + Math.cos(a) * rx * .98, y = cy + Math.sin(a) * ry * .98; spr('dash', x, y, 4.2, 1.7, Math.atan2(Math.cos(a) * ry, -Math.sin(a) * rx), col(.94, .79, .48, p)); } }
  }

  /* ---------- étiquettes : nettes, dessinées à la taille de l'écran ---------- */
  const LAB = new Map();
  function labels(S) {
    const used = new Set();
    for (const l of S.labels()) {
      const key = [l.txt, l.ghost, Math.round(l.fz * 4), S.dpr, l.pct == null ? '' : Math.round(l.pct * 40)].join('|'); used.add(l.id);
      let e = LAB.get(l.id);
      if (!e || e.key !== key) {
        const z = S.dpr, c = e ? e.cv : canvas(8, 8), g = c.getContext('2d'); g.font = `600 ${l.fz}px ${SERIF}`; const w = Math.ceil(g.measureText(l.txt).width + l.fz * 1.3 + 6), h = Math.ceil(l.fz * 1.65 + 6);
        c.width = Math.ceil(w * z); c.height = Math.ceil(h * z); g.setTransform(z, 0, 0, z, 0, 0); gPill(g, w / 2, h / 2, l.txt, l.fz, {ghost: l.ghost});
        if (l.pct != null) { const bw = w - l.fz * 1.8, y = h / 2 + l.fz * .66; g.lineCap = 'round'; g.lineWidth = Math.max(1.4, l.fz * .13); g.strokeStyle = 'rgba(236,198,120,.28)'; g.beginPath(); g.moveTo((w - bw) / 2, y); g.lineTo((w + bw) / 2, y); g.stroke(); g.strokeStyle = '#ecc678'; g.beginPath(); g.moveTo((w - bw) / 2, y); g.lineTo((w - bw) / 2 + bw * Math.max(.02, l.pct), y); g.stroke(); }
        if (e) { e.sp.destroy(); e.src.destroy(); }
        const src = source(c), sp = new PX.Sprite(new PX.Texture({source: src})); sp.anchor.set(.5); ui.addChild(sp); e = {key, cv: c, src, sp}; LAB.set(l.id, e);
      }
      e.sp.position.set(Math.round(l.x * S.dpr), Math.round(l.y * S.dpr)); e.sp.alpha = l.a == null ? 1 : l.a;
    }
    for (const [id, e] of LAB) if (!used.has(id)) { e.sp.destroy(); e.src.destroy(); LAB.delete(id); }
  }

  function resize(w, h) { if (R) R.resize(w, h, 1); }
  return {
    init, draw(S) { S1 = S; draw(S); }, resize, supported, QUAL,
    get canvas() { return cv; }, get ready() { return !!R && !!bat; }, get lost() { return gone(); },
    /* copie de l'image affichée (tests et aperçus) : à lire dans la même tâche que le dessin */
    snap(S) { S1 = S; draw(S); const c = canvas(cv.width, cv.height); c.getContext('2d').drawImage(cv, 0, 0); return c; },
    reset() { LK = null; seal = -1; PT = []; rain = []; flakes = []; motes = []; nestKey = ''; },
    burst(x, y) { for (let i = 0; i < 9; i++) crumb(x, y, .6); for (let i = 0; i < 4; i++) puff(x, y, 1); },
    /* étincelles : un soin donné, une naissance */
    sparkle(x, y, c) { PT.push({k: 'ring', add: 1, x, y, vx: 0, vy: 0, g: 0, life: 0, max: .9, s0: 4, s1: 30, c, a: .8, r: 0, vr: 0}); for (let i = 0; i < 22; i++) { const a = rn() * 6.283, v = 5 + rn() * 13; PT.push({k: 'dot', add: 1, x: x + Math.cos(a) * 2, y: y + Math.sin(a) * 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 7, g: 7, life: 0, max: .9 + rn() * .9, s0: 1.8 + rn() * 1.4, s1: .5, c, a: .95, r: 0, vr: 0}); } },
    get dig() { return dig; }, dug(x, y) { if (!dig || !dig.al) return 0; const i = Math.floor(x - dig.x), j = Math.floor(y - dig.y); return i < 0 || j < 0 || i >= dig.w || j >= dig.h ? 0 : dig.al[(j * dig.w + i) * 4 + 3] / 255; }, get look() { return LK; }, _count: () => n, _gl: () => R && R.gl, get _st() { return {rain: rain.length, flakes: flakes.length, motes: motes.length, parts: PT.length, seal, flash, frames: QUAL.frames}; }
  };
})();
