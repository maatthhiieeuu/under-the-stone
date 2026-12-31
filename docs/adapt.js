'use strict';
/* Under the Stone — adaptation des questions (version 3.3, demande de Matt du 29/12/2026).
   Une notion = une question de la banque, avec plusieurs formulations. Une seule mémoire (S.st.fam) sert à la défense, aux
   tests de leçon, aux rappels, aux questions éclair et à la mort subite :
   1. une erreur ouvre un écart : la notion revient le lendemain, puis 3 et 7 jours plus tard (memo.js), jamais avec les mêmes mots ;
   2. trois questions différentes réussies à un niveau : les suivantes sont plus dures ;
   3. chaque cours a un niveau (fragile, moyen, bon, exceptionnel) et les questions vont d'abord aux cours les plus faibles :
      moyen partout, puis bon partout, puis exceptionnel partout.
   Les formulations viennent de data/live (tools/live.py) : « base », écrite pour toute la banque, et « day », refaite chaque
   matin d'après le journal des réponses (journal.js). */
const AD_NEED = [0, 3, 3, 3, 5], AD_PTS = [0, 1, 1, 2, 2], AD_GAIN = [0, 10, 15, 25];
const LIVE = {o: {}, alt: {}, ex: {}, off: {}, note: {}, add: {}, cards: [], mod: [], msg: null, first: [], v: null};
const famOf = id => (S.st.fam || {})[id] || null;
const adBox = id => (S.st.box || {})[id] || null;

/* ---------- formulations : chargées une fois par version, gardées hors ligne ---------- */
let LIVE_P = Promise.resolve(false), AD_P = null;
function liveSync(meta) { return LIVE_P = LIVE_P.then(() => liveGet((meta && meta.q) || S.st.qv)).catch(() => false); }
async function liveGet(w) {
  if (!w || !S.key || (LIVE.v && LIVE.v.base === w.base && LIVE.v.day === w.day && LIVE.v.mod === w.mod)) return false;
  const d = {};
  for (const f of ['base', 'day', 'mod']) if (w[f]) d[f] = await getEnc(`data/live/${f}.enc?v=${w[f]}`);
  for (const k of ['o', 'alt', 'ex', 'off', 'note', 'add']) LIVE[k] = {};
  LIVE.cards = []; LIVE.msg = null; LIVE.first = []; LIVE.mod = (d.mod && d.mod.cards) || [];
  for (const f of ['base', 'day']) {
    const x = d[f]; if (!x) continue;
    for (const k of ['o', 'ex', 'off', 'note']) Object.assign(LIVE[k], x[k] || {});
    for (const k of ['alt', 'add']) for (const id in x[k] || {}) LIVE[k][id] = (LIVE[k][id] || []).concat(x[k][id]);
    LIVE.cards = LIVE.cards.concat(x.cards || []); if (x.msg) LIVE.msg = x.msg; if (x.first) LIVE.first = x.first;
  }
  /* 3.3.2 : un cours mis en tête prend effet le jour même, tant que rien n'est encore fait aujourd'hui */
  const fk = LIVE.first.join();
  if (fk !== (S.st.fk || '')) { S.st.fk = fk; const d0 = today(); if (S.st.mis && S.st.mis[d0] && !S.st.log.some(a => a.d === d0)) delete S.st.mis[d0]; }
  LIVE.v = w; S.st.qv = w; save();
  try {
    const cache = await caches.open('sp-data'), keep = ['base', 'day', 'mod'].map(f => `/data/live/${f}.enc?v=${w[f]}`);
    for (const r of await cache.keys()) { const u = new URL(r.url); if (u.pathname.includes('/data/live/') && !keep.some(k => (u.pathname + u.search).endsWith(k))) await cache.delete(r); }
  } catch (e) {}
  return true;
}
/* avant toute question : l'ancien historique repris une fois, et les formulations gardées dans le téléphone */
const adReady = () => AD_P || (AD_P = (async () => {
  await adMigrate(); await liveSync();
  /* tout premier lancement en ligne : la première série attend les formulations, 4 secondes au plus */
  if (!LIVE.v && navigator.onLine !== false) await Promise.race([getJSON('data/meta.json').then(liveSync).catch(() => 0), sleep(4000)]);
  await noMigrate(); await noRelink();
})());
/* jusqu'à la 3.2, seule la date était gardée par question. Résultats connus depuis la 3.1 (28/12/2026) : avant, on ne sait pas (−1) */
async function adMigrate() {
  if (S.st.fam) return;
  const F = {}, miss = S.st.miss || {}, box = S.st.box || {}, seen = S.st.fqs || {}, by = {};
  for (const id of new Set([...Object.keys(seen), ...Object.keys(miss), ...Object.keys(box)])) { const k = id.split('|')[0]; if (byKey(k)) (by[k] = by[k] || []).push(id); }
  for (const k in by) {
    let body; try { body = await text(byKey(k)); } catch (e) { continue; }
    for (const id of by[k]) {
      const q = (body.quiz || [])[+id.split('|')[1]], b = box[id]; if (!q) continue;
      const d = seen[id] || miss[id] || addDays(today(), -1), bad = !!miss[id] || !!(b && !b.n);
      F[id] = {r: bad ? 0 : b || d >= '2026-12-28' ? 1 : -1, s: 0, x: bad || b ? 1 : 0, l: q.lv, o: qSig(q.q), d, f: 'o', u: {o: d}, ...(bad || b ? {xd: miss[id] || d, pf: 'o'} : {})};
    }
  }
  S.st.fam = F; delete S.st.fqs; delete S.st.miss; save();
}

