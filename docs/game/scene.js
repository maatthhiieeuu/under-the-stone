'use strict';
/* La colonie vivante : qui se trouve où, qui va où, la caméra et le toucher. Le dessin est fait par la carte graphique
   (game/gl.js, version 3.0) ou, sur un téléphone qui ne le permet pas ou au réglage « Simple », par un dessin plus sobre
   (fin de ce fichier). Trente images par seconde au plus ; rien ne tourne quand la scène n'est pas à l'écran. */
const Scene = (() => {
  const VIEW_H = 400, VW = NEST.w, VH = NEST.h, TOP = -SKY_H, ZMAX = 1.45, FPS = 30, ENT = {x: NEST.entrance[0], y: NEST.entrance[1]};
  let host = null, ctx = null, mode = '', raf = 0, timer = 0, cssW = 0, cssH = 0, dpr = 1, last = 0, onTap = null, clock = 0;
  let model = null, agents = [], queen = null, BR = [], cam = {x: 180, y: 160, s: 1}, camT = {x: 180, y: 160, z: 1}, zoomId = null, sel = null, anchor = 'top', tallNest = false, dust = [], motes = [];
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
  const floorY = (id, x) => { const C = ROOM(id), u = (x - C.x) / C.rx; return C.y + C.ry * 0.76 * Math.sqrt(Math.max(0, 1 - u * u * 0.95)); };
  /* un point du sol, loin des parois : on essaie plusieurs places et on garde la plus dégagée, pour éviter les tas de fourmis */
  let crowd = [];
  function spot(id, a) {
    const C = ROOM(id), lz = a ? a.lz : 0.5; let X = C.x, bd = -1;
    for (let i = 0; i < 7 && bd < 20; i++) {
      const x = C.x + (rnd() - 0.5) * 1.34 * C.rx * 0.93; let d = 40;
      for (const o of crowd) if (o !== a && o.node === id) d = Math.min(d, Math.abs((o.ex == null ? o.x : o.ex) - x) + Math.abs(o.lz - lz) * 9);
      if (id === 'royal' && queen && queen.rid === 'royal') d = Math.min(d, Math.max(0, Math.abs(queen.x - x) - 12) + 4);
      if (d > bd) { bd = d; X = x; }
    }
    if (a) a.ex = X;
    return [X, floorY(id, X) - 0.3, 0, 1];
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
  const MAXA = () => mode === 'simple' ? 40 : 60;
  let seedN = 1; const rnd = () => { seedN = (seedN * 16807) % 2147483647; return seedN / 2147483647; };
  function newAgent(role, i, b) {
    const homes = IDS.filter(built);
    const gd = built('gate') ? 'gate' : built('guard') ? 'guard' : 'royal', gd2 = b && b.maj && b.post && built(b.post) ? b.post : b && b.maj ? gd : built('guard') ? 'guard' : gd;
    const node0 = role === 'nurse' ? (built('nursery') ? 'nursery' : 'royal') : role === 'guard' ? gd2 : role === 'sleep' ? (built('deep') ? 'deep' : 'royal') : homes[i % homes.length];
    const r = b && b.id ? h01(b.id + '|t') : rnd(), L = {lz: rnd()}, p = spot(node0, L);
    /* taille propre à chaque fourmi : les naines et les chétives sont les plus petites */
    return {...L, role, id: (b && b.id) || '', caste: 'minor', node: node0, x: p[0], y: p[1], nx: 0, ny: 1, up: 1, path: null, k: 0, wait: rnd() * 3, ph: rnd(), ang: rnd() < 0.5 ? 0 : Math.PI, carry: null, seed: i, out: 0,
      sz: !b ? r : b.n ? r * 0.28 : b.q < 0 ? 0.1 + r * 0.3 : b.q > 0 ? 0.8 + r * 0.2 : 0.32 + r * 0.68, lk: 1, sx: 1, turn: 0};
  }
  /* chaque fourmi de la scène est une vraie fourmi de la colonie, avec son matricule ; au-delà du nombre affichable, les
     favorites, les majors et les exceptionnelles d'abord, puis chaque poste à son tour */
  function syncAgents() {
    const cap = MAXA(), all = model.ants || []; let L = all;
    if (all.length > cap) {
      const first = a => (a.id === sel || a.fav ? 4 : 0) + (a.maj ? 2 : 0) + (a.q > 0 ? 1 : 0), top = all.filter(a => first(a)).sort((x, y) => first(y) - first(x)).slice(0, cap), rest = all.filter(a => !first(a)), by = {};
      for (const a of rest) (by[a.r] = by[a.r] || []).push(a);
      const g = Object.values(by); L = top; for (let i = 0; L.length < cap && g.some(x => i < x.length); i++) for (const x of g) if (i < x.length && L.length < cap) L.push(x[i]);
    }
    const old = new Map(agents.map(a => [a.id, a])), live = old.size > 0 || BR.length > 0; crowd = agents.filter(a => L.some(b => b.id === a.id));
    agents = L.map((b, i) => {
      let a = old.get(b.id); if (!a) { a = newAgent(b.r, i, b); crowd.push(a); if (live && mode === 'gl' && host && host.isConnected && all.length <= cap) GLR.sparkle(a.x, a.y - 4, [1, 0.82, 0.45]); }   // une naissance se voit
      if (a.role !== b.r) { a.role = b.r; if (!a.path) a.wait = Math.min(a.wait, 0.5); if (a.node === 'out' && b.r !== 'forage') { a.node = 'entrance'; a.x = ENT.x; a.y = ENT.y; a.out = 0; a.path = null; a.carry = null; } }
      a.caste = b.maj ? 'major' : 'minor'; a.post = b.maj && b.r === 'guard' ? b.post : null; a.q = b.q || 0; a.hurt = !!b.hurt;
      return a;
    });
    agents.forEach(a => { if (ROOMS.has(a.node) && !open_(a.node)) { a.node = 'royal'; const p = spot('royal', a); a.x = p[0]; a.y = p[1]; a.path = null; } });
    crowd = agents;
  }
  function goTo(a, dest, end) {
    const segs = route(a.node, dest);
    if (!segs) { a.wait = 2; return false; }
    const pts = [[a.x, a.y, a.nx, a.ny]];
    for (const [n0, k, d, n1] of segs) {
      const T = NEST.tun[k] ? (d > 0 ? NEST.tun[k] : NEST.tun[k].slice().reverse()) : [];
      if (ROOMS.has(n0)) { const pt = portal(n0, k) || T[0]; if (pt) { const l = pts[pts.length - 1]; pts.push(...inRoom(n0, l[0], l[1], pt[0], pt[1]), pt); } }
      pts.push(...T);
      if (ROOMS.has(n1)) { const pt = portal(n1, k); if (pt) pts.push(pt); }
    }
    if (ROOMS.has(dest)) { const l = pts[pts.length - 1], e = end || spot(dest, a); if (end) a.ex = end[0]; pts.push(...inRoom(dest, l[0], l[1], e[0], e[1]), e); }
    a.path = pts; a.k = 0; a.node = dest;
    return true;
  }
  function wander(a) {                        // quelques pas sur le sol de la chambre
    const id = ROOMS.has(a.node) ? a.node : 'royal', e = spot(id, a);
    a.path = [[a.x, a.y, a.nx, a.ny], ...inRoom(id, a.x, a.y, e[0], e[1]), e]; a.k = 0; a.node = id; a.wait = 0.5 + rnd() * 3;
  }
  /* bout du sol déjà creusé d'une chambre en chantier : c'est là que travaillent les bâtisseuses */
  function digEnd(id) {
    const D = mode === 'gl' && GLR.dig; if (!D || D.id !== id || !D.room) return null;
    const P = poly(id), n = P.length, p0 = portal(id, id), i0 = p0 ? nearest(P, p0[0], p0[1]) : 0; let best = null, low0 = -1e9;
    for (const st of [1, -1]) { let end = null, low = -1e9; for (let k = 1; k < n / 2 + 8; k++) { const p = P[(i0 + st * k + n * 2) % n]; if (GLR.dug(p[0], p[1] - 2) < 0.5) break; end = p; low = Math.max(low, p[1]); } if (end && low > low0) { best = end; low0 = low; } }
    return best;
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
        if (a.node !== b.id) { goTo(a, b.id, digEnd(b.id) || portal(b.id, b.id) || undefined); return; }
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
  const TURN = 0.26;                             // demi-tour : la fourmi pivote, elle ne se retourne plus sur le dos
  function heading(a, want, dt) {
    let da = want - a.ang; da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) > 2.3) { a.turn = TURN; a.tto = want; return false; }
    a.ang += da * Math.min(1, dt * 9); return true;
  }
  function step(a, dt) {
    /* profondeur : dans une chambre, chacune marche sur sa ligne, plus près ou plus loin de la vitre */
    const rm = a.path || ROOMS.has(a.node) ? IDS.find(id => { const C = NEST.rooms[id]; return ((a.x - C[0]) / C[2]) ** 2 + ((a.y - C[1]) / C[3]) ** 2 < 0.92; }) : null;
    a.rm = rm || a.rm; a.lk += ((rm && a.ny > 0.75 && Math.abs(Math.sin(a.ang)) < 0.5 ? 1 : 0) - a.lk) * Math.min(1, dt * 3.5);
    if (a.turn > 0) { a.turn -= dt; a.sx = Math.max(0, a.turn) / TURN * 2 - 1; if (a.turn <= 0) { a.turn = 0; a.sx = 1; a.ang = a.tto; a.up = -a.up; } return; }
    if (a.out > 0 && !a.path) {
      a.out -= dt;
      if (a.out <= 0) { a.path = NEST.paths.out.map(p => [p[0], p[1] - 0.3, 0, 1]); a.k = 0; a.ang = Math.PI; a.carry = ['drop', 'drop', 'seed', 'prey'][Math.floor(rnd() * 4)]; a.toIn = true; }
      return;
    }
    if (a.digging > 0) { a.digging -= dt; if (mode === 'simple' && rnd() < dt * 6) dust.push({x: a.x + Math.cos(a.ang) * 6, y: a.y - 2, vx: (rnd() - 0.5) * 12, vy: -6 - rnd() * 8, life: 1}); }
    if (a.wait > 0) { a.wait -= dt; return; }
    if (!a.path) { plan(a); return; }
    const sp = (a.caste === 'major' ? 12 : 15) * (model.trail || 1) * (model.night ? 0.85 : 1) * (a.carry ? 0.85 : 1) * (a.hurt ? 0.6 : 1) * (a.role === 'sleep' ? (rm === 'deep' ? 0.45 : 0.8) : model.act ? Math.max(0.6, model.act) : 1);
    let move = sp * dt;
    const L = sizeOf(a);
    while (move > 0 && a.path) {
      const tg = a.path[a.k + 1];
      if (!tg) { arrive(a); break; }
      const dx = tg[0] - a.x, dy = tg[1] - a.y, d = Math.hypot(dx, dy);
      if (d <= move) { a.x = tg[0]; a.y = tg[1]; a.k++; move -= d; a.ph += d / (L * 0.2 / STANCE); }
      else {
        if (!heading(a, Math.atan2(dy, dx), dt)) return;
        a.x += dx / d * move; a.y += dy / d * move; a.ph += move / (L * 0.2 / STANCE); move = 0;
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
    if (a.turn > 0) return a.up;
    const d = -Math.sin(a.ang) * a.nx + Math.cos(a.ang) * a.ny;
    if (d > 0.15) a.up = 1; else if (d < -0.15) a.up = -1;
    return a.up;
  }
  /* hauteur dessinée : la ligne de marche de la fourmi dans la profondeur de la chambre */
  const antY = a => { const C = a.rm && NEST.rooms[a.rm]; return C && a.lk > 0.01 ? a.y + (a.lz - 0.42) * C[3] * 0.30 * a.lk : a.y; };

  /* ---------- la reine : elle veille sur son couvain, change de place de temps en temps ; l'hiver, elle dort au fond avec les siennes ---------- */
  function queenStep(dt) {
    const rid = model.hib && built('deep') ? 'deep' : 'royal', C = ROOM(rid), alone = !built('nursery'), x0 = rid === 'deep' ? C.x - 6 : alone ? C.x + 11 : C.x + 6;
    if (!queen || queen.rid !== rid) queen = {rid, x: x0, y: 0, ang: Math.PI, ph: 0, wait: 4, to: x0, look: 0, eat: false, lt: 0};
    const q = queen; q.wait -= dt;
    if (q.wait <= 0) { const r = rnd(); q.to = r < 0.45 ? x0 : r < 0.8 ? x0 - (alone ? 5 : 9) : x0 + (alone ? 2.5 : 7); q.eat = r >= 0.45 && r < 0.8 && !model.hib; q.wait = 6 + rnd() * 12; q.lt = model.hib ? 0 : (rnd() - 0.4) * 0.16; }
    const d = q.to - q.x; q.walk = Math.abs(d) > 0.4 && !model.hib;
    if (q.walk) { const v = Math.sign(d) * Math.min(Math.abs(d), 4.2 * dt); q.x += v; q.ph += (v < 0 ? 1 : -1) * Math.abs(v) / (QUEEN_L * 0.2 / STANCE); }
    q.y = rid === 'deep' ? floorY('deep', q.x) - 3 : C.y + C.ry * 0.80 * Math.sqrt(Math.max(0, 1 - ((q.x - C.x) / C.rx) ** 2 * 0.95));
    q.look += ((q.eat && !q.walk ? -0.16 : q.lt) - q.look) * Math.min(1, dt * 1.6);
    /* le corps suit un peu la pente du sol */
    const s = (floorY(rid, q.x + 5) - floorY(rid, q.x - 5)) / 10; q.ang = Math.PI + Math.atan(s) * 0.45;
  }

  /* ---------- le couvain, un par un : rangé par âge comme dans un vrai nid, chacun à sa place ---------- */
  const BW = {egg: 3.9, larva: 6.1, pupa: 4.5};
  function broodSync() {
    const old = new Map(BR.map(b => [b.key, b])), hasN = built('nursery'), L = model.bl || [], out = [];
    const put = (room, items, z0, z1) => {
      const C = ROOM(room), rows = [0.58, 0.75, 0.91], cols = []; for (let i = 0; i < items.length; i += 3) cols.push(items.slice(i, i + 3));
      const cw = c => Math.max(...c.map(b => b.st === 'pupa' ? 8.4 : BW[b.st] + 0.5)), tot = cols.reduce((s, c) => s + cw(c), 0), W = (z1 - z0) * C.rx, k = Math.min(1, W / Math.max(1, tot)); let x = C.x + z0 * C.rx + (W - tot * k) * 0.45;
      for (const c of cols) { const w = cw(c) * k; c.forEach((b, r) => {
        const X = x + w * (0.5 + (r === 1 ? 0.42 : 0) + (h2(b.i || 7, r, 3) - 0.5) * 0.14), u = (X - C.x) / C.rx, Y = C.y + C.ry * rows[c.length === 1 ? 1 : r] * Math.sqrt(Math.max(0.05, 1 - u * u * 0.95)) + (h2(b.i || 7, 5, 3) - 0.5) * 0.8;
        const key = b.i || 't' + b.t, was = old.get(key), k2 = {egg: 'egg', larva: 'larva', pupa: 'cocoon'}[b.st], fat = b.maj ? 1.35 : 1;
        const o = was && was.room === room ? was : {key, room, x: X, y: Y, rot: 0}; o.i = b.i || 0; o.st = b.st; o.k = k2; o.p = b.p; o.cls = b.cls; o.maj = b.maj; o.wait = b.wait; o.tx = X; o.ty = Y;
        o.w = (b.st === 'larva' ? BW.larva * (0.66 + 0.42 * b.p) : BW[b.st]) * (b.cls === 'frail' ? 0.86 : 1) * fat;
        o.rot = b.st === 'pupa' ? 1.32 + (h2(b.i || 1, 2, 9) - 0.5) * 0.4 : (h2(b.i || 1, 1, 9) - 0.5) * (b.st === 'egg' ? 0.9 : 0.5); if (b.st === 'pupa') o.ty = Y - 1.6; out.push(o); }); x += w; }
    };
    const ord = {pupa: 0, larva: 1, egg: 2}, S2 = L.slice().sort((a, b) => ord[a.st] - ord[b.st] || (a.i || 0) - (b.i || 0));
    if (hasN) { put('nursery', S2.filter(b => b.st !== 'egg'), -0.76, 0.66); put('royal', S2.filter(b => b.st === 'egg'), -0.80, -0.16); } else put('royal', S2, -0.86, -0.02);
    BR = out;
  }

  /* ---------- étiquettes (en pixels d'écran) ---------- */
  const toScreen = (x, y) => [cssW / 2 + (x - cam.x) * cam.s, cssH / 2 + (y - cam.y) * cam.s];
  let LBL = [];
  function labels() {
    const fz = 11.2, placed = [];
    if (!sel) for (const id of IDS) {
      if (!shown(id) || !BUILDINGS[id] || (zoomId && zoomId !== id)) continue;
      const C = ROOM(id), b = built(id), lv = id === 'royal' ? model.b.royal : model.b[id] || 0, name = L(BUILDINGS[id].name), dg = digging(id);
      const txt = b ? `${name} · ${ROMAN[lv]}` : dg ? name : `+ ${name}`, w = txt.length * fz * 0.5 + fz * 1.3, h = fz * 1.65;
      const low = id === 'gate'; let [x, y] = toScreen(C.x, low ? C.y + C.ry : C.y - C.ry); y += low ? fz * 1.25 : -fz * 0.1; if (y < -30 || y > cssH + 20) continue;
      x = Math.max(w / 2 + 4, Math.min(cssW - w / 2 - 4, x)); y = Math.max(h / 2 + 4, y);
      /* deux légendes ne se chevauchent jamais : la seconde monte d'un cran */
      for (let k = 0; k < 4 && placed.some(p => Math.abs(p.x - x) < (p.w + w) / 2 + 2 && Math.abs(p.y - y) < h + 2); k++) y += low ? h + 2 : -h - 2;
      placed.push({id, txt, x, y, w, h, fz, ghost: !b, pct: dg ? model.build.pct : null, room: id});
    }
    if (sel) { const p = focusPt(); if (p && p.name) { const [x, y] = toScreen(p.x, p.y); placed.push({id: 'sel', txt: p.name, x: Math.max(40, Math.min(cssW - 40, x)), y: Math.max(16, y - p.r * cam.s - 24), w: 80, h: 18, fz: 12}); } }
    return (LBL = placed);
  }
  /* ce que la caméra suit : une fourmi, la reine, un œuf, une larve ou un cocon */
  function focusPt() {
    if (!sel) return null;
    if (sel === 'queen') return queen && {x: queen.x, y: queen.y - 9, r: 12, name: model.name || ''};
    if (sel[0] === 'b') { const b = BR.find(o => 'b' + o.i === sel); return b && {x: b.x, y: b.y - 3, r: 6, name: ''}; }
    const a = agents.find(o => o.id === sel); return a && {x: a.x, y: antY(a) - 3, r: sizeOf(a) * 0.4, name: a.id, out: a.node === 'out' && !a.path};
  }

  /* ---------- caméra ---------- */
  const clampCam = (x, y, z) => { const vw = VW / z / 2, vh = VIEW_H / z / 2; return {x: Math.max(vw, Math.min(VW - vw, x)), y: Math.max(TOP + vh, Math.min(VH - vh, y)), z}; };
  /* la vue suit le nid : serrée au début, elle s'élargit à chaque chambre creusée ; le ciel reste visible */
  function frameNest() {
    let x0 = ENT.x - 30, x1 = ENT.x + 30, y1 = -1e9; const y0 = TOP + 5;
    for (const id of IDS) if (shown(id)) { const C = ROOM(id); x0 = Math.min(x0, C.x - C.rx - 8); x1 = Math.max(x1, C.x + C.rx + 8); y1 = Math.max(y1, C.y + C.ry + 14); }
    const w = x1 - x0, h = y1 - y0, z = Math.max(1, Math.min(ZMAX, VW / w, VIEW_H / h)), vh = VIEW_H / z;
    tallNest = h > vh + 12; if (!tallNest) anchor = 'top';
    camT = clampCam((x0 + x1) / 2, anchor === 'top' ? y0 + vh / 2 : y1 - vh / 2, z); deepBtn();
  }
  /* bouton « descendre » : un nid profond ne tient plus dans l'image */
  function deepBtn() { const b = document.querySelector('.scenewrap .deepb'); if (b) { b.hidden = !tallNest || !!zoomId || !!sel; b.classList.toggle('up', anchor !== 'top'); } }
  function camStep(dt) {
    const p = focusPt();
    if (p && !p.out) camT = clampCam(p.x, p.y + VIEW_H / camT.z * 0.06, camT.z);
    const k = Math.min(1, dt * (sel ? 4 : 6));
    cam.x += (camT.x - cam.x) * k; cam.y += (camT.y - cam.y) * k; cam.s += (cssW / VW * camT.z - cam.s) * k;
  }

  /* ---------- boucle : trente images par seconde au plus, arrêt complet hors de l'écran ---------- */
  const V = {IDS, ORDER, NEED, built: id => built(id), revealed, size: sizeOf, upOf, antY, floorY, queenL: QUEEN_L, labels, get m() { return model; }, get A() { return agents; }, get q() { return queen; }, get brood() { return BR; }, get cam() { return cam; },
    get cssW() { return cssW; }, get cssH() { return cssH; }, get dpr() { return dpr; }, get sel() { return sel; }, t: 0, dt: 0};
  function away() { if (document.hidden || document.body.classList.contains('noscroll')) return true; const r = host.getBoundingClientRect(); return r.bottom < 50 || r.top > innerHeight; }
  function frame(ts) {
    raf = 0;
    if (!host || !host.isConnected) { stop(); return; }
    if (away()) { last = 0; nap(250); return; }
    if (last && ts - last < 1000 / FPS - 4) { raf = requestAnimationFrame(frame); return; }
    const gap = last ? ts - last : 0; last = ts; tick(Math.min(0.1, gap / 1000)); if (mode === 'gl' && drawn < 20 && ++drawn === 20) glOk(); pace(gap);
    if (!raf && !timer) nap(1000 / FPS - 9 - (performance.now() - ts));
  }
  /* entre deux images, le téléphone se repose : pas de réveil à chaque rafraîchissement de l'écran */
  const nap = ms => { if (ms > 3) timer = setTimeout(() => { timer = 0; raf = requestAnimationFrame(frame); }, ms); else raf = requestAnimationFrame(frame); };
  function tick(dt, quiet) {
    clock += dt; V.t = clock; V.dt = dt;
    for (const a of agents) step(a, dt);
    queenStep(dt); for (const b of BR) { b.x += (b.tx - b.x) * Math.min(1, dt * 1.5); b.y += (b.ty - b.y) * Math.min(1, dt * 1.5); }
    camStep(dt); if (quiet) return;
    if (mode === 'gl') { if (GLR.lost) { if ((lostT += dt) > 6) backTo2d(); } else { lostT = 0; GLR.draw(V); } } else if (mode === 'simple') draw2d(dt, clock);
  }
  /* carte graphique perdue et jamais rendue par le téléphone : le dessin sobre prend le relais */
  let lostT = 0;
  function backTo2d() { const c = document.createElement('canvas'); c.id = 'cv'; const old = host; stop(); old.replaceWith(c); use2d(c); }
  /* téléphone trop lent : on baisse la finesse puis le nombre de particules, sans rien demander */
  let slow = 0, seen = 0, drawn = 0;
  function pace(gap) {
    if (mode !== 'gl' || !gap || gap > 400 || window.__gfxLock) return;
    seen++; slow = slow * 0.96 + (gap > 48 ? 1 : 0) * 0.04;
    if (seen > 60 && slow > 0.55) { const Q = GLR.QUAL; if (Q.dpr > 1.5) Q.dpr = dpr > 2 ? 2 : 1.5; else if (Q.n > 0.5) Q.n = 0.5; else if (Q.dpr > 1) Q.dpr = 1; else return; seen = 0; slow = 0; resize(); }
  }
  function stop() { cancelAnimationFrame(raf); clearTimeout(timer); raf = 0; timer = 0; if (mode === 'gl') glOk(); }
  let held = false;                            // vrai pendant l'installation d'une nouvelle version
  function start() { if (!held && !raf && !timer) { last = 0; raf = requestAnimationFrame(frame); } }

  /* ---------- choix du dessin ----------
     Un compteur garde trace des démarrages coupés net (carte graphique qui plante) : après deux de suite, l'appli reste au
     dessin sobre jusqu'à la version suivante ou jusqu'au réglage. Quitter l'écran normalement ne compte pas comme un échec. */
  const GLK = 'sp1gl', glV = () => typeof APP_V === 'string' ? APP_V : '', glTry = () => { try { const [n, v] = (localStorage.getItem(GLK) || '').split('|'); return v === glV() ? Number(n) || 0 : 0; } catch (e) { return 0; } }, glSet = n => { try { n ? localStorage.setItem(GLK, n + '|' + glV()) : localStorage.removeItem(GLK); } catch (e) {} };
  const glOk = () => glSet(0), wantSimple = () => !!(typeof S !== 'undefined' && S.st && S.st.prefs && S.st.prefs.gfx === 'simple');
  function canGL() { return typeof GLR !== 'undefined' && !wantSimple() && glTry() < 2; }

  function resize() {
    if (!host || !host.parentElement) return;
    cssW = host.parentElement.clientWidth || cssW; cssH = Math.round(cssW * VIEW_H / VW);
    dpr = Math.min(mode === 'gl' ? GLR.QUAL.dpr : 3, window.devicePixelRatio || 1);
    host.style.height = cssH + 'px';
    if (mode === 'gl') GLR.resize(Math.round(cssW * dpr), Math.round(cssH * dpr)); else if (ctx) { host.width = Math.round(cssW * dpr); host.height = Math.round(cssH * dpr); }
    if (!zoomId && !sel) cam.s = cssW / VW * (camT.z || 1);
  }

  /* ---------- toucher : une fourmi, la reine, un œuf, une larve, un cocon ou une chambre ---------- */
  function pick(cx, cy) {
    const r = host.getBoundingClientRect(), px = cx - r.left, py = cy - r.top, x = cam.x + (px - cssW / 2) / cam.s, y = cam.y + (py - cssH / 2) / cam.s;
    const lb = LBL.find(l => l.room && Math.abs(px - l.x) < l.w / 2 + 4 && Math.abs(py - l.y) < l.h / 2 + 5); if (lb) return ['room', lb.room];
    const tol = 15 / cam.s; let best = null, bd = 1;
    for (const a of agents) { if (!a.id || (a.node === 'out' && !a.path)) continue; const l = sizeOf(a), d = Math.hypot((x - a.x) / Math.max(l * 0.55, tol), (y - antY(a) + l * 0.18) / Math.max(l * 0.40, tol * 0.8)); if (d < bd) { bd = d; best = ['ant', a.id]; } }
    for (const b of BR) { if (!b.i) continue; const d = Math.hypot(x - b.x, y - b.y + b.w * 0.5) / Math.max(b.w * 0.8, tol * 0.62); if (d < bd) { bd = d; best = ['brood', b.i]; } }
    if (queen) { const d = Math.hypot((x - queen.x) / (QUEEN_L * 0.50), (y - queen.y + 8) / 11); if (d < bd * 0.9) { bd = d; best = ['queen', 'queen']; } }
    if (best) return best;
    bd = 1e9;
    for (const id of IDS) {
      if (!BUILDINGS[id] || (!built(id) && !model.unlocked[id])) continue;
      const C = ROOM(id), d = Math.hypot((x - C.x) / (C.rx + 12), (y - C.y) / (C.ry + 14));
      if (d < 1 && d < bd) { bd = d; best = ['room', id]; }
    }
    return best || ['', null];
  }
  const hit = ev => { if (!onTap || !model) return; const [k, id] = pick(ev.clientX, ev.clientY); onTap(k, id); };

  /* ---------- dessin sobre, sans carte graphique ---------- */
  function shadowAt(c, x, y, rx) { c.fillStyle = 'rgba(10,6,3,.28)'; c.beginPath(); c.ellipse(x, y, rx, rx * 0.22, 0, 0, 7); c.fill(); }
  let LK2 = null, lkT = -9;
  function drawNest(c, t) {
    const base = gImg('nest'), top = gImg('top');
    if (!base || !top) { c.fillStyle = '#2a1d13'; c.fillRect(0, TOP, VW, VH + SKY_H); return; }
    if (!LK2 || t - lkT > 5) { LK2 = skyLook(model.ts || gNow(), model.wxo || {k: 'sun', t: 12, rain: 0}); lkT = t; }
    const K = LK2, css = (v, a = 1) => `rgba(${v.map(x => Math.round(Math.min(1, x) * 255)).join(',')},${a})`, g = c.createLinearGradient(0, TOP, 0, SKY_HZ); g.addColorStop(0, css(K.zen)); g.addColorStop(1, css(K.hor));
    c.fillStyle = g; c.fillRect(0, TOP, VW, 110);
    if (K.night > 0.05) for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(255,250,235,${(0.3 + h2(i, 1, 2) * 0.6) * K.night * (1 - K.grey)})`; c.beginPath(); c.arc(h2(i, 2, 3) * VW, TOP + h2(i, 3, 4) * 76, 0.3 + h2(i, 4, 5) * 0.6, 0, 7); c.fill(); }
    for (const [o, col, r] of [[K.sun, '#fff3d0', 5.6], [K.moon, '#efe8d2', 4.6]]) if (o.alt > -4 && (o === K.sun || K.night > 0.3) && K.grey < 0.7) { c.fillStyle = col; c.beginPath(); c.arc(o.x, o.y, r, 0, 7); c.fill(); }
    c.drawImage(base, 0, 250, 1440, 2310, 0, 62.5, VW, 577.5); c.drawImage(top, 0, TOP, VW, 119);
    /* lumière de l'heure sur la surface (l'image est peinte au couchant) */
    const am = K.amb.map(x => Math.min(1, x)); c.save(); c.globalCompositeOperation = 'multiply'; const sg = c.createLinearGradient(0, 96, 0, 140); sg.addColorStop(0, css(am)); sg.addColorStop(1, 'rgba(255,255,255,1)'); c.fillStyle = sg; c.fillRect(0, SKY_HZ, VW, 100); c.restore();
    if (K.cover > 0) { c.fillStyle = css([0.92 * am[0], 0.95 * am[1], am[2]], 0.75 * K.cover); c.fillRect(0, 108, VW, 4); }
    const on = revealed(), B = model.build;
    for (const k of ORDER) { if (!on.has(k)) continue; const L = NEST.layers[k], im = gImg('n_' + k); if (im) c.drawImage(im, L[0], L[1], L[2], L[3]); }
    /* fondation : la reine a bouché l'entrée de terre ; elle ne s'ouvrira qu'à cinq ouvrières */
    if (model.sealed) { c.save(); c.fillStyle = '#4a3220'; c.beginPath(); c.ellipse(ENT.x, ENT.y + 12, 8, 6, 0.5, 0, 7); c.fill(); c.fillStyle = 'rgba(190,150,100,.35)'; for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(ENT.x - 5 + (i * 7) % 11, ENT.y + 8 + (i * 5) % 9, 0.9 + (i % 3) * 0.3, 0, 7); c.fill(); } c.restore(); }
    /* chambres débloquées : leur place se devine */
    for (const id of IDS) {
      if (built(id) || !model.unlocked[id] || (B && B.id === id)) continue;
      const C = ROOM(id); c.save(); c.setLineDash([3, 3]); c.lineWidth = 1.1; c.strokeStyle = `rgba(236,198,120,${0.55 + Math.sin(t * 2.2) * 0.25})`; c.beginPath(); c.ellipse(C.x, C.y, C.rx * 0.98, C.ry * 0.98, 0, 0, 7); c.stroke(); c.restore();
    }
    /* chantier : la chambre se creuse à mesure que le chantier avance */
    if (B && !built(B.id) && NEED[B.id]) {
      const C = ROOM(B.id), p = Math.max(0.04, Math.min(1, B.pct));
      c.save(); c.beginPath(); c.ellipse(C.x, C.y, (C.rx + 22) * p, (C.ry + 16) * p, 0, 0, 7); for (const k of NEED[B.id]) if (!on.has(k) && k.length < 4) { const L = NEST.layers[k]; c.rect(L[0], L[1], L[2], L[3]); } c.clip();
      for (const k of NEED[B.id]) { if (on.has(k)) continue; const L = NEST.layers[k], im = gImg('n_' + k); if (im) c.drawImage(im, L[0], L[1], L[2], L[3]); } c.restore();
      if (Math.random() < 0.2) dust.push({x: C.x + (Math.random() - 0.5) * C.rx * 1.2, y: C.y + C.ry * 0.5, vx: (Math.random() - 0.5) * 10, vy: -8 - Math.random() * 10, life: 1});
    }
    /* pluie et neige */
    if (K.rain || K.snow) { const n = K.rain ? 40 : 60; c.strokeStyle = c.fillStyle = `rgba(215,225,240,${0.35 + 0.4 * K.day})`; c.lineWidth = 0.6; c.beginPath(); for (let i = 0; i < n; i++) { const v = K.rain ? 190 : 13, y = TOP + ((h2(i, 1, 8) * 150 + t * v * (0.7 + h2(i, 2, 8) * 0.6)) % 150), x = (h2(i, 3, 8) * 380 - (y - TOP) * (K.rain ? 0.2 : 0.4) + 380 + (K.rain ? 0 : Math.sin(t + i) * 4)) % 380; if (K.rain) { c.moveTo(x, y); c.lineTo(x + 1.3, y - 6); } else { c.moveTo(x + 0.9, y); c.arc(x, y, 0.9, 0, 7); } } if (K.rain) c.stroke(); else c.fill(); }
  }
  function draw2d(dt, t) {
    const c = ctx; if (!c) return;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, host.width, host.height); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.setTransform(dpr * cam.s, 0, 0, dpr * cam.s, dpr * (cssW / 2 - cam.x * cam.s), dpr * (cssH / 2 - cam.y * cam.s));
    drawNest(c, t);
    if (built('store')) { const R = ROOM('store'), k = Math.round(Math.min(1, model.food / Math.max(1, model.cap)) * 22); for (let i = 0; i < k; i++) { const q = i % 11, row = Math.floor(i / 11), x = R.x - R.rx * 0.62 + q * R.rx * 0.12 + row * 4; gItem(c, i % 3 === 2 ? 'drop' : 'seed', x, floorY('store', x) - row * 5 + 0.5, i % 3 === 2 ? 6 : 5.4, (h2(i, 3, 77) - 0.5) * 0.9); } }
    if (built('midden')) { const M = ROOM('midden'); for (let i = 0; i < 9; i++) { const x = M.x - M.rx * 0.55 + i * M.rx * 0.14; c.fillStyle = i % 3 ? 'rgba(30,20,12,.85)' : 'rgba(92,74,56,.9)'; c.beginPath(); c.ellipse(x, floorY('midden', x) - 1 - h2(i, 2, 91) * 2, 1 + h2(i, 3, 91) * 1.6, 0.7 + h2(i, 4, 91), h2(i, 5, 91) * 3, 0, 7); c.fill(); } }
    const list = BR.map(b => [b.y, b]).concat(agents.filter(a => !(a.node === 'out' && !a.path) && a.x <= VW + 10).map(a => [antY(a), a])); if (queen) list.push([queen.y, queen]); list.sort((p, q) => p[0] - q[0]);
    for (const [y, o] of list) {
      if (o === queen) { shadowAt(c, o.x, y, 16); gAnt(c, o.x, y, QUEEN_L, {caste: 'queen', dir: -1, pose: 'idle', t, seed: 3}); continue; }
      if (o.st) { if (o.k === 'egg') { c.fillStyle = '#efeadd'; c.beginPath(); c.ellipse(o.x, y - 1.6, o.w * 0.5, o.w * 0.42, o.rot, 0, 7); c.fill(); } else gItem(c, o.k, o.x, y + 0.5, o.w, o.rot); if (o.wait) { c.strokeStyle = 'rgba(236,198,120,.9)'; c.lineWidth = 0.7; c.beginPath(); c.arc(o.x, y - 2, 4.4, 0, 7); c.stroke(); } continue; }
      const l = sizeOf(o); if (o.ny > 0.8 && Math.abs(Math.sin(o.ang)) < 0.45) shadowAt(c, o.x, y, l * 0.4);
      if (sel && o.id === sel) { c.strokeStyle = 'rgba(255,214,130,.9)'; c.lineWidth = 0.8; c.beginPath(); c.ellipse(o.x, y - l * 0.15, l * 0.75, l * 0.5, 0, 0, 7); c.stroke(); }
      gAnt(c, o.x, y, l, {caste: o.caste, ang: o.ang, up: upOf(o), ph: o.ph, carry: o.carry, t, seed: o.seed, pose: o.wait <= 0 && o.path ? 'walk' : 'idle', rig: true});
    }
    for (const d of dust) { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 16 * dt; d.life -= dt * 1.2; c.fillStyle = `rgba(214,180,130,${Math.max(0, d.life) * 0.7})`; c.beginPath(); c.arc(d.x, d.y, 0.9, 0, 7); c.fill(); }
    dust = dust.filter(d => d.life > 0);
    c.setTransform(1, 0, 0, 1, 0, 0);
    const vg = c.createRadialGradient(host.width / 2, host.height * 0.45, host.height * 0.3, host.width / 2, host.height * 0.5, host.height * 0.85); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(8,5,2,.42)'); c.fillStyle = vg; c.fillRect(0, 0, host.width, host.height);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); for (const l of labels()) gPill(c, l.x, l.y, l.txt, l.fz, {ghost: l.ghost});
  }

  /* petite copie de la dernière image : au démarrage suivant, elle tient la place le temps que le moteur se prépare */
  const PK = 'sp1pv';
  function keepView() { try { if (mode !== 'gl' || zoomId || sel || !host || !host.isConnected) return; V.dt = 0; const s = GLR.snap(V), c = document.createElement('canvas'); c.width = 90; c.height = 100; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, 90, 100); localStorage.setItem(PK, c.toDataURL('image/jpeg', 0.7)); } catch (e) {} }
  function showKept(el) { try { const d = localStorage.getItem(PK), w = el.parentElement; if (d && d.startsWith('data:image/jpeg') && w) w.style.backgroundImage = `url(${d})`; } catch (e) {} }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (typeof GLR !== 'undefined' && !wantSimple() && glTry() < 2) glOk(); keepView(); } });

  /* ---------- montage ---------- */
  let token = 0;
  function use2d(el) { mode = 'simple'; host = el; ctx = el.getContext('2d'); gPreload(); el.addEventListener('click', hit); syncAgents(); resize(); el.classList.add('on'); start(); }
  function useGL(el) {
    const cv = GLR.canvas; if (el !== cv) el.replaceWith(cv);
    mode = 'gl'; host = cv; ctx = null; cv.classList.remove('on'); void cv.offsetWidth; cv.classList.add('on');
    if (!cv.dataset.tap) { cv.dataset.tap = 1; cv.addEventListener('click', hit); }
    seen = 0; slow = 0; syncAgents(); resize(); start(); clearTimeout(kept); kept = setTimeout(keepView, 5000);
  }
  let kept = 0;
  return {
    mount(el, m, tap) {
      if (host === el && mode && (raf || timer)) { this.update(m); return; }
      onTap = tap; model = m; stop(); syncAgents(); broodSync(); frameNest(); cssW = el.parentElement ? el.parentElement.clientWidth : cssW;
      cam = {x: camT.x, y: camT.y, s: cssW / VW * camT.z};
      const my = ++token;
      if (!canGL()) { use2d(el); return; }
      showKept(el);
      if (GLR.ready) { useGL(el); return; }
      host = el; cssH = Math.round(cssW * VIEW_H / VW); el.style.height = cssH + 'px'; glSet(glTry() + 1);
      GLR.init().then(() => { if (my === token && host && host.isConnected) useGL(host); else glOk(); }, () => { glOk(); if (my === token && host && host.isConnected) use2d(host); });
    },
    update(m) {
      const was = model, nb = JSON.stringify(m.b) !== JSON.stringify(was && was.b) || JSON.stringify(m.unlocked) !== JSON.stringify(was && was.unlocked) || (m.build && m.build.id) !== (was && was.build && was.build.id);
      model = m;
      if (nb) { agents.forEach(a => { if (a.node !== 'out') { a.path = null; a.wait = rnd(); a.toOut = a.toIn = false; } }); if (!zoomId && !sel) frameNest(); }
      syncAgents(); broodSync();
      if (sel && sel !== 'queen' && !focusPt()) { sel = null; frameNest(); }
    },
    /* chambre : elle se place dans le haut de l'image, la fiche couvre le bas de l'écran */
    zoom(id) {
      zoomId = id; sel = null;
      if (id) { const C = ROOM(id), z = Math.min(2.1, Math.max(1.8, camT.z * 1.25)); camT = clampCam(C.x, C.y + VIEW_H / z * 0.2, z); deepBtn(); } else frameNest();
    },
    /* la caméra suit une fourmi (matricule), la reine ('queen') ou un œuf, une larve, un cocon ('b' + numéro) */
    follow(id) { zoomId = null; sel = id; if (!id) { frameNest(); return; } const p = focusPt(), z = id === 'queen' ? 2.5 : id[0] === 'b' ? 3.1 : 3.2; if (p) camT = clampCam(p.x, p.y, z); if (mode === 'gl' && p) GLR.burst(p.x, p.y + 3); deepBtn(); },
    /* un soin donné : étincelles sur l'œuf, la larve ou le cocon */
    spark(id, hot) { const b = BR.find(o => o.i === id); if (b && mode === 'gl' && host && host.isConnected) GLR.sparkle(b.x, b.y - 3, hot ? [1, 0.52, 0.30] : [1, 0.84, 0.42]); },
    dive() { anchor = anchor === 'top' ? 'bottom' : 'top'; frameNest(); },
    hold(on) { held = !!on; if (on) stop(); else if (host && mode) start(); },
    pick, resize, stop, start, get zoomed() { return zoomId || sel; }, get selected() { return sel; }, get mode() { return mode; }, get tall() { return tallNest; }, get max() { return MAXA(); },
    /* changement de réglage : la scène repart avec l'autre dessin */
    reset() { glSet(0); stop(); host = null; mode = ''; token++; },
    /* pour les contrôles : état des fourmis, position à l'écran d'une chambre, copie de l'image */
    _agents: () => agents, _brood: () => BR, _queen: () => queen, _size: a => sizeOf(a), _queenL: QUEEN_L, _cam: () => cam, _tick: (dt, quiet) => tick(dt, quiet), _at: (x, y) => toScreen(x, y), _antY: antY,
    snap() { if (mode === 'gl') { V.dt = 0; return GLR.snap(V); } const c = document.createElement('canvas'); c.width = host.width; c.height = host.height; c.getContext('2d').drawImage(host, 0, 0); return c; },
    where(id) { const C = ROOM(id); return {x: cssW / 2 + (C.x - camT.x) * (cssW / VW * camT.z), y: cssH / 2 + (C.y - camT.y) * (cssW / VW * camT.z)}; }
  };
})();
