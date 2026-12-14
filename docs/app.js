'use strict';
/* Sentinelles · poche — les cours du Master, même sans réseau.
   Les cours sont chiffrés (AES-GCM) ; la clé, dérivée du mot de passe, reste dans le téléphone.
   Les lectures faites ici sont gardées dans le téléphone et se reportent dans Sentinelles par un code. */
const APP_V = '1.0.0';

/* ---------- outils ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseD = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return ymd(d); };
const diffDays = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
const fmtD = s => { s = String(s || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return ''; const [y, m, d] = s.split('-'); return d + '/' + m; };
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const capF = s => s.charAt(0).toUpperCase() + s.slice(1);
const dayLong = s => { const d = parseD(s); return capF(JOURS[d.getDay()]) + ' ' + d.getDate() + ' ' + MOIS[d.getMonth()]; };
const dayShort = s => { const d = parseD(s); return capF(JOURS[d.getDay()]) + ' ' + d.getDate(); };
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const stageTxt = s => s === 'x' ? 'révision d’entretien' : s === 'F' ? 'révision finale' : 'rappel J+' + s;
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- état local ---------- */
const LS = 'sp1';
function loadSt() {
  const d = {k: '', built: '', log: [], prefs: {fs: 17, theme: 'auto'}, pos: {}, have: {}};
  try { const o = JSON.parse(localStorage.getItem(LS) || '{}'); return Object.assign(d, o, {prefs: Object.assign(d.prefs, o.prefs || {})}); } catch (e) { return d; }
}
const S = {st: loadSt(), key: null, idx: null, view: 'home', reader: null, prev: 'home', q: '', texts: {}, plain: {}, dl: null, lockErr: '', busy: false, inst: null, conf: ''};
function save() { try { localStorage.setItem(LS, JSON.stringify(S.st)); } catch (e) {} }

/* ---------- chiffrement ---------- */
const b64 = u8 => { let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const b64url = s => b64(new TextEncoder().encode(s)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function deriveKey(pass, meta) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name: 'PBKDF2', salt: unb64(meta.salt), iterations: meta.iter, hash: 'SHA-256'}, base, {name: 'AES-GCM', length: 256}, true, ['decrypt']);
}
async function openBuf(key, buf) {
  const u = new Uint8Array(buf);
  const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: u.slice(0, 12)}, key, u.slice(12));
  return JSON.parse(new TextDecoder().decode(pt));
}
async function getJSON(url) { const r = await fetch(url, {cache: 'no-store'}); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }
async function getEnc(url, key = S.key) { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return openBuf(key, await r.arrayBuffer()); }
const courseUrl = c => `data/c/${c.id}.enc?v=${c.v}`;
const course = id => S.idx.courses.find(c => c.id === id);
const byKey = k => S.idx.courses.find(c => c.key === k);