/* ---------- la banque d'un cours et les formulations d'une notion ---------- */
const qSig = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
function bank(c, body) {
  const Q0 = (body && body.quiz) || [], Q = Q0.map((q, n) => ({...q, id: c.key + '|' + n, key: c.key})).concat((LIVE.add[c.key] || []).map(q => ({...q, id: c.key + '|' + q.i, key: c.key})), drBank(c.key, body && body.cards, body && body.glo));
  const F = S.st.fam || {}, B = S.st.box || {}, pre = c.key + '|', drop = id => { delete F[id]; delete B[id]; };
  /* autre question à la même place : son historique ne compte plus (« was » : la même question, mieux écrite) */
  for (const q of Q) { const h = F[q.id]; if (h && h.o && h.o !== qSig(q.q) && !(q.was || []).includes(h.o)) drop(q.id); }
  if (Q0.length) for (const id of Object.keys(F).concat(Object.keys(B))) if (id.startsWith(pre) && /^\d+$/.test(id.slice(pre.length)) && +id.slice(pre.length) >= Q0.length) drop(id);
  /* fiche retirée ou sigle disparu : son exercice aussi */
  if (body && body.cards) { const has = new Set(Q.map(q => q.id)); for (const id of Object.keys(F).concat(Object.keys(B))) if (id.startsWith(pre) && /^[dos]:/.test(id.slice(pre.length)) && !has.has(id)) drop(id); }
  return Q;
}
/* une formulation est liée au début de la question d'origine : si le cours a été réécrit, elle ne sert plus */
const liveOk = q => !LIVE.o[q.id] || q.q.startsWith(LIVE.o[q.id]);
function adForms(q) {
  if (q.dr) return q.ks.map(k => ({k, q: q.q, a: []}));
  const on = liveOk(q), o = {k: 'o', q: q.q, a: q.a, ex: (on && LIVE.ex[q.id]) || q.ex};
  const A = (q.alt || []).map((v, i) => ({k: 'c' + i, ...v})).concat(on ? LIVE.alt[q.id] || [] : []);
  return on && LIVE.off[q.id] && A.length ? A : q.lv > 3 ? [o].concat(A) : A.concat([o]);
}
/* jamais deux fois de suite la même : d'abord une formulation jamais vue (la plus récente), sinon la plus ancienne */
function adForm(q, force) {
  const F = adForms(q), h = famOf(q.id), f = force && F.find(x => x.k === force); if (f) return f;
  if (!h || !h.d || F.length < 2) return F[0];
  const u = h.u || {};
  return F.filter(x => x.k !== h.f).sort((a, b) => (u[a.k] || '').localeCompare(u[b.k] || '') || (b.t || '').localeCompare(a.t || ''))[0];
}
/* la question prête à poser : réponses mélangées, ord = place de chaque réponse dans la banque (0 : la bonne) */
function adAsk(q, seed, force) {
  if (q.dr) return drAsk(q, seed, force);
  const f = adForm(q, force), h = famOf(q.id), o = shuffled(f.a.map((x, j) => ({x, j})), seed + q.id + f.k).map(y => y.a), b = q.key && adBox(q.id);
  return {id: q.id, key: q.key, lv: q.lv, ls: q.ls, no: q.no || '', o: qSig(q.q), f: f.k, q: f.q, ex: f.ex || q.ex || '', note: LIVE.note[q.id] && liveOk(q) ? LIVE.note[q.id] : '',
    opts: o.map(y => y.x), ord: o.map(y => y.j), good: o.findIndex(y => y.j === 0), re: b && h && h.xd ? {d: h.xd, w: h.pf !== f.k} : null};
}

