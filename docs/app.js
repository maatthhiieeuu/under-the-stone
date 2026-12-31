'use strict';
/* Sous la pierre (Under the Stone) — l'appli de poche de Matt : ses cours du Master lisibles sans réseau,
   et la colonie de Camponotus cruentatus que ses révisions font vivre. Les cours sont chiffrés (AES-GCM) ;
   la clé reste dans le téléphone. Depuis la 2.2.7 (19/12/2026), Under the Stone est la seule appli : Sentinelles et l'univers d'Orsel sont supprimés. */
const APP_V = '3.5.0';

/* ---------- outils ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseD = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const today = () => ymd(new Date(typeof gNow === 'function' ? gNow() : Date.now()));
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return ymd(d); };
const diffDays = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
const fmtD = s => { s = String(s || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return ''; const [y, m, d] = s.split('-'); return d + '/' + m; };
const capF = s => s.charAt(0).toUpperCase() + s.slice(1);
const dayName = d => t('days')[parseD(d).getDay()];
const dateLong = s => { const d = parseD(s); return lang() === 'fr' ? `${dayName(s)} ${d.getDate()} ${t('months')[d.getMonth()]}` : `${dayName(s)} ${d.getDate()} ${t('months')[d.getMonth()]}`; };
const low1 = s => s.charAt(0).toLowerCase() + s.slice(1);
const dayShort = s => capF(dayName(s)).slice(0, 3) + ' ' + parseD(s).getDate();
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const stageTxt = s => s === 'x' ? t('review_x') : s === 'F' ? t('review_f') : t('review', s);
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- état local ---------- */
const LS = 'sp1';
function loadSt() {
  const d = {k: '', built: '', log: [], prefs: {fs: 17, theme: 'dark', lang: 'en', th2: 1, en2: 1}, pos: {}, have: {}};
  try {
    const o = JSON.parse(localStorage.getItem(LS) || '{}'), st = Object.assign(d, o, {prefs: Object.assign(d.prefs, o.prefs || {})});
    if (o.prefs && !o.prefs.th2) { st.prefs.theme = 'dark'; st.prefs.th2 = 1; }   // 16/12 : thème sombre par défaut, demande de Matt (réglable dans Plus)
    if (o.prefs && !o.prefs.en2) { st.prefs.lang = 'en'; st.prefs.en2 = 1; }       // 19/12 : jeu en anglais par défaut, le bouton FR traduit le texte touché
    return st;
  } catch (e) { return d; }
}
const S = {st: loadSt(), key: null, idx: null, view: 'colony', reader: null, prev: 'colony', q: '', texts: {}, plain: {}, dl: null, lockErr: '', busy: false, inst: null, conf: '', over: null, sheet: null, ctx: null};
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
/* les données vont aussi dans le cache hors ligne depuis la page, avec la même clé que le service worker :
   à la première visite, il ne contrôle pas encore la page et ne verrait pas passer ces fichiers */
async function keepOffline(url, r) {
  try {
    const u = new URL(url, location.href), fresh = /\/(meta\.json|index\.enc|index\.json)$/.test(u.pathname);
    await (await caches.open('sp-data')).put(fresh ? u.pathname : u.pathname + u.search, r);
    return true;
  } catch (e) { return false; }
}
async function getJSON(url) { const r = await fetch(url, {cache: 'no-store'}); if (!r.ok) throw new Error('HTTP ' + r.status); if (url.startsWith('data/')) await keepOffline(url, r.clone()); return r.json(); }
async function getEnc(url, key = S.key) { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); if (url.startsWith('data/')) await keepOffline(url, r.clone()); return openBuf(key, await r.arrayBuffer()); }
const allOffline = () => allHere() && !!(navigator.serviceWorker && navigator.serviceWorker.controller);
const courseUrl = c => c.drop ? `data/drop/${c.drop}.enc` : `data/c/${c.id}.enc?v=${c.v}`;
const course = id => S.idx.courses.find(c => c.id === id);
const byKey = k => S.idx.courses.find(c => c.key === k);

/* ---------- planning ---------- */
const REV_ST = [3, 7, 14, 30], CAPS = {wk: 45, sat: 90, wk2: 90, sat2: 120}, MIN_READ = 30, MIN_REV = 10;
/* ---------- leçons courtes (version 2.3, demande de Matt du 19/12 : « cours trop longs, temps affiché faux ») ----------
   Chaque cours complet est coupé en leçons d'environ 10 minutes à la construction (c.lw : mots par leçon, c.lt : titres).
   Le temps d'une leçon suit le rythme de lecture mesuré sur Matt : médiane des 12 dernières leçons, 150 mots par minute au départ.
   Une leçon rapporte 10 phéromones ; le cours compte comme lu quand toutes ses leçons le sont (rappels J+3, J+7… à partir de là). */
const MIN_LS = 10, PACE0 = 150, LS_P = 10, FQ_FROM = '2026-12-20';
const nLs = c => (c && c.lw && c.lw.length) || 1;
function pace() {
  const v = ((S.st && S.st.pace) || []).map(x => x[0] / Math.max(1, x[1] / 60)).filter(x => x >= 50 && x <= 600).sort((a, b) => a - b);
  return v.length >= 2 ? Math.round(v[Math.floor(v.length / 2)]) : PACE0;
}
const lsMin = (c, i) => c && c.lw && c.lw[i] != null ? Math.max(3, Math.min(40, Math.round(c.lw[i] / pace()))) : MIN_READ;
const crsMin = c => c && c.lw ? c.lw.reduce((n, _, i) => n + lsMin(c, i), 0) : MIN_READ;
const lsDoneOf = (st, k) => (st.ls && st.ls[k]) || {};
function nextLsIdx(c, done) { for (let i = 0; i < nLs(c); i++) if (!done[i]) return i; return -1; }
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
// point de départ : l'état des cours (construction ; dernier état de Sentinelles, appli supprimée le 19/12/2026) ou un ancien état reçu
function base() {
  const a = S.idx, s = S.st.snap, ta = Date.parse(a.state_ts) || 0, ts = s ? (Date.parse(s.ts) || 0) : -1;
  if (s && ts > ta) return {state: s, ts, deadlines: s.deadlines || a.deadlines, restSunday: s.restSunday != null ? s.restSunday : a.restSunday, ids: new Set(s.ids || [])};
  return {state: a.state, ts: ta, deadlines: a.deadlines, restSunday: a.restSunday, ids: new Set()};
}
/* ---------- calendrier de l'alternance (donné par Matt le 15/12/2026) ----------
   semaines ISO : cours, partiels (cours et examens), vacances ; toutes les autres sont en entreprise.
   Les nouvelles règles de charge valent à partir de V2_FROM ; avant, celles de Sentinelles (dimanche de repos),
   pour que les séries déjà acquises ne cassent pas. */
const CAL = {cours: ['2026-51', '2027-04', '2027-06', '2027-10', '2027-14', '2027-19', '2027-22'], partiels: ['2027-08', '2027-24'], vacances: ['2026-53']};
const FERIES = ['2026-12-25', '2026-12-26', '2027-01-01', '2027-03-26', '2027-03-29', '2027-05-01', '2027-05-06', '2027-05-08', '2027-05-17', '2027-07-14', '2027-08-15', '2027-11-01', '2027-11-11', '2027-12-25', '2027-12-26'];
const V2_FROM = '2026-12-16';
function isoWeek(D) {
  const d = parseD(D), wd = (d.getDay() + 6) % 7, th = new Date(d.getFullYear(), d.getMonth(), d.getDate() - wd + 3);
  const y = th.getFullYear(), j4 = new Date(y, 0, 4), mon1 = new Date(y, 0, 4 - (j4.getDay() + 6) % 7);
  return y + '-' + pad(Math.floor((th - mon1) / 6048e5) + 1);
}
function weekType(D) { const w = isoWeek(D); for (const k of ['partiels', 'cours', 'vacances']) if (CAL[k].includes(w)) return k; return 'entreprise'; }
function prePartiels(D) { for (let i = 1; i <= 3; i++) if (CAL.partiels.includes(isoWeek(addDays(D, 7 * i)))) return true; return false; }
// sunday | holiday (vacances, jour férié) | saturday | cours | partiels | entreprise
function dayKind(D) {
  const wd = parseD(D).getDay(), ty = weekType(D);
  if (wd === 0) return 'sunday';
  if (FERIES.includes(D) || ty === 'vacances') return 'holiday';
  return wd === 6 ? 'saturday' : ty;
}
const schoolDay = D => { const k = dayKind(D); return k === 'cours' || k === 'partiels'; };
// cours « de la veille » (demande de Matt du 16/12) : créé hier ou aujourd'hui par la tâche du matin (c.t = date de création)
/* cours de la veille : écrit le jour d'une séance ou le lendemain ; un cours d'avant, déposé pendant les vacances, attend son tour (3.4) */
const freshOn = (c, D) => { const d = ((c && c.t) || '').slice(0, 10); return !!d && D >= V2_FROM && d >= addDays(D, -1) && d <= D && (schoolDay(d) || schoolDay(addDays(d, -1))); };
// jour d'école qui suit un jour d'école : la soirée sert à lire le cours de la veille, pas de devoir
const veilleDay = D => D >= V2_FROM && schoolDay(D) && schoolDay(addDays(D, -1));
function capFor(D, allRead) {
  if (D < V2_FROM) {
    const wd = parseD(D).getDay();
    if (wd === 0 && base().restSunday) return 0;
    return allRead ? (wd === 6 ? CAPS.sat2 : CAPS.wk2) : (wd === 6 ? CAPS.sat : CAPS.wk);
  }
  const k = dayKind(D), pre = prePartiels(D);
  return k === 'sunday' ? 20 : k === 'holiday' ? 90 : k === 'saturday' ? (pre ? 120 : 90) : k === 'cours' ? (veilleDay(D) ? MIN_READ + MIN_REV : 30) : k === 'partiels' ? 45 : pre ? 60 : 45;
}
// premières lectures : pas le dimanche, ni les jours d'école ou de partiels
function readOK(D) { if (D < V2_FROM) return true; const k = dayKind(D); return k !== 'sunday' && k !== 'cours' && k !== 'partiels'; }

/* ---------- devoirs, projets et exercices ----------
   Le temps estimé d'un devoir daté est réparti en séances avant son échéance, en chargeant d'abord
   les vacances et jours fériés, puis les samedis, puis les soirs en entreprise ; jamais le dimanche, et les
   jours d'école seulement si l'échéance l'exige. Chaque jour garde au moins MIN_REV minutes de rappels. */
