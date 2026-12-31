'use strict';
/* Under the Stone — notions (version 3.4, demande de Matt du 30/12/2026 : « modifier le cours et les questions en fonction de mes
   réponses, jusqu'à enchaîner les sans-faute »).
   Une notion = une petite fiche du cours. Questions, exercices de schéma, partie du cours et fiche s'y rattachent (tools/notions.py).
   Une seule réponse agit donc partout à la fois :
   1. l'état de la notion change : nouvelle, à éclaircir, en cours, acquise, solide ;
   2. le cours change : la partie concernée s'ouvre sur un encadré (sa réponse, la bonne, le schéma, le repère) ; une partie dont
      toutes les notions sont acquises se replie, donc la relecture raccourcit ;
   3. la fiche change : les notions à éclaircir d'abord, les acquises repliées ;
   4. les questions changent : on revient aux bases de la notion ratée, on monte sur celle qui est réussie ;
   5. la série ne se termine pas sur une erreur : chaque notion ratée est revue, puis redemandée autrement, jusqu'à la bonne réponse.
   Le reste se fait chaque matin (tools/edit.py) : passages et questions qui résistent sont réécrits, et l'effet est mesuré. */
const NO_OK = 3, NO_DAYS = 2, NO_OLD = 45, SF_GOAL = 3, SF_MAX = 10, CULT = 'Culture';
const noRec = id => (S.st.no || {})[id] || null;
function noState(id) {
  const r = noRec(id); if (!r || !r.d) return 'new';
  if (!r.s) return 'bad';
  const D = r.D || []; if (r.s < NO_OK || D.length < NO_DAYS || diffDays(r.d, today()) > NO_OLD) return 'mid';
  return D.length > 2 && diffDays(D[0], D[D.length - 1]) >= 7 ? 'top' : 'ok';
}
const noDone = s => s === 'ok' || s === 'top';
const noOf = c => (c && c.no) || [];                                       // [[id, titre]…] dans l'index
const noCount = (c, f) => noOf(c).filter(([i]) => f(noState(c.key + '|' + i))).length;
const sameT = (a, b) => norm(String(a).replace(/<[^>]+>/g, '')).replace(/[^a-z0-9]/g, '') === norm(String(b)).replace(/[^a-z0-9]/g, '');

/* une réponse, vue du côté de la notion ; ctx 'c' : reprise juste après une erreur (elle aide, mais ne prouve rien encore) */
function noNote(q, ok, ctx) {
  if (!q.no || !q.key) return;
  const N = S.st.no || (S.st.no = {}), id = q.key + '|' + q.no, r = N[id] || (N[id] = {s: 0, e: 0, D: []}), d = today();
  if (ctx === 'c') { if (ok) r.c = d; return; }
  if (ok) { r.s++; if (!r.D.includes(d)) r.D = r.D.concat(d).slice(-6); }
  else { r.s = 0; r.e++; r.D = []; r.w = {d, i: q.id, q: String(q.q).slice(0, 220), m: String(q.mine || '').slice(0, 160), g: String(q.opts ? q.opts[q.good] : '').slice(0, 220)}; }
  r.d = d;
}
/* premier lancement : les réponses déjà données sont rangées par notion */
async function noMigrate() {
  if (S.st.nov || !S.idx) return;
  const F = S.st.fam || {}, N = S.st.no || {}, by = {}; let miss = false;
  for (const id in F) { const k = id.split('|')[0]; if (byKey(k)) (by[k] = by[k] || []).push(id); }
  for (const k in by) {
    let b; try { b = await text(byKey(k)); } catch (e) { miss = true; continue; }
    if (!b.cards) { miss = true; continue; }
    const Q = bank(byKey(k), b), T = {};
    for (const id of by[k].sort((x, y) => (F[x].d || '').localeCompare(F[y].d || ''))) {
      const h = F[id], q = Q.find(x => x.id === id), i = q && q.no ? k + '|' + q.no : ''; if (!i || !(h.r >= 0) || N[i]) continue;
      const r = T[i] || (T[i] = {s: 0, e: 0, D: []}); r.d = h.d; r.e += h.x || 0;
      if (h.r) { if (!r.w || h.d > r.w.d) { r.s++; if (!r.D.includes(h.d)) r.D.push(h.d); } }
      else { const f = q.dr ? null : adForms(q).find(x => x.k === h.pf) || adForms(q)[0]; r.s = 0; r.D = []; r.w = {d: h.xd || h.d, i: id, q: f ? f.q : q.q, m: f && h.p > 0 ? f.a[h.p] || '' : '', g: f ? f.a[0] : ''}; }
    }
    Object.assign(N, T);
  }
  S.st.no = N; if (!miss) S.st.nov = 1; save();
}
/* un matin, une question peut être rattachée à une notion plus juste : l'erreur ouverte la suit */
async function noRelink() {
  const N = S.st.no || {}; let n = 0;
  for (const id of Object.keys(N)) {
    const r = N[id], w = r.w, [key, no] = id.split('|'), c = byKey(key); if (r.s || !w || !c) continue;
    let b; try { b = await text(c); } catch (e) { continue; } if (!b.cards) continue;
    const q = bank(c, b).find(x => w.i ? x.id === w.i : !x.dr && (x.q.slice(0, 220) === w.q || adForms(x).some(f => f.q.slice(0, 220) === w.q))), to = q ? q.no : b.cards.some(x => x.id === no) ? no : '';
    if (to === no) continue;
    const at = key + '|' + to; if (to && (!N[at] || (N[at].d || '') <= (r.d || ''))) N[at] = r; delete N[id]; n++;
  }
  if (n) save();
}

/* ---------- exercices de schéma et de définition : une infinité de questions tirées des petites fiches ----------
   d: reconnaître (niveau 1) — élément caché, sens → nom, nom → sens, définition, mot
   o: produire (niveau 2) — remettre dans l'ordre, élément suivant, classer, compléter la définition
   s: sigles et mots du métier (niveau 1) */