/* ---------- niveau d'un cours ---------- */
function adStat(key) {
  const R = [0, 0, 0, 0, 0], F = S.st.fam || {}, B = S.st.box || {}, pre = key + '|', gaps = Object.keys(B).filter(id => id.startsWith(pre)); let n = 0, ko = 0;
  for (const id in F) if (F[id].r >= 0 && id.startsWith(pre)) { n++; if (F[id].r) R[F[id].l]++; else ko++; }
  /* exceptionnel : cinq cas difficiles réussis, et aucune notion du cours ratée la dernière fois */
  const pal = R[4] >= AD_NEED[4] && !ko ? 3 : R[4] >= AD_NEED[4] || R[3] >= AD_NEED[3] ? 2 : R[2] >= AD_NEED[2] ? 1 : 0;
  const low = gaps.filter(id => F[id] && F[id].l <= 2 && F[id].r !== 1).length;
  return {n, ko, R, pal, gaps, W: pal ? Math.min(4, pal + 2) : low >= 2 ? 1 : 2};      // deux écarts sur les bases : on y revient un moment
}
const adPal = key => adStat(key).pal;
const adRead = () => { const st = S.ctx ? S.ctx.st : effective(); return S.idx.courses.filter(c => c.nq && st.read[c.key]); };
/* palier visé partout : 1 moyen, 2 bon, 3 exceptionnel */
const adTarget = (R = adRead()) => R.length ? Math.min(3, Math.min(...R.map(c => adPal(c.key))) + 1) : 1;
const lvStars = n => '★'.repeat(n) + '☆'.repeat(Math.max(0, 4 - n));

/* ---------- choix des questions : la plus petite note passe d'abord ---------- */
function adRank(q, W) {
  const h = famOf(q.id), d = today(), b = adBox(q.id), n = q.no ? noState(q.key + '|' + q.no) : '', r = q.no ? noRec(q.key + '|' + q.no) : null;
  /* niveau visé : celui du cours, plus bas pour une notion ratée ou nouvelle, plus haut après deux ou trois réussites (3.4) */
  const T = !n ? W : Math.max(1, Math.min(4, W + (n === 'bad' ? -1.5 : n === 'new' ? -0.5 : Math.min(1, ((r && r.s) || 0) * 0.5 - 0.5))));
  let s = 3 * Math.abs(q.lv - T) + (q.lv < T ? 0.5 : 0) + ({bad: -6, new: -2, ok: 4, top: 7}[n] || 0);
  if (h && h.d === d) s += 100;                                      // déjà posée aujourd'hui : en dernier recours
  if (b) s += b.due <= d ? -20 + 5 * b.n : 8;                        // écart à refaire aujourd'hui, jamais corrigé d'abord ; sinon, attendre sa date
  if (!h || !h.d) s -= 5;                                            // jamais posée : pour couvrir tout le cours
  else if (h.r === 1) s += Math.max(0, 3 - diffDays(h.d, d) / 4);
  return s;
}
function adSort(L, W, seed) {
  const w = typeof W === 'function' ? W : () => W;
  return shuffled(L, seed).map(o => ({q: o.a, s: adRank(o.a, w(o.a))})).sort((a, b) => a.s - b.s).map(x => x.q);
}