/* ---------- planning (même règles que Sentinelles) ---------- */
const REV_ST = [3, 7, 14, 30], CAPS = {wk: 45, sat: 90, wk2: 90, sat2: 120}, MIN_READ = 30, MIN_REV = 10;
const sunShift = d => parseD(d).getDay() === 0 ? addDays(d, 1) : d;
function nextRev(r, R, D, idx) {
  const CONJ = S.idx.conj;
  const late = REV_ST.filter(s => !R[s] && sunShift(addDays(r, s)) <= D);
  if (late.length) return {stage: late[late.length - 1], due: sunShift(addDays(r, late[0])), cover: late};
  if (!REV_ST.every(s => R[s])) return null;
  const fw = addDays(CONJ, -14);
  if (!R.F && D >= fw && D < CONJ) { const target = sunShift(addDays(fw, idx % 13)); if (D >= target) return {stage: 'F', due: target, cover: ['F']}; }
  const xs = Array.isArray(R.x) ? R.x : [];
  const last = [R[30]].concat(xs).filter(Boolean).sort().pop();
  if (last) { const due = sunShift(addDays(last, 21)); if (due <= D && due < fw) return {stage: 'x', due, cover: ['x']}; }
  return null;
}
// point de départ : l'état le plus récent entre celui des cours (construction) et celui reçu de Sentinelles
function base() {
  const a = S.idx, s = S.st.snap, ta = Date.parse(a.state_ts) || 0, ts = s ? (Date.parse(s.ts) || 0) : -1;
  if (s && ts > ta) return {state: s, ts, deadlines: s.deadlines || a.deadlines, restSunday: s.restSunday != null ? s.restSunday : a.restSunday, ids: new Set(s.ids || [])};
  return {state: a.state, ts: ta, deadlines: a.deadlines, restSunday: a.restSunday, ids: new Set()};
}
function capFor(D, allRead) {
  const wd = parseD(D).getDay();
  if (wd === 0 && base().restSunday) return 0;
  return allRead ? (wd === 6 ? CAPS.sat2 : CAPS.wk2) : (wd === 6 ? CAPS.sat : CAPS.wk);
}
function deadlineFor(m, D) {
  let best = null;
  for (const d of base().deadlines || []) {
    if (!d.date || (d.end || d.date) < D) continue;
    if (d.matiere && d.matiere !== m) continue;
    if (!best || d.date < best.date) best = d;
  }
  return best;
}
// état = point de départ + actions faites ici (sauf celles que Sentinelles a déjà reçues)
function effective() {
  const B = base(), b = B.state || {}, st = {read: {...(b.read || {})}, rem: JSON.parse(JSON.stringify(b.rem || {})), fiche: JSON.parse(JSON.stringify(b.fiche || {}))};
  S.idx.courses.forEach((c, i) => { c.i = i; });
  for (const a of S.st.log.slice().sort((x, y) => x.ts - y.ts)) {
    if (B.ids.has(a.id) || (a.sent && a.sent <= B.ts)) continue;
    const c = byKey(a.k); if (!c) continue;
    if (a.t === 'cc') { if (!st.read[a.k]) st.read[a.k] = a.d; continue; }
    const f = st.fiche[a.k];
    st.fiche[a.k] = f ? {d: f.d, last: a.d > f.last ? a.d : f.last, n: (f.n || 1) + 1} : {d: a.d, last: a.d, n: 1};
    const r = st.read[a.k];
    if (r && r < a.d) {
      const n = nextRev(r, st.rem[a.k] || {}, a.d, c.i);
      if (n) { const R = st.rem[a.k] || (st.rem[a.k] = {}); for (const s of n.cover) { if (s === 'x') R.x = (R.x || []).concat([a.d]); else if (!R[s]) R[s] = a.d; } }
    }
  }
  return st;
}
function buildPlan(days, st, from) {
  const cs = S.idx.courses, t0 = from || today();
  const read = {...st.read}, rem = {};
  for (const c of cs) rem[c.key] = JSON.parse(JSON.stringify(st.rem[c.key] || {}));
  const order = c => c.t || '';
  const out = [];
  for (let i = 0; i < days; i++) {
    const D = addDays(t0, i);
    const unread = cs.filter(c => !read[c.key]), cap = capFor(D, !unread.length);
    if (!cap) { out.push({date: D, rest: true, items: [], min: 0}); continue; }
    const near = c => { const d = deadlineFor(c.mat, D); return d ? diffDays(D, d.date) : 999; };
    const items = []; let min = 0;
    if (unread.length && cap >= MIN_READ) {
      const c = unread.slice().sort((a, b) => near(a) - near(b) || order(a).localeCompare(order(b)) || a.key.localeCompare(b.key, 'fr'))[0];
      items.push({type: 'read', key: c.key, min: MIN_READ}); min += MIN_READ; read[c.key] = D;
    }
    const dues = [];
    cs.forEach((c, idx) => { const r = read[c.key]; if (!r || r >= D) return; const n = nextRev(r, rem[c.key], D, idx); if (n) dues.push({c, ...n}); });
    const rank = s => s === 'F' ? 40 : s === 'x' ? 50 : s;
    dues.sort((a, b) => near(a.c) - near(b.c) || rank(a.stage) - rank(b.stage) || a.due.localeCompare(b.due));
    for (const d of dues) {
      if (min + MIN_REV > cap) break;
      items.push({type: 'rev', key: d.c.key, stage: d.stage, min: MIN_REV, late: d.due < D});
      min += MIN_REV;
      const R = rem[d.c.key]; for (const s of d.cover) { if (s === 'x') (R.x = R.x || []).push(D); else R[s] = D; }
    }
    out.push({date: D, items, min, cap});
  }
  return out;
}
const actOn = (t, k, d) => S.st.log.find(a => a.t === t && a.k === k && a.d === d);
// état au matin du jour D : la mission du jour ne bouge pas quand on la remplit
function strip(st, D) {
  const o = {read: {}, rem: {}, fiche: st.fiche};
  for (const k in st.read) if (st.read[k] < D) o.read[k] = st.read[k];
  for (const k in st.rem) {
    const R = st.rem[k], r = {};
    for (const s in R) { if (s === 'x') { const xs = (R.x || []).filter(x => x < D); if (xs.length) r.x = xs; } else if (R[s] && R[s] < D) r[s] = R[s]; }
    o.rem[k] = r;
  }
  return o;
}
const doneOn = (R, D) => Object.keys(R || {}).some(s => s === 'x' ? (R.x || []).includes(D) : R[s] === D);
// mission du jour : celle de Sentinelles si son état est d'aujourd'hui, sinon le même calcul fait ici
function mission() {
  const t = today(), full = effective(), sm = base().state.mission, fromS = !!(sm && sm.date === t && Array.isArray(sm.items));
  let m;
  if (fromS) {
    const items = sm.items.filter(it => it.type === 'rituel' || byKey(it.key)).map(it => ({...it}));
    m = {date: t, rest: !!sm.rest, items, min: items.reduce((a, it) => a + (+it.min || 0), 0)};
  } else m = buildPlan(1, strip(full, t), t)[0];
  for (const it of m.items) it.done = !!(fromS && sm.done && sm.done[it.id]) || (it.type === 'read' ? !!full.read[it.key] : it.type === 'rev' ? (doneOn(full.rem[it.key], t) || !!actOn('rev', it.key, t)) : false);
  return m;
}

