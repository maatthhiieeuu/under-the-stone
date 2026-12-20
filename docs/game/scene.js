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
  const digging = id => model.build && model.build.id === id;
  const open_ = id => built(id) || digging(id);
  function edgeOn(e) {
    const k = e[2];
    if (k === 'S1' || k === 'royal') return true;
    if (k === 'S2') return ['guard', 'store', 'midden', 'deep'].some(open_);
    if (k === 'S3a' || k === 'S3b') return ['store', 'midden', 'deep'].some(open_);
    if (k === 'S4') return open_('deep');
    return open_(e[1]);
  }
  /* chambres : contour où l'on marche (plafond et parois en haut, sol aplati en bas), avec la direction de la paroi */
  const POLY = {};
  function poly(id) {
    if (POLY[id]) return POLY[id];
    const C = ROOM(id), n = 72, pts = [];
    for (let i = 0; i < n; i++) {
      const th = -Math.PI + i * 2 * Math.PI / n, x = C.x + C.rx * 0.93 * Math.cos(th), u = (x - C.x) / C.rx;
      const y = Math.sin(th) <= 0 ? C.y + C.ry * 0.93 * Math.sin(th) : C.y + C.ry * 0.76 * Math.sqrt(Math.max(0, 1 - u * u * 0.95)) - 0.3;
      pts.push([x, y, 0, 1]);
    }
    for (let i = 0; i < n; i++) {           // normale tournée vers l'extérieur : la paroi sous les pattes
      const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
      let nx = ty / l, ny = -tx / l; if (nx * (pts[i][0] - C.x) + ny * (pts[i][1] - C.y) < 0) { nx = -nx; ny = -ny; }
      pts[i][2] = nx; pts[i][3] = ny;
    }
    return (POLY[id] = pts);
  }
  const nearest = (P, x, y) => { let bi = 0, bd = 1e9; P.forEach((p, i) => { const d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < bd) { bd = d; bi = i; } }); return bi; };
  /* chemin dans une chambre en longeant le contour (parois puis sol), du plus court côté */
  function inRoom(id, x0, y0, x1, y1) {
    const P = poly(id), n = P.length, i0 = nearest(P, x0, y0), i1 = nearest(P, x1, y1), out = [];
    const fw = (i1 - i0 + n) % n, bw = (i0 - i1 + n) % n, st = fw <= bw ? 1 : -1, cnt = Math.min(fw, bw);
    for (let k = 1; k < cnt; k++) out.push(P[(i0 + st * k + n) % n]);
    return out;
  }
  function spot(id) {                          // un point du sol, loin des parois
    const C = ROOM(id), x = C.x + (rnd() - 0.5) * 1.3 * C.rx * 0.93;
    return [x, floorY(id, x) - 0.3, 0, 1];
  }
  const ROOMS = new Set(IDS);
  function route(from, to) {
    const g = {}; for (const e of EDGES) if (edgeOn(e)) { (g[e[0]] = g[e[0]] || []).push([e[1], e[2], 1]); (g[e[1]] = g[e[1]] || []).push([e[0], e[2], -1]); }
    const prev = {[from]: null}, q = [from];
    while (q.length) { const n = q.shift(); if (n === to) break; for (const [m, k, d] of g[n] || []) if (!(m in prev)) { prev[m] = [n, k, d]; q.push(m); } }
    if (!(to in prev)) return null;
    const segs = []; for (let n = to; prev[n]; n = prev[n][0]) segs.unshift(prev[n].concat([n]));
    return segs;                               // [nœud de départ, galerie, sens, nœud d'arrivée]
  }
  /* point de passage d'une galerie dans une chambre */
  const portal = (room, k) => { const p = (NEST.port[room] || {})[k]; return p ? [p[0], p[1], 0, 1] : null; };

  /* ---------- fourmis ---------- */
  /* tailles de Camponotus cruentatus : reine jusqu'à 20 mm, majors 14 à 16 mm, ouvrières 6 à 10 mm ; 1 mm = 1,75 unité */
  const MM = 1.75, sizeOf = a => (a.caste === 'major' ? 14 + 2 * a.sz : 6 + 4 * a.sz) * MM, QUEEN_L = 20 * MM;
  let seedN = 1; const rnd = () => { seedN = (seedN * 16807) % 2147483647; return seedN / 2147483647; };
  function newAgent(role, i) {
    const homes = IDS.filter(built);
    const node0 = role === 'nurse' ? (built('nursery') ? 'nursery' : 'royal') : role === 'guard' ? (built('gate') ? 'gate' : built('guard') ? 'guard' : 'royal') : homes[i % homes.length];
    const p = spot(node0);
    return {role, caste: 'minor', node: node0, x: p[0], y: p[1], nx: 0, ny: 1, up: 1, path: null, k: 0, wait: rnd() * 3, ph: rnd(), ang: rnd() < 0.5 ? 0 : Math.PI, carry: null, seed: i, out: 0, sz: rnd()};
  }
  function syncAgents() {
    const n = Math.min(40, Math.max(0, model.w)), M = Math.min(model.major, n), nm = n - M, roles = [];
    /* ouvrières : postes au prorata ; celles sans poste flânent (réserve) ; majors : leur propre poste */
    /* hibernation (version 2.4) : toute la colonie dort dans la chambre d'hivernage */
    if (!model.hib) for (const r of ['guard', 'forage', 'nurse', 'build']) { const k = Math.round(nm * (model.jobs[r] || 0) / 100); for (let i = 0; i < k && roles.length < nm; i++) roles.push(r); }
    let hp = model.hib ? 0 : (model.help || 0);   // intelligence : des désœuvrées vont d'elles-mêmes aider (version 2.4)
    while (roles.length < nm) roles.push(model.hib ? 'sleep' : hp-- > 0 ? (model.helpRole || 'forage') : 'idle');
    const mp = String(model.mpost || 'guard:gate'), mrole = model.hib ? 'sleep' : mp === 'forage' ? 'forage' : 'guard', mroom = mp.split(':')[1] || 'gate';
    for (let i = 0; i < M; i++) roles.push('M' + mrole);
    const keep = [];
    for (const r of roles) {
      const maj = r[0] === 'M', role = maj ? r.slice(1) : r;
      const j = agents.findIndex(a => a.role === role && (a.caste === 'major') === maj && !keep.includes(a));
      const a = j >= 0 ? agents[j] : newAgent(role, keep.length);
      a.caste = maj ? 'major' : 'minor'; a.post = maj && role === 'guard' ? mroom : null; keep.push(a);
    }
    agents = keep;
    agents.forEach(a => { if (ROOMS.has(a.node) && !open_(a.node)) { a.node = 'royal'; const p = spot('royal'); a.x = p[0]; a.y = p[1]; a.path = null; } });
  }
  function goTo(a, dest, end) {
    const segs = route(a.node, dest);
    if (!segs) { a.wait = 2; return false; }
    const pts = [[a.x, a.y, a.nx, a.ny]];
    let cur = a.node;
    for (const [n0, k, d, n1] of segs) {
      const T = NEST.tun[k] ? (d > 0 ? NEST.tun[k] : NEST.tun[k].slice().reverse()) : [];
      if (ROOMS.has(n0)) { const pt = portal(n0, k) || T[0]; if (pt) { const l = pts[pts.length - 1]; pts.push(...inRoom(n0, l[0], l[1], pt[0], pt[1]), pt); } }
      pts.push(...T);
      if (ROOMS.has(n1)) { const pt = portal(n1, k); if (pt) pts.push(pt); }
      cur = n1;
    }
    if (ROOMS.has(dest)) { const l = pts[pts.length - 1], e = end || spot(dest); pts.push(...inRoom(dest, l[0], l[1], e[0], e[1]), e); }
    a.path = pts; a.k = 0; a.node = dest;
    return true;
  }
  function wander(a) {                        // quelques pas sur le sol de la chambre
    const id = ROOMS.has(a.node) ? a.node : 'royal', e = spot(id);
    a.path = [[a.x, a.y, a.nx, a.ny], ...inRoom(id, a.x, a.y, e[0], e[1]), e]; a.k = 0; a.node = id; a.wait = 0.5 + rnd() * 3;
  }
  function plan(a) {
    const b = model.build;
    if (a.role === 'forage') {
      if (a.node === 'entrance' && !a.carry) {                 // sortie : la piste de surface, jusqu'au bord
        a.path = [[a.x, a.y, 0, 1], ...NEST.paths.out.slice().reverse().map(p => [p[0], p[1] - 0.3, 0, 1])]; a.k = 0; a.toOut = true; return;
      }
      const dest = a.carry ? (built('store') ? 'store' : 'royal') : 'entrance';
      if (dest === a.node) { wander(a); return; }
      goTo(a, dest); return;
    }
    if (a.role === 'nurse') {
      const nid = built('nursery') ? 'nursery' : 'royal';
      if (nid === 'royal') { wander(a); return; }
      if (a.node === 'royal') { a.carry = rnd() < 0.5 ? 'eggs' : 'larva'; goTo(a, 'nursery'); return; }
      if (a.node === 'nursery' && rnd() < 0.45) { goTo(a, 'royal'); return; }
      if (a.node !== 'nursery') { goTo(a, 'nursery'); return; }
      wander(a); return;
    }
    if (a.role === 'build') {
      if (a.carry === 'soil') { const dump = built('midden') ? 'midden' : 'entrance'; if (a.node !== dump) { goTo(a, dump); return; } a.carry = null; }
      if (b && NEED[b.id]) {
        if (a.node !== b.id) { goTo(a, b.id, portal(b.id, b.id) || undefined); return; }
        a.wait = 1.5 + rnd() * 2.5; a.carry = 'soil'; a.digging = 1.2; return;
      }
      const ids = IDS.filter(built), id = ids[Math.floor(rnd() * ids.length)];
      if (id !== a.node && rnd() < 0.5) goTo(a, id); else wander(a);
      return;
    }
    if (a.role === 'sleep') {                    // hibernation : serrées dans la chambre du fond, presque immobiles
      const id = built('deep') ? 'deep' : 'royal';
      if (a.node !== id) { goTo(a, id); return; }
      if (rnd() < 0.2) wander(a); else a.wait = 6 + rnd() * 12;
      return;
    }
    if (a.role === 'idle') {                     // sans poste : on flâne, on change de chambre, on gratte une paroi pour rien
      if (rnd() < 0.25) { a.digging = 1 + rnd() * 1.5; a.wait = 1.5 + rnd() * 2; return; }
      const ids = IDS.filter(built), id = ids[Math.floor(rnd() * ids.length)];
      if (id !== a.node && rnd() < 0.35) goTo(a, id); else wander(a);
      return;
    }
    const post = built('gate') ? 'gate' : built('guard') ? 'guard' : 'royal';
    const post2 = a.post && built(a.post) ? a.post : a.caste === 'major' ? post : (built('guard') ? 'guard' : post);
    if (a.node !== post2) { goTo(a, post2); return; }
    wander(a);
  }
  function step(a, dt) {
    if (a.out > 0 && !a.path) {
      a.out -= dt;
      if (a.out <= 0) { a.path = NEST.paths.out.map(p => [p[0], p[1] - 0.3, 0, 1]); a.k = 0; a.carry = ['drop', 'drop', 'seed', 'prey'][Math.floor(rnd() * 4)]; a.toIn = true; }
      return;
    }
    if (a.digging > 0) { a.digging -= dt; if (rnd() < dt * 6) dust.push({x: a.x + Math.cos(a.ang) * 6, y: a.y - 2, vx: (rnd() - 0.5) * 12, vy: -6 - rnd() * 8, life: 1}); }
    if (a.wait > 0) { a.wait -= dt; return; }
    if (!a.path) { plan(a); return; }
    const sp = (a.caste === 'major' ? 12 : 15) * (model.trail || 1) * (model.night ? 0.85 : 1) * (a.carry ? 0.85 : 1) * (a.role === 'sleep' ? 0.45 : model.act ? Math.max(0.6, model.act) : 1);
    let move = sp * dt;
    const L = sizeOf(a);
    while (move > 0 && a.path) {
      const tg = a.path[a.k + 1];
      if (!tg) { arrive(a); break; }
      const dx = tg[0] - a.x, dy = tg[1] - a.y, d = Math.hypot(dx, dy);
      if (d <= move) { a.x = tg[0]; a.y = tg[1]; a.k++; move -= d; a.ph += d / (L * 0.2 / STANCE); }
      else {
        a.x += dx / d * move; a.y += dy / d * move; a.ph += move / (L * 0.2 / STANCE); move = 0;
        const want = Math.atan2(dy, dx); let da = want - a.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); a.ang += da * Math.min(1, dt * 9);
      }
      if (tg[2] != null) { a.nx += (tg[2] - a.nx) * Math.min(1, dt * 7); a.ny += (tg[3] - a.ny) * Math.min(1, dt * 7); }
    }
  }
  function arrive(a) {
    a.path = null;
    if (a.toOut) { a.toOut = false; a.node = 'out'; a.out = 4 + rnd() * 7; return; }
    if (a.toIn) { a.toIn = false; a.node = 'entrance'; a.wait = 0.1; return; }
    if (a.role === 'forage' && a.carry && (a.node === 'store' || a.node === 'royal')) a.carry = null;
    if (a.role === 'nurse' && a.carry && a.node === 'nursery') a.carry = null;
    if (a.role === 'build' && a.carry === 'soil' && (a.node === 'midden' || a.node === 'entrance')) a.carry = null;
    if (ROOMS.has(a.node)) { a.nx = 0; a.ny = 1; a.ang = Math.cos(a.ang) >= 0 ? 0 : Math.PI; }
    a.wait = a.role === 'guard' ? 2 + rnd() * 6 : 0.6 + rnd() * 3;
  }
  /* sens du corps : les pattes vers la paroi, avec une marge pour éviter le clignotement */
  function upOf(a) {
    const d = -Math.sin(a.ang) * a.nx + Math.cos(a.ang) * a.ny;
    if (d > 0.15) a.up = 1; else if (d < -0.15) a.up = -1;
    return a.up;
  }

  /* ---------- dessin ---------- */
  function drawNest(c, t) {
    const base = gImg('nest');
    if (!base) { c.fillStyle = '#2a1d13'; c.fillRect(0, 0, VW, VH); return; }
    c.drawImage(base, 0, 0, VW, VH);
    const on = revealed(), B = model.build;
    for (const k of ORDER) { if (!on.has(k)) continue; const L = NEST.layers[k], im = gImg('n_' + k); if (im) c.drawImage(im, L[0], L[1], L[2], L[3]); }
    /* fondation : la reine a bouché l'entrée de terre ; elle ne s'ouvrira qu'à cinq ouvrières */
    if (model.sealed) {
      c.save(); c.fillStyle = '#4a3220'; c.beginPath(); c.ellipse(ENT.x, ENT.y + 12, 8, 6, 0.5, 0, 7); c.fill();
      c.fillStyle = 'rgba(190,150,100,.35)'; for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(ENT.x - 5 + (i * 7) % 11, ENT.y + 8 + (i * 5) % 9, 0.9 + (i % 3) * 0.3, 0, 7); c.fill(); }
      c.restore();
    }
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
    shadowAt(c, R.x + 6, floorY('royal', R.x + 6), 16); gAnt(c, R.x + 6, floorY('royal', R.x + 6), QUEEN_L, {caste: 'queen', dir: -1, pose: 'idle', t, seed: 3});
    if (model.w >= 3) { shadowAt(c, R.x - 26, floorY('royal', R.x - 26), 6); gAnt(c, R.x - 26, floorY('royal', R.x - 26), 13, {caste: 'minor', dir: 1, pose: 'idle', t: t * 1.3, seed: 7, rig: true}); }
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
  /* atmosphère (version 2.4) : couleur du site, ciel selon la météo, pluie qui tombe */
  let drops = [];
  function drawAtmos(c, dt) {
    const tint = {stone: 'rgba(255,170,80,.05)', oak: 'rgba(70,120,50,.08)', stream: 'rgba(70,120,170,.08)'}[model.site || 'stone'];
    c.fillStyle = tint; c.fillRect(0, 0, VW, VH);
    const sky = {rain: 'rgba(70,80,95,.35)', storm: 'rgba(30,35,50,.5)', heat: 'rgba(255,140,40,.18)', frost: 'rgba(200,225,255,.22)', cloud: 'rgba(120,120,130,.18)'}[model.wx];
    if (sky) { c.fillStyle = sky; c.fillRect(0, 0, VW, 105); }
    if (model.wx === 'rain' || model.wx === 'storm') {
      const n = model.wx === 'storm' ? 60 : 30;
      while (drops.length < n) drops.push({x: Math.random() * VW, y: Math.random() * 100, v: 160 + Math.random() * 80});
      c.strokeStyle = 'rgba(190,205,230,.55)'; c.lineWidth = 0.6; c.beginPath();
      for (const d of drops) { d.y += d.v * dt; d.x -= d.v * dt * 0.12; if (d.y > 104) { d.y = Math.random() * -10; d.x = Math.random() * VW; } c.moveTo(d.x, d.y); c.lineTo(d.x + 1.2, d.y - 5); }
      c.stroke();
    } else drops = [];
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
      if ((a.node === 'out' && !a.path) || a.x > VW + 10) continue;
      const L = sizeOf(a), moving = a.wait <= 0 && a.path;
      if (a.ny > 0.8 && Math.abs(Math.sin(a.ang)) < 0.45) shadowAt(c, a.x, a.y, L * 0.4);
      gAnt(c, a.x, a.y, L, {caste: a.caste, ang: a.ang, up: upOf(a), ph: a.ph, carry: a.carry, t, seed: a.seed, pose: moving ? 'walk' : 'idle', rig: true});
    }
    drawFx(c, dt, t); drawAtmos(c, dt); drawNight(c); drawLabels(c);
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
    _agents: () => agents, _size: a => sizeOf(a), _queenL: QUEEN_L,
    where(id) { const C = ROOM(id); return {x: cssW / 2 + (C.x - camT.x) * (cssW / VW * camT.z), y: cssH / 2 + (C.y - camT.y) * (cssW / VW * camT.z)}; }
  };
})();