/* les n premières, avec au plus g écarts (les autres écarts seulement s'il manque des questions) */
function adTake(L, n, g) {
  const out = [], N = new Set(); let k = 0;
  /* une question par notion tant qu'il en reste : la série couvre le plus de terrain possible */
  for (const q of L) { if (out.length >= n) break; if (q.no && N.has(q.no)) continue; if (adBox(q.id)) { if (k >= g) continue; k++; } out.push(q); if (q.no) N.add(q.no); }
  for (const q of L) { if (out.length >= n) break; if (out.includes(q)) continue; if (adBox(q.id)) { if (k >= g) continue; k++; } out.push(q); }
  for (const q of L) { if (out.length >= n) break; if (!out.includes(q)) out.push(q); }
  return out;
}

/* ---------- une réponse, d'où qu'elle vienne ---------- */
function qDone(q, j, ctx) {
  const ok = j === q.good, d = today(), key = q.key || '', F = S.st.fam || (S.st.fam = {}), A = key ? adStat(key) : null, b0 = adBox(q.id);
  const h = F[q.id] || (F[q.id] = {s: 0, x: 0, u: {}}), rep = ctx === 'c', l0 = h.r === 0 ? h.l : 0; if (!ok && q.opts && !q.mine) q.mine = q.opts[j] || '';
  /* reprise juste après une erreur : elle aide à comprendre, elle ne compte ni comme réussite ni comme nouvelle erreur */
  if (!rep || (ok && h.xd !== d)) { h.r = ok ? 1 : 0; h.s = ok ? h.s + 1 : 0; }
  h.l = h.r === 0 && l0 ? Math.min(l0, q.lv) : q.lv;                 // un écart garde le niveau le plus simple où il s'est ouvert
  if (q.f === 'ord' && !rep) h.os = ok ? (h.os || 0) + 1 : 0;          // liste remise dans l'ordre : la prochaine sera complète
  h.o = q.o; h.d = d; h.f = q.f || 'o'; (h.u = h.u || {})[h.f] = d; h.n = (h.n || 0) + 1;
  if (!ok && !rep) { h.x++; h.p = q.ord ? q.ord[j] : j; h.pf = h.f; h.xd = d; }
  if (key && !rep) qNote(q.id, key, q.lv, ok);
  noNote(q, ok, ctx); jrAdd(q, j, ctx);
  const b1 = adBox(q.id), m = [];
  if (key) {
    if (rep) { if (ok) m.push(t('rp_ok')); } else if (!ok) m.push(t('ad_back', fmtD(b1.due))); else if (b0 && !b1) m.push(t('ad_closed')); else if (b1 && b1.n) m.push(t('ad_step', b1.n, BOX_GAP.length, fmtD(b1.due)));
    const B = adStat(key);
    if (B.pal > A.pal) {
      m.push(`<b>${t('ad_pal', esc(key), t('ad_p' + B.pal))}</b>`);
      for (let n = A.pal + 1; n <= B.pal; n++) if (!S.st.log.some(a => a.t === 'pal' && a.k === key && a.n === n)) S.st.log.push({id: rid(), t: 'pal', k: key, n, d, ts: Date.now(), en: lang() === 'en'});
    }
    if (B.W > A.W && ok) m.push(t('ad_harder')); else if (B.W < A.W && B.W === 1) m.push(t('ad_easier'));
  }
  q.msg = m.join(' '); S.qId = null; save(); return ok;
}
/* chronomètre d'une question : du premier affichage à la réponse */
function qSeen(id) { if (S.qId !== id) { S.qId = id; S.qAt = Date.now(); } }
const adHead = q => q.re ? `<p class="again">↻ ${t(q.re.w ? 'ad_again' : 'ad_same', fmtD(q.re.d))}</p>` : '';
const adFoot = q => (q.note ? `<p class="adnote"><b>${t('ad_note')}</b> ${esc(q.note)}</p>` : '') + (q.msg ? `<p class="admsg">${q.msg}</p>` : '');
const lsBtn = q => { const c = byKey(q.key); return c && q.ls >= 0 && q.ls < nLs(c) ? `<button class="btn small" data-act="open" data-id="${c.id}" data-k="cc" data-ls="${q.ls}">${t('nv_read', q.ls + 1)}</button>` : ''; };
const badList = L => L.length ? `<h3>${t('df_review')}</h3><ul class="dfrev">${L.map(q => `<li><b>${esc(q.q)}</b><span>${esc(q.opts[q.good])}</span>${q.ex ? `<i>${esc(q.ex)}</i>` : ''}${lsBtn(q)}</li>`).join('')}</ul>` : '';