const HW_MIN = 15, HW_BASE = 15;
const hwList = () => ((S.idx && S.idx.hw) || []).concat((S.st && S.st.mine) || []).filter(h => h && h.id && h.title);
const hwById = id => hwList().find(h => h.id === id);
const hwDoneMin = (id, before) => S.st.log.filter(a => a.t === 'hw' && a.k === id && (!before || a.d < before)).reduce((n, a) => n + (+a.min || 0), 0);
const hwEnded = (id, before) => S.st.log.some(a => a.t === 'hwend' && a.k === id && (!before || a.d < before));
/* version 2.2.6 : les devoirs quittent la mission du jour pour des sessions de travail à la semaine, le jour que Matt choisit */
const WS_FROM = '2026-12-19';
const hwEst = h => Math.max(0, (+h.est || 0) + (((S.st && S.st.estx) || {})[h.id] || 0));
function hwWeight(D) { const k = dayKind(D); return k === 'sunday' || veilleDay(D) ? 0 : k === 'holiday' ? 3 : k === 'saturday' ? 2 : k === 'entreprise' ? 1 : 0.5; }
function hwFill(list, days, k) {
  const left = list.map(h => h.need), out = {};
  for (const D of days) {
    let a = Math.min(Math.max(0, capFor(D, false) - MIN_REV), Math.round(k * hwWeight(D) / 5) * 5);
    if (a < HW_MIN) continue;
    for (let i = 0; i < list.length && a >= 5; i++) {
      if (left[i] <= 0 || list[i].due <= D) continue;
      const m = Math.min(a, left[i]);
      (out[D] = out[D] || []).push({id: list[i].id, min: m}); left[i] -= m; a -= m;
    }
  }
  return {out, ok: left.every(x => x <= 0), short: left.reduce((n, x) => n + Math.max(0, x), 0)};
}
// au jour « from » : minutes de devoir à faire chaque jour, par devoir (la plus petite charge qui tient toutes les échéances)
function hwAlloc(from) {
  const list = hwList().filter(h => h.due && hwEst(h) > 0 && h.due > from && (!h.from || h.from <= from) && !hwEnded(h.id, from))
    .map(h => ({id: h.id, due: h.due, ord: +h.ord || 0, need: Math.max(0, hwEst(h) - hwDoneMin(h.id, from))})).filter(h => h.need > 0)
    .sort((a, b) => a.due.localeCompare(b.due) || a.ord - b.ord);
  if (!list.length) return {};
  const days = [], last = addDays(list[list.length - 1].due, -1);
  for (let D = from; D <= last; D = addDays(D, 1)) days.push(D);
  let best = hwFill(list, days, 600);
  if (!best.ok) return best.out;
  let lo = 0, hi = 600;
  for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2, r = hwFill(list, days, mid); if (r.ok) { hi = mid; best = r; } else lo = mid; }
  return best.out;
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
// état = point de départ + actions faites ici (sauf celles que l'ancien point de départ contient déjà)
function effective() {
  const B = base(), b = B.state || {}, st = {read: {...(b.read || {})}, rem: JSON.parse(JSON.stringify(b.rem || {})), fiche: JSON.parse(JSON.stringify(b.fiche || {})), ls: {}, viaLs: {}};
  S.idx.courses.forEach((c, i) => { c.i = i; });
  for (const a of S.st.log.slice().sort((x, y) => x.ts - y.ts)) {
    if (a.t !== 'cc' && a.t !== 'rev' && a.t !== 'ls') continue;
    if (B.ids.has(a.id) || (a.sent && a.sent <= B.ts)) continue;
    const c = byKey(a.k); if (!c) continue;
    if (a.t === 'ls') {
      const Ls = st.ls[a.k] || (st.ls[a.k] = {}); if (!Ls[a.n]) Ls[a.n] = a.d;
      if (!st.read[a.k] && Object.keys(Ls).length >= nLs(c)) { st.read[a.k] = Object.values(Ls).sort().pop(); st.viaLs[a.k] = 1; }
      continue;
    }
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
  const read = {...st.read}, rem = {}, lsd = {};
  for (const c of cs) rem[c.key] = JSON.parse(JSON.stringify(st.rem[c.key] || {}));
  for (const k in st.ls || {}) lsd[k] = {...st.ls[k]};
  const order = c => c.t || '';
  const out = [], alloc = t0 >= WS_FROM ? {} : hwAlloc(t0 < V2_FROM ? V2_FROM : t0);
  for (let i = 0; i < days; i++) {
    const D = addDays(t0, i);
    const unread = cs.filter(c => !read[c.key]);
    let cap = capFor(D, !unread.length);
    if (!cap) { out.push({date: D, rest: true, items: [], min: 0}); continue; }
    const near = c => { const d = deadlineFor(c.mat, D); return d ? diffDays(D, d.date) : 999; };
    // le cours de la veille passe avant tout ; un jour d'école, c'est la seule lecture possible
    const school = D >= V2_FROM && schoolDay(D), fresh = unread.filter(c => freshOn(c, D)).sort((a, b) => (a.t || '').localeCompare(b.t || ''));   // le plus ancien d'abord : il cesse d'être frais le premier
    if (school && fresh.length) cap = Math.max(cap, MIN_READ + MIN_REV);
    const items = []; let min = 0;
    for (const a of (D < WS_FROM ? (alloc[D] || []) : [])) { items.push({type: 'hw', key: a.id, min: a.min}); min += a.min; }
    /* dimanche (version 2.3) : questions éclair, 10 minutes le matin et 10 le soir, dès qu'un cours est lu */
    if (D >= FQ_FROM && dayKind(D) === 'sunday' && cs.some(c => read[c.key] && read[c.key] < D)) {
      items.push({type: 'flash', key: 'am', min: 10}, {type: 'flash', key: 'pm', min: 10});
      out.push({date: D, items, min: 20, cap}); continue;
    }
    if (D >= TR_FROM && cs.some(c => read[c.key] && read[c.key] < D || Object.keys(lsd[c.key] || {}).some(i => lsd[c.key][i] < D))) { items.push({type: 'flash', key: 'd', min: TR_MIN}); min += TR_MIN; }
    const started = unread.filter(c => Object.keys(lsd[c.key] || {}).length).sort((a, b) => order(a).localeCompare(order(b)) || a.key.localeCompare(b.key, 'fr'));
    if (cap - min >= MIN_LS + MIN_REV && (fresh.length && (school || readOK(D)) || unread.length && readOK(D))) {
      const budget = school ? cap - min - MIN_REV : Math.max(MIN_LS, Math.min(cap - min - MIN_REV, Math.round(cap * 2 / 3)));
      const pickNext = () => { const u = unread.filter(c => !read[c.key]); const p = LIVE.first.map(k => u.find(c => c.key === k)).find(Boolean); if (p) return p;
        const st2 = u.filter(c => Object.keys(lsd[c.key] || {}).length);
        return st2.length ? st2.sort((a, b) => order(a).localeCompare(order(b)) || a.key.localeCompare(b.key, 'fr'))[0] : u.sort((a, b) => near(a) - near(b) || order(a).localeCompare(order(b)) || a.key.localeCompare(b.key, 'fr'))[0]; };
      let lm = 0, c = fresh.length ? fresh[0] : pickNext();
      /* un cours fini avant la fin du temps prévu : on entame le suivant si sa leçon tient dans le temps restant (pas les jours d'école) */
      for (let k = 0; c && k < 3; k++) {
        const dn = lsd[c.key] || (lsd[c.key] = {}), ls = [];
        for (let i = nextLsIdx(c, dn); i >= 0 && i < nLs(c); i++) { if (dn[i]) continue; const m = lsMin(c, i); if ((ls.length || k) && lm + m > budget) break; ls.push(i); lm += m; dn[i] = D; }
        if (!ls.length) break;
        items.push({type: 'read', key: c.key, ls, min: ls.reduce((n, i) => n + lsMin(c, i), 0), ...(fresh.length && !k ? {veille: true} : {})});
        if (nextLsIdx(c, dn) >= 0) break;
        read[c.key] = D;
        if (school) break;
        c = pickNext();
      }
      min += lm;
    } else if (veilleDay(D) && D > today() && cap - min >= MIN_READ) {
      items.push({type: 'veille', min: MIN_READ}); min += MIN_READ;   // jour à venir : le cours n'existe pas encore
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
  const o = {read: {}, rem: {}, fiche: st.fiche, ls: {}, viaLs: st.viaLs || {}};
  for (const k in st.read) if (st.read[k] < D) o.read[k] = st.read[k];
  for (const k in st.ls || {}) { const L = {}; for (const i in st.ls[k]) if (st.ls[k][i] < D) L[i] = st.ls[k][i]; o.ls[k] = L; }
  for (const k in st.rem) {
    const R = st.rem[k], r = {};
    for (const s in R) { if (s === 'x') { const xs = (R.x || []).filter(x => x < D); if (xs.length) r.x = xs; } else if (R[s] && R[s] < D) r[s] = R[s]; }
    o.rem[k] = r;
  }
  return o;
}
const doneOn = (R, D) => Object.keys(R || {}).some(s => s === 'x' ? (R.x || []).includes(D) : R[s] === D);
// mission du jour : Under the Stone tient le planning ; la mission est figée au premier calcul du jour
function mission() {
  const t = today(), full = effective();
  S.st.mis = S.st.mis || {};
  let f = S.st.mis[t];
  if (!f) {
    const p = buildPlan(1, strip(full, t), t)[0];
    f = S.st.mis[t] = {rest: !!p.rest, items: p.items.map(it => ({type: it.type, key: it.key, stage: it.stage, min: it.min, late: it.late, ...(it.veille ? {veille: true} : {}), ...(it.ls ? {ls: it.ls} : {})}))};
    save();
  }
  const items = f.items.filter(it => it.type === 'hw' ? (t < WS_FROM && !!hwById(it.key)) : it.type === 'flash' ? true : !!byKey(it.key)).map(it => ({...it}));
  for (const it of items) it.done = it.type === 'read' ? readItemDone(full, it, t) : it.type === 'flash' ? !!actOn('fq', it.key, t) : it.type === 'rev' ? (doneOn(full.rem[it.key], t) || !!actOn('rev', it.key, t)) : it.type === 'hw' ? (!!actOn('hw', it.key, t) || hwEnded(it.key, addDays(t, 1))) : false;
  return {date: t, rest: f.rest, items, min: items.reduce((n, it) => n + (+it.min || 0), 0)};
}

/* une ligne « lire » est faite quand ses leçons le sont (au plus tard ce jour-là) ; ancienne mission sans leçons : cours lu ce jour-là */
function readItemDone(st, it, d) {
  if (!it.ls) return st.read[it.key] === d || (d === today() && !!st.read[it.key]);
  const L = lsDoneOf(st, it.key);
  return it.ls.every(i => L[i] && L[i] <= d) || (!!st.read[it.key] && st.read[it.key] <= d);
}

/* ---------- révisions : historique, séries, crédits du jeu ---------- */
const MINS = {cc: 30, ccr: 25, rev: 10, fiche: 5, ls: LS_P, fq: 10};
const TR_FROM = '2026-12-31', TR_MIN = 5;                   // 3.4 : entraînement court de chaque jour (hors dimanche, qui a déjà ses deux séries)
function studyCtx() {
  const st = effective(), d0 = today(), cache = {};
  const missionOn = d => cache[d] || (cache[d] = d === d0 ? mission() : S.st.mis && S.st.mis[d] ? {rest: S.st.mis[d].rest, items: S.st.mis[d].items} : buildPlan(1, strip(st, d), d)[0]);
  const ratio = d => {
    const m = missionOn(d), items = m.items.filter(it => it.type === 'read' || it.type === 'rev' || it.type === 'hw' || it.type === 'flash');
    if (m.rest || !items.length) return null;
    const ok = items.filter(it => it.type === 'read' ? readItemDone(st, it, d) : it.type === 'flash' ? !!actOn('fq', it.key, d) : it.type === 'hw' ? (!!actOn('hw', it.key, d) || hwEnded(it.key, addDays(d, 1))) : (doneOn(st.rem[it.key], d) || (st.fiche[it.key] && (st.fiche[it.key].last === d || st.fiche[it.key].d === d)))).length;
    return ok / items.length;
  };
  /* série : jours de mission complète d'affilée (repos neutres) */
  let streak = 0, d = d0; const used = {};               // 3.2 : un jour manqué par semaine (lundi à dimanche) ne casse pas la série
  if (ratio(d0) !== 1) d = addDays(d0, -1);
  for (let i = 0; i < 120; i++) { const r = ratio(d); if (r === null) { d = addDays(d, -1); continue; } if (r < 1) { const w = weekOf(d); if (used[w]) break; used[w] = 1; d = addDays(d, -1); continue; } streak++; d = addDays(d, -1); }
  const joker = !(streak && used[weekOf(d0)]);
  let best = streak, cur = 0; const us2 = {};
  for (let i = 60; i >= 1; i--) { const r = ratio(addDays(d0, -i)); if (r === null) continue; if (r === 1) cur++; else { const w = weekOf(addDays(d0, -i)); if (us2[w]) cur = 0; else us2[w] = 1; } best = Math.max(best, cur); }
  /* force des pistes : les trois derniers jours de révision (hors repos) */
  let trail = 0.5, w = [0.3, 0.2, 0.1], k = 0; d = addDays(d0, -1);
  for (let i = 0; i < 14 && k < 3; i++) { const r = ratio(d); if (r !== null) { trail += w[k] * r; k++; } d = addDays(d, -1); }
  if (k === 0) trail = 1;
  /* taux de missions accomplies */
  const rate = n => { let ok = 0, all = 0; for (let i = 1; i <= n; i++) { const r = ratio(addDays(d0, -i)); if (r === null) continue; all++; if (r === 1) ok++; } return all ? Math.round(100 * ok / all) : 0; };
  let missionDays = 0; for (let x = GAME_START; x <= d0; x = addDays(x, 1)) if (ratio(x) === 1) missionDays++;
  /* événements d'étude datés, au plan ou hors plan */
  const ev = [];
  const add = (id, ty, key, dd, s, x) => { if (dd >= GAME_START && dd <= d0 && byKey(key)) ev.push({id, t: ty, k: key, d: dd, base: MINS[ty], s, ...(x || {})}); };
  /* cours lu d'un coup : 10 par leçon (version 2.3) ; cours lu par leçons : les leçons ont déjà rapporté */
  for (const key in st.read) if (!st.viaLs[key]) { const c = byKey(key); add('cc|' + key, 'cc', key, st.read[key], undefined, {base: LS_P * nLs(c), min: crsMin(c)}); }
  for (const key in st.ls) { const c = byKey(key); for (const n in st.ls[key]) add(`ls|${key}|${n}`, 'ls', key, st.ls[key][n], undefined, {n: +n, min: lsMin(c, +n)}); }
  /* questions éclair : 1 phéromone par bonne réponse, trois séries comptées par jour au plus */
  const fqDay = {};
  for (const a of S.st.log) if (a.t === 'fq' && a.d >= GAME_START && a.d <= d0) { fqDay[a.d] = (fqDay[a.d] || 0) + 1; if (fqDay[a.d] <= 3) ev.push({id: 'fq|' + a.id, t: 'fq', k: a.k, d: a.d, base: Math.max(1, a.p != null ? +a.p : +a.score || 0), min: 10, en: !!a.en}); }
  /* un cours atteint moyen, bon ou exceptionnel pour la première fois (version 3.3) */
  const pals = new Set();
  for (const a of S.st.log) if (a.t === 'pal' && a.d <= d0 && byKey(a.k) && !pals.has(a.k + a.n)) { pals.add(a.k + a.n); ev.push({id: `pal|${a.k}|${a.n}`, t: 'pal', k: a.k, n: a.n, d: a.d, base: AD_GAIN[a.n] || 0, min: 0, en: !!a.en}); }
  /* sans-faute d'un cours, à trois dates (version 3.4) : 10, 15 puis 25, une fois chacun */
  const sfs = new Set();
  for (const a of S.st.log) if (a.t === 'sf' && a.d <= d0 && byKey(a.k) && !sfs.has(a.k + a.n)) { sfs.add(a.k + a.n); ev.push({id: `sf|${a.k}|${a.n}`, t: 'sf', k: a.k, n: a.n, d: a.d, base: AD_GAIN[a.n] || 0, min: 0, en: !!a.en}); }
  /* relecture d'un cours complet un autre jour : l'effort d'un cours entier, pas celui d'une fiche (une fois par cours et par jour) */
  for (const a of S.st.log) if (a.t === 'cc' && st.read[a.k] && a.d > st.read[a.k] && !ev.some(e => e.t === 'ccr' && e.k === a.k && e.d === a.d)) add(`cr|${a.k}|${a.d}`, 'ccr', a.k, a.d);
  for (const key in st.rem) { const R = st.rem[key] || {}; for (const s of ['3', '7', '14', '30', 'F']) if (R[s]) add(`rv|${key}|${s}`, 'rev', key, R[s], s); for (const x of R.x || []) add(`rv|${key}|x|${x}`, 'rev', key, x, 'x'); }
  for (const key in st.fiche) { const f = st.fiche[key]; for (const dd of new Set([f.d, f.last])) if (!ev.some(e => e.t === 'rev' && e.k === key && e.d === dd)) add(`fi|${key}|${dd}`, 'fiche', key, dd); }
  /* test de fin de leçon : 2 phéromones par bonne réponse, une fois par leçon (version 3.1) */
  const lqs = new Set();
  for (const a of S.st.log) if (a.t === 'lq' && a.d >= GAME_START && a.d <= d0 && byKey(a.k) && !lqs.has(a.k + a.n)) { lqs.add(a.k + a.n); ev.push({id: `lq|${a.k}|${a.n}`, t: 'lq', k: a.k, n: a.n, d: a.d, base: Math.max(1, 2 * (+a.score || 0)), min: 2, en: !!a.en}); }
  for (const a of S.st.log) if (a.t === 'hw' && a.d >= GAME_START && a.d <= d0 && hwById(a.k)) ev.push({id: 'hw|' + a.id, t: 'hw', k: a.k, d: a.d, base: Math.max(HW_BASE, Math.round((+a.min || 0) / 2)), min: +a.min || 0, en: !!a.en, ws: !!a.ws});
  const minutes = {};
  for (const e of ev) {
    const m = missionOn(e.d);
    e.planned = e.t === 'lq' || e.t === 'pal' || e.t === 'sf' || (e.t === 'hw' && (e.ws || e.d >= WS_FROM)) || (e.t === 'fq' ? m.items.some(it => it.type === 'flash' && it.key === e.k)
      : m.items.some(it => it.key === e.k && (e.t === 'cc' ? it.type === 'read' : e.t === 'ls' ? it.type === 'read' && (!it.ls || it.ls.includes(e.n)) : e.t === 'hw' ? it.type === 'hw' : it.type === 'rev'))) || ((e.t === 'cc' || e.t === 'ls') && freshOn(byKey(e.k), e.d));
    if (e.t !== 'hw' && e.t !== 'fq' && e.t !== 'lq' && e.t !== 'pal' && e.t !== 'sf') e.en = !!S.st.log.find(a => a.k === e.k && a.d === e.d && a.en && (e.t === 'cc' || e.t === 'ccr' ? a.t === 'cc' : e.t === 'ls' ? a.t === 'ls' && a.n === e.n : a.t === 'rev'));
    const mm = minutes[e.d] || (minutes[e.d] = {on: 0, off: 0}); mm[e.planned ? 'on' : 'off'] += e.min != null ? e.min : e.base;
  }
  return {st, events: ev, streak, best, joker, trail: Math.max(0.5, Math.min(1.1, trail)), rate7: rate(7), rate30: rate(30), missionDays, minutes, missionOn};
}
let pendingToasts = [];
/* règle des 45 jours (EF-22, décision validée par Matt) : plus de 45 jours sans ouvrir l'appli, la colonie meurt et le jeu reprend
   du prologue. Ce qui a été appris reste : planches du guide, bestiaire et collection (S.st.kept). */
const ABSENT_MAX = 45 * 24 * HOUR;
function keepKnowledge() {
  if (!G) return;
  const K = S.st.kept || (S.st.kept = {guide: [], best: [], coll: []}), add = (a, xs) => { for (const x of xs) if (!K[a].includes(x)) K[a].push(x); };
  add('guide', Object.keys(GUIDE).filter(k => k !== 'zodarion' || (G.boss.zodarion && G.boss.zodarion.won)));
  add('best', Object.keys(G.best || {})); add('coll', Object.keys(G.coll || {}));
}
/* recommencer la fondation (ancienne partie) : comme une mort, sans la mort ; ce qui a été appris est gardé */
function carryOver() { if (G) { S.st.carry = {lessons: G.lessons || {}, sd: G.sd || null, eng: G.eng || {}}; } }
function refound() {
  keepKnowledge(); carryOver(); save();
  try { localStorage.removeItem(GK); } catch (e) {}
  G = null; S.forceFull = true; S.view = 'colony';
  if (typeof Scene !== 'undefined' && Scene.stop) Scene.stop();
  gameUpdate(); render();
}
function colonyDeath() {
  keepKnowledge(); carryOver();
  const days = Math.floor((gNow() - G.t) / (24 * HOUR));
  S.st.dead = (S.st.dead || []).concat([{at: new Date().toISOString(), name: G.name, days, w: workers()}]).slice(-3);
  S.st.deathNote = {name: G.name, days}; save();
  try { localStorage.removeItem(GK); } catch (e) {}
  G = null; S.forceFull = true;
  if (typeof Scene !== 'undefined' && Scene.stop) Scene.stop();
}
function gameUpdate() {
  if (!S.idx) return;
  if (!S.ghTried && S.st.gh && S.st.gh.tok && typeof ghSave === 'function') { S.ghTried = true; setTimeout(() => ghSave(false), 5000); }   // sauvegarde GitHub du jour
  if (!S.auTried && navigator.onLine) { S.auTried = true; setTimeout(() => getEnc('data/a/index.enc').catch(() => {}), 4000); }   // liste des audios, gardée pour le hors-ligne
  S.ctx = studyCtx();
  if (G && gNow() - G.t > ABSENT_MAX) colonyDeath();
  if (!G) return;
  gSim(S.ctx); evInit(); G.evt.open = gNow();
  if (G.care && (G.care.news || []).length) { const L = G.care.news.splice(0); pendingToasts.push(t('born_toast', L.length, namesOf(L, 6))); }   // naissances depuis la dernière ouverture
  const lay = gTryLay(false); if (lay) pendingToasts.push(t('laid_toast', G.name, lay));
  const cr = gCredit(S.ctx.events, S.ctx.streak);
  for (const e of cr.slice(-3)) pendingToasts.push(t('credit', e.p, e.t === 'hw' ? t('hw_label') : e.t === 'fq' ? t('fq_label') : e.t === 'lq' ? `${e.k} · ${t('lt_label')}` : e.t === 'pal' ? `${e.k} · ${t('ad_p' + e.n)}` : e.t === 'sf' ? `${e.k} · ${t('sf_n', e.n, SF_GOAL)}` : e.t === 'ls' ? `${e.k}-CC · ${t('ls_n', e.n + 1)}` : e.k + (e.t === 'cc' || e.t === 'ccr' ? '-CC' : '-Rev')) + (e.planned ? '' : ' ' + t('off_plan_note')));
  const xr = expResolve(); if (xr) pendingToasts.push(t('exp_toast', L(zoneById(xr.z).name), xr.F) + (xr.find ? ' · ' + t('exp_find', L((COLL[xr.find] || BEST[xr.find]).name)) : ''));
  const c0 = Object.keys(G.coll).length; collWorld(); if (Object.keys(G.coll).length > c0) pendingToasts.push(t('coll_new'));
  for (const m of msCheck()) pendingToasts.push(founding() ? t('ms_done_q', t(m.k === 'read' ? 'ms_read' : 'ms_fq')) : t('ms_done_toast', MS_NEC, t(m.k === 'read' ? 'ms_read' : 'ms_fq')));
  pendingToasts.push(...tourCheck());
  const qd = gQuests({...S.ctx, lang: lang()});
  for (const q of qd) pendingToasts.push(`${t('plate', q.plate)} · ${L(q.title)} ✓`);
  /* consécrations (demande de Matt du 20/12) : première major en plein écran, nouveaux rangs en message */
  for (const c of (G.celebrate || []).splice(0)) {
    if (c === 'major') S.showMajor = true;
    else if (c.startsWith('f:')) (S.story = S.story || []).push(c);          // fondation : premiers œufs, première ouvrière, porte
    else if (c.startsWith('gift:')) (S.gifts = S.gifts || []).push(c.slice(5));   // une fourmi exceptionnelle est née (game/care.js)
    else if (c.startsWith('rank:')) { const [, dm, r] = c.split(':'); pendingToasts.push(t('rank_up', r, L(DOM_NAME[dm]))); }
    else if (c.startsWith('ant:')) { const [, id, dm, r] = c.split(':'); pendingToasts.push(t('ant_rank_up', id, r, L(DOM_NAME[dm]))); }
  }
  const cr1 = careReady(); if (cr1 > (G.care.told || 0) && G.brood.length) pendingToasts.push(t('care_toast', cr1)); G.care.told = cr1;
  gSave();
  if (pendingToasts.length) { const m = pendingToasts.join('\n'); pendingToasts = []; setTimeout(() => toast(m), 150); }
}

/* ---------- actions ---------- */
function hwSession(id, min) {
  const d = today();
  if (!hwById(id) || actOn('hw', id, d)) return;
  S.st.log.push({id: rid(), t: 'hw', k: id, d, ts: Date.now(), en: lang() === 'en', min: Math.max(5, Math.min(240, min || HW_MIN))});
  save(); toast(t('hw_noted')); gameUpdate(); render();
}
function hwFinish(id) {
  if (!hwById(id) || hwEnded(id)) return;
  S.st.log.push({id: rid(), t: 'hwend', k: id, d: today(), ts: Date.now()});
  save(); toast(t('hw_finished')); gameUpdate(); render();
}
function act(ty, k) {
  const d = today();
  if (actOn(ty, k, d)) return;
  S.st.log.push({id: rid(), t: ty, k, d, ts: Date.now(), en: lang() === 'en'});
  save();
  toast(ty === 'cc' ? t('noted_cc') : t('noted_rev'));
  gameUpdate(); render();
}
function undo(ty, k) {
  const d = today(), i = S.st.log.findIndex(a => a.t === ty && a.k === k && a.d === d && !a.sent);
  if (i >= 0) { S.st.log.splice(i, 1); save(); toast(t('undone')); render(); }
}
const pending = () => [];   // plus rien à reporter : Under the Stone est la seule appli (2.2.7)
function prune() {
  const lim = Date.now() - 120 * 864e5, n = S.st.log.length;
  S.st.log = S.st.log.filter(a => !a.sent || a.ts > lim || a.t === 'hw' || a.t === 'hwend');
  if (S.st.mis) { const old = ymd(new Date(Date.now() - 130 * 864e5)); for (const d of Object.keys(S.st.mis)) if (d < old) delete S.st.mis[d]; }
  if (S.st.log.length !== n) save();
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
    if (typeof dropMerge === 'function') await dropMerge();          // cours déposés par la tâche du matin
    S.busy = false; S.view = 'colony'; render(); fetchAll(); liveSync(meta).then(() => adReady()).then(() => render());
  } catch (e) {
    S.busy = false;
    S.lockErr = e.message === 'pass' ? t('bad_pass') : navigator.onLine ? t('cant_open') : t('first_net');
    render();
  }
}
async function openIndex() {
  try {
    S.key = await crypto.subtle.importKey('raw', unb64(S.st.k), 'AES-GCM', true, ['decrypt']);
    S.idx = await getEnc('data/index.enc');
    if (typeof dropMerge === 'function') await dropMerge();
  } catch (e) {
    if (e.name === 'OperationError') { S.st.k = ''; save(); S.key = null; S.lockErr = t('new_pass'); }
    else S.err = t('not_here');
  }
  render();
  if (S.idx) { checkUpdate(); fetchAll(); adReady().then(() => { if (S.view !== 'read') render(); jrSend(); }); }
}
async function checkUpdate(manual) {
  if (!navigator.onLine || !S.key) { if (manual) toast(t('no_net')); return; }
  S.chkAt = Date.now();
  try {
    const meta = await getJSON('data/meta.json');
    liveSync(meta).then(ch => { if (ch && S.view !== 'read') render(); });                            // formulations et mot du matin (adapt.js)
    if (meta.built !== S.st.built || manual) {
      const idx = await getEnc('data/index.enc');
      const changed = meta.built !== S.st.built;
      S.idx = idx; S.st.built = meta.built; save(); S.texts = {}; S.plain = {};
      if (typeof dropMerge === 'function') await dropMerge();
      render(); await fetchAll();
      if (manual) toast(changed ? t('updated') : t('up_to_date'));
    }
  } catch (e) { if (manual) toast(t('upd_fail')); }
}
async function fetchAll() {
  if (!S.idx || S.dl) return;
  const todo = S.idx.courses.filter(c => S.st.have[c.id] !== c.v);
  if (!todo.length) return;
  if (!navigator.onLine) { render(); return; }
  S.dl = {n: 0, of: todo.length}; render();
  for (const c of todo) {
    try { const r = await fetch(courseUrl(c)); if (r.ok && await keepOffline(courseUrl(c), r.clone())) { await r.arrayBuffer(); S.st.have[c.id] = c.v; save(); } } catch (e) {}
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
async function text(c) {
  if (c.drop && !S.texts[c.id]) S.texts[c.id] = (await dropOpen(c.drop)).body;     // cours déposé par la tâche du matin (drop.js)
  return S.texts[c.id] || (S.texts[c.id] = await getEnc(courseUrl(c)));
}

/* ---------- lecteur ---------- */
/* chronomètre de lecture d'une leçon : temps actif seulement (écran visible, une action au moins toutes les 3 minutes) */
const RT = {on: false, acc: 0, last: 0};
function rtStart() { RT.on = true; RT.acc = 0; RT.last = Date.now(); }
function rtPoke() { if (!RT.on) return; const n = Date.now(); if (document.visibilityState === 'visible') RT.acc += Math.min(n - RT.last, 180000); RT.last = n; }
['scroll', 'touchstart', 'keydown', 'pointerdown'].forEach(ev => addEventListener(ev, rtPoke, {passive: true}));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') RT.last = Date.now(); else rtPoke(); });
/* appli restée ouverte : un cours corrigé entre-temps se lit dans sa dernière version */
const CHK_EACH = 6e5;
async function freshFirst() { if (navigator.onLine && S.key && S.idx && Date.now() - (S.chkAt || 0) > CHK_EACH) await Promise.race([checkUpdate(), sleep(3000)]); }
async function openDoc(id, kind, hl, ls) {
  let c = course(id); if (!c) return;
  if (S.view !== 'read') { S.prev = S.view; history.pushState({r: 1}, ''); }
  const st = S.ctx ? S.ctx.st : effective(), dn = lsDoneOf(st, c.key);
  const li = kind !== 'cc' || hl ? -1 : ls != null && ls !== '' ? Math.max(-1, Math.min(nLs(c) - 1, +ls)) : st.read[c.key] ? 0 : Math.max(0, nextLsIdx(c, dn)), R0 = {id, kind, hl: hl || '', busy: true, ls: li};
  S.view = 'read'; S.reader = R0; render(); window.scrollTo(0, 0);
  await freshFirst(); if (S.reader !== R0) return;                                  // il a quitté la page pendant la recherche
  c = course(id); if (!c) { closeDoc(); return; } R0.ls = Math.min(li, nLs(c) - 1);
  try { const d = await text(c); await adReady(); S.reader.body = d; S.reader.parts = kind === 'cc' ? d.cc.split('<!--lesson-->') : null; S.reader.html = kind === 'cc' ? d.cc : d.rev; }
  catch (e) { S.reader.err = navigator.onLine ? t('doc_err') : t('doc_off'); }
  S.reader.busy = false; render();
  if (S.reader && S.reader.ls >= 0 && !lsDoneOf(st, c.key)[S.reader.ls]) rtStart(); else RT.on = false;
  const art = $('article');
  if (art) {
    art.querySelectorAll('table').forEach(tb => { if (tb.parentNode.className === 'tw') return; const w = document.createElement('div'); w.className = 'tw'; tb.parentNode.insertBefore(w, tb); w.appendChild(tb); });
    art.querySelectorAll('a[href^="http"]').forEach(a => { a.target = '_blank'; a.rel = 'noopener'; });
    if (S.reader.hl) { const first = highlight(art, S.reader.hl); if (first) { first.scrollIntoView({block: 'center'}); return; } }
  }
  /* cours réécrit depuis : l'ancienne position de lecture ne veut plus rien dire */
  const V = S.st.posv || (S.st.posv = {}); if (V[id] !== c.v) { if (V[id]) for (const k of Object.keys(S.st.pos)) if (k.startsWith(id + ':')) delete S.st.pos[k]; V[id] = c.v; save(); }
  const pos = S.st.pos[id + ':' + kind + (S.reader && S.reader.ls >= 0 ? ':' + S.reader.ls : '')]; if (pos) window.scrollTo(0, pos);
}
function lsGo(i) {
  const R = S.reader; if (!R) return;
  R.ls = i; render(); window.scrollTo(0, 0);
  const c = course(R.id), st = effective();
  const art = $('article'); if (art) art.querySelectorAll('table').forEach(tb => { if (tb.parentNode.className !== 'tw') { const w = document.createElement('div'); w.className = 'tw'; tb.parentNode.insertBefore(w, tb); w.appendChild(tb); } });
  if (i >= 0 && !lsDoneOf(st, c.key)[i]) rtStart(); else RT.on = false;
}
function lsDone() {
  const R = S.reader; if (!R || R.ls < 0) return;
  const c = course(R.id), d = today(), i = R.ls;
  if (S.st.log.some(a => a.t === 'ls' && a.k === c.key && a.n === i)) return;
  rtPoke();
  const secs = Math.round(RT.acc / 1000), words = c.lw ? c.lw[i] : 0;
  if (RT.on && words && secs >= 30) { const wpm = words / (secs / 60); if (wpm >= 50 && wpm <= 600) { S.st.pace = (S.st.pace || []).concat([[words, secs]]).slice(-12); } }
  RT.on = false;
  S.st.log.push({id: rid(), t: 'ls', k: c.key, n: i, d, ts: Date.now(), en: lang() === 'en'});
  if (R.body) fvSee(c.key, (R.body.cards || []).filter(x => x.ls === i && figIn(x)).map(x => x.id));      // ses schémas viennent d'être vus
  save(); chestAdd(c.key, i, 0);
  const st = effective();
  toast(st.read[c.key] ? t('ls_course_done', c.key) : t('ls_noted', i + 1, nLs(c)));
  gameUpdate(); render(); window.scrollTo(0, document.body.scrollHeight);
}
function closeDoc() { S.chestGot = null; S.view = S.prev || 'home'; S.reader = null; render(); window.scrollTo(0, 0); }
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
  document.documentElement.lang = lang();
  document.documentElement.style.setProperty('--fs', p.fs + 'px');
  const m = $('meta[name=theme-color]'); if (m) m.content = dark ? '#1b1510' : '#efe5cf';
}
let toastT = 0, toastAt = 0;
/* pendant la reprise des erreurs, les annonces attendent la fin : elles cachaient la fiche et le bouton */
function toastFree() { const L = S.tq || []; S.tq = null; if (L.length) toast(L.join('\n')); }
function toast(msg) {
  if (S.over && S.over.phase === 'rep') { (S.tq = S.tq || []).push(msg); return; }
  let el = $('.toast'); if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  else if (Date.now() - toastAt < 1500 && el.textContent && el.textContent !== msg) msg = el.textContent + '\n' + msg;
  el.textContent = msg; toastAt = Date.now(); clearTimeout(toastT); toastT = setTimeout(() => el.remove(), 3600 + Math.min(3000, msg.length * 20));
}
function hdr(title, sub) {
  const on = navigator.onLine;
  return `<header class="top"><div class="row"><h1>${title}</h1><span class="chip ${on ? '' : 'off'}">${on ? t('online') : t('offline')}</span><button class="langb${S.peek ? ' on' : ''}" data-act="peek" aria-label="${esc(t('peek_t'))}">${lang() === 'en' ? 'FR' : 'EN'}</button></div>${sub || ''}</header>`;
}
function statusLine(c, st) {
  const r = st.read[c.key], f = st.fiche[c.key], dn = Object.keys(lsDoneOf(st, c.key)).length;
  return (r ? t('read_on', fmtD(r)) : dn ? t('ls_prog', dn, nLs(c)) : t('not_read')) + ` · ${t('ls_count', nLs(c), crsMin(c))}` + (f ? t('sheet_on', fmtD(f.last)) : '');
}
const lsShort = ls => 'L' + (ls[0] + 1) + (ls.length > 1 ? '–' + (ls[ls.length - 1] + 1) : '');
const lsLabel = (c, ls) => ls.length > 1 ? t('ls_range', ls[0] + 1, ls[ls.length - 1] + 1, nLs(c)) : t('ls_one', ls[0] + 1, nLs(c));
function gain(it) {
  const base = it.type === 'read' ? LS_P * (it.ls ? it.ls.length : nLs(byKey(it.key))) : it.type === 'hw' ? HW_BASE : 10, v = Math.round(base * comboMult(S.ctx ? S.ctx.streak : 0) * (lang() === 'en' ? EN_BONUS : 1));
  return `<em class="gain">${ICON.P}+${v}</em>`;
}
function homeView() {
  const m = mission(), done = m.items.filter(i => i.done).length, st = S.ctx ? S.ctx.st : effective();
  const next = buildPlan(7, st, addDays(today(), 1)), j = diffDays(today(), S.idx.conj);
  const items = m.rest ? `<p class="muted">${t('rest_day')}</p>` : m.items.length ? m.items.map(it => {
    if (it.type === 'hw') {
      const h = hwById(it.key); if (!h) return '';
      return `<div class="item ${it.done ? 'done' : ''}"><div class="ico">✎</div><div class="t"><b>${esc(h.title)}</b><span>${esc(h.mat)}${h.due ? ' · ' + t('hw_due', fmtD(h.due)) : ''} · ${it.min} min ${it.done ? '' : gain(it)}</span></div>
        ${it.done ? '<span class="okmark">✓</span>' : `<button class="btn small primary" data-act="hwdone" data-id="${esc(h.id)}" data-min="${it.min}">${t('hw_btn')}</button>`}</div>`;
    }
    if (it.type === 'flash') return `<div class="item ${it.done ? 'done' : ''}"><div class="ico">⚡</div><div class="t"><b>${t(it.key === 'am' ? 'fq_am' : it.key === 'pm' ? 'fq_pm' : 'fq_d')}</b><span>${t('fq_sub')} · ${it.min} min ${it.done ? '' : gain(it)}</span></div>
      ${it.done ? '<span class="okmark">✓</span>' : `<button class="btn small primary" data-act="flash" data-k="${it.key}">${t('fq_go')}</button>`}</div>`;
    const c = byKey(it.key); if (!c) return '';
    const doc = it.type === 'read' ? c.key + '-CC' : c.key + '-Rev', what = it.type === 'read' ? (it.ls ? lsLabel(c, it.ls) : t(it.veille ? 'veille_read' : 'first_read')) + (it.veille ? ' · ' + t('veille_read') : '') : stageTxt(it.stage);
    return `<div class="item ${it.done ? 'done' : ''}"><div class="ico">${it.type === 'read' ? '❧' : '↻'}</div><div class="t"><b>${esc(doc)}</b><span>${esc(what)} · ${it.min} min${it.late ? `<span class="tag">${t('late')}</span>` : ''} ${it.done ? '' : gain(it)}</span></div>
      ${it.done || it.type === 'read' || !c.nq ? '' : `<button class="btn small primary" data-act="ltest" data-id="${c.id}" data-i="-1" data-m="rev">${t('lt_rev_b')}</button>`}${it.done ? '<span class="okmark">✓</span>' : `<button class="btn small ${it.type === 'rev' && c.nq ? '' : 'primary'}" data-act="open" data-id="${c.id}" data-k="${it.type === 'read' ? 'cc' : 'rev'}"${it.type === 'read' && it.ls ? ` data-ls="${(it.ls.find(i => !lsDoneOf(st, c.key)[i]) != null ? it.ls.find(i => !lsDoneOf(st, c.key)[i]) : it.ls[0])}"` : ''}>${t('read_btn')}</button>`}</div>`;
  }).join('') : `<p class="muted">${t('nothing_today')}</p>`;
  // cours de la veille arrivé après le calcul de la mission : en plus, compté au planning
  const fr = !m.rest && dayKind(today()) !== 'sunday' && !m.items.some(it => it.type === 'read' && !it.done) ? S.idx.courses.filter(c => !st.read[c.key] && freshOn(c, today())).sort((a, b) => (a.t || '').localeCompare(b.t || ''))[0] : null;
  const extra = fr ? `<div class="item"><div class="ico">❧</div><div class="t"><b>${esc(fr.key)}-CC</b><span>${t('veille_new')} · ${crsMin(fr)} min ${gain({type: 'read', key: fr.key})}</span></div><button class="btn small primary" data-act="open" data-id="${fr.id}" data-k="cc">${t('read_btn')}</button></div>` : '';
  const engDone = G && G.eng[today()];
  const eng = G ? `<div class="item ${engDone ? 'done' : ''}"><div class="ico">${ICON.N}</div><div class="t"><b>${t('eng_item')}</b><span>${t('eng_sub')}</span></div>${engDone ? '<span class="okmark">✓</span>' : `<button class="btn small primary" data-act="fn">${t('read_btn')}</button>`}</div>` : '';
  const days = next.map(d => `<li><b>${esc(dayShort(d.date))}</b><span>${d.rest ? t('rest') : d.items.length ? d.items.map(it => esc(it.type === 'hw' ? t('hw_short', it.min) : it.type === 'veille' ? t('veille_short') : it.type === 'flash' ? low1(t(it.key === 'am' ? 'fq_am' : it.key === 'pm' ? 'fq_pm' : 'fq_d')) : it.type === 'read' ? it.key + '-CC' + (it.ls ? ' ' + lsShort(it.ls) : '') : it.key + '-Rev')).join(', ') : t('nothing')}</span></li>`).join('');
  const inst = S.inst && !matchMedia('(display-mode: standalone)').matches ? `<div class="banner"><b>${t('install')}</b><button class="btn small primary" data-act="install">${t('install_btn')}</button></div>` : '';
  const dl = S.dl ? `<div class="banner"><b>${t('dl_prog')}<span id="dl">${S.dl.n} / ${S.dl.of}</span></b></div>`
    : !allHere() ? `<div class="banner"><b>${navigator.onLine ? t('dl_miss') : t('dl_miss_off')}</b>${navigator.onLine ? `<button class="btn small" data-act="fetch">${t('dl_btn')}</button>` : ''}</div>` : '';
  return hdr(t('nav_today'), j > 0 ? `<p class="sub">${t('countdown', j)}</p>` : '') + `<main>${liveCard()}${remindersCard()}${jrInvite()}${inst}${dl}
    <section class="card"><h2>${t('mission')}</h2><p class="muted small">${esc(capF(dateLong(today())))} · ${t('wk_' + (today() < V2_FROM ? weekType(today()) : dayKind(today()) === 'holiday' && weekType(today()) !== 'vacances' ? 'ferie' : weekType(today())))}${m.items.length ? ` · ${done} / ${m.items.length} · ${m.min} min` : ''}</p>
      ${m.items.length ? `<div class="prog"><i style="width:${Math.round(100 * done / m.items.length)}%"></i></div>` : ''}${items}${extra}${eng}
      ${m.items.length && done === m.items.length ? `<p class="small" style="margin:10px 0 0">${t('mission_done')}</p>` : ''}</section>
    ${goalCard()}${G ? attackLine() : ''}${tourCard()}${wsCard(false)}
    ${dayKind(today()) === 'sunday' ? '' : fqCard()}
    <section class="card"><h2>${t('next_days')}</h2><ul class="days">${days}</ul></section>
    <p class="muted small center">${t('courses_of', esc(fmtD(S.idx.built.slice(0, 10))), allOffline() ? t('all_offline') : allHere() ? t('sw_wait') : t('dl_incomplete'))}</p></main>`;
}
function coursesView() {
  const st = S.ctx ? S.ctx.st : effective();
  let body;
  if (S.res) {
    body = S.res.busy ? `<p class="muted">${t('searching')}</p>` : S.res.list.length ? S.res.list.slice(0, 40).map(r => {
      const pre = r.snip.slice(0, r.at), hit = r.snip.slice(r.at, r.at + S.q.trim().length), post = r.snip.slice(r.at + S.q.trim().length);
      return `<button class="res" data-act="open" data-id="${r.c.id}" data-k="${r.kind}" data-hl="1"><b>${esc(r.c.key)} · ${r.kind === 'cc' ? t('course') : t('sheet')} <span class="muted small">(${r.n})</span></b><span>${esc(pre)}<mark>${esc(hit)}</mark>${esc(post)}</span></button>`;
    }).join('') : `<p class="muted">${t('no_result')}</p>`;
  } else {
    body = S.idx.mats.map(mt => {
      const cs = S.idx.courses.filter(c => c.mat === mt); if (!cs.length) return '';
      return `<div class="mat"><i style="background:${cs[0].color}"></i>${esc(mt)}</div>` + cs.map(c => `<div class="card crs"><div class="t"><b>${esc(c.key)}${c.nq && st.read[c.key] ? ' ' + palChip(adStat(c.key)) + (sfOf(c.key).n || sfWon(c.key) ? ' ' + sfPips(c.key) : '') : ''}</b><span>${esc(c.title)}</span><span>${esc(statusLine(c, st))}</span></div>
        <div class="acts"><button class="btn small" data-act="open" data-id="${c.id}" data-k="cc">${t('btn_course')}</button><button class="btn small" data-act="open" data-id="${c.id}" data-k="rev">${t('btn_sheet')}</button>${sdBtn(c, st)}</div></div>`).join('');
    }).join('');
  }
 const lv = !S.res && adRead().length ? `<section class="card">${levelLine()}<button class="btn wide" data-act="levels">${t('nv_open')}</button></section>` : '';
  return hdr(t('nav_courses'), `<p class="sub">${t('courses_sub')}</p>`) + `<main><input class="search" type="search" placeholder="${esc(t('search_ph'))}" value="${esc(S.q)}" data-in="search" autocomplete="off">${lv}${body}</main>`;
}
function readerView() {
  const R = S.reader, c = course(R.id), st = effective(), td = today();
  let foot = '', nav = '';
  const lessonMode = R.kind === 'cc' && R.ls >= 0 && R.parts && R.parts.length > 1;
  if (R.kind === 'cc' && R.parts && R.parts.length > 1) {
    const dn = lsDoneOf(st, c.key), read = !!st.read[c.key];
    nav = `<div class="lsnav">${R.parts.map((_, i) => `<button class="lsp${i === R.ls ? ' on' : ''}${dn[i] || read ? ' ok' : ''}" data-act="lsgo" data-i="${i}" aria-label="${esc(t('ls_n', i + 1))}">${dn[i] || read ? '✓' : i + 1}</button>`).join('')}<button class="lsp all${R.ls < 0 ? ' on' : ''}" data-act="lsgo" data-i="-1">${t('ls_all')}</button></div>`
      + (lessonMode ? `<p class="lshead">${t('ls_of', R.ls + 1, R.parts.length)} · ≈ ${lsMin(c, R.ls)} min${c.lt && c.lt[R.ls] ? ' · ' + esc(c.lt[R.ls]) : ''}</p>` : '');
  }
  if (!R.busy && !R.err && lessonMode) {
    const i = R.ls, dn = lsDoneOf(st, c.key), mine = S.st.log.find(a => a.t === 'ls' && a.k === c.key && a.n === i);
    const nx = i + 1 < R.parts.length ? `<button class="btn ${dn[i] ? 'primary' : ''} wide" data-act="lsgo" data-i="${i + 1}">${t('ls_next', i + 2)}</button>` : '';
    foot = dn[i] || st.read[c.key] ? `<p class="done">${dn[i] ? t('ls_done_on', esc(fmtD(dn[i]))) : t('cc_done', esc(fmtD(st.read[c.key])))}</p>${ltAfterBtn(c, i)}${chestHtml(c.key, i)}${mine && mine.d === td ? `<p class="center"><button class="link" data-act="lsundo" data-i="${i}">${t('undo')}</button></p>` : ''}${ltAfterBtn(c, i).startsWith('<button') ? nx.replace('btn primary', 'btn') : nx}`
      : `<button class="btn primary wide" data-act="lsdone">${t('ls_did', i + 1)}</button>${nx && !mission().items.some(x => x.type === 'read' && x.key === c.key && x.ls && x.ls.includes(i + 1)) ? `<p class="center muted small">${t('ls_then')}</p>` : ''}`;
    if (st.read[c.key] || i + 1 >= R.parts.length) foot += `<p class="center"><button class="btn" data-act="open" data-id="${c.id}" data-k="rev">${t('to_sheet')}</button></p>`;
  } else if (!R.busy && !R.err) {
    if (R.kind === 'cc') {
      const r = st.read[c.key], mine = actOn('cc', c.key, td);
      const undoB = mine && !mine.sent ? `<p class="center"><button class="link" data-act="undo" data-t="cc" data-key="${esc(c.key)}">${t('undo')}</button></p>` : '';
      foot = r ? `<p class="done">${t('cc_done', esc(fmtD(r)))}</p>` + (r === td ? undoB : mine ? `<p class="done">${t('cc_reread')}</p>${undoB}` : `<button class="btn primary wide" data-act="done" data-t="cc" data-key="${esc(c.key)}">${t('did_ccr')}</button>`)
        : `<button class="btn primary wide" data-act="done" data-t="cc" data-key="${esc(c.key)}">${t('did_cc')}</button>`;
      foot += `<p class="center"><button class="btn" data-act="open" data-id="${c.id}" data-k="rev">${t('to_sheet')}</button></p>`;
    } else {
      const mine = actOn('rev', c.key, td), r = st.read[c.key];
      const due = r && r < td && nextRev(r, st.rem[c.key] || {}, td, c.i || 0);
      foot = mine ? `<p class="done">${t('rev_done')}</p>${!mine.sent ? `<p class="center"><button class="link" data-act="undo" data-t="rev" data-key="${esc(c.key)}">${t('undo')}</button></p>` : ''}`
        : `<button class="btn primary wide" data-act="done" data-t="rev" data-key="${esc(c.key)}">${due ? t('did_rev_stage', esc(stageTxt(due.stage))) : t('did_rev')}</button>${r ? '' : `<p class="muted small center">${t('sheet_not_first')}</p>`}`;
      foot += `<p class="center"><button class="btn" data-act="open" data-id="${c.id}" data-k="cc">${t('to_cc')}</button></p>`;
    }
  }
  if (!R.busy && !R.err) foot += avisCard(c, R.kind === 'cc' ? (lessonMode ? R.ls : -1) : -2);
  /* le cours et la fiche s'adaptent aux réponses (notion.js) ; une recherche montre toujours le texte entier */
  const live = !R.busy && !R.err && R.body && (R.body.cards || []).length ? 1 : 0, ad = live && R.kind === 'cc' ? adaptCc(c, R.body, lessonMode ? R.parts[R.ls] : R.html, lessonMode ? R.ls : -1, !!R.hl) : null;
  const skip = !R.busy && !R.err && lessonMode && !st.read[c.key] && !lsDoneOf(st, c.key)[R.ls] ? ltSkipBtn(c, R.ls) : '';
  return `<div class="rbar"><button data-act="back" aria-label="Back">←</button><div class="ttl">${esc(c.key)} · ${R.kind === 'cc' ? t('full_course') : t('sheet')}</div>
    <button data-act="fs" data-d="-1" aria-label="A-">A−</button><button data-act="fs" data-d="1" aria-label="A+">A+</button><button data-act="theme" aria-label="Theme"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/></svg></button><i class="pbar"></i></div>
    <div class="rhead"><div class="k" style="--mc:${c.color}">${esc(c.mat)} · ${R.kind === 'cc' ? t('full_course') : t('rev_sheet')}</div><h2>${esc(R.kind === 'cc' ? c.title : c.key + '-Rev')}</h2></div>
    ${nav}${!R.busy && !R.err && R.kind === 'cc' && typeof auReaderRow === 'function' ? auReaderRow(c, R) : ''}${skip}${ad ? adaptLine(ad) : ''}<article lang="fr">${R.busy ? `<p class="muted">${t('opening')}</p>` : R.err ? `<p>${esc(R.err)}</p>` : ad ? ad.html : live ? sheetHtml(c, R.body, !!R.hl) : lessonMode ? R.parts[R.ls] : R.html}</article><div class="rfoot">${foot}</div>`;
}
function hwCard() {
  const list = hwList().slice().sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || (+a.ord || 0) - (+b.ord || 0));
  const next = () => '';
  return `<section class="card" id="hwcard"><h2>${t('hw_t')}</h2>${list.length ? list.map(h => {
    const est = hwEst(h), done = hwDoneMin(h.id), end = hwEnded(h.id), pct = est ? Math.min(100, Math.round(100 * done / est)) : 0, nx = end ? '' : next(h.id);
    return `<div class="item ${end ? 'done' : ''}"><div class="ico">✎</div><div class="t"><b>${esc(h.title)}</b><span>${esc(h.mat)} · ${h.due ? t('hw_due', fmtD(h.due)) : t('hw_nodate')}${est ? ' · ' + t('hw_left', Math.max(0, est - done), est) : ''}${nx ? ' · ' + t('hw_next', esc(dayShort(nx))) : ''}</span>${est ? `<div class="prog"><i style="width:${pct}%"></i></div>` : ''}</div>
      ${end ? '<span class="okmark">✓</span>' : `<button class="btn small" data-act="hwend" data-id="${esc(h.id)}">${S.conf === 'hwend:' + h.id ? t('hw_end_conf') : t('hw_end')}</button>`}</div>`;
  }).join('') : `<p class="muted">${t('hw_none')}</p>`}<p class="muted small">${t('hw_note')}</p></section>`;
}

/* ---------- traduction au toucher (version 2.2.2) ----------
   Le bouton EN/FR de l'en-tête arme la traduction ; le texte touché ensuite s'affiche dans l'autre langue, dans une bulle.
   La langue de l'interface ne change pas : le bonus de l'anglais (×1,2) et le nectar des missions sont gardés.
   Le changement complet de langue reste dans Plus, Réglages. */
let TRMAP = null, TRTPL = null;
const trClean = x => String(x).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const trNorm = x => trClean(x).replace(/’/g, "'").toLowerCase();
function trBuild() {
  TRMAP = new Map(); TRTPL = [];
  const add = (en, fr) => {
    if (typeof en !== 'string' || typeof fr !== 'string' || !en.trim() || en === fr) return;
    if (/\{\d/.test(en)) { for (const v of trVariants(en)) TRTPL.push([v, fr, 'fr']); for (const v of trVariants(fr)) TRTPL.push([v, en, 'en']); return; }
    TRMAP.set(trNorm(en), trClean(fr)); TRMAP.set(trNorm(fr), trClean(en));
  };
  for (const k in TX) { const [en, fr] = TX[k]; if (Array.isArray(en)) en.forEach((x, i) => add(x, fr[i])); else add(en, fr); }
  const seen = new Set();
  const walk = (o, d) => {
    if (!o || typeof o !== 'object' || seen.has(o) || d > 6) return; seen.add(o);
    if (typeof o.en === 'string' && typeof o.fr === 'string') add(o.en, o.fr);
    if (Array.isArray(o.en) && Array.isArray(o.fr)) o.en.forEach((x, i) => add(x, o.fr[i]));
    if (typeof o.text === 'string' && typeof o.fr === 'string') add(o.text, o.fr);
    for (const v of Array.isArray(o) ? o : Object.values(o)) if (v && typeof v === 'object') walk(v, d + 1);
  };
  [typeof BUILDINGS !== 'undefined' && BUILDINGS, typeof QUESTS !== 'undefined' && QUESTS, typeof BOSSES !== 'undefined' && BOSSES,
   typeof TACTICS !== 'undefined' && TACTICS, typeof GUIDE !== 'undefined' && GUIDE, typeof PROLOGUE !== 'undefined' && PROLOGUE,
   typeof LESSONS !== 'undefined' && LESSONS].forEach(o => walk(o, 0));
}
/* un texte à pluriels ({0|œuf|œufs}) : toutes ses formes, singulier et pluriel */
function trVariants(s) {
  const m = s.match(/\{(\d)\|[^{}|]*\|[^{}|]*\}/); if (!m) return [s];
  const f = k => s.replace(new RegExp('\\{' + m[1] + '\\|([^{}|]*)\\|([^{}|]*)\\}', 'g'), (_, x, y) => k ? y : x);
  return [...trVariants(f(0)), ...trVariants(f(1))];
}
function trTpl(txt) {
  const n = trClean(txt);
  for (const [src, dst, lg] of TRTPL) {
    const parts = trClean(src).split(/\{(\d)\}/), idx = []; let re = '^';
    parts.forEach((x, i) => { if (i % 2) { re += '(.+?)'; idx.push(Number(x)); } else re += x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); });
    const m = n.match(new RegExp(re + '$', 'i'));
    if (m) { const val = {}; idx.forEach((k, i) => { val[k] = m[i + 1]; }); return tfill(trClean(dst), val, lg); }
  }
  return null;
}
function trOf(txt) {
  if (!TRMAP) trBuild();
  const k = trNorm(txt); if (!k) return null;
  if (TRMAP.has(k)) return TRMAP.get(k);
  const k2 = k.replace(/[.:!?…·]+$/, '').trim(); if (TRMAP.has(k2)) return TRMAP.get(k2);
  return trTpl(txt);
}
function trElement(el) {
  for (let e = el, i = 0; e && i < 4 && e !== document.body; e = e.parentElement, i++) {
    const r = trOf(e.innerText || e.textContent || ''); if (r) return [e, r];
    if (e.childNodes.length > 1) {          // texte composé : chaque morceau traduit à part
      let any = false; const out = [];
      e.childNodes.forEach(n => { const x = trClean(n.innerText || n.textContent || ''); if (!x) return; const r2 = trOf(x); if (r2) any = true; out.push(r2 || x); });
      if (any) return [e, out.join(' ')];
    }
  }
  return [el, null];
}
function peekHint() {
  document.querySelectorAll('[data-act="peek"]').forEach(b => b.classList.toggle('on', !!S.peek));
  document.body.classList.toggle('peeking', !!S.peek);
  if (S.peek) toast('Touch a text · Touche un texte');
}
function trBubble(el, txt) {
  const old = $('#trbub'); if (old) old.remove();
  const b = document.createElement('div'); b.id = 'trbub'; b.className = 'trbub'; b.textContent = txt; document.body.appendChild(b);
  const r = el.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
  b.style.maxWidth = Math.min(W - 24, 360) + 'px';
  const top = r.bottom + 8 + b.offsetHeight > H ? Math.max(8, r.top - 8 - b.offsetHeight) : r.bottom + 8;
  b.style.left = Math.max(12, Math.min(W - 12 - b.offsetWidth, r.left)) + 'px'; b.style.top = top + 'px';
  el.classList.add('trhl'); setTimeout(() => el.classList.remove('trhl'), 2400);
  const close = () => { b.remove(); document.removeEventListener('pointerdown', close, true); };
  setTimeout(() => document.addEventListener('pointerdown', close, true), 60);
}
/* version 2.2.6 : toute fenêtre (fiche, page plein écran, onglet) se traduit en refaisant le même écran dans l'autre langue,
   puis en lisant l'élément placé au même endroit ; à défaut, le dictionnaire des textes du jeu */
function trAlt(target) {
  const other = lang() === 'en' ? 'fr' : 'en', sh = target.closest('#sheet .sheet'), ov = target.closest('#over'), app = target.closest('#app');
  const alt = fn => { const keep = S.st.prefs.lang; S.st.prefs.lang = other; try { return fn(); } catch (err) { return null; } finally { S.st.prefs.lang = keep; } };
  let root = null, html = null;
  if (sh && S.sheet && typeof sheetInner === 'function') { root = sh; html = alt(sheetInner); }
  else if (ov && S.over && typeof overInner === 'function') { root = ov; html = alt(overInner); }
  else if (app && S.view !== 'read') { root = app; html = alt(viewHTML); }
  if (!root || html == null) return null;
  const path = [];
  for (let e = target; e !== root; e = e.parentElement) { if (!e || !e.parentElement) return null; path.unshift([...e.parentElement.children].indexOf(e)); }
  const tmp = document.createElement('div'); tmp.innerHTML = html;
  let n = tmp; for (const i of path) { n = n && n.children[i]; if (!n) return null; }
  // on remonte seulement depuis une icône ou un nombre ; le premier élément qui a des mots décide
  for (let cur = target, k = 0; cur && n && cur !== root && k < 4; cur = cur.parentElement, n = n.parentElement, k++) {
    const a = trClean(cur.textContent || ''), b = trClean(n.textContent || '');
    if (!/[a-zà-ÿ]/i.test(a)) continue;
    return a !== b && /[a-zà-ÿ]/i.test(b) ? [cur, b] : null;
  }
  return null;
}
document.addEventListener('click', e => {
  if (!S.peek || e.target.closest('[data-act="peek"]')) return;
  e.preventDefault(); e.stopPropagation();
  S.peek = false; peekHint();
  let hit = null; try { hit = trAlt(e.target); } catch (err) { hit = null; }
  const [el, tr] = hit || trElement(e.target);
  if (tr && S.over && S.over.kind === 'lesson' && e.target.closest('#over')) S.over.usedFr = true;   // Field Note : la traduction lue enlève le +1, comme le bouton FR
  trBubble(el, tr || t('peek_none'));
}, true);

/* ---------- boîte à idées (version 2.2.2) : Matt note ses idées en jouant, puis les colle dans sa conversation avec Claude ---------- */
function ideaAdd() {
  const v = (S.ideaDraft || '').trim(); if (!v) return;
  (S.st.ideas = S.st.ideas || []).unshift({d: new Date().toISOString(), t: v, done: false});
  S.ideaDraft = ''; save(); toast(t('idea_saved')); if (S.sheet && S.sheet.kind === 'idea') renderSheet(); render();
}
async function ideaCopy(share) {
  const list = (S.st.ideas || []).filter(x => !x.done);
  const txt = `Idées d'amélioration pour Under the Stone (${list.length}), notées dans l'appli (version ${APP_V}) :\n` + list.map((x, i) => `${i + 1}. [${x.d.slice(0, 10)}] ${x.t}`).join('\n');
  if (share && navigator.share) { try { await navigator.share({title: 'Under the Stone : idées', text: txt}); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(txt); toast(t('idea_copied')); }
  catch (e) { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast(t('idea_copied')); } catch (e2) {} ta.remove(); }
}
function ideasCard() {
  const ideas = S.st.ideas || [], open = ideas.filter(x => !x.done).length;
  return `<section class="card ideas"><h2>${t('idea_t')}</h2><p class="muted small">${t('idea_p')}</p><p class="small"><b>${t('idea_where')}</b></p>
    <textarea data-in="idea" rows="3" placeholder="${esc(t('idea_ph'))}">${esc(S.ideaDraft || '')}</textarea>
    <div class="row2"><button class="btn primary" data-act="idea_add">${t('idea_add')}</button>${open ? `<button class="btn" data-act="idea_copy">${t('idea_copy')}</button>${navigator.share ? `<button class="btn" data-act="idea_copy" data-v="share">${t('idea_share')}</button>` : ''}` : ''}</div>
    ${ideas.length ? `<ul class="idealist">${ideas.map((x, i) => `<li class="${x.done ? 'done' : ''}"><p><span class="d">${esc(fmtD(x.d.slice(0, 10)))}</span> ${esc(x.t)}</p><span class="acts"><button class="btn small" data-act="idea_done" data-i="${i}">${x.done ? t('idea_undo') : t('idea_ok')}</button><button class="btn small" data-act="idea_del" data-i="${i}">${S.conf === 'idea' + i ? t('idea_del_c') : t('idea_del')}</button></span></li>`).join('')}</ul>` : ''}
  </section>`;
}

/* ---------- centre « Diplôme » (version 2.2.4) : échéances, rappels à J-7 et J-2, échéances personnelles, agenda ----------
   Les devoirs relevés par la tâche du matin et les échéances que Matt ajoute lui-même forment une seule liste. */
const KINDS = ['devoir', 'projet', 'contact', 'action', 'examen'];
const KIND_ICON = {devoir: '✎', projet: '◆', contact: '✆', action: '➜', examen: '★', exercice: '✎'};
const daysTo = h => h.due ? diffDays(today(), h.due) : null;
function openItems() { return hwList().filter(h => !hwEnded(h.id)).sort((a, b) => (a.due || '9999') < (b.due || '9999') ? -1 : (a.due || '9999') > (b.due || '9999') ? 1 : (a.ord || 0) - (b.ord || 0)); }
/* rappel du jour : J-7, J-2, veille, jour J, en retard */
function remindOf(h) {
  const n = daysTo(h); if (n == null || n > 7) return null;
  if (n < 0) return 'late'; if (n === 0) return 'd0';
  const lvl = n <= 2 ? 2 : 7, seen = ((S.st && S.st.seen) || {})[h.id];
  if (seen && seen.due === h.due && seen.lvl <= lvl) return null;
  return n === 1 ? 'd1' : 'dn';
}
function dueChip(h) {
  const n = daysTo(h); if (n == null) return `<span class="chipd none">${t('hw_nodate')}</span>`;
  const cls = n < 0 ? 'late' : n <= 2 ? 'hot' : n <= 7 ? 'warm' : '';
  return `<span class="chipd ${cls}">${n < 0 ? t('g_late', -n) : n === 0 ? t('g_today') : t('g_in', n)}</span>`;
}
function itemRow(h, full) {
  const mine = String(h.id).startsWith('m-'), conf = S.conf === 'hwend:' + h.id;
  return `<div class="gitem"><div class="gi">${KIND_ICON[h.kind] || '✎'}</div><div class="gt"><b>${esc(h.title)}</b>
    <span>${esc(h.mat || '')}${h.due ? ` · ${esc(fmtD(h.due))}` : ''}${hwEst(h) ? ` · ${t('g_left', Math.max(0, hwEst(h) - hwDoneMin(h.id)), hwEst(h))}` : ''}</span>${full && h.detail ? `<p class="small muted">${esc(h.detail)}</p>` : ''}
    <div class="gacts">${dueChip(h)}${h.kind !== 'contact' ? `<button class="btn small" data-act="estplus" data-id="${esc(h.id)}">${t('g_more')}</button>` : ''}<button class="btn small" data-act="hwend" data-id="${esc(h.id)}">${conf ? t('hw_end_conf') : t('g_done')}</button>${h.due ? `<button class="btn small" data-act="ics" data-id="${esc(h.id)}">${t('g_cal')}</button>` : ''}${mine ? `<button class="btn small" data-act="mine_del" data-id="${esc(h.id)}">${S.conf === 'mdel:' + h.id ? t('idea_del_c') : t('idea_del')}</button>` : ''}</div></div></div>`;
}
function icsPending(items) { const x = (S.st && S.st.icsx) || {}; return items.filter(h => h.due && x[h.id] !== h.due); }
function calBlock(items) {
  const dated = items.filter(h => h.due); if (!dated.length) return '';
  const fresh = icsPending(items), first = !Object.keys((S.st && S.st.icsx) || {}).length;
  return (fresh.length ? `<button class="btn primary wide" data-act="ics" data-id="new">${first ? t('g_cal_all', fresh.length) : t('g_cal_new', fresh.length)}</button>`
    : `<p class="calok">✓ ${t('g_cal_up')}</p>`) + `<p class="muted small">${t('g_cal_d')}</p>${first ? '' : `<button class="btn small" data-act="ics" data-id="all">${t('g_cal_redo')}</button>`}`;
}

/* ---------- sessions de travail (version 2.2.6) ----------
   Demande de Matt du 19/12 : trois sessions par semaine, sans jour imposé, pour finir les devoirs avant leurs échéances.
   Le plan se recalcule à chaque affichage : semaine en cours (sessions restantes), puis les semaines suivantes.
   Durée d'une session : la plus courte (par pas de 15 min, de 30 à 240) qui tient toutes les échéances, échéance la plus proche d'abord.
   Un devoir à rendre au plus tard le lundi est fini la semaine d'avant ; un devoir en retard passe en premier. */
const monOf = d => addDays(d, -((parseD(d).getDay() + 6) % 7));
const wsCfg = () => Math.max(1, Math.min(7, Math.round(+((S.st && S.st.wsn) || 3))));
const wsDoneIn = (mon, sun) => S.st.log.filter(a => a.t === 'ws' && a.d >= mon && a.d <= sun);
function wsItems() {
  return hwList().filter(h => !hwEnded(h.id)).map(h => ({id: h.id, due: h.due || null, ord: +h.ord || 0, from: h.from || null, need: Math.max(0, hwEst(h) - hwDoneMin(h.id))}))
    .filter(x => x.need > 0).sort((a, b) => (a.due || '9999-12-31').localeCompare(b.due || '9999-12-31') || a.ord - b.ord);
}
function wsFill(items, weeks, L) {
  const need = items.map(x => x.need), td = today(), out = [];
  for (const w of weeks) {
    const W = {mon: w.mon, sun: w.sun, sessions: []};
    for (let s = 0; s < w.n; s++) {
      let cap = L; const ch = [];
      for (let i = 0; i < items.length && cap >= 15; i++) {
        const x = items[i];
        if (need[i] <= 0 || (x.from && x.from > w.sun)) continue;
        if (x.due && x.due >= td && x.due <= w.mon) continue;
        const m = Math.min(cap, need[i]);
        if (m < need[i] && m < 15) continue;
        ch.push({id: x.id, min: m}); need[i] -= m; cap -= m;
      }
      if (!ch.length) break;
      const dues = ch.map(c => (items.find(x => x.id === c.id) || {}).due).filter(d => d && d <= addDays(w.sun, 1)).sort();
      W.sessions.push({items: ch, min: L - cap, due: dues[0] || null});
    }
    out.push(W);
    if (need.every(x => x <= 0)) break;
  }
  return {weeks: out, late: items.filter((x, i) => need[i] > 0 && x.due && x.due >= td).map(x => x.id)};
}
function wsPlan() {
  const per = wsCfg(), td = today(), mon = monOf(td), sun = addDays(mon, 6);
  if (!S.st.wsStart) { S.st.wsStart = td; save(); }
  const quota = S.st.wsStart >= mon ? Math.max(1, Math.round(per * (diffDays(S.st.wsStart, sun) + 1) / 7)) : per;
  const done = wsDoneIn(mon, sun), n0 = Math.max(0, quota - done.length), items = wsItems(), weeks = [];
  for (let i = 0; i < 60; i++) { const m = addDays(mon, 7 * i); weeks.push({mon: m, sun: addDays(m, 6), n: i ? per : n0}); }
  let best = null;
  for (let L = 30; L <= 240 && !best; L += 15) { const r = wsFill(items, weeks, L); if (!r.late.length) best = {...r, L}; }
  if (!best) best = {...wsFill(items, weeks, 240), L: 240};
  return {...best, per, quota, done, n0, mon, sun, items};
}
function wsNext(P) { for (const w of P.weeks) if (w.sessions.length) return {w, s: w.sessions[0]}; return null; }
function wsChunks(s) {
  return `<ul class="wsl">${s.items.map(c => { const h = hwById(c.id); return h ? `<li><span>${esc(h.title)}</span><i>${c.min} min</i></li>` : ''; }).join('')}</ul>`;
}
function wsBlock(s, i, btn) {
  return `<div class="wss"><div class="wsh"><b>${t('ws_s', i)}</b><span>${s.min} min${s.due ? ` · <em>${t('ws_for', esc(dayShort(s.due)))}</em>` : ''}</span></div>${wsChunks(s)}${btn || ''}</div>`;
}
function wsCard(full) {
  const P = wsPlan(), nx = wsNext(P), cur = P.weeks[0], nd = P.done.length;
  if (!nx && !nd) return full ? `<section class="card ws"><h2>${t('ws_t')}</h2><p class="muted">${t('ws_none')}</p>${wsPerCtl(P)}</section>` : '';
  const doBtn = ahead => `<button class="btn primary wide" data-act="wsdo">${t(ahead ? 'ws_ahead' : 'ws_do')}</button>`;
  let body = `<p class="muted small">${t('ws_sub', P.per, P.L)}</p><h3>${t('ws_week')} <span class="muted">· ${t('ws_done_n', nd, P.quota)}</span></h3>`;
  body += P.done.map((a, i) => `<div class="wss done"><div class="wsh"><b>✓ ${t('ws_s', i + 1)}</b><span>${esc(dayShort(a.d))}</span></div>${a.items ? wsChunks({items: a.items}) : ''}</div>`).join('');
  if (cur.sessions.length) body += cur.sessions.map((s, i) => wsBlock(s, nd + i + 1, i === 0 ? doBtn(false) : '')).join('');
  else if (nx) body += `<p class="calok">✓ ${t('ws_alldone')}</p><h3>${t('ws_next')}</h3>` + wsBlock(nx.s, 1, doBtn(true));
  else body += `<p class="calok">✓ ${t('ws_none')}</p>`;
  for (const id of P.late) { const h = hwById(id); if (h) body += `<p class="warn">${t('ws_late', esc(h.title))}</p>`; }
  if (!full) return `<section class="card ws"><h2>${t('ws_t')}</h2>${body}<button class="btn small" data-act="nav" data-v="grad">${t('ws_all')}</button></section>`;
  const later = P.weeks.slice(1).filter(w => w.sessions.length);
  if (later.length) body += `<details class="wsd"><summary>${t('ws_later')} (${later.length})</summary>${later.map(w => `<div class="wsw"><b>${t('ws_wk', esc(fmtD(w.mon)))}</b>${w.sessions.map((s, i) => `<p class="small"><span class="muted">${t('ws_s', i + 1)} · ${s.min} min${s.due ? ' · ' + t('ws_for', esc(dayShort(s.due))) : ''}</span><br>${s.items.map(c => { const h = hwById(c.id); return h ? esc(h.title) + ` (${c.min} min)` : ''; }).filter(Boolean).join(' · ')}</p>`).join('')}</div>`).join('')}</details>`;
  const noest = openItems().filter(h => !hwEst(h) && h.kind !== 'contact').length;
  if (noest) body += `<p class="muted small">${t('ws_noest', noest)}</p>`;
  return `<section class="card ws" id="wscard"><h2>${t('ws_t')}</h2>${body}${wsPerCtl(P)}</section>`;
}
function wsPerCtl(P) {
  return `<div class="wsper"><span>${t('ws_per')}</span><div class="num"><button class="btn small" data-act="wsper" data-d="-1" aria-label="−">−</button><b>${P.per}</b><button class="btn small" data-act="wsper" data-d="1" aria-label="+">+</button></div></div><p class="muted small">${t('ws_per_d')}</p>`;
}
function wsDo() {
  const nx = wsNext(wsPlan()); if (!nx) return;
  const d = today(), en = lang() === 'en';
  for (const c of nx.s.items) S.st.log.push({id: rid(), t: 'hw', k: c.id, d, ts: Date.now(), en, min: c.min, ws: 1});
  S.st.log.push({id: rid(), t: 'ws', d, ts: Date.now(), items: nx.s.items.map(c => ({id: c.id, min: c.min}))});
  save(); toast(t('ws_noted')); gameUpdate(); render();
}
function nextCourseDay() { let d = addDays(today(), 1); for (let i = 0; i < 400; i++, d = addDays(d, 1)) if (dayKind(d) === 'cours') return d; return null; }
function gradView() {
  const items = openItems(), td = today(), late = items.filter(h => daysTo(h) != null && daysTo(h) < 0), week = items.filter(h => daysTo(h) != null && daysTo(h) >= 0 && daysTo(h) <= 7);
  const month = items.filter(h => daysTo(h) > 7 && daysTo(h) <= 31), later = items.filter(h => daysTo(h) > 31), nodate = items.filter(h => !h.due);
  const ended = hwList().filter(h => hwEnded(h.id));
  const nc = nextCourseDay(), jx = diffDays(td, S.idx.conj);
  const key = (lab, d, sub) => `<div class="kd"><span>${lab}</span><b>${d}</b>${sub ? `<i>${sub}</i>` : ''}</div>`;
  const group = (lab, arr) => arr.length ? `<h3>${lab} <span class="muted">(${arr.length})</span></h3>${arr.map(h => itemRow(h, true)).join('')}` : '';
  /* progression par matière : cours lus, devoirs faits */
  const mats = {}, st = S.ctx ? S.ctx.st : effective(), nrm = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(), z = () => ({c: 0, r: 0, h: 0, hd: 0});
  for (const m of S.idx.mats || []) mats[m] = z();
  for (const c of S.idx.courses) { const x = mats[c.mat] = mats[c.mat] || z(); x.c++; if (st.read[c.key]) x.r++; }
  for (const h of hwList()) {
    const hm = nrm((h.mat || '').split(' (')[0]), ks = Object.keys(mats);
    const k = ks.find(m => nrm(m) === hm) || ks.find(m => hm && (hm.startsWith(nrm(m)) || nrm(m).startsWith(hm))) || (h.mat || t('g_other'));
    const x = mats[k] = mats[k] || z(); x.h++; if (hwEnded(h.id)) x.hd++;
  }
  const prog = Object.keys(mats).filter(m => mats[m].c || mats[m].h).map(m => { const x = mats[m]; return `<tr><td>${esc(m)}</td><td>${x.c ? `${x.r}/${x.c}` : '—'}</td><td>${x.h ? `${x.hd}/${x.h}` : '—'}</td></tr>`; }).join('');
  return hdr(t('nav_grad'), `<p class="sub">${t('g_sub')}</p>`) + `<main>${wsCard(true)}
    <section class="card"><h2>${t('g_keys')}</h2><div class="kds">
      ${nc ? key(t('g_nextcourse'), esc(fmtD(nc)), t('g_in', diffDays(td, nc))) : ''}
      ${jx > 0 ? key(t('g_exams1'), '22–26/02/2027', t('g_in', jx)) : ''}
      ${key(t('g_exams2'), lang() === 'fr' ? 'semaine du 14/06/2027' : 'week of 14/06/2027', t('g_in', diffDays(td, '2027-06-14')))}
      ${key(t('g_oral'), t('g_tbc'), t('g_oral_d'))}</div></section>
    <section class="card"><h2>${t('g_list')}</h2>${items.length ? group(t('g_late_h'), late) + group(t('g_week'), week) + group(t('g_month'), month) + group(t('g_later'), later) + group(t('g_nodate'), nodate) : `<p class="muted">${t('g_none')}</p>`}
      ${calBlock(items)}</section>
    <section class="card"><h2>${t('g_add')}</h2><form data-form="mine" class="mform">
      <input name="title" type="text" maxlength="140" placeholder="${esc(t('g_f_title'))}" required>
      <div class="row2"><input name="due" type="date" aria-label="${esc(t('g_f_due'))}"><select name="kind">${KINDS.map(k => `<option value="${k}">${t('g_k_' + k)}</option>`).join('')}</select></div>
      <input name="mat" type="text" maxlength="60" placeholder="${esc(t('g_f_mat'))}" list="matlist"><datalist id="matlist">${(S.idx.mats || []).map(m => `<option value="${esc(m)}">`).join('')}</datalist>
      <input name="detail" type="text" maxlength="280" placeholder="${esc(t('g_f_detail'))}">
      <input name="est" type="number" min="0" max="1200" step="15" inputmode="numeric" placeholder="${esc(t('g_f_est'))}">
      <button class="btn primary wide">${t('g_f_add')}</button></form></section>
    <section class="card"><h2>${t('g_prog')}</h2><table class="gprog"><tr><th>${t('g_p_mat')}</th><th>${t('g_p_courses')}</th><th>${t('g_p_hw')}</th></tr>${prog}</table></section>
    ${ended.length ? `<section class="card"><h2>${t('g_ended')} <span class="muted">(${ended.length})</span></h2>${ended.map(h => `<p class="small muted">✓ ${esc(h.title)}${h.mat ? ' · ' + esc(h.mat) : ''}</p>`).join('')}</section>` : ''}
  </main>`;
}
/* rappels du jour, en tête d'« Aujourd'hui » */
function remindersCard() {
  const r = openItems().map(h => [h, remindOf(h)]).filter(x => x[1]), wd = parseD(today()).getDay();
  const P = wd === 5 || wd === 6 || wd === 0 ? wsPlan() : null, left = P && P.weeks[0] ? P.weeks[0].sessions.length : 0;
  const wl = left ? `<div class="rrow"><p><b>${t('ws_left_r', left)}</b></p></div>` : '';
  const bl = bilanDue() ? `<div class="rrow"><p><b>${t('bl_due')}</b></p><button class="btn small" data-act="bilan">${t('bl_copy_s')}</button></div>` : '';
  if (!r.length && !wl && !bl) return '';
  return `<section class="card remind"><h2>${t('g_remind')}</h2>${r.map(([h, k]) => `<div class="rrow"><p><b>${t('g_r_' + k, Math.abs(daysTo(h)))}</b> ${esc(h.title)}${h.mat ? ` · <span class="muted">${esc(h.mat)}</span>` : ''}</p>${k === 'late' || k === 'd0' ? '' : `<button class="btn small" data-act="seen" data-id="${esc(h.id)}">${t('g_seen')}</button>`}</div>`).join('')}${wl}${bl}
    <button class="btn small" data-act="nav" data-v="grad">${t('g_open')}</button></section>`;
}
/* agenda : un fichier .ics avec, pour chaque échéance, le jour J et deux rappels à 9 h, à J-7 et à J-2 (alarme comprise) */
function icsText(list) {
  const esc2 = x => String(x || '').replace(/\\/g, '\\\\').replace(/[,;]/g, m => '\\' + m).replace(/\r?\n/g, '\\n');
  const d8 = d => d.replace(/-/g, ''), stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const ev = [];
  for (const h of list) {
    if (!h.due) continue;
    const sum = (h.mat ? h.mat + ' : ' : '') + h.title;
    ev.push(['BEGIN:VEVENT', `UID:${h.id}@under-the-stone`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d8(h.due)}`, `DTEND;VALUE=DATE:${d8(addDays(h.due, 1))}`,
      `SUMMARY:${esc2((lang() === 'fr' ? 'À rendre : ' : 'Due: ') + sum)}`, `DESCRIPTION:${esc2(h.detail || '')}`, 'END:VEVENT'].join('\r\n'));
    for (const n of [7, 2]) {
      const day = addDays(h.due, -n); if (day < today()) continue;
      ev.push(['BEGIN:VEVENT', `UID:${h.id}-j${n}@under-the-stone`, `DTSTAMP:${stamp}`, `DTSTART:${d8(day)}T090000`, `DTEND:${d8(day)}T091500`,
        `SUMMARY:${esc2((lang() === 'fr' ? `Rappel J-${n} : ` : `Reminder D-${n}: `) + sum)}`, `DESCRIPTION:${esc2(h.detail || '')}`,
        'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc2(sum)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'].join('\r\n'));
    }
  }
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Under the Stone//Master 1//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...ev, 'END:VCALENDAR'].join('\r\n') + '\r\n';
}
async function icsExport(id) {
  const list = (id === 'all' ? openItems() : id === 'new' ? icsPending(openItems()) : [hwById(id)].filter(Boolean)).filter(h => h.due);
  if (!list.length) return toast(t('g_cal_up'));
  const mark = () => { const x = S.st.icsx = S.st.icsx || {}; for (const h of list) x[h.id] = h.due; save(); render(); };
  const txt = icsText(list), name = id === 'all' || id === 'new' ? 'echeances-master.ics' : `echeance-${String(id).replace(/[^\w-]/g, '')}.ics`;
  S.lastIcs = txt;
  const file = new File([txt], name, {type: 'text/calendar'});
  if (navigator.canShare && navigator.canShare({files: [file]})) { try { await navigator.share({files: [file], title: name}); mark(); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  mark(); toast(t('g_cal_ok'));
}
function moreView() {
  const fs = S.st.prefs.fs, th = S.st.prefs.theme, lt = G ? lessonToday() : null;
  return hdr(t('nav_more')) + `<main>
    <div class="menu">${G ? `<button class="entry" data-act="fn"><span class="pl">${t('notes')}</span><b>${lt ? esc(lt.title) : fnLimit() ? t('fn_tomorrow') : '—'}</b><i>${t('eng_item')}</i></button>
      <button class="entry" data-act="guide"><span class="pl">${t('guide')}</span><b>${Object.keys(GUIDE).length}</b><i>${lang() === 'fr' ? 'planches naturalistes' : 'naturalist plates'}</i></button>
      <button class="entry" data-act="journal"><span class="pl">${t('journal')}</span><b>${QUESTS.filter(q => G.q.done[q.id]).length}/${QUESTS.length}</b><i>${t('chapter1')}</i></button>` : ''}
      ${G ? `<button class="entry" data-act="sudden"><span class="pl">${t('sd_t')}</span><b>${sdAvail().length}</b><i>${t('sd_sub')}</i></button>` : ''}
      <button class="entry" data-act="flash" data-k="x"><span class="pl">⚡ ${t('fq_t')}</span><b>${S.st.log.filter(a => a.t === 'fq' && a.d === today()).length}</b><i>${t('fq_menu')}</i></button>
      <button class="entry" data-act="levels"><span class="pl">${t('nv_t')}</span><b>${adRead().length}</b><i>${t('nv_menu')}</i></button>
      <button class="entry" data-act="models"><span class="pl">${t('md_t')}</span><b>${(LIVE.mod || []).length || '◎'}</b><i>${t('md_menu')}</i></button>
      <button class="entry" data-act="listen"><span class="pl">🎧 ${t('au_t')}</span><b>${S.idx ? S.idx.courses.length : ''}</b><i>${t('au_menu')}</i></button>
      <button class="entry" data-act="hwlist"><span class="pl">${t('hw_t')}</span><b>${hwList().filter(h => !hwEnded(h.id)).length}</b><i>${t('hw_sub2')}</i></button></div>
    ${S.showHw ? hwCard() : ''}
    ${ideasCard()}
    ${S.st.k ? jrCard() : ''}
    ${typeof bkCard === 'function' && S.st.k ? bkCard() : ''}
    <section class="card"><h2>${t('settings')}</h2>
      <p class="small">${t('language')}</p><div class="seg"><button class="btn small ${lang() === 'en' ? 'primary' : ''}" data-act="setlang" data-v="en">English</button><button class="btn small ${lang() === 'fr' ? 'primary' : ''}" data-act="setlang" data-v="fr">Français</button></div>
      <p class="muted small">${t('lang_note')}</p>
      <p class="small">${t('text_size', fs)}</p><div class="seg"><button class="btn small" data-act="fs" data-d="-1">A−</button><button class="btn small" data-act="fs" data-d="1">A+</button></div>
      <p class="small" style="margin-top:14px">${t('theme')}</p><div class="seg">${[['auto', t('th_auto')], ['light', t('th_light')], ['dark', t('th_dark')]].map(([v, l]) => `<button class="btn small ${th === v ? 'primary' : ''}" data-act="settheme" data-v="${v}">${l}</button>`).join('')}</div>
      <p class="small" style="margin-top:14px">${t('gfx_t')}</p><div class="seg">${[['auto', t('gfx_auto')], ['simple', t('gfx_simple')]].map(([v, l]) => `<button class="btn small ${(S.st.prefs.gfx || 'auto') === v ? 'primary' : ''}" data-act="setgfx" data-v="${v}">${l}</button>`).join('')}</div><p class="muted small">${t('gfx_d')}</p>
      ${G ? `<p class="small" style="margin-top:14px">${t('refound_s')}</p><p class="muted small">${t('refound_d')}</p><button class="btn small" data-act="refound">${S.conf === 'refound' ? t('old_conf') : t('refound_s')}</button>` : ''}
    </section>
    <section class="card"><h2>${t('my_courses')}</h2><p class="small muted">${t('courses_ver', esc(fmtD(S.idx.built.slice(0, 10))), S.idx.courses.length, allHere() ? t('all_phone') : t('dl_incomplete'))}</p>
      <div class="row2"><button class="btn" data-act="update">${t('check_upd')}</button></div></section>
    <section class="card"><h2>${t('security')}</h2><p class="small muted">${t('sec_txt')}</p>
      <button class="btn" data-act="lock">${S.conf === 'lock' ? t('lock_conf') : t('lock_btn')}</button></section>
    <p class="muted small center">${t('version', APP_V)}</p></main>`;
}
function lockView() {
  return `<div class="lock hero"><div class="herobg" aria-hidden="true"></div><div class="lockbox"><h1>${t('lock_t')}</h1>
    <p>${t('lock_p')}</p>
    <form data-form="unlock"><input name="pass" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="${esc(t('pass_ph'))}" aria-label="${esc(t('pass_ph'))}" ${S.busy ? 'disabled' : ''}>
    ${S.lockErr ? `<p class="err">${esc(S.lockErr)}</p>` : ''}<button class="btn primary wide" ${S.busy ? 'disabled' : ''}>${S.busy ? t('opening_courses') : t('open_courses')}</button></form>
    <p class="center"><button class="langb" data-act="lang">${lang() === 'fr' ? 'EN' : 'FR'}</button></p></div></div>`;
}
const NAVI = {
  grad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M2.5 9.5 12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5v4.2c1.6 1.5 3.4 2.2 5.5 2.2s3.9-.7 5.5-2.2v-4.2"/><path d="M21.5 9.5v5"/></svg>',
  colony: '<svg viewBox="0 0 24 24"><g fill="currentColor"><ellipse cx="6" cy="13.5" rx="3.6" ry="2.8"/><ellipse cx="11.6" cy="12.6" rx="2.5" ry="1.7"/><circle cx="16.4" cy="11.6" r="2.3"/></g><g stroke="currentColor" stroke-width="1.2" fill="none"><path d="M10.4 14l-2 4.4M12 14.2l.2 4.6M13.6 13.8l2.6 4M17.4 9.8l2.2-3.6M16.3 9.5l-.4-3.8"/></g></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="8"/><path d="M12 4v3M12 17v3M4 12h3M17 12h3M12 12l3.5-3.5"/></svg>',
  courses: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 5.5c3-1 6-1 8 .8v13c-2-1.6-5-1.6-8-.6zM20 5.5c-3-1-6-1-8 .8v13c2-1.6 5-1.6 8-.6z"/></svg>',
  reports: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 20h16M6 17v-5M10 17V8M14 17v-7M18 17V5"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="6" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18" cy="12" r="1.7"/></svg>'
};
function viewHTML() {
  const v = S.view;
  return v === 'read' ? readerView() : v === 'courses' ? coursesView() : v === 'more' ? moreView() : v === 'reports' && G ? reportsView() : v === 'grad' ? gradView() : v === 'home' ? homeView() : G ? colonyView() : homeView();
}
/* remise à zéro (version 2.2.8, demande de Matt du 19/12/2026 : « reprendre tout depuis le début, nouvelle partie, remise à zéro des lectures »).
   Une seule fois par identifiant (S.idx.reset) : lectures et fiches effacées (point de départ vide dans les cours), missions figées oubliées,
   ancien état de Sentinelles oublié, nouvelle partie. Devoirs, sessions de travail, échéances, idées et réglages sont gardés.
   Copie de secours dans S.st.archive (journal, missions, ancien état, partie). */
function applyReset() {
  const id = S.idx && S.idx.reset; if (!id || S.st.resetDone === id) return;
  const keep = a => a.t === 'hw' || a.t === 'hwend' || a.t === 'ws';
  let game = null; try { game = localStorage.getItem(GK); } catch (e) {}
  S.st.archive = {id, at: new Date().toISOString(), log: S.st.log.filter(a => !keep(a)), mis: S.st.mis || {}, snap: S.st.snap || null, game};
  S.st.log = S.st.log.filter(keep); delete S.st.snap; S.st.mis = {};
  S.st.resetDone = id; save();
  try { localStorage.removeItem(GK); } catch (e) {}
  const had = !!G; G = null; S.ctx = null; S.forceFull = true;
  if (typeof Scene !== 'undefined' && Scene.stop) Scene.stop();
  S.sheet = null; if (typeof renderSheet === 'function') renderSheet();
  if (had || S.st.archive.log.length) setTimeout(() => toast(t('reset_done')), 400);
}
/* moments où recharger l'appli gênerait : lecture, fenêtre ou fiche ouverte, texte en cours de saisie, cours écouté */
const busyNow = () => S.view === 'read' || !!S.over || !!S.sheet || !!(typeof AU !== 'undefined' && AU.el && !AU.el.paused) || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
function render() {
  if (S.updPending && !busyNow()) { S.updPending = false; location.reload(); return; }
  applyPrefs();
  const app = $('#app');
  if (!S.key || !S.idx) {
    if (!S.key || S.lockErr) {
      app.innerHTML = lockView(); $('nav.tabs') && $('nav.tabs').remove();
      const lc = $('#lockcv'); if (lc) { const w = lc.clientWidth; lc.width = w * 2; lc.height = Math.round(w * 2 * 0.62); drawPlate(lc, 'cruentatus'); }
      return;
    }
    app.innerHTML = hdr(t('lock_t')) + `<main><section class="card"><p>${esc(S.err || t('opening'))}</p></section></main>`; return;
  }
  applyReset();
  if (G && typeof sdResolveOpen === 'function') sdResolveOpen();
  if (!S.ctx) S.ctx = studyCtx();
  if (!G && !S.over) { openOver('prologue', {}); return; }
  newsNext();                                          // nouvelles de la colonie : un seul écran (game/reward.js)
  const v = S.view;
  if (v === 'colony' && G && $('#cv') && !S.forceFull) { refreshColony(); }
  else {
    S.forceFull = false;
    if (v !== 'colony') Scene.stop();
    app.innerHTML = viewHTML();
    if (v === 'colony' && G) mountScene();
  }
  let nav = $('nav.tabs'); if (!nav) { nav = document.createElement('nav'); nav.className = 'tabs'; document.body.appendChild(nav); }
  const cur = v === 'read' ? S.prev : v;
  const hot = S.idx ? openItems().filter(h => remindOf(h)).length : 0;
  nav.innerHTML = [['colony', 'nav_colony'], ['home', 'nav_today'], ['grad', 'nav_grad'], ['courses', 'nav_courses'], ['reports', 'nav_reports'], ['more', 'nav_more']].map(([k, l]) => `<button class="${cur === k ? 'on' : ''}" data-act="nav" data-v="${k}"><span class="${(k === 'grad' && hot) || (k === 'colony' && (careWaiting() || evWaiting() || defWaiting())) ? 'dot' : ''}">${NAVI[k]}</span>${t(l)}</button>`).join('');
  nav.style.display = v === 'read' ? 'none' : '';
  if (v === 'courses' && S.focusSearch) { const i = $('.search'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } S.focusSearch = false; }
}
/* ---------- événements ---------- */
function fnOpen() {
  const l = lessonToday();
  openOver('lesson', {id: l ? l.id : null, review: !!(l && l.review), ans: {}, fr: false, result: null});
}
function fnCheck() {
  const P = S.over, l = LESSONS.find(x => x.id === P.id);
  if (Object.keys(P.ans).length < 3) { toast(t('fn_answer_all')); return; }
  const score = l.q.reduce((s, q, i) => s + (P.ans[i] === q.c ? 1 : 0), 0), pass = score >= 2;
  const prev = G.lessons[l.id];
  G.lessons[l.id] = {d: gDay(gNow()), score, pass: pass || !!(prev && prev.pass), fr: !!P.usedFr, n: ((prev && prev.n) || 0) + 1};
  let r = null;
  if (pass) r = gEnglish('fn', l.id, {noFr: !P.usedFr, review: !!P.review});
  if (typeof engLevelNote === 'function') engLevelNote(l, score);
  P.result = {score, pass, nec: r ? r.nec : 0, laid: r ? r.laid : 0, q: r && r.q ? r.q : 0, noFr: !P.usedFr};
  gameUpdate(); renderOver();
}
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act;
  if (typeof auAct === 'function' && a.startsWith('au') && auAct(a, el)) return;
  if (typeof bkAct === 'function' && ['bkdl', 'bkok', 'bkno', 'ghon', 'ghnow', 'ghget', 'ghoff'].includes(a)) { if (a !== 'ghoff') S.conf = ''; bkAct(a, el); return; }
  if (a.startsWith('jr')) { if (a !== 'jroff') S.conf = ''; jrAct(a); return; }
  if (!['sent', 'lock', 'letsgo', 'hwend', 'idea_del', 'mine_del', 'refound', 'reloc', 'herdstop'].includes(a)) S.conf = '';
  if (a === 'nav') { if (S.over) { S.over = null; renderOver(); } closeSheet(); S.view = el.dataset.v; S.reader = null; S.res = S.view === 'courses' ? S.res : null; gameUpdate(); render(); window.scrollTo(0, 0); if (Date.now() - (S.chkAt || 0) > CHK_EACH) checkUpdate(); }
  else if (a === 'open') { if (S.over) { S.over = null; renderOver(); } openDoc(el.dataset.id, el.dataset.k, el.dataset.hl ? S.q.trim() : '', el.dataset.ls); }
  else if (a === 'lsgo') lsGo(Number(el.dataset.i));
  else if (a === 'lsdone') lsDone();
  else if (a === 'lsundo') { const R = S.reader, c = R && course(R.id), i = S.st.log.findIndex(x => x.t === 'ls' && c && x.k === c.key && x.n === Number(el.dataset.i) && x.d === today()); if (i >= 0) { S.st.log.splice(i, 1); save(); toast(t('undone')); gameUpdate(); render(); } }
  else if (a === 'ltest') ltOpen(el.dataset.id, Number(el.dataset.i), el.dataset.m);
  else if (a === 'ltans') ltAnswer(Number(el.dataset.j));
  else if (a === 'ltnext') ltNext();
  else if (a === 'chest') { chestOpen(el.dataset.id); gameUpdate(); if (S.over) renderOver(); else render(); }
  else if (a === 'avtag') { if (S.avis) { S.avis.tag = S.avis.tag === el.dataset.v ? '' : el.dataset.v; el.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('primary', b.dataset.v === S.avis.tag)); } }
  else if (a === 'avsave') avisSave();
  else if (a === 'avdel') { S.st.avis = (S.st.avis || []).filter(x => x.id !== el.dataset.i); save(); render(); }
  else if (a === 'bilan') bilanCopy(el.dataset.v === 'share');
  else if (a === 'regime') { G.reg = el.dataset.v; gSave(); toast(t('rg_ok')); if (S.sheet) renderSheet(); refreshColony(); }
  else if (a === 'recruit') { const w = recGo(); toast(w ? t('rc_no_' + w, '') : t('rc_ok')); gSave(); refreshColony(); }
  else if (a === 'flash') fqOpen(el.dataset.k);
  else if (a === 'fqans') fqAnswer(Number(el.dataset.j));
  else if (a === 'fqnext') fqNext();
  else if (a === 'levels') openLevels();
  else if (a === 'notions') openNotions(el.dataset.key);
  else if (a === 'models') openModels();
  else if (a === 'model') { S.over.id = el.dataset.id; renderOver(); overTop(); }
  else if (a === 'modgo') modGo();
  else if (a === 'repgo') repGo();
  else if (a === 'rwgo' || a === 'rwno') rwAct(el, a === 'rwgo');
  else if (a === 'repans') repAnswer(Number(el.dataset.j));
  else if (a === 'repnext') repNext();
  else if (a.startsWith('dr')) drAct(a, el);
  else if (a === 'mycard') openMycard(el.dataset.id);
  else if (a === 'back') history.back();
  else if (a === 'done') act(el.dataset.t, el.dataset.key);
  else if (a === 'hwlist') { S.showHw = !S.showHw; render(); }
  else if (a === 'hwdone') hwSession(el.dataset.id, Number(el.dataset.min));
  else if (a === 'hwend') { const id = el.dataset.id; if (S.conf !== 'hwend:' + id) { S.conf = 'hwend:' + id; return render(); } S.conf = ''; hwFinish(id); }
  else if (a === 'undo') undo(el.dataset.t, el.dataset.key);
  else if (a === 'fs') { S.st.prefs.fs = Math.max(14, Math.min(24, S.st.prefs.fs + Number(el.dataset.d))); save(); applyPrefs(); if (S.view === 'more') render(); }
  else if (a === 'theme') { const dark = document.documentElement.dataset.theme === 'dark'; S.st.prefs.theme = dark ? 'light' : 'dark'; save(); applyPrefs(); }
  else if (a === 'settheme') { S.st.prefs.theme = el.dataset.v; save(); render(); }
  else if (a === 'lang' || a === 'setlang') { S.st.prefs.lang = a === 'setlang' ? el.dataset.v : (lang() === 'en' ? 'fr' : 'en'); save(); S.forceFull = true; if (S.over) renderOver(); if (S.sheet) renderSheet(); render(); }
  else if (a === 'update') checkUpdate(true);
  else if (a === 'fetch') fetchAll();
  else if (a === 'install' && S.inst) { S.inst.prompt(); try { await S.inst.userChoice; } catch (err) {} S.inst = null; render(); }
  else if (a === 'lock') {
    if (S.conf !== 'lock') { S.conf = 'lock'; return render(); }
    S.conf = ''; S.st.k = ''; save(); S.key = null; S.idx = null; S.lockErr = ''; render();
  }
  /* jeu */
  else if (a === 'closesheet') { if (!(el.classList.contains('sheet-bg') && sceneRetap(e))) closeSheet(); }
  else if (a === 'deep') Scene.dive();
  else if (a === 'setgfx') { S.st.prefs.gfx = el.dataset.v; save(); Scene.reset(); S.forceFull = true; render(); }
  else if (a === 'closeover' && S.over && S.over.kind === 'sudden' && (S.over.phase === 'q' || S.over.phase === 'fb') && S.conf !== 'sdquit') { S.conf = 'sdquit'; toast(t('sd_quit_c')); }
  else if (a === 'sudden') openSudden(el.dataset.id);
  else if (a === 'sdteam') { S.over.team = Number(el.dataset.n); renderOver(); }
  else if (a === 'sdgo') sdStart();
  else if (a === 'sdans') sdAnswer(Number(el.dataset.j));
  else if (a === 'sdnext') sdNext();
  else if (a === 'closeover') { if (S.over && S.over.kind === 'battle') { S.scout = null; Battle.stop(); } history.back(); }
  else if (a === 'dig') { const r = gStartBuild(el.dataset.id); if (r.ok) { toast(t('dig_started')); gSave(); closeSheet(); render(); } else renderSheet(); }
  else if (a === 'jobs') openSheet('jobs', {});
  else if (a === 'jobd') { setJob(el.dataset.job, jobCount(el.dataset.job) + Number(el.dataset.d)); if (el.closest('#gcards')) refreshColony(); }
  else if (a === 'majpost') { G.majorPost = el.dataset.v; gSave(); renderSheet(); Scene.update(sceneModel()); }
  else if (a === 'fightd') { const maxF = Math.max(1, workers() - 2); S.fighters = Math.max(1, Math.min(maxF, (S.fighters || 1) + Number(el.dataset.d))); renderSheet(); }
  else if (a === 'reslegend') openSheet('res', {});
  else if (a === 'tilehelp') openSheet('tile', {k: el.dataset.k});
  else if (a === 'peek') { S.peek = !S.peek; peekHint(); if (!el.closest('#sheet') && !el.closest('#over')) render(); }
  else if (a === 'idea_add') ideaAdd();
  else if (a === 'ics') icsExport(el.dataset.id);
  else if (a === 'wsdo') wsDo();
  else if (a === 'wsper') { S.st.wsn = Math.max(1, Math.min(7, wsCfg() + Number(el.dataset.d))); save(); render(); }
  else if (a === 'estplus') { const id = el.dataset.id; S.st.estx = S.st.estx || {}; S.st.estx[id] = (S.st.estx[id] || 0) + 30; save(); toast(t('g_more_ok')); render(); }
  else if (a === 'seen') { const h = hwById(el.dataset.id); if (h && h.due) { const n = daysTo(h); (S.st.seen = S.st.seen || {})[h.id] = {lvl: n <= 2 ? 2 : 7, due: h.due}; save(); render(); } }
  else if (a === 'mine_del') { const id = el.dataset.id; if (S.conf !== 'mdel:' + id) { S.conf = 'mdel:' + id; return render(); } S.conf = ''; S.st.mine = (S.st.mine || []).filter(h => h.id !== id); save(); gameUpdate(); render(); }
  else if (a === 'ideaquick') openSheet('idea', {});
  else if (a === 'idea_done') { const it = (S.st.ideas || [])[Number(el.dataset.i)]; if (it) { it.done = !it.done; save(); render(); } }
  else if (a === 'idea_del') { if (S.conf === 'idea' + el.dataset.i) { S.st.ideas.splice(Number(el.dataset.i), 1); S.conf = ''; save(); } else S.conf = 'idea' + el.dataset.i; render(); }
  else if (a === 'idea_copy') ideaCopy(el.dataset.v === 'share');
  else if (a === 'diet') { G.diet = el.dataset.v; gSave(); renderSheet(); }
  else if (a === 'guide') openOver('guide', {id: null});
  else if (a === 'best') { if (S.over && S.over.kind === 'best') { S.over.id = null; renderOver(); } else { closeSheet(); openOver('best', {id: null}); } }
  else if (a === 'bestid') { S.over.id = el.dataset.id; renderOver(); overTop(); }
  else if (a === 'repair') { const r = repair(el.dataset.id); toast(r.ok ? t('th_repaired') : t(r.why === 'P' ? 'miss_P' : 'miss_F')); gSave(); render(); }
  else if (a === 'repseen') { G.th.unseen = 0; gSave(); render(); }
  else if (a === 'hibcancel') { G.hib.plan = null; gSave(); render(); }
  else if (a === 'guideid') { S.over.id = el.dataset.id; renderOver(); overTop(); }
  else if (a === 'journal') openOver('journal', {});
  else if (a === 'fn') fnOpen();
  else if (a === 'fnfr') { S.over.fr = !S.over.fr; if (S.over.fr) S.over.usedFr = true; renderOver(); }
  else if (a === 'fnans') { S.over.ans[el.dataset.q] = Number(el.dataset.i); renderOver(); }
  else if (a === 'fncheck') fnCheck();
  else if (a === 'msvoc') vocOpen();
  else if (a === 'listen') openOver('listen', {});
  else if (a === 'map') openOver('map', {z: null, team: 2});
  else if (a === 'mapz') { S.over.z = el.dataset.id; renderOver(); }
  else if (a === 'brood') { S.sheet = {kind: 'brood', id: Number(el.dataset.id)}; renderSheet(); }
  else if (a === 'care') {
    const r = careDo(Number(el.dataset.id), el.dataset.k); if (r.ok && !r.born && S.view === 'colony') Scene.spark(Number(el.dataset.id), el.dataset.k === 'h');
    if (!r.ok) { toast(t('care_why_' + r.why)); renderSheet(); return; }
    pendingToasts.push(r.msg); if (r.born) closeSheet();
    gSave(); gameUpdate(); render(); if (S.sheet) renderSheet();
  }
  else if (a === 'defend') openDefend();
  else if (a === 'dfgo') defGo();
  else if (a === 'dfans') defAnswer(Number(el.dataset.j));
  else if (a === 'dfnext') defNext();
  else if (a === 'evgo') { const r = evChoose(el.dataset.c, gNow()); if (r.ok) { gSave(); toast(t('ev_done', whenAt(r.end))); } else toast(t('ev_no_' + r.why)); render(); }
  else if (a === 'evseen') { for (const r of G.evt.rep) if (r.id === el.dataset.id) r.seen = 1; gSave(); render(); }
  else if (a === 'careall') { S.careAll = true; if (S.view === 'reports') render(); else { closeSheet(); S.view = 'reports'; S.rtab = 'colony'; S.reader = null; gameUpdate(); render(); window.scrollTo(0, 0); } }
  else if (a === 'bpos') { if (setBpos(el.dataset.v)) { gSave(); refreshColony(); } }
  else if (a === 'herdgo') { const r = herdStart(el.dataset.id); if (r.ok) { gSave(); toast(t('hd_started')); renderOver(); } else toast(t('hd_why_' + r.why, herdMax())); }
  else if (a === 'herdstop') { const k = 'herd:' + el.dataset.id; if (S.conf !== k) { S.conf = k; return renderOver(); } S.conf = ''; herdStop(el.dataset.id); gSave(); renderOver(); }
  else if (a === 'mapteam') { S.over.team = Number(el.dataset.n); renderOver(); }
  else if (a === 'expgo') { const r = expStart(el.dataset.id, S.over.team); if (r.ok) { gSave(); toast(t('exp_sent')); S.over = null; renderOver(); S.forceFull = true; gameUpdate(); render(); } else toast(t('exp_why_' + r.why)); }
  else if (a === 'reloc') { if (S.conf !== 'reloc') { S.conf = 'reloc'; return renderOver(); } S.conf = ''; const r = relocate(el.dataset.id); if (r.ok) { gSave(); toast(t('reloc_done')); S.over = null; renderOver(); S.forceFull = true; gameUpdate(); render(); } else toast(t('reloc_why_' + r.why, RELOC.w, RELOC.days)); }
  else if (a === 'coll') openOver('coll', {id: null});
  else if (a === 'ants') { closeSheet(); if (S.over) { S.over = {kind: 'ants', sort: (S.over.kind === 'ants' && S.over.sort) || 'rank'}; renderOver(); overTop(); } else openOver('ants', {sort: 'rank'}); }
  else if (a === 'ant') { closeSheet(); if (S.over) { S.over = {kind: 'ant', id: el.dataset.id}; renderOver(); overTop(); } else openOver('ant', {id: el.dataset.id}); }
  else if (a === 'antfav') { G.fav = G.fav || {}; if (G.fav[el.dataset.id]) delete G.fav[el.dataset.id]; else G.fav[el.dataset.id] = 1; gSave(); renderOver(); if (S.sheet) renderSheet(); }
  else if (a === 'antsort') { S.over.sort = el.dataset.v; renderOver(); }
  else if (a === 'memorial') { closeSheet(); if (S.over) { S.over = {kind: 'memorial'}; renderOver(); overTop(); } else openOver('memorial', {}); }
  else if (a === 'collid') { S.over.id = el.dataset.id || null; renderOver(); overTop(); }
  else if (a === 'vocans') { if (S.over && !S.over.res) { S.over.ans[el.dataset.q] = Number(el.dataset.i); renderOver(); } }
  else if (a === 'voccheck') vocCheck();
  else if (a === 'feat' || a === 'fraise' || a === 'fraiseall') {
    const n = fDecide(a === 'feat', a === 'fraiseall');
    if (n) { gSave(); toast(a === 'feat' ? t('f_ate', G.name, lang() === 'fr' ? String(F_EAT).replace('.', ',') : F_EAT) : t('f_raised', n)); }
    gameUpdate(); render();
  }
  else if (a === 'fopen') {
    if (fOpen()) { gSave(); if (S.over && (S.over.kind === 'story' || S.over.kind === 'news')) { S.over = null; renderOver(); } toast(t('f_opened')); S.forceFull = true; gameUpdate(); render(); }
  }
  else if (a === 'majord') { const r = majOrder(); if (r.ok) { gSave(); toast(t('maj_ok')); } else toast(t('maj_why_' + r.why)); gameUpdate(); render(); }
  else if (a === 'refound') { if (S.conf !== 'refound') { S.conf = 'refound'; return render(); } S.conf = ''; refound(); }
  else if (a === 'keepold') { G.f.oldSeen = 1; gSave(); render(); }
  else if (a === 'letsgo') {
    if (S.conf !== 'letsgo') { S.conf = 'letsgo'; return render(); }
    S.conf = ''; const r = gEnglish('go'); if (r) engXP(2); gSave();
    if (r) toast(r.q ? t('f_strength_toast', Math.round(r.q), G.name) : t('nectar_toast', r.nec) + (r.laid ? ' · ' + t('laid_toast', G.name, r.laid) : ''));
    gameUpdate(); render();
  }
  else if (a === 'boss') { S.scout = null; S.tactic = 'hold'; S.fighters = null; openSheet('boss', {id: el.dataset.id}); }
  else if (a === 'scout') { const B = BOSSES[S.sheet.id], i = Number(el.dataset.i); S.scout = {ans: i, ok: i === B.scout.c}; renderSheet(); }
  else if (a === 'tactic') { S.tactic = el.dataset.v; renderSheet(); }
  else if (a === 'fight') {
    const id = el.dataset.id, r0 = bossReady(id); if (!r0.ok) return;
    const res = gFight(id, S.tactic || 'hold', S.fighters || 3, {trail: S.ctx.trail, scout: S.scout && S.scout.ok, en: lang() === 'en'});
    gSave(); S.sheet = null; renderSheet();
    openOver('battle', {id, res});
  }
  else if (a === 'bskip') Battle.skip();
  else if (a === 'rtab') { S.rtab = el.dataset.v; render(); }
});
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-form]'); if (!f) return;
  e.preventDefault();
  if (f.dataset.form === 'unlock') { const p = f.pass.value; if (p.trim()) unlock(p); }
  if (f.dataset.form === 'mine') {
    const title = (f.title.value || '').trim(); if (!title) return;
    (S.st.mine = S.st.mine || []).push({id: 'm-' + rid(), kind: f.kind.value, mat: (f.mat.value || '').trim(), title, detail: (f.detail.value || '').trim(), due: f.due.value || null, est: Math.max(0, Math.min(1200, Math.round(+(f.est && f.est.value) || 0))), from: today(), ord: 100 + S.st.mine.length});
    save(); toast(t('g_added')); gameUpdate(); render();
  }
  if (f.dataset.form === 'site') {
    const v = (f.querySelector('input[name=site]:checked') || {}).value; if (!SITES[v]) return;
    G.site = v; G.siteChosen = true; gLog('site', `The colony settles for good: ${SITES[v].name.en.toLowerCase()}.`, `La colonie s’installe pour de bon : ${SITES[v].name.fr.toLowerCase()}.`); gSave(); S.forceFull = true; render(); return;
  }
  if (f.dataset.form === 'hib') {
    const r = hibPlan(f.from.value, Number(f.days.value));
    toast(r.ok ? t('hib_planned') : t('hib_err_' + r.why)); if (r.ok) gSave(); render(); return;
  }
  if (f.dataset.form === 'queen') {
    const n = (f.qn.value || '').trim().slice(0, 24) || 'Cruenta';
    G = newGame(n, (f.querySelector('input[name=site]:checked') || {}).value || 'stone'); G.prologue = true; delete S.st.deathNote;
    for (const k of ((S.st.kept || {}).best || [])) G.best[k] = G.best[k] || {n: 0, first: gNow()};
    /* ce qui a été appris passe d'une colonie à l'autre : Field Notes, records de mort subite, série d'anglais */
    const C = S.st.carry; if (C) { if (C.lessons) G.lessons = C.lessons; if (C.sd) G.sd = C.sd; if (C.eng) G.eng = C.eng; delete S.st.carry; }
    save();
    // une colonie démarre sans phéromone : l'historique de révision est gardé, mais rien n'est crédité après coup (aussi pour la nouvelle partie de la 2.4)
    for (const e of studyCtx().events) G.led[e.id] = {p: 0, d: e.d, pre: 1};
    gLog('start', G.f.skip ? `${n} and her eight daughters, under the stone.` : `${n}, alone under the stone.`, G.f.skip ? `${n} et ses huit filles, sous la pierre.` : `${n}, seule sous la pierre.`); gSave();
    S.over = null; renderOver(); history.replaceState(null, ''); S.view = 'colony'; S.forceFull = true; gameUpdate(); render();
  }
});
let searchT = 0;
document.addEventListener('input', e => {
  if (e.target.dataset.in === 'search') {
    const q = e.target.value; S.q = q; clearTimeout(searchT);
    searchT = setTimeout(() => { S.focusSearch = true; search(q); }, 280);
  }
  if (e.target.dataset.in === 'idea') S.ideaDraft = e.target.value;
  if (e.target.dataset.in === 'avis' && S.avis) S.avis.txt = e.target.value;
});
/* postes : on tape le nombre de fourmis. Une fourmi retirée d'un poste devient libre (réserve) ; une fourmi ajoutée
   vient d'abord des libres, puis du poste le plus garni : rien ne bloque. */
function setJob(j, n) {
  const w = workers(), cnt = Object.fromEntries(JOBS.map(x => [x, jobCount(x)]));
  n = Math.max(0, Math.min(w, Math.round(Number(n) || 0)));
  let need = n - cnt[j], idle = w - JOBS.reduce((s, x) => s + cnt[x], 0);
  cnt[j] = n;
  if (need > 0) { const fromIdle = Math.min(idle, need); need -= fromIdle;
    while (need > 0) { const x = JOBS.filter(y => y !== j && cnt[y] > 0).sort((p, q) => cnt[q] - cnt[p])[0]; if (!x) break; cnt[x]--; need--; } }
  JOBS.forEach(x => { G.jobs[x] = w ? cnt[x] / w * 100 : 0; });
  gSave(); refreshJobs(); Scene.update(sceneModel());
}
document.addEventListener('change', e => {
  if (e.target.dataset && e.target.dataset.in === 'bkfile' && e.target.files && e.target.files[0] && typeof bkPick === 'function') { bkPick(e.target.files[0]); e.target.value = ''; return; }
  if (e.target.dataset && e.target.dataset.jobn) setJob(e.target.dataset.jobn, e.target.value);
  if (e.target.hasAttribute && e.target.hasAttribute('data-fighters')) { const maxF = Math.max(1, workers() - 2); S.fighters = Math.max(1, Math.min(maxF, Math.round(Number(e.target.value) || 1))); renderSheet(); }
});
let scrollT = 0;
window.addEventListener('scroll', () => {
  if (S.view !== 'read' || !S.reader) return;
  const h = document.documentElement, pb = $('.pbar');
  if (pb) pb.style.width = Math.min(100, Math.round(100 * h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight))) + '%';
  clearTimeout(scrollT); scrollT = setTimeout(() => { if (S.reader) { S.st.pos[S.reader.id + ':' + S.reader.kind + (S.reader.ls >= 0 ? ':' + S.reader.ls : '')] = Math.round(window.scrollY); save(); } }, 400);
}, {passive: true});
window.addEventListener('popstate', () => {
  if (S.over && S.over.kind !== 'prologue') { if (S.over.kind === 'battle') Battle.stop(); S.over = null; renderOver(); S.forceFull = S.view === 'colony'; render(); return; }
  if (S.sheet) { closeSheet(); return; }
  if (S.view === 'read') closeDoc();
});
window.addEventListener('online', () => { render(); if (S.idx) { checkUpdate(); fetchAll(); jrSend(); } });
window.addEventListener('offline', () => render());
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.inst = e; if (S.idx && S.view === 'home') render(); });
window.addEventListener('resize', () => { if (S.view === 'colony') { Scene.resize(); } });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyPrefs());
/* l'appli reste ouverte plusieurs jours en arrière-plan : au retour, on cherche aussi les questions et les cours du matin */
document.addEventListener('visibilitychange', () => { if (document.hidden || !S.idx) return; gameUpdate(); render(); if (Date.now() - (S.chkAt || 0) > 18e5 && !busyNow()) checkUpdate(); });
setInterval(() => { if (S.view === 'colony') liveTick(); }, 1000);
setInterval(() => { if (S.idx && G && !document.hidden) { gameUpdate(); if (S.view === 'colony' && !S.over) refreshColony(); } }, 60000);

/* ---------- démarrage ---------- */
(async function boot() {
  gLoad(); applyPrefs(); prune();
  if ('serviceWorker' in navigator) {
    const hadCtl = !!navigator.serviceWorker.controller;
    /* écouter avant d'enregistrer : une nouvelle version peut s'activer avant la fin de register() ;
       pendant une lecture ou une fenêtre ouverte, on recharge seulement au retour (render) */
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // première installation : on met à jour l'écran du jour seulement (jamais l'écran de mot de passe en cours de saisie)
      if (!hadCtl) { if (S.key && S.idx && S.view === 'home' && !S.over) render(); return; }
      if (reloaded) return;
      if (!busyNow()) { reloaded = true; location.reload(); } else S.updPending = true;
    });
    try {
      /* on cherche soi-même une nouvelle version : à l'ouverture, au retour dans l'appli, au retour du réseau. Le navigateur
         repousse sa vérification tant que la colonie est animée : la scène s'arrête donc le temps (court) de l'installer */
      const r = await navigator.serviceWorker.register('sw.js'); let seen = hadCtl ? 0 : Date.now();
      const seek = async () => {
        if (navigator.onLine === false || Date.now() - seen < 18e5) return; seen = Date.now();
        try {
          const v = ((await (await fetch('sw.js?t=' + seen, {cache: 'no-store'})).text()).match(/sp-shell-[0-9a-f]+/) || [])[0];
          if (!v || (await caches.keys()).includes(v)) return;
          Scene.hold(true); try { await Promise.race([r.update(), new Promise(ok => setTimeout(ok, 9000))]); } finally { Scene.hold(false); }
        } catch (e) { seen = 0; }
      };
      seek(); document.addEventListener('visibilitychange', () => { if (!document.hidden) seek(); }); window.addEventListener('online', seek);
    } catch (e) {}
  }
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
  try { await document.fonts.load('16px "EB Garamond"'); await document.fonts.load('italic 16px "EB Garamond"'); await document.fonts.load('16px "IM Fell English"'); } catch (e) {}
  if (S.st.k) await openIndex(); else render();
  if (S.idx) { gameUpdate(); render(); }
})();