/* ---------- actions ---------- */
function act(t, k) {
  const d = today();
  if (actOn(t, k, d)) return;
  S.st.log.push({id: rid(), t, k, d, ts: Date.now()});
  save();
  toast(t === 'cc' ? 'Cours complet lu : c’est noté. Tu le reporteras dans Sentinelles.' : 'Fiche lue : c’est noté.');
  render();
}
function undo(t, k) {
  const d = today(), i = S.st.log.findIndex(a => a.t === t && a.k === k && a.d === d && !a.sent);
  if (i >= 0) { S.st.log.splice(i, 1); save(); toast('Annulé.'); render(); }
}
const pending = () => S.st.log.filter(a => !a.sent);
function b64urlDec(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return new TextDecoder().decode(unb64(s)); }
function importSnap(code) {
  const m = String(code || '').match(/SS1\.([A-Za-z0-9_-]+)/); if (!m) return 'bad';
  let o; try { o = JSON.parse(b64urlDec(m[1])); } catch (e) { return 'bad'; }
  if (!o || o.v !== 1 || typeof o.read !== 'object' || typeof o.rem !== 'object') return 'bad';
  const ts = Date.parse(o.ts) || 0, cur = S.st.snap ? (Date.parse(S.st.snap.ts) || 0) : 0;
  if (!ts) return 'bad';
  if (cur && ts <= cur) return 'old';
  S.st.snap = {ts: o.ts, read: o.read, rem: o.rem, fiche: o.fiche || {}, deadlines: o.deadlines, restSunday: o.restSunday, ids: o.ids || [], mission: o.mission && typeof o.mission === 'object' ? o.mission : null};
  const ids = new Set(o.ids || []);
  for (const a of S.st.log) if (!a.sent && ids.has(a.id)) a.sent = ts;
  save(); return 'ok';
}
const SNAP_MSG = {ok: 'Planning mis à jour depuis Sentinelles.', old: 'Ta poche avait déjà ce planning, ou un plus récent.', bad: 'Ce code de Sentinelles est illisible : recopie-le en entier.'};
function readHash() {
  const h = location.hash; if (!/^#s=/.test(h)) return;
  const r = importSnap(decodeURIComponent(h.slice(3)));
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  S.hashMsg = SNAP_MSG[r];
}
function prune() {
  const lim = Date.now() - 120 * 864e5, n = S.st.log.length;
  S.st.log = S.st.log.filter(a => !a.sent || a.ts > lim);
  if (S.st.log.length !== n) save();
}
function syncCode() {
  const a = pending().map(x => [x.t === 'cc' ? 'c' : 'f', x.k, x.d, x.id]);
  return a.length ? 'SP1.' + b64url(JSON.stringify({v: 1, a})) : '';
}

/* ---------- données : déverrouillage, mises à jour, téléchargement ---------- */
async function unlock(pass) {
  S.busy = true; S.lockErr = ''; render();
  try {
    const meta = await getJSON('data/meta.json');
    const key = await deriveKey(pass.trim(), meta);
    let idx;
    try { idx = await getEnc('data/index.enc', key); } catch (e) { if (e.name === 'OperationError') throw new Error('pass'); throw e; }
    S.key = key; S.idx = idx;
    S.st.k = b64(new Uint8Array(await crypto.subtle.exportKey('raw', key))); S.st.built = meta.built; save();
    S.busy = false; S.view = 'home'; render(); fetchAll();
  } catch (e) {
    S.busy = false;
    S.lockErr = e.message === 'pass' ? 'Ce n’est pas le bon mot de passe.' : navigator.onLine ? 'Impossible d’ouvrir les cours pour le moment. Réessaie.' : 'Il faut du réseau pour la toute première ouverture.';
    render();
  }
}
async function openIndex() {
  try {
    S.key = await crypto.subtle.importKey('raw', unb64(S.st.k), 'AES-GCM', true, ['decrypt']);
    S.idx = await getEnc('data/index.enc');
  } catch (e) {
    if (e.name === 'OperationError') { S.st.k = ''; save(); S.key = null; S.lockErr = 'Les cours ont été protégés par un nouveau mot de passe : saisis-le.'; }
    else S.err = 'Les cours ne sont pas encore dans ce téléphone : ouvre l’appli une fois avec du réseau.';
  }
  render();
  if (S.idx) { checkUpdate(); fetchAll(); }
}
async function checkUpdate(manual) {
  if (!navigator.onLine || !S.key) { if (manual) toast('Pas de réseau : réessaie plus tard.'); return; }
  try {
    const meta = await getJSON('data/meta.json');
    if (meta.built !== S.st.built || manual) {
      const idx = await getEnc('data/index.enc');
      const changed = meta.built !== S.st.built;
      S.idx = idx; S.st.built = meta.built; save(); S.texts = {}; S.plain = {};
      render(); await fetchAll();
      if (manual) toast(changed ? 'Cours mis à jour.' : 'Tes cours sont déjà à jour.');
    }
  } catch (e) { if (manual) toast('La mise à jour n’a pas abouti.'); }
}
async function fetchAll() {
  if (!S.idx || S.dl) return;
  const todo = S.idx.courses.filter(c => S.st.have[c.id] !== c.v);
  if (!todo.length) return;
  if (!navigator.onLine) { render(); return; }
  S.dl = {n: 0, of: todo.length}; render();
  for (const c of todo) {
    try { const r = await fetch(courseUrl(c)); if (r.ok) { await r.arrayBuffer(); S.st.have[c.id] = c.v; save(); } } catch (e) {}
    S.dl.n++; const el = $('#dl'); if (el) el.textContent = `${S.dl.n} / ${S.dl.of}`;
  }
  S.dl = null;
  try {
    const cache = await caches.open('sp-data'), keep = new Set(S.idx.courses.map(c => new URL(courseUrl(c), location.href).pathname + '?v=' + c.v));
    for (const req of await cache.keys()) { const u = new URL(req.url); if (u.pathname.includes('/data/c/') && !keep.has(u.pathname + u.search)) await cache.delete(req); }
  } catch (e) {}
  render();
}
const allHere = () => S.idx && S.idx.courses.every(c => S.st.have[c.id] === c.v);
async function text(c) { return S.texts[c.id] || (S.texts[c.id] = await getEnc(courseUrl(c))); }

/* ---------- lecteur ---------- */
async function openDoc(id, kind, hl) {
  const c = course(id); if (!c) return;
  if (S.view !== 'read') { S.prev = S.view; history.pushState({r: 1}, ''); }
  S.view = 'read'; S.reader = {id, kind, hl: hl || '', busy: true}; render(); window.scrollTo(0, 0);
  try { const d = await text(c); S.reader.html = kind === 'cc' ? d.cc : d.rev; }
  catch (e) { S.reader.err = navigator.onLine ? 'Ce document n’a pas pu être ouvert.' : 'Ce cours n’est pas encore dans ton téléphone : ouvre l’appli une fois avec du réseau.'; }
  S.reader.busy = false; render();
  const art = $('article');
  if (art) {
    art.querySelectorAll('table').forEach(t => { const w = document.createElement('div'); w.className = 'tw'; t.parentNode.insertBefore(w, t); w.appendChild(t); });
    art.querySelectorAll('a[href^="http"]').forEach(a => { a.target = '_blank'; a.rel = 'noopener'; });
    if (S.reader.hl) { const first = highlight(art, S.reader.hl); if (first) { first.scrollIntoView({block: 'center'}); return; } }
  }
  const pos = S.st.pos[id + ':' + kind]; if (pos) window.scrollTo(0, pos);
}
function closeDoc() { S.view = S.prev || 'home'; S.reader = null; render(); window.scrollTo(0, 0); }
const ACC = {a: '[aàâä]', e: '[eéèêë]', i: '[iîï]', o: '[oôö]', u: '[uùûü]', c: '[cç]'};
function highlight(root, q) {
  const pat = norm(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[aeiouc]/g, ch => ACC[ch]);
  if (!pat.trim()) return null;
  const re = new RegExp(pat, 'gi'), nodes = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) nodes.push(w.currentNode);
  let first = null;
  for (const n of nodes) {
    const s = n.nodeValue; re.lastIndex = 0; if (!re.test(s)) continue; re.lastIndex = 0;
    const frag = document.createDocumentFragment(); let last = 0, m;
    while ((m = re.exec(s))) { frag.appendChild(document.createTextNode(s.slice(last, m.index))); const mk = document.createElement('mark'); mk.textContent = m[0]; frag.appendChild(mk); if (!first) first = mk; last = m.index + m[0].length; if (!m[0].length) break; }
    frag.appendChild(document.createTextNode(s.slice(last))); n.parentNode.replaceChild(frag, n);
  }
  return first;
}