/* ---------- écran « Mes niveaux » : les cours, leurs notions, les sans-faute (3.4) ---------- */
async function openLevels() {
  const o = {kind: 'levels', busy: true}; if (S.over) { S.over = o; renderOver(); overTop(); } else openOver('levels', {busy: true});
  const P = S.over; await adReady(); if (S.over !== P) return;
  P.gaps = Object.keys(S.st.no || {}).filter(id => noState(id) === 'bad').map(id => { const [key, no] = id.split('|'), c = byKey(key), x = key === CULT ? (LIVE.mod || []).find(m => m.id === no) : null, n = c && noOf(c).find(y => y[0] === no); return {id, key, t: x ? x.title : n ? n[1] : '', w: S.st.no[id].w || {}}; }).filter(g => g.t).sort((x, y) => String(y.w.d).localeCompare(String(x.w.d)));
  P.more = Object.values(S.st.box || {}).filter(b => b.n).length; P.busy = false; renderOver();
}
const palChip = a => `<span class="nvp p${a.pal}">${a.n ? t('ad_p' + a.pal) : t('ad_new')}</span>`;
function pageLevels() {
  const P = S.over, R = adRead(), T = adTarget(R), rows = R.map(c => ({c, a: adStat(c.key), k: noCount(c, noDone)})).sort((x, y) => sfWon(x.c.key) - sfWon(y.c.key) || x.a.pal - y.a.pal || y.a.ko - x.a.ko || x.k - y.k || x.c.key.localeCompare(y.c.key, 'fr')), n = rows.filter(x => x.a.pal >= T).length;
  const cards = LIVE.cards.slice().reverse(), pf = S.st.pf || {n: 0, best: 0};
  return `<h1>${t('nv_t')}</h1>${!R.length ? `<p>${t('nv_none')}</p>` : `<h3>${t('nv_goal_' + T)} · ${n}/${R.length}</h3><div class="prog"><i style="width:${Math.round(100 * n / R.length)}%"></i></div>
    <p class="small"><b>★ ${t('sf_chain', pf.n, pf.best)}</b></p><p class="muted small">${t('nv_d')}</p><button class="btn primary wide" data-act="flash" data-k="x">${t('nv_go')}</button>
    <p class="nleg small">${['bad', 'mid', 'new', 'ok', 'top'].map(x => `<span><i class="nod ${x}"></i>${t('no_' + x)}</span>`).join('')}</p>
    <ul class="nvl">${rows.map(({c, a, k}) => `<li><div class="nvh"><button class="link" data-act="notions" data-key="${esc(c.key)}"><b>${esc(c.key)}</b></button>${palChip(a)}</div><span class="muted small">${esc(c.title)}</span>${noDots(c)}
      <div class="nvf"><span class="small">${t('no_count', k, noOf(c).length)} · ${sfPips(c.key)}</span><button class="btn small" data-act="ltest" data-id="${c.id}" data-i="-1" data-m="rev">${t('sf_btn')}</button></div></li>`).join('')}</ul>`}
    ${P.busy ? `<p class="muted">${t('opening')}</p>` : P.gaps.length ? `<h3>${t('nv_gaps')} (${P.gaps.length})</h3><p class="muted small">${t('nv_gaps_d')}</p><ul class="dfrev">${P.gaps.map(g => `<li><b>${esc(g.t)}</b><i>${esc(g.key === CULT ? t('md_t') : g.key)}</i>${errLine(g.w)}<button class="btn small" data-act="flash" data-k="n:${esc(g.id)}">${t('no_test')}</button></li>`).join('')}</ul>` : ''}${P.more ? `<p class="small">${t('nv_more', P.more)}</p>` : ''}
    <button class="entry" data-act="models"><span class="pl">${t('md_t')}</span><b>${(LIVE.mod || []).length || ''}</b><i>${t('md_menu')}</i></button>
    ${cards.length ? `<h3>${t('nv_cards')}</h3>${cards.map(k => `<button class="entry" data-act="mycard" data-id="${esc(k.i)}"><span class="pl">${esc(k.k)} · ${esc(fmtD(k.d))}</span><b>${esc(k.t)}</b></button>`).join('')}` : ''}
    <button class="btn wide" data-act="closeover">${t('continue')}</button>`;
}