const sIt = S => (S && S.items || []).filter(x => typeof x !== 'string');
const sLb = x => plainT(x[0]).trim(), sDs = x => plainT(x[1] || '').trim();
const SYN = [['verifier', 'controler', 'evaluer', 'evaluation', 'mesurer', 'surveillance', 'valider', 'constater'], ['agir', 'ameliorer', 'amelioration', 'mesurer, corriger'], ['realiser', 'realisation', 'deployer', 'maitriser', 'action', 'actions'], ['planifier', 'planification', 'prevoir', 'definir', 'preparer', 'objectif', 'objectifs'], ['direction', 'leadership', 'management', 'manager'], ['contexte', 'diagnostic'], ['suivre', 'suivi', 'surveillance']];
const syn = (a, b) => { const x = norm(a), y = norm(b); return x === y || x.includes(y) || y.includes(x) || SYN.some(g => g.includes(x) && g.includes(y)); };
/* étiquettes datées ou numérotées : l'ordre se lit dessus, on range donc les événements, pas les dates */
const dated = S => sIt(S).every(x => /\d{3,4}|siècle|^\d/.test(sLb(x)));
const ordL = S => { const I = sIt(S); if (!dated(S)) return I.map(sLb); const D = I.map(sDs); return D.every(x => x.length > 7 && !/^[+−-]?[\d\s.,]+\s?\S{0,3}$/.test(x)) && new Set(D.map(norm)).size === D.length ? D : null; };
const sOrd = S => { if (!S || S.ord === 0 || S.noord) return false; const n = sIt(S).length; return n >= 3 && new Set(sIt(S).map(x => norm(sLb(x)))).size === n && (['steps', 'wheel', 'pyramid', 'stairs', 'rings'].includes(S.type) || (S.type === 'chain' && S.items.filter(x => typeof x === 'string').every(x => x === '→'))); };
function sPairs(S) { const L = sIt(S).filter(x => sDs(x).length > 2 && !norm(sDs(x)).includes(norm(sLb(x)))), D = L.map(x => norm(sDs(x))); return S && S.type !== 'vs' && L.length > 2 && new Set(D).size === D.length ? L : []; }
const sVs = S => S && S.type === 'vs' ? S.cols.flatMap((c, v) => c.slice(1).map(x => ({x: plainT(x), v}))).filter((o, i, A) => o.x.length > 2 && !A.some((p, j) => j !== i && norm(p.x) === norm(o.x))) : [];
const words6 = s => plainT(s).split(/(\s+)/).map((w, i) => ({w, i})).filter(o => /^[«(]?[a-zà-ÿœ’'-]{6,}[»),.;:]*$/i.test(o.w));
function drKinds(c, all) {
  if (c.dr === 0) return [[], []];
  const S = c.schema, n = sIt(S).length, P = sPairs(S), V = sVs(S), A = [], B = [], oth = all.filter(x => x !== c).flatMap(x => sIt(x.schema).map(sLb)).length;
  if (S && S.type !== 'vs' && !S.noh && n > 2 && ((c.x || []).length > 2 || oth > 5)) A.push('hole');
  if (P.length) A.push('pair', 'rpair');
  if (c.def) { A.push('term', 'def'); if (words6(c.def[1]).length > 2) B.push('clz'); }
  if (sOrd(S) && ordL(S)) B.unshift(...(dated(S) ? ['ord'] : ['next', 'ord']));                 // du plus simple au plus complet : l'élément suivant, puis l'ordre
  if (V.length > 3 && V.some(o => o.v) && V.some(o => !o.v)) B.push('cls');
  return [A, B];
}
function drBank(key, cards, glo) {
  const out = [];
  for (const c of cards || []) {
    const [A, B] = drKinds(c, cards), base = {key, no: c.id, ls: c.ls == null ? -1 : c.ls, q: c.title, a: [], ex: plainT(c.mem || c.trap || ''), dr: c, all: cards};
    if (A.length) out.push({...base, id: `${key}|d:${c.id}`, lv: 1, ks: A});
    if (B.length) out.push({...base, id: `${key}|o:${c.id}`, lv: 2, ks: B});
  }
  for (const [s, x, w] of glo || []) out.push({key, no: '', ls: -1, lv: 1, id: `${key}|s:${s}`, q: s, a: [], ex: `${s} : ${x}`, dr: {sig: s, x, w}, all: glo, ks: w ? ['sig'] : ['sig', 'gis']});
  return out;
}
const isSig = q => q.id.includes('|s:');
/* le même sigle revient dans plusieurs cours : le savoir une fois suffit */
const sigOk = q => { const x = q.id.slice(q.id.indexOf('|s:')), F = S.st.fam || {}; let m = 0; for (const id in F) if (id.endsWith(x)) m = Math.max(m, F[id].s || 0); return m; };
const allGlo = i => Object.values(S.texts || {}).flatMap(b => (b.glo || []).map(x => x[i]));
const allPairs = () => Object.values(S.texts || {}).flatMap(b => b.glo || []);
const allCards = () => Object.values(S.texts || {}).flatMap(b => b.cards || []).concat(LIVE.mod || []);
/* réponses fausses crédibles : d'abord dans le même cours, de longueur voisine, jamais un synonyme */
function drOther(L, good, n, seed, near) {
  const out = [], num = /^\d/.test(good), ok = x => x && x.length < 90 && /^\d/.test(x) === num && !syn(x, good) && !out.some(y => syn(x, y));
  for (const G of L) { const C = shuffled([...new Set(G)], seed).map(o => o.a).sort((a, b) => near ? Math.abs(a.length - good.length) - Math.abs(b.length - good.length) : 0); for (const x of C.slice(0, 60)) { if (out.length >= n) return out; if (ok(x)) out.push(x); } }
  return out.length >= n ? out : null;
}
/* tell : ce que désigne vraiment chaque réponse fausse, dit après l'erreur */
function mcq(q, good, bad, seed, fig, tell) { const o = shuffled([good, ...bad], seed).map(x => x.a); return {kind: 'mcq', q, fig: fig || '', opts: o, good: o.indexOf(good), tell: tell || null}; }
const pickX = (L, n, seed) => (L || []).length < n ? null : shuffled(L, seed + 'x').map(o => o.a).slice(0, n);
function drMake(b, k, seed, nth, aim) {                                 // aim : l'élément raté, quand la reprise doit porter sur lui
  const c = b.dr, S = c.schema, I = sIt(S), T = c.title, C = b.all, labs = x => sIt(x.schema).map(sLb), turn = (L, s, f = v => v) => aim == null ? shuffled(L, b.id + s).map(o => o.a)[nth % L.length] : L.find(v => f(v) === aim), at1 = (o, el) => o && {...o, el};
  if (k === 'sig' || k === 'gis') {
    const g = k === 'sig' ? c.x : c.sig, i = k === 'sig' ? 1 : 0, own = b.all.map(x => x[i]), more = allGlo(i), bad = (i && pickX(c.w, 3, seed)) || drOther([own, more, i ? SIG_X : SIG_S], g, 3, seed, true);
    return bad && mcq(t(k === 'sig' ? 'dr_sig' : 'dr_gis', k === 'sig' ? c.sig : c.x), g, bad, seed, '', Object.fromEntries(b.all.concat(allPairs()).map(x => [x[i], `${x[0]}\u00a0: ${x[1]}`])));
  }
  if (k === 'hole') {
    const i = turn(S.type === 'venn' ? [3, 4, 5, 6] : I.map((_, j) => j), 'h'), good = sLb(I[i]), sib = new Set(labs(c).map(norm));
    const bad = pickX(c.x, 3, seed) || drOther([C.filter(x => x !== c && x.schema && x.schema.type === S.type).flatMap(labs), C.filter(x => x !== c).flatMap(labs), allCards().flatMap(labs)].map(L => L.filter(x => !sib.has(norm(x)))), good, 3, seed, true);
    return at1(bad && mcq(t('dr_hole', T), good, bad, seed, schemaHtml(S, j => j === i ? {a: '?', b: I[j][1], c: 'h'} : {a: I[j][0], b: I[j][1], c: ''})), i);
  }
  if (k === 'pair' || k === 'rpair') {
    const P = sPairs(S), x = turn(P, k, v => I.indexOf(v)), A = k === 'pair' ? sLb : sDs, bad = drOther([P.filter(y => y !== x).map(A), k === 'pair' ? c.x || [] : [], C.filter(y => y !== c).flatMap(y => sPairs(y.schema).map(A))], A(x), 3, seed);
    return at1(bad && mcq(k === 'pair' ? t('dr_pair', T, sDs(x)) : t('dr_rpair', T, sLb(x)), A(x), bad, seed, '', Object.fromEntries(P.map(y => [A(y), `${sLb(y)}\u00a0: ${sDs(y)}`]))), I.indexOf(x));
  }
  if (k === 'def' || k === 'term') {
    const i = k === 'def' ? 1 : 0, g = plainT(c.def[i]), D = L => L.filter(x => x !== c && x.def && !syn(x.def[0], c.def[0])).map(x => plainT(x.def[i])), V = c.vo || [], bad = V.length > 2 ? pickX(V.map(x => x[i]), 3, seed) : drOther([D(C), D(allCards())], g, 3, seed);
    return bad && mcq(k === 'def' ? t('dr_def', plainT(c.def[0])) : t('dr_term', plainT(c.def[1])), g, bad, seed, '', Object.fromEntries(V.concat(C.concat(allCards()).filter(x => x.def).map(x => x.def.map(plainT))).map(x => [x[i], `${x[0]}\u00a0: ${x[1]}`])));
  }
  if (k === 'next') {
    const i = aim == null ? turn(I.slice(0, -1).map((_, j) => j), 'n') : Math.max(0, aim - 1), bad = drOther([I.filter((_, j) => j !== i && j !== i + 1).map(sLb), c.x || [], C.filter(x => x !== c).flatMap(labs)], sLb(I[i + 1]), 3, seed);
    return at1(bad && mcq(t('dr_next_' + (S.type === 'pyramid' ? 'p' : S.type === 'rings' ? 'r' : 's'), T, sLb(I[i])), sLb(I[i + 1]), bad, seed), i + 1);
  }
  if (k === 'ord') {
    /* quatre éléments tant qu'il n'a pas réussi une fois à les ranger, puis toute la liste (cinq d'affilée au-delà de sept) : 3.5 */
    const w = I.length > 4 && !(famOf(b.id) || {}).os ? 4 : I.length > 7 ? 5 : I.length, at = w === I.length ? 0 : aim == null ? nth % (I.length - w + 1) : Math.max(0, Math.min(aim - 2, I.length - w)), L = ordL(S).slice(at, at + w), dt = dated(S); let mix = shuffled(L.map((_, j) => j), seed).map(o => o.a);
    if (mix.every((v, j) => v === j)) mix = mix.reverse();
    const kq = dt ? 'date' : w < I.length ? (S.type === 'pyramid' ? 'wp' : S.type === 'rings' ? 'wr' : 'w') : isFig(S) ? S.type : 'steps';
    return {kind: 'ord', q: t('dr_ord_' + kq, T, w), S: w < I.length || !isFig(S) || dt ? null : S, items: L, mix, n: w, at, sel: [], opts: [L.join(' → ')], good: 0};
  }
  if (k === 'cls') {
    const A = shuffled(sVs(S), seed).map(o => o.a), W = Array.isArray(aim) ? A.filter(o => aim.includes(o.x)) : [], V = shuffled(W.concat(A.filter(o => !W.includes(o))).slice(0, 6), seed + 'v').map(o => o.a), N = S.cols.map(x => plainT(x[0]));
    if (!V.some(o => o.v) || !V.some(o => !o.v)) return null;
    return {kind: 'cls', q: t('dr_cls', T), names: N, items: V, n: V.length, side: {}, opts: [N.map((m, v) => `${m} : ${V.filter(o => o.v === v).map(o => o.x).join(', ')}`).join(' · ')], good: 0};
  }
  if (k === 'clz') {
    const W = plainT(c.def[1]).split(/(\s+)/), ix = shuffled(words6(c.def[1]), b.id + nth).map(o => o.a.i).slice(0, 3).sort((x, y) => x - y), bare = w => w.replace(/^[«(]+|[»),.;:]+$/g, ''), good = ix.map(i => bare(W[i]));
    const pool = C.filter(x => x !== c).flatMap(x => words6((x.def ? x.def[1] : '') + ' ' + (x.points || []).join(' ')).map(o => bare(o.w))), bad = drOther([pool, allCards().flatMap(x => x.def ? words6(x.def[1]).map(o => bare(o.w)) : [])], good[0], 2, seed) || [];
    const items = [...new Set(good.concat(bad.filter(x => !good.some(g => syn(g, x)))))]; if (good.length < 2 || new Set(good.map(norm)).size < good.length) return null;
    return {kind: 'clz', q: t('dr_clz', plainT(c.def[0])), W, ix, items, mix: shuffled(items.map((_, j) => j), seed).map(o => o.a), n: ix.length, sel: [], opts: [`${plainT(c.def[0])} : ${plainT(c.def[1])}`], good: 0};
  }
  return null;
}
const SIG_X = ['Système de management intégré', 'Plan de maîtrise des risques', 'Comité technique de prévention', 'Indice de performance sociale'], SIG_S = ['SMI', 'PMR', 'CTP', 'IPS'];
/* schémas déjà vus : dans une leçon lue, à une reprise, ou juste avant l'exercice. On ne demande jamais de tête
   un ordre jamais montré (3.5) */
const fvOf = id => (S.st.fv || {})[id] || '';
function fvSee(key, nos) { const F = S.st.fv || (S.st.fv = {}); for (const n of nos) if (n) F[key + '|' + n] = today(); }
/* la question prête à poser : la sorte d'exercice la moins vue d'abord, jamais deux fois de suite la même */
function drAsk(b, seed, force) {
  const h = famOf(b.id) || {}, u = h.u || {}, L = b.ks.slice().sort((x, y) => (x === h.f) - (y === h.f) || (u[x] || '').localeCompare(u[y] || '')), bx = adBox(b.id);
  for (const k of force && b.ks.includes(force) ? [force, ...L] : L) { const o = drOne(b, k, seed); if (o) return {...o, re: bx && h.xd ? {d: h.xd, w: h.pf !== k} : null, pre: (k === 'ord' || k === 'next') && !fvOf(b.key + '|' + b.no) ? 1 : 0}; }
  return null;
}
function drOne(b, k, seed, aim) {
  let o; try { o = drMake(b, k, seed + b.id + k, (famOf(b.id) || {}).n || 0, aim); } catch (e) { o = null; }
  return o ? {id: b.id, key: b.key, lv: b.lv, ls: b.ls, no: b.no, o: qSig(b.q), f: k, dr: 1, ex: b.ex, note: '', re: null, ...o} : null;
}
/* juste, faux, ou pas encore fini (null) ; garde aussi ce qu'il a répondu, en clair */
function drCheck(q) {
  if (q.kind === 'cls') { if (q.items.some((_, i) => q.side[i] == null)) return null; const ko = q.items.filter((o, i) => q.side[i] !== o.v); q.el = ko.map(o => o.x); q.mine = ko.map(o => `${o.x} → ${q.names[1 - o.v]}`).join(' ; '); return !ko.length; }
  if (q.sel.length < q.n) return null;
  q.mine = q.sel.map(i => q.items[i]).join(q.kind === 'ord' ? ' → ' : ', ');
  if (q.kind === 'ord') q.el = q.at + Math.max(0, q.sel.findIndex((v, i) => v !== i));
  return q.sel.every((v, i) => v === i);
}

/* ---------- affichage d'une question, quelle que soit sa sorte ---------- */
function qFace(q, fb, ans, act) {
  const k = q.kind || 'mcq', head = `${adHead(q)}<p><b>${esc(nb(q.q))}</b></p>`, left = i => !q.sel.includes(i);
  const chips = () => fb ? '' : `<div class="chips">${q.mix.filter(left).map(i => `<button class="chip" data-act="drpick" data-j="${i}">${esc(q.items[i])}</button>`).join('') || `<span class="muted small">${t('dr_full')}</span>`}</div>`;
  if (q.pre && !fb) { const c = cardOf(q.key, q.no); if (c) return `<div class="q pre">${adHead(q)}<p class="muted small">${t('fv_t')}</p><h3>${esc(c.title)}</h3>${schemaHtml(c.schema)}${c.mem ? `<p class="adb-m"><b>${t('fc_mem')}\u00a0:</b> ${richT(c.mem)}</p>` : ''}<button class="btn primary wide" data-act="drgo">${t('fv_go')}</button></div>`; }
  const go = ready => fb ? '' : `<div class="row2"><button class="btn" data-act="drun" ${q.kind !== 'cls' && !q.sel.length ? 'disabled' : ''}>${t('dr_undo')}</button><button class="btn primary" data-act="drok" ${ready ? '' : 'disabled'}>${t('dr_check')}</button></div>`;
  if (k === 'mcq') return `<div class="q">${head}${q.fig || ''}<div class="opts">${q.opts.map((o, j) => `<button class="opt ${fb ? (j === q.good ? 'ok' : j === ans ? 'ko' : '') : ''}" data-act="${act}" data-j="${j}" ${fb ? 'disabled' : ''}>${esc(nb(o))}</button>`).join('')}</div></div>`;
  if (k === 'ord') {
    const st = i => fb ? {a: q.items[i], b: '', c: q.sel[i] === i ? 'ok' : 'ko'} : q.sel[i] != null ? {a: q.items[q.sel[i]], b: '', c: ''} : {a: q.S && FIG_IN[q.S.type] ? '' : String(i + 1), b: '', c: 'v'};
    return `<div class="q dr">${head}${q.S ? figHtml(q.S, st) : `<ol class="ordl">${q.items.map((_, i) => { const v = st(i); return `<li class="${v.c}">${v.c === 'v' ? '&nbsp;' : esc(v.a)}</li>`; }).join('')}</ol>`}${chips()}${go(q.sel.length === q.n)}</div>`;
  }
  if (k === 'clz') {
    let n = -1; const tx = q.W.map((w, i) => { if (!q.ix.includes(i)) return esc(w); n++; const s = q.sel[n], tail = (w.match(/[»),.;:]+$/) || [''])[0]; return `<span class="blk ${fb ? (s === n ? 'ok' : 'ko') : s != null ? 'on' : ''}">${fb ? esc(q.items[n]) : s != null ? esc(q.items[s]) : n + 1}</span>${esc(tail)}`; }).join('');
    return `<div class="q dr">${head}<p class="clz">${tx}</p>${chips()}${go(q.sel.length === q.n)}</div>`;
  }
  return `<div class="q dr">${head}<ul class="clsl">${q.items.map((o, i) => `<li><span>${esc(o.x)}</span><div class="seg">${q.names.map((m, v) => `<button class="btn small ${fb ? (v === o.v ? 'ok' : q.side[i] === v ? 'ko' : '') : q.side[i] === v ? 'primary' : ''}" data-act="drside" data-j="${i}" data-v="${v}" ${fb ? 'disabled' : ''}>${esc(m)}</button>`).join('')}</div></li>`).join('')}</ul>${go(q.items.every((_, i) => q.side[i] != null))}</div>`;
}
/* correction : la bonne réponse, l'explication, puis ce que ça change */
function qBack(q, ok) {
  const mc = !q.kind || q.kind === 'mcq';
  const tl = !ok && mc && q.tell && q.mine !== q.opts[q.good] && q.tell[q.mine];
  return `<p class="result ${ok ? 'ok' : 'ko'}">${ok ? t('sd_ok') : mc ? t('sd_good', esc(nb(q.opts[q.good]))) : t('dr_ko')}${q.ex ? '<br><span class="small">' + esc(nb(q.ex)) + '</span>' : ''}</p>${tl ? `<p class="adtell">${t('dr_tell')} ${esc(nb(tl))}</p>` : ''}${adFoot(q)}`;
}
const hostQ = P => !P ? null : P.phase === 'rep' ? P.rep.q : P.kind === 'flash' ? P.qs[P.i] : P.kind === 'ltest' ? P.qs[P.k] : null;
function drAct(a, el) {
  const P = S.over, q = hostQ(P), live = P && (P.phase === 'q' || (P.phase === 'rep' && P.rep.step === 'q'));
  if (a === 'drgo') { if (q && q.pre) { q.pre = 0; fvSee(q.key, [q.no]); S.qId = null; save(); renderOver(); overTop(); } return; }      // le chronomètre part après le schéma
  if (!q || !live || !q.kind || q.kind === 'mcq') return;
  const j = Number(el.dataset.j);
  if (a === 'drpick') { if (!q.sel.includes(j) && q.sel.length < q.n) q.sel.push(j); }
  else if (a === 'drun') { if (q.kind === 'cls') q.side = {}; else q.sel.pop(); }
  else if (a === 'drside') q.side[j] = Number(el.dataset.v);
  else if (a === 'drok') { const ok = drCheck(q); if (ok == null) return; const r = ok ? 0 : 1; if (P.phase === 'rep') repAnswer(r); else if (P.kind === 'flash') fqAnswer(r); else ltAnswer(r); return; }
  renderOver();
}

/* ---------- reprise : une série ne se termine pas sur une erreur ---------- */
const cardOf = (key, no) => { const c = byKey(key), b = c && S.texts[c.id], L = key === CULT ? LIVE.mod : b && b.cards; return (L || []).find(x => x.id === no) || null; };
function repInit(P, bad, pool) {
  const L = []; for (const q of bad) if (!L.some(x => x.key === q.key && (q.no ? x.no === q.no : x.id === q.id))) L.push({key: q.key, no: q.no || '', id: q.id, miss: q, seen: [q.id + q.f], n: 0, ok: false});
  P.rep = {L, i: 0, step: 'card', q: null, pool}; P.phase = 'rep';
}
/* ce qu'on redemande juste après : la même idée avec d'autres mots, ou le même élément du schéma pris par un autre côté */
const REP_K = {hole: ['rpair', 'pair', 'next'], pair: ['hole', 'rpair'], rpair: ['hole', 'pair'], next: ['ord', 'hole'], ord: ['next', 'hole', 'pair'], def: ['term', 'clz'], term: ['def', 'clz'], clz: ['def', 'term'], cls: ['cls'], sig: ['gis'], gis: ['sig']};
function repPick(x, all, seed) {
  const m = x.miss, same = all.filter(q => x.no ? q.no === x.no : q.id === x.id), seen = s => x.seen.includes(s), T = [];
  if (m.dr) { for (const k of REP_K[m.f] || []) for (const b of same) if (b.dr && b.ks.includes(k) && (k === 'cls' || !seen(b.id + k))) T.push(() => drOne(b, k, seed, m.el)); }
  else {
    const b = all.find(q => q.id === m.id), u = (famOf(m.id) || {}).u || {};
    if (b && adForms(b).filter(f => !u[f.k]).length > 1) T.push(() => adAsk(b, seed));      // il en reste une jamais vue pour la vérification de demain
    for (const q of same.filter(q => !q.dr && q.id !== m.id && (famOf(q.id) || {}).d !== today()).sort((a, c) => Math.abs(a.lv - m.lv) - Math.abs(c.lv - m.lv))) T.push(() => adAsk(q, seed));
  }
  const W = q => (x.seen.some(s => s.startsWith(q.id)) ? 50 : 0) + (!!q.dr === !!m.dr ? 5 : 0) + q.lv;
  for (const b of same.slice().sort((a, c) => W(a) - W(c))) T.push(() => adAsk(b, seed));
  for (const f of T) { const o = f(); if (o && (!seen(o.id + o.f) || (o.f === 'cls' && !x.n))) return o; }
  for (const f of T) { const o = f(); if (o) return o; }
  return null;
}
function repGo() {
  const P = S.over, R = P && P.rep, x = R && R.L[R.i]; if (!x || P.phase !== 'rep') return;
  if (x.no) fvSee(x.key, [x.no]);                                          // la petite fiche vient d'être montrée
  let q = repPick(x, R.pool[x.key] || [], today() + x.id + x.n);
  if (!q) q = {...x.miss, sel: [], side: {}, mine: '', msg: ''};
  q.re = null; q.pre = 0; x.seen.push(q.id + q.f); R.q = q; R.step = 'q'; R.ans = null; renderOver(); overTop();
}
function repAnswer(j) {
  const P = S.over, R = P && P.rep; if (!R || P.phase !== 'rep' || R.step !== 'q') return;
  const x = R.L[R.i]; R.ans = j; R.ok = qDone(R.q, j, 'c'); x.n++; if (R.ok) x.ok = true; R.step = 'fb'; renderOver();
}
function repNext() {
  const P = S.over, R = P && P.rep; if (!R || P.phase !== 'rep' || R.step !== 'fb') return;
  const x = R.L[R.i]; if (!R.ok && x.n < 3) { x.miss = R.q; R.step = 'card'; renderOver(); overTop(); return; }
  if (R.i + 1 < R.L.length) { R.i++; R.step = 'card'; R.q = null; renderOver(); overTop(); return; }
  if (P.kind === 'flash') { P.phase = 'end'; renderOver(); overTop(); jrSend(); } else ltFinish();
}
function repHtml(P) {
  const R = P.rep, x = R.L[R.i], q = R.step === 'card' ? x.miss : R.q, c = cardOf(x.key, x.no), bar = `<div class="sdbar"><span>${t('rp_n', R.i + 1, R.L.length)} · ${esc(x.key === CULT ? t('md_t') : x.key)}</span><span>✓ ${R.L.filter(y => y.ok).length}</span></div>`;
  if (R.step === 'card') return `${bar}<p class="rpw">${q.mine ? t('rp_mine', esc(q.mine)) + '<br>' : ''}${t('rp_good', esc(q.opts[q.good]))}</p>${c ? cardHtml(c) : q.ex ? `<p>${esc(q.ex)}</p>` : ''}<button class="btn primary wide" data-act="repgo">${t('rp_go')}</button>`;
  const fb = R.step === 'fb'; if (!fb) qSeen('c' + q.id + x.n);
  return `${bar}${qFace(q, fb, R.ans, 'repans')}${fb ? `${qBack(q, R.ok)}<button class="btn primary wide" data-act="repnext">${!R.ok && x.n < 3 ? t('rp_again') : R.i + 1 < R.L.length ? t('rp_next') : t('fq_finish')}</button>` : ''}`;
}
const repSum = P => !P.rep ? '' : (n => `<p class="small">${n === P.rep.L.length ? t('rp_all', n) : t('rp_some', n, P.rep.L.length)}</p>`)(P.rep.L.filter(x => x.ok).length);

/* ---------- sans-faute ----------
   Chaîne : séries sans erreur d'affilée, tous exercices confondus. Par cours : une question par notion ; trois sans-faute, à trois
   dates différentes, et le cours est maîtrisé. Une erreur ramène le compteur du cours à zéro : c'est l'enchaînement qui compte. */
const sfOf = k => (S.st.sf || {})[k] || {n: 0, best: 0, d: ''};
const sfWon = k => !!(S.st.sf && S.st.sf[k] && S.st.sf[k].won);
function sfNote(key, ok) {
  const c = S.st.pf || (S.st.pf = {n: 0, best: 0}); c.n = ok ? c.n + 1 : 0; c.best = Math.max(c.best, c.n);
  if (!key) return null;
  const F = S.st.sf || (S.st.sf = {}), r = F[key] || (F[key] = {n: 0, best: 0, d: ''}), d = today();
  if (!ok) { r.n = 0; r.d = ''; return r; }
  if (r.d === d) return r;                                                 // un seul compté par jour : c'est l'écart entre deux réussites qui ancre
  r.n = Math.min(SF_GOAL, r.n + 1); r.d = d; r.best = Math.max(r.best, r.n); if (r.n >= SF_GOAL && !r.won) r.won = d;
  if (!S.st.log.some(a => a.t === 'sf' && a.k === key && a.n === r.n)) S.st.log.push({id: rid(), t: 'sf', k: key, n: r.n, d, ts: Date.now(), en: lang() === 'en'});
  return r;
}
const sfPips = k => { const r = sfOf(k), n = sfWon(k) ? SF_GOAL : r.n; return `<span class="sfp" aria-label="${t('sf_n', n, SF_GOAL)}">${Array.from({length: SF_GOAL}, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`; };
const sfLine = ok => { const c = S.st.pf || {n: 0, best: 0}; return ok ? `<p class="sfok">★ ${t('sf_ok', c.n, c.best)}</p>` : ''; };
/* une question par notion : la plus utile de chacune */
function sfPick(all, W, seed) {
  const by = new Map(); for (const q of all) if (q.no) by.set(q.no, (by.get(q.no) || []).concat(q));
  const L = [...by.values()].map((G, i) => adSort(G, W, seed + i)[0]);
  return shuffled(L, seed).map(o => o.a).sort((a, b) => (noState(b.key + '|' + b.no) === 'bad') - (noState(a.key + '|' + a.no) === 'bad')).slice(0, SF_MAX);
}

/* ---------- le cours s'adapte ---------- */
/* une citation dans une phrase : guillemets simples à l'intérieur, jamais deux fois les mêmes */
const gq = s => { const x = String(s || '').trim(), en = lang() === 'en', one = /^«[^«»]*»$/.test(x); return one ? x : (en ? '“' : '« ') + x.replace(/«\s*/g, en ? '‘' : '“').replace(/\s*»/g, en ? '’' : '”') + (en ? '”' : ' »'); };
const errLine = w => w && w.g ? `<p class="adb-w">${w.m ? nb(t('no_err_m', fmtD(w.d), esc(gq(w.q)), esc(gq(w.m)))) : nb(t('no_err', fmtD(w.d), esc(gq(w.q))))} ${nb(t('no_err_g', esc(gq(w.g))))}</p>` : '';
function noNotes(key, no) { const c = byKey(key), b = c && S.texts[c.id]; return b ? bank(c, b).filter(q => q.no === no && !q.dr && LIVE.note[q.id] && liveOk(q) && famOf(q.id) && famOf(q.id).x).map(q => LIVE.note[q.id]) : []; }
function noBox(key, x) {
  const r = noRec(key + '|' + x.id) || {}, nt = noNotes(key, x.id);
  return `<aside class="adbox"><div class="adb-h">${t('no_box')} · ${esc(x.title)}</div>${errLine(r.w)}${nt.map(n => `<p class="adnote">${esc(n)}</p>`).join('')}${x.def ? `<p class="adb-d"><b>${richT(x.def[0])}</b> : ${richT(x.def[1])}</p>` : ''}${schemaHtml(x.schema)}${x.mem ? `<p class="adb-m"><b>${t('fc_mem')}\u00a0:</b> ${richT(x.mem)}</p>` : x.trap ? `<p class="adb-m"><b>${t('fc_tr')}\u00a0:</b> ${richT(x.trap)}</p>` : ''}<button class="btn small" data-act="flash" data-k="n:${esc(key)}|${esc(x.id)}">${t('no_test')}</button></aside>`;
}
/* schéma à voir dans le cours (3.5) : tout ce qui est dessiné ou qui a un ordre ; un tableau ou une comparaison se lit déjà dans le texte */
const figIn = x => !!x.schema && x.dr !== 0 && (isFig(x.schema) || sOrd(x.schema));
/* sa place : à la fin du passage de la partie qui en parle le plus ; inutile si une liste ou un tableau du passage dit déjà la même chose dans le même ordre */
function figPut(L, x) {
  const lab = sIt(x.schema).map(v => norm(sLb(v))), G = [[]]; for (const n of L) { if (n.tagName === 'H4' && G[G.length - 1].length) G.push([]); G[G.length - 1].push(n); }
  const hit = g => { const tx = norm(g.map(n => n.textContent).join(' ')); return lab.filter(w => tx.includes(w)).length; }, g = G.reduce((a, b) => hit(b) > hit(a) ? b : a), last = g[g.length - 1]; if (!last) return;
  if (!isFig(x.schema) && g.some(n => [...n.querySelectorAll('tbody, ul, ol')].concat(/^[UO]L$/.test(n.tagName) ? [n] : []).some(b => { const R = [...b.children].map(r => norm(r.textContent)); let i = 0; for (const r of R) if (i < lab.length && r.includes(lab[i])) i++; return i === lab.length; }))) return;
  const f = document.createElement('figure'); f.className = 'lsfig'; f.innerHTML = `<figcaption>${FIGT[x.schema.type] || '➝'} ${esc(x.title)}</figcaption>${schemaHtml(x.schema)}${x.mem ? `<p class="adb-m"><b>${t('fc_mem')}\u00a0:</b> ${richT(x.mem)}</p>` : ''}`;
  last.after(f); L.splice(L.indexOf(last) + 1, 0, f);
}
function adaptCc(c, body, html, li, plain) {
  const cards = body.cards || [], root = document.createElement('div'); root.innerHTML = html;
  const st = S.ctx ? S.ctx.st : effective(), done = !!st.read[c.key] || (li >= 0 && !!lsDoneOf(st, c.key)[li]), out = {fold: 0, box: 0, min: 0, chg: 0};
  /* un tableau large se lit mal sur un téléphone : chaque ligne y devient une petite fiche (style.css, .stk) */
  root.querySelectorAll('table').forEach(tb => {
    const H = [...tb.querySelectorAll('thead th')].map(x => x.textContent.trim()), R = [...tb.querySelectorAll('tbody tr')], len = R.reduce((n, r) => n + r.textContent.length, 0) / Math.max(1, R.length);
    if (H.length > 3 || (H.length === 3 && len > 85)) { tb.classList.add('stk'); const num = R.every(r => r.children[0] && r.children[0].textContent.trim().length < 4); if (num) tb.classList.add('num'); R.forEach(r => [...r.children].forEach((d, i) => { if (i > (num ? 1 : 0) && H[i]) d.dataset.l = H[i]; })); }
    const w = document.createElement('div'); w.className = 'tw'; tb.parentNode.insertBefore(w, tb); w.appendChild(tb);
  });
  const wc = n => (n.textContent.match(/[\wÀ-ÿ]+/g) || []).length; let words = 0;
  /* plusieurs parties réécrites pour la même raison : dit une seule fois, en tête */
  const H3 = [...root.querySelectorAll('h3')], chOf = h => (body.chg || []).filter(x => sameT(x.p, h.textContent) && diffDays(x.d, today()) <= 21).pop(), seen = {}; H3.forEach(h => { const c0 = chOf(h); if (c0) seen[c0.d + c0.w] = (seen[c0.d + c0.w] || 0) + 1; });
  const chLine = (x, k) => `<p class="adchg">✎ ${t(k, fmtD(x.d))}${x.w ? ', ' + esc(x.w) : ''}.</p>`, top = [];
  for (const h of H3) {
    const L = []; for (let n = h.nextElementSibling; n && n.tagName !== 'H3' && !(n.tagName === 'DETAILS'); n = n.nextElementSibling) L.push(n);
    const cs = cards.filter(x => sameT(x.p, h.textContent)), bad = cs.filter(x => noState(c.key + '|' + x.id) === 'bad'), ch = chOf(h);
    const pre = []; if (ch) { const k = ch.d + ch.w; if (seen[k] > 1) { if (!top.includes(k)) { top.push(k); if (!out.chg) root.insertAdjacentHTML('afterbegin', chLine(ch, 'no_chgs')); } } else pre.push(chLine(ch, 'no_chg')); out.chg++; }
    if (!plain) for (const x of bad) { out.box++; pre.push(noBox(c.key, x)); }
    const read = L.reduce((n, x) => n + wc(x), 0); if (!plain && L.length) for (const x of cs) if (!bad.includes(x) && figIn(x)) figPut(L, x);
    if (!plain && done && cs.length && cs.every(x => noDone(noState(c.key + '|' + x.id)))) {
      const d = document.createElement('details'); d.className = 'acq'; d.innerHTML = `<summary><b>✓ ${t('no_acq')}</b> ${esc(h.textContent)}</summary>`; h.parentNode.insertBefore(d, h); h.remove(); L.forEach(n => d.appendChild(n)); out.fold++; continue;
    }
    words += read; if (pre.length) h.insertAdjacentHTML('afterend', pre.join(''));
  }
  out.min = Math.max(1, Math.round(words / pace())); out.html = root.innerHTML; return out;
}
const adaptLine = a => a.fold || a.box ? `<p class="adline">${a.box ? t('no_l_box', a.box) + ' ' : ''}${a.fold ? t('no_l_fold', a.fold, a.min) : ''}</p>` : '';
/* la fiche : à éclaircir d'abord, le reste dans l'ordre, l'acquis replié */
function sheetHtml(c, body, plain) {
  const L = (body.cards || []).map((x, i) => ({x, n: i + 1, s: noState(c.key + '|' + x.id)})), bad = plain ? [] : L.filter(o => o.s === 'bad'), ok = plain ? [] : L.filter(o => noDone(o.s)), mid = L.filter(o => !bad.includes(o) && !ok.includes(o)), show = bad.concat(mid);
  const one = o => cardHtml(o.x, o.n, bad.includes(o) ? `<div class="adb-in">${errLine((noRec(c.key + '|' + o.x.id) || {}).w)}</div>` : '');
  return `<div class="one"><b>${t('fc_one')}</b> ${richT(body.one || '')}</div>${bad.length || ok.length ? `<p class="adline">${bad.length ? t('no_s_bad', bad.length) + ' ' : ''}${ok.length ? t('no_s_ok', ok.length) : ''}</p>` : ''}
    <nav class="fc-toc">${show.map(o => `<a href="#fc${o.n}" class="c-${o.x.col || 'gold'}">${o.n}. ${esc(o.x.title)}</a>`).join('')}</nav>${show.map(one).join('')}${ok.length ? `<details class="acq"><summary><b>✓ ${t('no_acq')}</b> ${ok.map(o => esc(o.x.title)).join(', ')}</summary>${ok.map(one).join('')}</details>` : ''}`;
}

/* ---------- les modèles du métier : un par jour, puis dans les séries ---------- */
const modSeen = () => (LIVE.mod || []).filter(x => (S.st.mo || {})[x.id]);
const modPool = extra => drBank(CULT, LIVE.mod || [], []).filter(q => (S.st.mo || {})[q.no] || (extra && q.no === extra.id));
function modNew() {
  const M = S.st.mo || {}, L = LIVE.mod || []; if (!L.length || Object.values(M).includes(today())) return null;
  if (Object.keys(S.st.box || {}).filter(id => id.startsWith(CULT + '|') && !S.st.box[id].n).length > 3) return null;     // trop d'erreurs ouvertes : on consolide d'abord
  /* d'abord un modèle du cours qu'il lit en ce moment, puis d'un cours déjà lu */
  const st = S.ctx ? S.ctx.st : effective(), F = L.filter(x => !M[x.id]), at = {}; for (const a of S.st.log) if ((a.t === 'ls' || a.t === 'cc') && diffDays(a.d, today()) <= 10 && (at[a.k] || '') < a.d) at[a.k] = a.d;
  return F.filter(x => at[x.k]).sort((a, b) => at[b.k].localeCompare(at[a.k]))[0] || F.find(x => x.k && st.read[x.k]) || F[0] || null;
}
function modGo() {
  const P = S.over; if (!P || P.kind !== 'flash' || P.phase !== 'mod') return;
  (S.st.mo = S.st.mo || {})[P.mod.id] = today(); save(); P.phase = 'q'; P.qs.push(fqNextQ(P)); renderOver(); overTop();
}
const pageMod = P => `<div class="pl">${t('md_day')}</div>${cardHtml(P.mod)}${P.mod.k ? `<p class="muted small">${t('md_with', esc(P.mod.k))}</p>` : ''}<button class="btn primary wide" data-act="modgo">${t('md_go')}</button>`;
/* galerie : tous les schémas, ceux des cours et ceux du métier */
async function openModels(id) {
  const o = {busy: true, id: id || ''}; if (S.over) { S.over = {kind: 'models', ...o}; renderOver(); overTop(); } else openOver('models', o);
  const P = S.over, L = []; await adReady();
  for (const c of S.idx.courses) { let b; try { b = await text(c); } catch (e) { continue; } for (const x of b.cards || []) if (isFig(x.schema)) L.push({key: c.key, x}); }
  if (S.over !== P) return; P.L = (LIVE.mod || []).map(x => ({key: CULT, x})).concat(L); P.busy = false; renderOver();
}
function pageModels() {
  const P = S.over; if (P.busy) return `<h1>${t('md_t')}</h1><p class="muted">${t('opening')}</p>`;
  if (P.id) { const o = P.L.find(y => y.key + '|' + y.x.id === P.id); if (o) return `<div class="pl">${esc(o.key === CULT ? t('md_t') : o.key)} · ${t('no_' + noState(P.id))}</div>${cardHtml(o.x)}<button class="btn primary wide" data-act="flash" data-k="n:${esc(P.id)}">${t('no_test')}</button><button class="btn wide" data-act="model" data-id="">${t('md_all')}</button>`; }
  const done = P.L.filter(o => noDone(noState(o.key + '|' + o.x.id))).length;
  return `<h1>${t('md_t')}</h1><p class="muted small">${t('md_d', P.L.length, done)}</p><div class="mdl">${P.L.map(o => { const id = o.key + '|' + o.x.id, s = noState(id); return `<button class="entry" data-act="model" data-id="${esc(id)}"><span class="mdi">${FIGT[(o.x.schema || {}).type] || '▤'}</span><b>${esc(o.x.title)}</b><i>${esc(o.key === CULT ? o.x.k || '' : o.key)}</i><span class="nod ${s}"></span></button>`; }).join('')}</div>`;
}

/* ---------- les notions d'un cours ---------- */
const noDots = c => `<span class="nods">${noOf(c).map(([i, n]) => `<i class="nod ${noState(c.key + '|' + i)}" title="${esc(n)}"></i>`).join('')}</span>`;
function openNotions(key) { const o = {kind: 'notions', key}; if (S.over) { S.over = o; renderOver(); overTop(); } else openOver('notions', {key}); }
function pageNotions() {
  const c = byKey(S.over.key); if (!c) return ''; const st = S.ctx ? S.ctx.st : effective(), R = {bad: 0, mid: 1, new: 2, ok: 3, top: 4}, L = noOf(c).map(([i, n], j) => ({i, n, j, s: noState(c.key + '|' + i), r: noRec(c.key + '|' + i) || {}})).sort((a, b) => R[a.s] - R[b.s] || a.j - b.j), sf = sfOf(c.key);
  return `<div class="pl">${esc(c.key)}</div><h1>${esc(c.title)}</h1><p>${sfPips(c.key)} ${sfWon(c.key) ? t('sf_won', fmtD(S.st.sf[c.key].won)) : t('sf_n', sf.n, SF_GOAL)}</p><p class="muted small">${t('sf_d', SF_GOAL)}</p>
    ${st.read[c.key] ? `<button class="btn primary wide" data-act="ltest" data-id="${c.id}" data-i="-1" data-m="rev">${t('sf_go')}</button>` : ''}
    <ul class="nol">${L.map(o => `<li><span class="nod ${o.s}"></span><div><b>${esc(o.n)}</b><span class="small muted">${t('no_' + o.s)}${o.s === 'mid' ? ` · ${Math.min(NO_OK, o.r.s)}/${NO_OK}` : ''}${o.r.e ? ' · ' + t('no_e', o.r.e) : ''}</span>${o.s === 'bad' ? errLine(o.r.w) : ''}</div><button class="btn small" data-act="flash" data-k="n:${esc(c.key)}|${esc(o.i)}">${t('nv_work')}</button></li>`).join('')}</ul>
    <button class="btn wide" data-act="open" data-id="${c.id}" data-k="cc">${t('btn_course')}</button><button class="btn wide" data-act="levels">${t('nv_open')}</button>`;
}
