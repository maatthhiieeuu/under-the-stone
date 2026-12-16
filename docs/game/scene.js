'use strict';
/* La colonie vivante (version 2.2) : coupe du nid peinte, chambres révélées au fil des constructions, fourmis en sprites
   qui circulent dans les galeries peintes, reine, couvain, réserves, dépotoir, chantier. Toucher une chambre l'ouvre. */
const Scene = (() => {
  const VIEW_H = 400, VW = NEST.w, VH = NEST.h, ZMAX = 1.45, ENT = {x: NEST.entrance[0], y: NEST.entrance[1]};
  let cv = null, ctx = null, raf = 0, cssW = 0, cssH = 0, dpr = 1, last = 0, onTap = null;
  let model = null, agents = [], cam = {x: 180, y: 200, s: 1}, camT = {x: 180, y: 200, z: 1}, zoomId = null, dust = [], motes = [];
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  const ROOM = id => { const r = NEST.rooms[id]; return r && {x: r[0], y: r[1], rx: r[2], ry: r[3]}; };
  const IDS = Object.keys(NEST.rooms);
  const built = id => id === 'royal' || (model.b[id] || 0) > 0;
  const shown = id => built(id) || model.unlocked[id] || (model.build && model.build.id === id);
  /* morceaux peints à révéler pour chaque chambre */
  const NEED = {royal: ['S1', 'LNS', 'royal'], nursery: ['LRN', 'nursery'], gate: ['LG', 'gate'], guard: ['S2', 'GB', 'guard'],
    store: ['S2', 'S3', 'store'], midden: ['S2', 'S3', 'MB', 'midden'], deep: ['S2', 'S3', 'S4', 'deep']};
  const ORDER = ['S1', 'LNS', 'LRN', 'LG', 'S2', 'GB', 'S3', 'MB', 'S4', 'royal', 'nursery', 'gate', 'guard', 'store', 'midden', 'deep'];
  function revealed() { const on = new Set(); for (const id of IDS) if (built(id)) NEED[id].forEach(k => on.add(k)); return on; }

  /* ---------- galeries : graphe des passages peints ---------- */
  const EDGES = [['entrance', 'J1', 'S1'], ['J1', 'J2', 'S2'], ['J2', 'J3', 'S3a'], ['J3', 'J4', 'S3b'], ['J4', 'J5', 'S4'],
    ['J1', 'royal', 'royal'], ['royal', 'nursery', 'nursery'], ['J1', 'gate', 'gate'], ['J2', 'guard', 'guard'], ['J3', 'store', 'store'], ['J4', 'midden', 'midden'], ['J5', 'deep', 'deep']];
  function edgeOn(e) {
    const k = e[2];
    if (k === 'S1' || k === 'royal') return true;
    if (k === 'S2') return ['guard', 'store', 'midden', 'deep'].some(built);
    if (k === 'S3a' || k === 'S3b') return ['store', 'midden', 'deep'].some(built);
    if (k === 'S4') return built('deep');
    return built(e[1]);
  }
  function route(from, to) {
    const g = {}; for (const e of EDGES) if (edgeOn(e)) { (g[e[0]] = g[e[0]] || []).push([e[1], e[2], 1]); (g[e[1]] = g[e[1]] || []).push([e[0], e[2], -1]); }
    const prev = {[from]: null}, q = [from];
    while (q.length) { const n = q.shift(); if (n === to) break; for (const [m, k, d] of g[n] || []) if (!(m in prev)) { prev[m] = [n, k, d]; q.push(m); } }
    if (!(to in prev)) return null;
    const segs = []; for (let n = to; prev[n]; n = prev[n][0]) segs.unshift(prev[n]);
    let pts = [];
    for (const [, k, d] of segs) { const p = NEST.paths[k]; pts = pts.concat(d > 0 ? p : p.slice().reverse()); }
    return pts;
  }
  /* point du sol d'une chambre */
  function floorPt(id, r) {
    const C = ROOM(id), u = (r() - 0.5) * 1.15, x = C.x + u * C.rx;
    return [x, C.y + C.ry * 0.74 * Math.sqrt(Math.max(0, 1 - u * u * 0.95))];
  }
  let seedN = 1; const rnd = () => { seedN = (seedN * 16807) % 2147483647; return seedN / 2147483647; };

  /* ---------- fourmis ---------- */
  function newAgent(role, i) {
    const homes = IDS.filter(built);
    const node0 = role === 'nurse' ? (built('nursery') ? 'nursery' : 'royal') : role === 'guard' ? (built('guard') ? 'guard' : built('gate') ? 'gate' : 'royal') : homes[i % homes.length];
    const p = floorPt(node0, rnd);
    return {role, caste: 'minor', node: node0, x: p[0], y: p[1], path: null, k: 0, wait: rnd() * 3, ph: rnd() * 6, ang: rnd() < 0.5 ? 0 : Math.PI, carry: null, seed: i, out: 0};
  }
  function syncAgents() {
    const n = Math.min(28, Math.max(0, model.w)), roles = [];
    for (const r of ['forage', 'nurse', 'build', 'guard']) { const k = Math.round(n * model.jobs[r] / 100); for (let i = 0; i < k; i++) roles.push(r); }
    while (roles.length < n) roles.push('nurse'); roles.length = n;
    const keep = [];
    for (const r of roles) { const j = agents.findIndex(a => a.role === r && !keep.includes(a)); keep.push(j >= 0 ? agents[j] : newAgent(r, keep.length)); }
    agents = keep;
    agents.forEach((a, i) => { a.caste = i < Math.min(model.major, n) ? 'major' : 'minor'; if (!built(a.node) && a.node !== 'out' && a.node !== 'entrance') { a.node = 'royal'; const p = floorPt('royal', rnd); a.x = p[0]; a.y = p[1]; a.path = null; } });
  }
  function goTo(a, dest) {
    const r = route(a.node, dest);
    if (!r) { a.wait = 2; return; }
    a.path = [[a.x, a.y]].concat(r, dest === 'entrance' ? [] : [floorPt(dest, rnd)]); a.k = 0; a.node = dest;
  }
  function plan(a) {
    const b = model.build;
    if (a.role === 'forage' && a.node === 'entrance') { a.out = 4 + rnd() * 7; a.path = NEST.paths.out.slice().reverse(); a.k = 0; a.toOut = true; return; }
    let dest;
    if (a.role === 'forage') dest = a.carry ? (built('store') ? 'store' : 'royal') : 'entrance';
    else if (a.role === 'nurse') dest = built('nursery') ? (a.node === 'nursery' ? 'royal' : 'nursery') : 'royal';
    else if (a.role === 'build') dest = b ? (built(b.id) ? b.id : nearestBuilt(b.id)) : IDS.filter(built)[Math.floor(rnd() * 7) % IDS.filter(built).length];
    else dest = built('guard') ? 'guard' : built('gate') ? 'gate' : 'royal';
    if (!dest || dest === a.node) { const p = floorPt(a.node === 'entrance' || a.node === 'out' ? 'royal' : a.node, rnd); a.path = [[a.x, a.y], p]; a.k = 0; a.wait = 1 + rnd() * 4; return; }
    goTo(a, dest);
  }
  function nearestBuilt(id) {
    const via = {nursery: 'royal', gate: 'royal', guard: 'royal', store: 'royal', midden: built('store') ? 'store' : 'royal', deep: built('store') ? 'store' : 'royal'};
    return via[id] || 'royal';
  }
  function step(a, dt) {
    if (a.out > 0 && !a.path) {
      a.out -= dt;
      if (a.out <= 0) { a.path = NEST.paths.out.slice(); a.k = 0; a.carry = ['drop', 'drop', 'seed', 'prey'][Math.floor(rnd() * 4)]; a.toIn = true; }
      return;
    }
    if (a.wait > 0) { a.wait -= dt; return; }
    if (!a.path) { plan(a); return; }
    const sp = (a.caste === 'major' ? 13 : 16) * (model.trail || 1) * (model.night ? 0.85 : 1);
    let move = sp * dt;
    while (move > 0 && a.path) {
      const tg = a.path[a.k + 1];
      if (!tg) { arrive(a); break; }
      const dx = tg[0] - a.x, dy = tg[1] - a.y, d = Math.hypot(dx, dy);
      if (d <= move) { a.x = tg[0]; a.y = tg[1]; a.k++; move -= d; }
      else {
        a.x += dx / d * move; a.y += dy / d * move; move = 0;
        const want = Math.atan2(dy, dx); let da = want - a.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); a.ang += da * Math.min(1, dt * 10);
      }
      a.ph += sp * dt * 0.75;
    }
  }
  function arrive(a) {
    a.path = null;
    if (a.toOut) { a.toOut = false; a.x = 372; a.node = 'out'; return; }
    if (a.toIn) { a.toIn = false; a.node = 'entrance'; a.wait = 0.2; return; }
    if (a.carry && (a.node === 'store' || a.node === 'royal')) a.carry = null;
    a.ang = Math.cos(a.ang) >= 0 ? 0 : Math.PI;
    a.wait = 1 + rnd() * 5;
  }

  /* ---------- dessin ---------- */
  function drawNest(c, t) {
    const base = gImg('nest');
    if (!base) { c.fillStyle = '#2a1d13'; c.fillRect(0, 0, VW, VH); return; }
    c.drawImage(base, 0, 0, VW, VH);
    const on = revealed(), B = model.build;
    for (const k of ORDER) { if (!on.has(k)) continue; const L = NEST.layers[k], im = gImg('n_' + k); if (im) c.drawImage(im, L[0], L[1], L[2], L[3]); }
    /* chambres débloquées : leur place se devine, contour d'or qui respire */
    for (const id of IDS) {
      if (built(id) || !model.unlocked[id] || (B && B.id === id)) continue;
      const C = ROOM(id), pulse = 0.55 + Math.sin(t * 2.2) * 0.25;
      for (const k of NEED[id]) { if (on.has(k)) continue; const L = NEST.layers[k], im = gImg('n_' + k); if (im) { c.globalAlpha = 0.16; c.drawImage(im, L[0], L[1], L[2], L[3]); c.globalAlpha = 1; } }
      c.save(); c.setLineDash([3, 3]); c.lineWidth = 1.1; c.strokeStyle = `rgba(236,198,120,${pulse})`;
      c.beginPath(); c.ellipse(C.x, C.y, C.rx * 0.98, C.ry * 0.98, 0, 0, 7); c.stroke(); c.restore();
    }
    /* chantier : la chambre se creuse à mesure que le chantier avance */
    if (B && !built(B.id) && NEED[B.id]) {
      const C = ROOM(B.id), p = Math.max(0.04, Math.min(1, B.pct));
      c.save(); c.beginPath(); c.ellipse(C.x, C.y, (C.rx + 22) * p, (C.ry + 16) * p, 0, 0, 7);
      for (const k of NEED[B.id]) if (!on.has(k) && k.length < 4) { const L = NEST.layers[k]; c.rect(L[0], L[1], L[2], L[3]); }
      c.clip();
      for (const k of NEED[B.id]) { if (on.has(k)) continue; const L = NEST.layers[k], im = gImg('n_' + k); if (im) c.drawImage(im, L[0], L[1], L[2], L[3]); }
      c.restore();
    }
    if (B && NEED[B.id]) {
      const C = ROOM(B.id);
      c.save(); c.strokeStyle = 'rgba(236,198,120,.9)'; c.lineWidth = 1.6; c.lineCap = 'round';
      c.beginPath(); c.ellipse(C.x, C.y, C.rx + 4, C.ry + 4, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * B.pct); c.stroke(); c.restore();
      if (Math.random() < 0.35) dust.push({x: C.x + (Math.random() - 0.5) * C.rx * 1.2, y: C.y + C.ry * 0.5, vx: (Math.random() - 0.5) * 10, vy: -8 - Math.random() * 10, life: 1});
    }
  }
  function floorY(id, x) { const C = ROOM(id), u = (x - C.x) / C.rx; return C.y + C.ry * 0.76 * Math.sqrt(Math.max(0, 1 - u * u * 0.95)); }
  function drawRooms(c, t) {
    const nid = built('nursery') ? 'nursery' : 'royal', N = ROOM(nid), R = ROOM('royal');
    const br = model.brood, n = (k, m) => Math.min(m, Math.max(0, Math.round(br[k] || 0)));
    /* couvain : œufs près de la reine, larves et cocons dans la pouponnière */
    const eggs = Math.ceil(n('egg', 16) / 4);
    for (let i = 0; i < eggs; i++) { const x = R.x - R.rx * 0.62 + i * 6.5; gItem(c, 'eggs', x, floorY('royal', x) + 0.6, 6.6, (i % 2 - 0.5) * 0.3); }
    const lar = n('larva', 12), pup = n('pupa', 12);
    for (let i = 0; i < lar; i++) { const x = N.x - N.rx * 0.62 + (i % 6) * N.rx * 0.13 + Math.floor(i / 6) * 3; gItem(c, 'larva', x, floorY(nid, x) - Math.floor(i / 6) * 3 + 0.5, 8, Math.sin(t * 1.3 + i) * 0.06); }
    for (let i = 0; i < pup; i++) { const x = N.x + N.rx * 0.12 + (i % 6) * N.rx * 0.11 + Math.floor(i / 6) * 3; gItem(c, 'cocoon', x, floorY(nid, x) - Math.floor(i / 6) * 3 + 0.5, 4.6, 1.35 + (i % 2) * 0.12); }
    /* réserve : graines et gouttes de miellat entassées */
    if (built('store')) {
      const S = ROOM('store'), k = Math.round(Math.min(1, model.food / Math.max(1, model.cap)) * 22);
      for (let i = 0; i < k; i++) { const col = i % 11, row = Math.floor(i / 11), x = S.x - S.rx * 0.62 + col * S.rx * 0.12 + row * 4; gItem(c, i % 3 === 2 ? 'drop' : 'seed', x, floorY('store', x) - row * 5 + 0.5, i % 3 === 2 ? 6 : 5.4, (h2(i, 3, 77) - 0.5) * 0.9); }
    }
    /* dépotoir : restes de proies et débris */
    if (built('midden')) {
      const M = ROOM('midden');
      for (let i = 0; i < 9; i++) { const x = M.x - M.rx * 0.55 + i * M.rx * 0.14; c.fillStyle = i % 3 ? 'rgba(30,20,12,.85)' : 'rgba(92,74,56,.9)'; c.beginPath(); c.ellipse(x, floorY('midden', x) - 1 - h2(i, 2, 91) * 2, 1 + h2(i, 3, 91) * 1.6, 0.7 + h2(i, 4, 91), h2(i, 5, 91) * 3, 0, 7); c.fill(); }
      gItem(c, 'fly', M.x + M.rx * 0.2, floorY('midden', M.x + M.rx * 0.2) + 1, 9, 2.6); gItem(c, 'fly', M.x - M.rx * 0.25, floorY('midden', M.x - M.rx * 0.25) + 1, 7, -2.8);
    }
    /* la reine et sa garde */
    shadowAt(c, R.x + 8, floorY('royal', R.x + 8), 15); gAnt(c, R.x + 8, floorY('royal', R.x + 8), 30, {caste: 'queen', dir: -1, pose: 'idle', t, seed: 3});
    if (model.w >= 3) { shadowAt(c, R.x - 24, floorY('royal', R.x - 24), 7); gAnt(c, R.x - 24, floorY('royal', R.x - 24), 14, {caste: 'minor', dir: 1, pose: 'idle', t: t * 1.3, seed: 7}); }
  }
  function shadowAt(c, x, y, rx) { c.fillStyle = 'rgba(10,6,3,.28)'; c.beginPath(); c.ellipse(x, y, rx, rx * 0.22, 0, 0, 7); c.fill(); }
  function drawLabels(c) {
    const fz = Math.max(5.5, 9.5 / Math.max(1, cam.s / (cssW / VW))), placed = [];
    for (const id of IDS) {
      if (!shown(id) || !BUILDINGS[id]) continue;
      if (zoomId && zoomId !== id) continue;
      const C = ROOM(id), b = built(id), lv = id === 'royal' ? model.b.royal : model.b[id] || 0, name = L(BUILDINGS[id].name);
      const txt = b ? `${name} · ${ROMAN[lv]}` : `+ ${name}`;
      c.font = `600 ${fz}px ${SERIF}`;
      const w = c.measureText(txt).width + fz * 1.3, h = fz * 1.65;
      let x = Math.max(w / 2 + 2, Math.min(VW - w / 2 - 2, C.x)), y = C.y - C.ry - fz * 0.2;
      /* deux légendes ne se chevauchent jamais : la seconde monte d'un cran */
      for (let k = 0; k < 4 && placed.some(p => Math.abs(p.x - x) < (p.w + w) / 2 + 1 && Math.abs(p.y - y) < h + 1); k++) y -= h + 1.5;
      placed.push({x, y, w});
      gPill(c, x, y, txt, fz, {ghost: !b});
    }
  }
  function drawFx(c, dt, t) {
    for (const d of dust) { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 16 * dt; d.life -= dt * 1.2; c.fillStyle = `rgba(214,180,130,${Math.max(0, d.life) * 0.7})`; c.beginPath(); c.arc(d.x, d.y, 0.9, 0, 7); c.fill(); }
    dust = dust.filter(d => d.life > 0);
    /* poussière en suspension dans la lumière des chambres */
    if (motes.length < 26) { const ids = IDS.filter(built), C = ROOM(ids[Math.floor(Math.random() * ids.length)]); motes.push({x: C.x + (Math.random() - 0.5) * C.rx * 1.4, y: C.y + (Math.random() - 0.5) * C.ry, vx: (Math.random() - 0.5) * 2, vy: -0.6 - Math.random(), life: 0, max: 5 + Math.random() * 6}); }
    for (const m of motes) { m.life += dt; m.x += m.vx * dt; m.y += m.vy * dt; const a = Math.sin(Math.PI * Math.min(1, m.life / m.max)) * 0.55; c.fillStyle = `rgba(255,214,150,${a})`; c.beginPath(); c.arc(m.x, m.y, 0.45, 0, 7); c.fill(); }
    motes = motes.filter(m => m.life < m.max);
  }
  function drawNight(c) {
    if (!model.night) return;
    const g = c.createLinearGradient(0, 0, 0, 105); g.addColorStop(0, 'rgba(6,10,28,.82)'); g.addColorStop(1, 'rgba(6,10,28,.45)');
    c.fillStyle = g; c.fillRect(0, 0, VW, 105);
    c.fillStyle = 'rgba(255,250,235,.85)';
    for (let i = 0; i < 26; i++) { c.globalAlpha = 0.3 + h2(i, 1, 2) * 0.6; c.beginPath(); c.arc(h2(i, 2, 3) * VW, 4 + h2(i, 3, 4) * 46, 0.3 + h2(i, 4, 5) * 0.6, 0, 7); c.fill(); }
    c.globalAlpha = 1; c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(0, 105, VW, VH);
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
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.setTransform(dpr * cam.s, 0, 0, dpr * cam.s, dpr * (cssW / 2 - cam.x * cam.s), dpr * (cssH / 2 - cam.y * cam.s));
    drawNest(c, t); drawRooms(c, t);
    for (const a of agents) {
      if (a.node === 'out' && !a.path) continue;
      const L = a.caste === 'major' ? 17 : 14, moving = a.wait <= 0 && a.path;
      if (Math.abs(Math.sin(a.ang)) < 0.45) shadowAt(c, a.x, a.y, L * 0.42);
      gAnt(c, a.x, a.y, L, {caste: a.caste, ang: a.ang, ph: a.ph, carry: a.carry, t, seed: a.seed, pose: moving ? 'walk' : 'idle'});
    }
    drawFx(c, dt, t); drawNight(c); drawLabels(c);
    /* vignettage léger : l'œil va au nid */
    c.setTransform(1, 0, 0, 1, 0, 0);
    const vg = c.createRadialGradient(cv.width / 2, cv.height * 0.45, cv.height * 0.3, cv.width / 2, cv.height * 0.5, cv.height * 0.85);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(8,5,2,.42)'); c.fillStyle = vg; c.fillRect(0, 0, cv.width, cv.height);
  }
  function stop() { cancelAnimationFrame(raf); raf = 0; }
  /* la vue suit le nid : serrée au début, elle s'élargit à chaque chambre creusée */
  function frameNest() {
    let x0 = ENT.x - 30, x1 = ENT.x + 30, y0 = 58, y1 = -1e9;
    for (const id of IDS) if (shown(id)) { const C = ROOM(id); x0 = Math.min(x0, C.x - C.rx - 8); x1 = Math.max(x1, C.x + C.rx + 8); y1 = Math.max(y1, C.y + C.ry + 14); }
    const w = x1 - x0, h = y1 - y0, z = Math.max(1, Math.min(ZMAX, VW / w, VIEW_H / h));
    const vw = VW / z, vh = VIEW_H / z;
    let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    cx = Math.max(vw / 2, Math.min(VW - vw / 2, cx)); cy = Math.max(vh / 2, Math.min(VH - vh / 2, cy));
    camT = {x: cx, y: cy, z};
  }
  function resize() {
    if (!cv) return;
    cssW = cv.parentElement.clientWidth; cssH = Math.round(cssW * VIEW_H / VW);
    dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.style.height = cssH + 'px'; cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    if (!zoomId) cam.s = cssW / VW * (camT.z || 1);
  }
  function hit(ev) {
    const r = cv.getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top;
    const x = cam.x + (px - cssW / 2) / cam.s, y = cam.y + (py - cssH / 2) / cam.s;
    let best = null, bd = 1e9;
    for (const id of IDS) {
      if (!BUILDINGS[id] || (!built(id) && !model.unlocked[id])) continue;
      const C = ROOM(id), d = Math.hypot((x - C.x) / (C.rx + 12), (y - C.y) / (C.ry + 14));
      if (d < 1 && d < bd) { bd = d; best = id; }
    }
    if (onTap) onTap(best);
  }
  return {
    mount(el, m, tap) {
      if (cv === el && raf) { this.update(m); return; }
      cv = el; ctx = el.getContext('2d'); onTap = tap; model = m; last = 0;
      gPreload(); resize(); syncAgents(); frameNest(); cam = {x: camT.x, y: camT.y, s: cssW / VW * camT.z};
      cv.addEventListener('click', hit);
      if (!raf) raf = requestAnimationFrame(frame);
    },
    update(m) {
      const nb = JSON.stringify(m.b) !== JSON.stringify(model && model.b) || JSON.stringify(m.unlocked) !== JSON.stringify(model && model.unlocked);
      model = m;
      if (nb) { agents.forEach(a => { a.path = null; a.wait = rnd(); }); if (!zoomId) frameNest(); }
      syncAgents();
    },
    zoom(id) {
      zoomId = id;
      if (id) {
        /* la chambre se place dans le haut de l'image : la fiche couvre le bas de l'écran */
        const C = ROOM(id), z = Math.min(2.1, Math.max(1.8, camT.z * 1.25)), vw = VW / z, vh = VIEW_H / z;
        camT = {x: Math.max(vw / 2, Math.min(VW - vw / 2, C.x)), y: Math.max(vh / 2, Math.min(VH - vh / 2, C.y + vh * 0.2)), z};
      }
      else frameNest();
    },
    resize, stop, get zoomed() { return zoomId; },
    /* position à l'écran d'une chambre (pour les tests et les indications) */
    where(id) { const C = ROOM(id); return {x: cssW / 2 + (C.x - camT.x) * (cssW / VW * camT.z), y: cssH / 2 + (C.y - camT.y) * (cssW / VW * camT.z)}; }
  };
})();