/* ---------- ce qui a été préparé ce matin : un mot, et parfois une fiche écrite pour lui ---------- */
const cardNew = () => LIVE.cards.filter(k => !(S.st.cseen || {})[k.i]).pop() || null;
/* leçon commentée, puis réécrite d'après ce commentaire : relecture proposée, deux au plus, pendant quatre jours (3.5) */
const avAt = a => parseInt(String(a.id).slice(0, 8), 36) || Date.parse(a.d);
function rwList() {
  const D = S.st.rwd || {}, out = [];
  for (const c of S.idx.courses) for (const [ts, ls] of c.rw || []) {
    const d = ymd(new Date(ts)); if (diffDays(d, today()) > 4 || (D[c.key + '|' + ls] || 0) >= ts) continue;
    const at = Math.max(0, ...(S.st.avis || []).filter(a => a.k === c.key && (a.ls === ls || a.ls === -1)).map(avAt).filter(x => x < ts)); if (at) out.push({c, ls, ts, at});
  }
  return out.sort((a, b) => b.ts - a.ts || b.at - a.at).slice(0, 2);            // la plus récente d'abord ; à égalité, son dernier avis
}
function rwAct(el, open) { const c = course(el.dataset.id), ls = Number(el.dataset.ls); if (!c) return; (S.st.rwd = S.st.rwd || {})[c.key + '|' + ls] = Date.now(); save(); if (open) openDoc(c.id, 'cc', '', ls); else render(); }
function liveCard() {
  const m = LIVE.msg && LIVE.msg.d === today() ? LIVE.msg : null, k = cardNew(), R = rwList(); if (!m && !k && !R.length) return '';
  return `<section class="card live"><h3>${t('lc_t')}</h3>${m ? `<p class="small">${esc(m[lang()] || m.fr)}</p>` : ''}${R.map(x => `<p class="small">✎ ${t('rw_l', esc(x.c.key), x.ls + 1)}</p><div class="row2"><button class="btn" data-act="rwgo" data-id="${x.c.id}" data-ls="${x.ls}">${t('rw_go', lsMin(x.c, x.ls))}</button><button class="btn" data-act="rwno" data-id="${x.c.id}" data-ls="${x.ls}">${t('rw_no')}</button></div>`).join('')}${k ? `<button class="btn primary wide" data-act="mycard" data-id="${esc(k.i)}">${t('lc_card', esc(k.t))}</button>` : ''}</section>`;
}
function openMycard(id) { const k = LIVE.cards.find(x => x.i === id); if (!k) return; if (S.over) { S.over = {kind: 'mycard', id}; renderOver(); overTop(); } else openOver('mycard', {id}); (S.st.cseen = S.st.cseen || {})[id] = today(); save(); }
function pageMycard() {
  const k = LIVE.cards.find(x => x.i === S.over.id); if (!k) return '';
  return `<div class="pl">${t('lc_for')} · ${esc(k.k)}</div><div class="fiche">${k.c ? k.c.map(x => cardHtml(x)).join('') : k.h}</div><button class="btn primary wide" data-act="closeover">${t('lc_ok')}</button>`;
}
/* les questions éclair disent où il en est, et mènent à ses niveaux */
function levelLine() {
  const R = adRead(); if (!R.length) return ''; const T = adTarget(R), n = R.filter(c => adPal(c.key) >= T).length;
  return `<p class="small"><b>${t('nv_goal_' + T)} · ${n}/${R.length}</b></p><div class="prog"><i style="width:${Math.round(100 * n / R.length)}%"></i></div>`;
}