/* ---------- recherche ---------- */
async function search(q) {
  S.q = q; const nq = norm(q.trim());
  if (nq.length < 3) { S.res = null; return render(); }
  S.res = {busy: true, list: []}; render();
  const list = [];
  for (const c of S.idx.courses) {
    let d; try { d = await text(c); } catch (e) { continue; }
    for (const kind of ['cc', 'rev']) {
      const k = c.id + ':' + kind;
      if (!S.plain[k]) { const div = document.createElement('div'); div.innerHTML = kind === 'cc' ? d.cc : d.rev; S.plain[k] = div.textContent.replace(/\s+/g, ' '); }
      const raw = S.plain[k], hay = norm(raw); let i = hay.indexOf(nq), n = 0, first = i;
      while (i >= 0) { n++; i = hay.indexOf(nq, i + nq.length); }
      if (n) { const a = Math.max(0, first - 60), snip = (a ? '…' : '') + raw.slice(a, first + nq.length + 90) + '…'; list.push({c, kind, n, snip, at: first - a + (a ? 1 : 0)}); }
    }
  }
  if (norm(S.q.trim()) !== nq) return;
  list.sort((x, y) => y.n - x.n);
  S.res = {list}; render();
}

/* ---------- affichage ---------- */
function applyPrefs() {
  const p = S.st.prefs, dark = p.theme === 'dark' || (p.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.style.setProperty('--fs', p.fs + 'px');
  const m = $('meta[name=theme-color]'); if (m) m.content = dark ? '#0f0c26' : '#1b1446';
}
let toastT = 0;
function toast(msg) {
  let el = $('.toast'); if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg; clearTimeout(toastT); toastT = setTimeout(() => el.remove(), 3200);
}
function hdr(sub) {
  const on = navigator.onLine, j = S.idx ? diffDays(today(), S.idx.conj) : 0;
  return `<header class="top"><div class="row"><h1><img src="icons/icon-192.png" alt="">Sentinelles</h1><span class="chip ${on ? '' : 'off'}">${on ? 'En ligne' : 'Hors ligne'}</span></div>
    ${sub || (j > 0 ? `<p class="sub"><span class="big">J-${j}</span> avant la Conjonction : partiels du 22 au 26 février</p>` : '')}</header>`;
}
function statusLine(c, st) {
  const r = st.read[c.key], f = st.fiche[c.key];
  return (r ? 'Cours lu le ' + fmtD(r) : 'Cours pas encore lu') + (f ? ' · fiche lue le ' + fmtD(f.last) : '');
}
function homeView() {
  const m = mission(), done = m.items.filter(i => i.done).length, pend = pending().length, st = effective();
  const next = buildPlan(7, st, addDays(today(), 1));
  const items = m.rest ? '<p class="muted">Dimanche : repos. Ta mission reprend demain.</p>' : m.items.length ? m.items.map(it => {
    if (it.type === 'rituel') return `<div class="item ${it.done ? 'done' : ''}"><div class="ico">✦</div><div class="t"><b>Rituel de questions</b><span>À faire dans Sentinelles, avec du réseau · ${it.min} min</span></div>${it.done ? '<span class="okmark" aria-label="fait">✓</span>' : ''}</div>`;
    const c = byKey(it.key); if (!c) return '';
    const doc = it.type === 'read' ? c.key + '-CC' : c.key + '-Rev', what = it.type === 'read' ? 'Première lecture du cours complet' : capF(stageTxt(it.stage));
    return `<div class="item ${it.done ? 'done' : ''}"><div class="ico">${it.type === 'read' ? '📖' : '🔁'}</div><div class="t"><b>${esc(doc)}</b><span>${esc(what)} · ${it.min} min${it.late ? '<span class="tag">en retard</span>' : ''}</span></div>
      ${it.done ? '<span class="okmark" aria-label="fait">✓</span>' : `<button class="btn small primary" data-act="open" data-id="${c.id}" data-k="${it.type === 'read' ? 'cc' : 'rev'}">Lire</button>`}</div>`;
  }).join('') : '<p class="muted">Rien de prévu aujourd’hui : relis la fiche de ton choix.</p>';
  const days = next.map(d => `<li><b>${esc(dayShort(d.date))}</b><span>${d.rest ? 'repos' : d.items.length ? d.items.map(it => esc(it.type === 'read' ? it.key + '-CC' : it.key + '-Rev')).join(', ') : 'rien de prévu'}</span></li>`).join('');
  const inst = S.inst && !matchMedia('(display-mode: standalone)').matches ? `<div class="banner"><b>Installe l’appli sur ton écran d’accueil pour l’ouvrir sans réseau.</b><button class="btn small primary" data-act="install">Installer</button></div>` : '';
  const dl = S.dl ? `<div class="banner"><b>Téléchargement des cours pour le hors-ligne : <span id="dl">${S.dl.n} / ${S.dl.of}</span></b></div>`
    : !allHere() ? `<div class="banner"><b>${navigator.onLine ? 'Certains cours ne sont pas encore dans ton téléphone.' : 'Certains cours ne sont pas encore dans ton téléphone : ouvre l’appli avec du réseau.'}</b>${navigator.onLine ? '<button class="btn small" data-act="fetch">Télécharger</button>' : ''}</div>` : '';
  const sync = pend ? `<div class="banner"><b>${pend} lecture${pend > 1 ? 's' : ''} à reporter dans Sentinelles.</b><button class="btn small" data-act="nav" data-v="sync">Reporter</button></div>` : '';
  return hdr() + `<main>${inst}${dl}${sync}
    <section class="card"><h2>Mission du jour</h2><p class="muted small">${esc(dayLong(today()))}${m.items.length ? ` · ${done} / ${m.items.length} · ${m.min} min` : ''}</p>
      ${m.items.length ? `<div class="prog"><i style="width:${m.items.length ? Math.round(100 * done / m.items.length) : 0}%"></i></div>` : ''}${items}
      ${m.items.length && done === m.items.length ? '<p class="small" style="margin:10px 0 0"><b>Mission accomplie.</b> Pense à la reporter dans Sentinelles pour décoder ton fragment du Signal.</p>' : ''}</section>
    <section class="card"><h2>Les prochains jours</h2><ul class="days">${days}</ul></section>
    <p class="muted small" style="text-align:center">Cours du ${esc(fmtD(S.idx.built.slice(0, 10)))} · ${allHere() ? 'tout est disponible hors ligne' : 'téléchargement incomplet'}</p></main>`;
}
function coursesView() {
  const st = effective();
  let body;
  if (S.res) {
    body = S.res.busy ? '<p class="muted">Recherche dans tes cours…</p>' : S.res.list.length ? S.res.list.slice(0, 40).map(r => {
      const pre = r.snip.slice(0, r.at), hit = r.snip.slice(r.at, r.at + S.q.trim().length), post = r.snip.slice(r.at + S.q.trim().length);
      return `<button class="res" data-act="open" data-id="${r.c.id}" data-k="${r.kind}" data-hl="1"><b>${esc(r.c.key)} · ${r.kind === 'cc' ? 'cours' : 'fiche'} <span class="muted small">(${r.n})</span></b><span>${esc(pre)}<mark>${esc(hit)}</mark>${esc(post)}</span></button>`;
    }).join('') : '<p class="muted">Aucun résultat.</p>';
  } else {
    body = S.idx.mats.map(mt => {
      const cs = S.idx.courses.filter(c => c.mat === mt); if (!cs.length) return '';
      return `<div class="mat"><i style="background:${cs[0].color}"></i>${esc(mt)}</div>` + cs.map(c => `<div class="card crs"><div class="t"><b>${esc(c.key)}</b><span>${esc(c.title)}</span><span>${esc(statusLine(c, st))}</span></div>
        <div class="acts"><button class="btn small" data-act="open" data-id="${c.id}" data-k="cc">Cours</button><button class="btn small" data-act="open" data-id="${c.id}" data-k="rev">Fiche</button></div></div>`).join('');
    }).join('');
  }
  return hdr('<p class="sub">Tes cours et leurs fiches, lisibles sans réseau.</p>') + `<main><input class="search" type="search" placeholder="Chercher dans tous les cours" value="${esc(S.q)}" data-in="search" autocomplete="off">${body}</main>`;
}
function readerView() {
  const R = S.reader, c = course(R.id), st = effective(), t = today();
  let foot = '';
  if (!R.busy && !R.err) {
    if (R.kind === 'cc') {
      const r = st.read[c.key], mine = actOn('cc', c.key, t);
      foot = r ? `<p class="done">✓ Cours complet lu le ${esc(fmtD(r))}</p>${mine && !mine.sent ? `<p style="text-align:center"><button class="link" data-act="undo" data-t="cc" data-key="${esc(c.key)}">Annuler</button></p>` : ''}`
        : `<button class="btn primary wide" data-act="done" data-t="cc" data-key="${esc(c.key)}">J’ai lu le cours complet</button>`;
      foot += `<p style="text-align:center"><button class="btn" data-act="open" data-id="${c.id}" data-k="rev">La fiche de ce cours →</button></p>`;
    } else {
      const mine = actOn('rev', c.key, t), r = st.read[c.key];
      const due = r && r < t && nextRev(r, st.rem[c.key] || {}, t, c.i || 0);
      foot = mine ? `<p class="done">✓ Fiche lue aujourd’hui</p>${!mine.sent ? `<p style="text-align:center"><button class="link" data-act="undo" data-t="rev" data-key="${esc(c.key)}">Annuler</button></p>` : ''}`
        : `<button class="btn primary wide" data-act="done" data-t="rev" data-key="${esc(c.key)}">${due ? `J’ai lu la fiche : valider le ${esc(stageTxt(due.stage))}` : 'J’ai lu la fiche'}</button>${r ? '' : '<p class="muted small" style="text-align:center">Lire la fiche ne remplace pas la première lecture du cours complet.</p>'}`;
      foot += `<p style="text-align:center"><button class="btn" data-act="open" data-id="${c.id}" data-k="cc">← Le cours complet</button></p>`;
    }
  }
  return `<div class="rbar"><button data-act="back" aria-label="Retour">←</button><div class="ttl">${esc(c.key)} · ${R.kind === 'cc' ? 'cours complet' : 'fiche'}</div>
    <button data-act="fs" data-d="-1" aria-label="Texte plus petit">A−</button><button data-act="fs" data-d="1" aria-label="Texte plus grand">A+</button><button data-act="theme" aria-label="Clair ou sombre"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/></svg></button><i class="pbar"></i></div>
    <div class="rhead"><div class="k" style="color:${c.color}">${esc(c.mat)} · ${R.kind === 'cc' ? 'cours complet' : 'fiche de révision'}</div><h2>${esc(R.kind === 'cc' ? c.title : c.key + '-Rev')}</h2></div>
    <article>${R.busy ? '<p class="muted">Ouverture…</p>' : R.err ? `<p>${esc(R.err)}</p>` : R.html}</article><div class="rfoot">${foot}</div>`;
}
function syncView() {
  const p = pending(), code = syncCode(), sent = S.st.log.filter(a => a.sent).slice(-15).reverse();
  const li = a => `<li>${esc(fmtD(a.d))} · ${a.t === 'cc' ? 'cours complet lu' : 'fiche lue'} · <b>${esc(a.k)}</b></li>`;
  const fs = S.st.prefs.fs, th = S.st.prefs.theme;
  return hdr('<p class="sub">Reporter tes lectures dans Sentinelles, et régler l’appli.</p>') + `<main>
    <section class="card"><h2>Reporter dans Sentinelles</h2>
      ${p.length ? `<p class="small">Quand tu as du réseau : copie le code, ouvre Sentinelles, colle-le dans l’onglet Planning, carte « Appli de poche », puis touche « Revenir à ma poche ».</p><ul class="log">${p.map(li).join('')}</ul>
        <textarea class="code" readonly data-in="code">${esc(code)}</textarea>
        <div class="row2"><button class="btn primary" data-act="copy">Copier le code</button><a class="btn" href="${esc(S.idx.sentinelles)}" target="_blank" rel="noopener">Ouvrir Sentinelles</a></div>
        <p style="margin:12px 0 0"><button class="link" data-act="sent">${S.conf === 'sent' ? 'Touche encore pour confirmer' : 'C’est fait : j’ai collé le code dans Sentinelles'}</button></p>`
        : '<p class="muted">Rien à reporter : tout est à jour.</p>'}
    </section>
    <section class="card"><h2>Recevoir le planning de Sentinelles</h2>
      <p class="small">Dans Sentinelles, onglet Planning, touche « Ouvrir ma poche » : ta poche se met à jour toute seule. Si le lien s’ouvre ailleurs, copie le code de Sentinelles et colle-le ici.</p>
      <textarea class="code" data-in="snap" placeholder="Code SS1…" aria-label="Code de Sentinelles"></textarea>
      <div class="row2"><button class="btn" data-act="snap">Mettre à jour mon planning</button></div>
      <p class="small muted" style="margin:10px 0 0">Planning de Sentinelles du ${esc(fmtD((S.st.snap && Date.parse(S.st.snap.ts) > Date.parse(S.idx.state_ts) ? S.st.snap.ts : S.idx.state_ts).slice(0, 10)))}.</p>
    </section>
    <section class="card"><h2>Lecture</h2>
      <p class="small">Taille du texte : ${fs} px</p><div class="seg"><button class="btn small" data-act="fs" data-d="-1">A−</button><button class="btn small" data-act="fs" data-d="1">A+</button></div>
      <p class="small" style="margin-top:14px">Thème</p><div class="seg">${[['auto', 'Auto'], ['light', 'Clair'], ['dark', 'Sombre']].map(([v, l]) => `<button class="btn small ${th === v ? 'primary' : ''}" data-act="settheme" data-v="${v}">${l}</button>`).join('')}</div>
    </section>
    <section class="card"><h2>Mes cours</h2><p class="small muted">Version du ${esc(fmtD(S.idx.built.slice(0, 10)))} · ${S.idx.courses.length} cours · ${allHere() ? 'tout est dans le téléphone' : 'téléchargement incomplet'}.</p>
      <div class="row2"><button class="btn" data-act="update">Chercher une mise à jour</button></div></section>
    ${sent.length ? `<section class="card"><h2>Déjà reporté</h2><ul class="log">${sent.map(li).join('')}</ul></section>` : ''}
    <section class="card"><h2>Sécurité</h2><p class="small muted">Tes cours sont chiffrés ; seul ce téléphone garde la clé. Verrouiller efface la clé : il faudra ressaisir le mot de passe, avec du réseau.</p>
      <button class="btn" data-act="lock">${S.conf === 'lock' ? 'Touche encore pour verrouiller' : 'Verrouiller l’appli'}</button></section>
    <p class="muted small" style="text-align:center">Sentinelles · poche ${APP_V}</p></main>`;
}
function lockView() {
  return `<div class="lock"><img src="icons/icon-192.png" alt=""><h1>Sentinelles de poche</h1>
    <p>Tes cours du Master, lisibles même sans réseau. Saisis le mot de passe que Claude t’a donné : tu ne le saisiras qu’une fois sur ce téléphone.</p>
    <form data-form="unlock"><input name="pass" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Mot de passe" aria-label="Mot de passe" ${S.busy ? 'disabled' : ''}>
    ${S.lockErr ? `<p class="err">${esc(S.lockErr)}</p>` : ''}<button class="btn primary wide" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Ouverture des cours…' : 'Ouvrir mes cours'}</button></form></div>`;
}
function render() {
  applyPrefs();
  const app = $('#app');
  if (!S.key || !S.idx) {
    if (!S.key || S.lockErr) { app.innerHTML = lockView(); $('nav.tabs') && $('nav.tabs').remove(); return; }
    app.innerHTML = hdr() + `<main><section class="card"><p>${esc(S.err || 'Ouverture…')}</p></section></main>`; return;
  }
  const v = S.view;
  app.innerHTML = v === 'read' ? readerView() : v === 'courses' ? coursesView() : v === 'sync' ? syncView() : homeView();
  let nav = $('nav.tabs'); if (!nav) { nav = document.createElement('nav'); nav.className = 'tabs'; document.body.appendChild(nav); }
  const pend = pending().length;
  nav.innerHTML = [['home', '☀', 'Aujourd’hui'], ['courses', '📚', 'Cours'], ['sync', '⇄', 'Synchro']].map(([k, ic, l]) => `<button class="${(v === k || (v === 'read' && S.prev === k)) ? 'on' : ''}" data-act="nav" data-v="${k}"><span class="${k === 'sync' && pend ? 'dot' : ''}">${ic}</span>${l}</button>`).join('');
  nav.style.display = v === 'read' ? 'none' : '';
  if (v === 'courses' && S.focusSearch) { const i = $('.search'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } S.focusSearch = false; }
}

/* ---------- événements ---------- */
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act;
  if (a !== 'sent' && a !== 'lock') S.conf = '';
  if (a === 'nav') { S.view = el.dataset.v; S.reader = null; render(); window.scrollTo(0, 0); }
  else if (a === 'open') openDoc(el.dataset.id, el.dataset.k, el.dataset.hl ? S.q.trim() : '');
  else if (a === 'back') history.back();
  else if (a === 'done') act(el.dataset.t, el.dataset.key);
  else if (a === 'undo') undo(el.dataset.t, el.dataset.key);
  else if (a === 'fs') { S.st.prefs.fs = Math.max(14, Math.min(24, S.st.prefs.fs + Number(el.dataset.d))); save(); applyPrefs(); if (S.view === 'sync') render(); }
  else if (a === 'theme') { const dark = document.documentElement.dataset.theme === 'dark'; S.st.prefs.theme = dark ? 'light' : 'dark'; save(); applyPrefs(); }
  else if (a === 'settheme') { S.st.prefs.theme = el.dataset.v; save(); render(); }
  else if (a === 'copy') {
    const code = syncCode();
    try { await navigator.clipboard.writeText(code); toast('Code copié. Colle-le dans Sentinelles, onglet Planning.'); }
    catch (err) { const t = $('textarea.code'); if (t) { t.focus(); t.select(); } toast('Sélectionne le code et copie-le.'); }
  }
  else if (a === 'sent') {
    if (S.conf !== 'sent') { S.conf = 'sent'; return render(); }
    S.conf = ''; const now = Date.now(); for (const x of S.st.log) if (!x.sent) x.sent = now; save(); toast('Lectures marquées comme reportées.'); render();
  }
  else if (a === 'update') checkUpdate(true);
  else if (a === 'snap') { const t = $('[data-in=snap]'), r = importSnap(t && t.value); toast(SNAP_MSG[r]); if (r === 'ok') render(); }
  else if (a === 'fetch') fetchAll();
  else if (a === 'install' && S.inst) { S.inst.prompt(); try { await S.inst.userChoice; } catch (err) {} S.inst = null; render(); }
  else if (a === 'lock') {
    if (S.conf !== 'lock') { S.conf = 'lock'; return render(); }
    S.conf = ''; S.st.k = ''; save(); S.key = null; S.idx = null; S.lockErr = ''; render();
  }
});
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-form="unlock"]'); if (!f) return;
  e.preventDefault(); const p = f.pass.value; if (p.trim()) unlock(p);
});
let searchT = 0;
document.addEventListener('input', e => {
  if (e.target.dataset.in !== 'search') return;
  const q = e.target.value; S.q = q; clearTimeout(searchT);
  searchT = setTimeout(() => { S.focusSearch = true; search(q); }, 280);
});
let scrollT = 0;
window.addEventListener('scroll', () => {
  if (S.view !== 'read' || !S.reader) return;
  const h = document.documentElement, pb = $('.pbar');
  if (pb) pb.style.width = Math.min(100, Math.round(100 * h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight))) + '%';
  clearTimeout(scrollT); scrollT = setTimeout(() => { if (S.reader) { S.st.pos[S.reader.id + ':' + S.reader.kind] = Math.round(window.scrollY); save(); } }, 400);
}, {passive: true});
window.addEventListener('popstate', () => { if (S.view === 'read') closeDoc(); });
window.addEventListener('hashchange', () => { if (/^#s=/.test(location.hash)) { readHash(); if (S.hashMsg) { toast(S.hashMsg); S.hashMsg = ''; } if (S.idx) { S.view = 'home'; render(); } } });
window.addEventListener('online', () => { render(); if (S.idx) { checkUpdate(); fetchAll(); } });
window.addEventListener('offline', () => render());
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.inst = e; if (S.idx && S.view === 'home') render(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyPrefs());

/* ---------- démarrage ---------- */
(async function boot() {
  applyPrefs(); readHash(); prune();
  if ('serviceWorker' in navigator) {
    const hadCtl = !!navigator.serviceWorker.controller;
    try { await navigator.serviceWorker.register('sw.js'); } catch (e) {}
    let reloaded = false;
    // nouvelle version de l'appli : rechargement, sauf pendant une lecture ou à la toute première installation
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloaded || !hadCtl) return; reloaded = true; if (S.view !== 'read') location.reload(); });
  }
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
  if (S.st.k) await openIndex(); else render();
  if (S.hashMsg) { toast(S.hashMsg); S.hashMsg = ''; }
})();
