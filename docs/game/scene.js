'use strict';
/* La colonie vivante : coupe du nid sous la pierre, ouvrières qui circulent dans les galeries,
   fourrageuses qui sortent et rentrent chargées, reine, couvain, réserves, chantier. Toucher une chambre l'ouvre. */
const Scene = (() => {
  const VIEW_H = 400;
  let cv = null, ctx = null, raf = 0, cssW = 0, cssH = 0, dpr = 1, bg = null, bgKey = '', last = 0, onTap = null;
  let model = null, agents = [], cam = {x: 180, y: VIEW_H / 2, s: 1}, camT = {x: 180, y: VIEW_H / 2, z: 1}, zoomId = null, dust = [];
  const pathCache = {};
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

  function edgePts(a, b) {
    const k = a + '>' + b; if (pathCache[k]) return pathCache[k];
    const r = pathCache[b + '>' + a]; if (r) return (pathCache[k] = r.slice().reverse());
    return (pathCache[k] = edgePath(a, b));
  }
  function graph() {
    const g = {}; for (const [a, b] of nestEdges(model.b)) { (g[a] = g[a] || []).push(b); (g[b] = g[b] || []).push(a); }
    return g;
  }
  function route(from, to) {
    const g = graph(), prev = {[from]: null}, q = [from];
    while (q.length) { const n = q.shift(); if (n === to) break; for (const m of g[n] || []) if (!(m in prev)) { prev[m] = n; q.push(m); } }
    if (!(to in prev)) return null;
    const nodes = []; for (let n = to; n != null; n = prev[n]) nodes.unshift(n);
    let pts = [];
    for (let i = 0; i < nodes.length - 1; i++) pts = pts.concat(edgePts(nodes[i], nodes[i + 1]));
    return pts;
  }
  const built = id => id === 'royal' || (model.b[id] || 0) > 0;
  const floorPt = (id, r) => { const C = CH[id]; return [C.x + (r() - 0.5) * C.rx * 1.3, C.y + C.ry * 0.55]; };
  let seedN = 1; const rnd = () => { seedN = (seedN * 16807) % 2147483647; return seedN / 2147483647; };

  function newAgent(role, i) {
    const homeList = Object.keys(CH).filter(built);
    const node0 = role === 'nurse' ? (built('nursery') ? 'nursery' : 'royal') : role === 'guard' ? (built('guard') ? 'guard' : built('gate') ? 'gate' : 'royal') : homeList[i % homeList.length];
    const p = floorPt(node0, rnd);
    return {role, caste: role === 'guard' && i % 2 === 0 && model.major > i / 2 ? 'major' : (i < model.major ? 'major' : 'minor'), node: node0, x: p[0], y: p[1], path: null, k: 0, wait: rnd() * 3, ph: rnd() * 6, dir: rnd() < 0.5 ? 1 : -1, rot: 0, carry: null, seed: i, out: 0};
  }
  function syncAgents() {
    const n = Math.min(28, Math.max(0, model.w));
    const shares = model.jobs, roles = [];
    const order = ['forage', 'nurse', 'build', 'guard'];
    for (const r of order) { const k = Math.round(n * shares[r] / 100); for (let i = 0; i < k; i++) roles.push(r); }
    while (roles.length < n) roles.push('nurse'); roles.length = n;
    const keep = [];
    for (const r of roles) { const j = agents.findIndex(a => a.role === r && !keep.includes(a)); keep.push(j >= 0 ? agents[j] : newAgent(r, keep.length)); }
    agents = keep;
    agents.forEach((a, i) => { a.caste = i < Math.min(model.major, n) ? 'major' : 'minor'; });
  }
  function plan(a) {
    let dest;
    if (a.role === 'forage') dest = a.node === 'entrance' ? null : 'entrance';
    else if (a.role === 'nurse') dest = built('nursery') ? (a.node === 'nursery' ? 'royal' : 'nursery') : 'royal';
    else if (a.role === 'build') dest = model.build && built(model.build.id) ? model.build.id : model.build ? nearestBuilt(model.build.id) : ['royal', 'store', 'nursery'].filter(built)[Math.floor(rnd() * 3) % ['royal', 'store', 'nursery'].filter(built).length];
    else dest = built('guard') ? 'guard' : built('gate') ? 'gate' : 'royal';
    if (a.role === 'forage' && a.node === 'entrance') { a.out = 4 + rnd() * 7; a.path = [[ENTRANCE.x, ENTRANCE.y - 6], [ENTRANCE.x + 8, 72], [372, 70]]; a.k = 0; a.toOut = true; return; }
    if (a.role === 'forage' && a.carry) dest = built('store') ? 'store' : 'royal';
    if (!dest || dest === a.node) { const p = floorPt(a.node === 'entrance' ? 'royal' : a.node, rnd); a.path = [[a.x, a.y], p]; a.k = 0; a.wait = 1 + rnd() * 4; return; }
    const r = route(a.node, dest);
    if (!r) { a.wait = 2; return; }
    const end = dest === 'entrance' ? [] : [floorPt(dest, rnd)];
    a.path = [[a.x, a.y]].concat(r, end); a.k = 0; a.node = dest;
  }
  function nearestBuilt(id) { return id === 'midden' ? (built('nursery') ? 'nursery' : 'royal') : id === 'guard' || id === 'gate' ? (built('gate') ? 'gate' : 'royal') : 'royal'; }

  function step(a, dt) {
    if (a.out > 0 && !a.path) { a.out -= dt; if (a.out <= 0) { a.path = [[372, 70], [ENTRANCE.x + 8, 72], [ENTRANCE.x, ENTRANCE.y - 2]]; a.k = 0; a.carry = ['drop', 'drop', 'seed', 'prey'][Math.floor(rnd() * 4)]; a.toIn = true; } return; }
    if (a.wait > 0) { a.wait -= dt; return; }
    if (!a.path) { plan(a); return; }
    const sp = (a.caste === 'major' ? 15 : 18) * (model.trail || 1) * (model.night ? 0.85 : 1);
    let move = sp * dt;
    while (move > 0 && a.path) {
      const tgt = a.path[a.k + 1];
      if (!tgt) { arrive(a); break; }
      const dx = tgt[0] - a.x, dy = tgt[1] - a.y, d = Math.hypot(dx, dy);
      if (d <= move) { a.x = tgt[0]; a.y = tgt[1]; a.k++; move -= d; }
      else { a.x += dx / d * move; a.y += dy / d * move; a.dir = dx >= 0 ? 1 : -1; a.rot = Math.max(-0.7, Math.min(0.7, Math.atan2(dy, Math.abs(dx)) * (a.dir))); move = 0; }
      a.ph += sp * dt * 0.55;
    }
  }
  function arrive(a) {
    a.path = null; a.rot = 0;
    if (a.toOut) { a.toOut = false; a.x = 380; a.node = 'out'; return; }
    if (a.toIn) { a.toIn = false; a.node = 'entrance'; a.wait = 0.2; return; }
    if (a.carry && (a.node === 'store' || a.node === 'royal')) a.carry = null;
    a.wait = 1 + rnd() * 5;
  }

  /* ---------- dessin ---------- */
  function bgFor() {
    const key = [cssW, dpr, JSON.stringify(model.b), JSON.stringify(model.unlocked), model.night].join('|');
    if (key === bgKey && bg) return bg;
    const w = Math.min(1500, Math.round(cssW * dpr * 1.5));
    bg = nestBackground(w, Math.round(w * VH / VW), {b: model.b, unlocked: model.unlocked, night: model.night, dark: model.night});
    bgKey = key; return bg;
  }
  function drawBrood(c, t) {
    const nid = built('nursery') ? 'nursery' : 'royal', N = CH[nid], R = CH.royal;
    const eggs = model.brood.egg, lar = model.brood.larva, pup = model.brood.pupa;
    const sc = 1 + ((model.b[nid] || 1) - 1) * 0.08;
    for (let i = 0; i < Math.min(eggs, 16); i++) drawEgg(c, R.x - R.rx * 0.55 + (i % 6) * 3.2 + (Math.floor(i / 6) % 2) * 1.6, R.y + R.ry * 0.6 - Math.floor(i / 6) * 2.4, 1.6, i * 0.7);
    const bx = nid === 'royal' ? R.x - 8 : N.x - N.rx * 0.62 * sc;
    for (let i = 0; i < Math.min(lar, 14); i++) drawLarva(c, bx + (i % 7) * 7.2, N.y + N.ry * 0.62 - Math.floor(i / 7) * 5, 5.2 + (i % 3) * 0.6, i * 0.9, t);
    const cx = nid === 'royal' ? R.x + 14 : N.x + N.rx * 0.12 * sc;
    for (let i = 0; i < Math.min(pup, 14); i++) drawCocoon(c, cx + (i % 6) * 7.4, N.y + N.ry * 0.62 - Math.floor(i / 6) * 4.6, 4.4, -0.1 + (i % 2) * 0.2);
  }
  function drawStore(c) {
    if (!built('store')) return;
    const C = CH.store, n = Math.round(Math.min(1, model.food / Math.max(1, model.cap)) * 16);
    for (let i = 0; i < n; i++) {
      const x = C.x - C.rx * 0.65 + (i % 8) * C.rx * 0.18, y = C.y + C.ry * 0.62 - Math.floor(i / 8) * 4;
      if (i % 3 === 2) { c.fillStyle = '#6e4a2a'; c.beginPath(); c.ellipse(x, y, 2.4, 1.5, 0.4, 0, 7); c.fill(); c.fillStyle = '#efe0b0'; c.beginPath(); c.arc(x - 2, y - 0.4, 0.9, 0, 7); c.fill(); }
      else { const g = c.createRadialGradient(x - 0.6, y - 0.6, 0, x, y, 2.6); g.addColorStop(0, '#fde7aa'); g.addColorStop(1, '#c98a2b'); c.fillStyle = g; c.beginPath(); c.arc(x, y, 2.1, 0, 7); c.fill(); }
    }
  }
  function drawMidden(c) {
    if (!built('midden')) return;
    const C = CH.midden;
    for (let i = 0; i < 14; i++) { c.fillStyle = i % 3 ? '#2a1d13' : '#5c4a38'; c.beginPath(); c.ellipse(C.x - 14 + h2(i, 1, 91) * 28, C.y + C.ry * 0.6 - h2(i, 2, 91) * 5, 1 + h2(i, 3, 91) * 2, 0.8 + h2(i, 4, 91), h2(i, 5, 91) * 3, 0, 7); c.fill(); }
  }
  function drawQueen(c, t) {
    const R = CH.royal;
    drawAnt(c, R.x + 18, R.y + R.ry * 0.52 - 28 * 0.2, 28, {caste: 'queen', dir: -1, pose: 'idle', t, seed: 3, px: 28 * cam.s * dpr});
    if (model.w >= 3) drawAnt(c, R.x - 16, R.y + R.ry * 0.55 - 12.5 * 0.2, 12.5, {caste: 'minor', dir: 1, pose: 'idle', t: t * 1.3, seed: 7, px: 12.5 * cam.s * dpr});
  }
  function drawLabels(c) {
    c.textAlign = 'center';
    for (const id in CH) {
      const C = CH[id], b = built(id), un = model.unlocked[id];
      if (!b && !un) continue;
      if (zoomId && zoomId !== id) continue;
      const lv = id === 'royal' ? model.b.royal : model.b[id] || 0;
      const name = L(BUILDINGS[id].name);
      const fz = Math.max(6, 11 / Math.max(1, cam.s / (cssW / VW)));
      c.font = `italic ${fz}px ${SERIF}`;
      const txt = b ? `${name} · ${ROMAN[lv]}` : `+ ${name}`;
      const y = C.y - C.ry - 3;
      c.fillStyle = 'rgba(243,234,214,.8)'; const w = c.measureText(txt).width + fz * 0.8;
      c.fillRect(C.x - w / 2, y - fz * 0.95, w, fz * 1.3);
      c.fillStyle = b ? INK : 'rgba(40,25,15,.75)'; c.fillText(txt, C.x, y);
    }
  }
  function drawBuild(c, t) {
    const B = model.build; if (!B) return;
    const C = CH[B.id], pct = B.pct;
    c.save(); c.strokeStyle = 'rgba(243,226,180,.9)'; c.lineWidth = 2; c.setLineDash([2, 3]);
    c.beginPath(); c.ellipse(C.x, C.y, C.rx * 0.6, C.ry * 0.6, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct); c.stroke(); c.restore();
    if (Math.random() < 0.3) dust.push({x: C.x + (Math.random() - 0.5) * C.rx, y: C.y + C.ry * 0.3, vx: (Math.random() - 0.5) * 8, vy: -6 - Math.random() * 8, life: 1});
  }
  function drawDust(c, dt) {
    for (const d of dust) { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 14 * dt; d.life -= dt * 1.2; c.fillStyle = `rgba(190,160,120,${Math.max(0, d.life) * 0.7})`; c.beginPath(); c.arc(d.x, d.y, 1.1, 0, 7); c.fill(); }
    dust = dust.filter(d => d.life > 0);
  }
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    if (!cv || !cv.isConnected) { stop(); return; }
    const dt = Math.min(0.1, (ts - (last || ts)) / 1000); last = ts;
    if (document.hidden) return;
    const t = ts / 1000;
    cam.x += (camT.x - cam.x) * Math.min(1, dt * 6); cam.y += (camT.y - cam.y) * Math.min(1, dt * 6);
    const sT = cssW / VW * camT.z; cam.s += (sT - cam.s) * Math.min(1, dt * 6);
    for (const a of agents) step(a, dt);
    const c = ctx;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
    c.setTransform(dpr * cam.s, 0, 0, dpr * cam.s, dpr * (cssW / 2 - cam.x * cam.s), dpr * (cssH / 2 - cam.y * cam.s));
    c.drawImage(bgFor(), 0, 0, VW, VH);
    drawStore(c); drawMidden(c); drawBrood(c, t); drawQueen(c, t); drawBuild(c, t);
    for (const a of agents) {
      if (a.node === 'out' && !a.path) continue;
      const L = a.caste === 'major' ? 16 : 12.5;
      drawAnt(c, a.x, a.y + 3.2 - L * 0.2, L, {caste: a.caste, dir: a.dir, ph: a.ph, rot: a.rot, carry: a.carry, t, seed: a.seed, pose: a.wait > 0 || !a.path ? 'idle' : 'walk', px: L * cam.s * dpr});
    }
    drawDust(c, dt); drawLabels(c);
  }
  function stop() { cancelAnimationFrame(raf); raf = 0; }
  /* la vue suit le nid : serrée au début, elle s'élargit à chaque chambre creusée */
  function frameNest() {
    let x0 = 1e9, x1 = -1e9, y0 = 46, y1 = -1e9;
    for (const id in CH) if (built(id) || model.unlocked[id] || (model.build && model.build.id === id)) { const C = CH[id]; x0 = Math.min(x0, C.x - C.rx); x1 = Math.max(x1, C.x + C.rx); y1 = Math.max(y1, C.y + C.ry); }
    const w = x1 - x0 + 40, h = y1 - y0 + 40, z = Math.max(1, Math.min(1.9, VW / w, VIEW_H / h));
    const vw = VW / z, vh = VIEW_H / z;
    let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 + 6;
    cx = Math.max(vw / 2, Math.min(VW - vw / 2, cx)); cy = Math.max(vh / 2, Math.min(VH - vh / 2, cy));
    camT = {x: cx, y: cy, z};
  }
  function resize() {
    if (!cv) return;
    cssW = cv.parentElement.clientWidth; cssH = Math.round(cssW * VIEW_H / VW);
    dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.style.height = cssH + 'px'; cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    if (!zoomId) { cam.s = cssW / VW * (camT.z || 1); }
  }
  function hit(ev) {
    const r = cv.getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top;
    const x = cam.x + (px - cssW / 2) / cam.s, y = cam.y + (py - cssH / 2) / cam.s;
    let best = null, bd = 1e9;
    for (const id in CH) {
      if (!built(id) && !model.unlocked[id]) continue;
      const C = CH[id], d = Math.hypot((x - C.x) / (C.rx + 14), (y - C.y) / (C.ry + 16));
      if (d < 1 && d < bd) { bd = d; best = id; }
    }
    if (onTap) onTap(best);
  }
  return {
    mount(el, m, tap) {
      if (cv === el && raf) { this.update(m); return; }
      cv = el; ctx = el.getContext('2d'); onTap = tap; model = m; last = 0; bgKey = '';
      resize(); syncAgents(); frameNest(); cam = {x: camT.x, y: camT.y, s: cssW / VW * camT.z};
      cv.addEventListener('click', hit);
      if (!raf) raf = requestAnimationFrame(frame);
    },
    update(m) { const nb = JSON.stringify(m.b) !== JSON.stringify(model && model.b); model = m; if (nb) { for (const k in pathCache) delete pathCache[k]; agents.forEach(a => { a.path = null; a.wait = rnd(); }); if (!zoomId) frameNest(); } syncAgents(); },
    zoom(id) {
      zoomId = id;
      if (id) { const C = CH[id]; camT = {x: C.x, y: C.y + 4, z: Math.max(2.2, camT.z * 1.3)}; }
      else frameNest();
    },
    resize, stop, get zoomed() { return zoomId; },
    /* position à l'écran d'une chambre (pour les tests et les indications) */
    where(id) { const C = CH[id]; return {x: cssW / 2 + (C.x - camT.x) * (cssW / VW * camT.z), y: cssH / 2 + (C.y - camT.y) * (cssW / VW * camT.z)}; }
  };
})();
