'use strict';
/* Under the Stone — mémoire, avis sur les cours et relevé d'activité (version 3.1, demandes de Matt des 27 et 28/12/2026).
   1. Se tester au lieu de relire : test de fin de leçon, « je connais déjà » (leçon validée sans la lire), rappel validé par un test.
   2. Une question ratée revient le lendemain, puis 3 et 7 jours plus tard, quel que soit l'endroit où elle a été ratée ;
      depuis la 3.3, jamais avec les mêmes mots (adapt.js).
   3. Avis de Matt sur chaque leçon et chaque fiche.
   4. Relevé : temps réellement passé, fonctions utilisées, réussite aux questions. Tout reste dans le téléphone ;
      Matt copie lui-même le bilan pour Claude. */
const BOX_GAP = [1, 3, 7], LT_N = 5, LT_SKIP = 4;

/* ---------- questions ratées : boîte de répétition ---------- */
function qNote(id, key, lv, ok) {
  if (!id) return;
  const B = S.st.box || (S.st.box = {}), K = S.st.qk || (S.st.qk = {}), V = S.st.qlv || (S.st.qlv = {}), d = today(), b = B[id];
  if (key) { const e = K[key] || (K[key] = [0, 0]); e[ok ? 0 : 1]++; }
  const v = V[lv] || (V[lv] = [0, 0]); v[ok ? 0 : 1]++;
  if (!ok) { B[id] = {n: 0, due: addDays(d, BOX_GAP[0])}; return; }
  if (b && b.due <= d) { if (b.n + 1 >= BOX_GAP.length) delete B[id]; else B[id] = {n: b.n + 1, due: addDays(d, BOX_GAP[b.n + 1])}; }
}
const boxDue = () => { const d = today(); return Object.keys(S.st.box || {}).filter(id => S.st.box[id].due <= d && (byKey(id.split('|')[0]) || id.startsWith(CULT + '|'))); };

/* ---------- tests courts : fin de leçon (after), « je connais déjà » (skip), rappel (rev) ---------- */
const ltQs = (c, body, i) => bank(c, body).filter(q => q.ls === i && !isSig(q));
/* fin de leçon : une question par notion de la leçon, cinq au plus */
const ltN = L => Math.min(L.length, LT_N, Math.max(3, new Set(L.map(q => q.no).filter(Boolean)).size));
const ltCount = (c, i) => { const b = S.texts[c.id]; return b ? ltQs(c, b, i).length : 0; };
const ltDone = (k, i) => S.st.log.find(a => a.t === 'lq' && a.k === k && a.n === i);
const ltTried = (k, i, mode) => (S.st.lt || {})[mode + '|' + k + '|' + i] === today();
async function ltOpen(id, i, mode) {
  const c = course(id); if (!c) return;
  if (mode === 'skip' && ltTried(c.key, i, mode)) { toast(t('lt_once')); return; }
  const P0 = {id, key: c.key, i, mode, busy: true, k: 0, score: 0, bad: []};
  if (S.over) { S.over = {kind: 'ltest', ...P0}; renderOver(); overTop(); } else openOver('ltest', P0);
  const P = S.over; let body; try { body = await text(c); await adReady(); } catch (e) { body = null; }
  if (S.over !== P) return;
  /* fin de leçon et rappel : au niveau du cours, écarts d'abord ; pour sauter une lecture : le plus difficile de la leçon */
  const seed = c.key + i + mode + today(), all = !body ? [] : mode === 'rev' ? bank(c, body) : ltQs(c, body, i), W = adStat(c.key).W;
  const L = mode === 'rev' ? sfPick(all, W, seed + S.st.log.length) : adTake(mode === 'skip' ? adSort(all.filter(q => !q.dr), 4, seed).sort((a, b) => b.lv - a.lv) : adSort(all, W, seed), mode === 'after' ? ltN(all) : LT_SKIP, 3);
  P.qs = L.sort((a, b) => a.lv - b.lv).map(q => adAsk(q, seed) || adAsk(all.find(x => x.no === q.no && !x.dr) || all.find(x => !x.dr) || q, seed)).filter(Boolean); P.pool = {[c.key]: all};
  P.need = mode === 'skip' ? P.qs.length : 0;
  P.busy = false; P.phase = P.qs.length ? 'q' : 'none';
  if (mode === 'skip' && P.qs.length) { const T = S.st.lt || (S.st.lt = {}); for (const x in T) if (T[x] !== today()) delete T[x]; T[mode + '|' + c.key + '|' + i] = today(); save(); }
  renderOver();
}
function ltAnswer(j) {
  const P = S.over; if (!P || P.kind !== 'ltest' || P.phase !== 'q') return;
  const q = P.qs[P.k]; P.ans = j; P.ok = qDone(q, j, P.mode === 'after' ? 'a' : P.mode === 'skip' ? 'k' : 'r'); if (P.ok) P.score++; else P.bad.push(q);
  P.phase = 'fb'; renderOver();
}
function ltNext() {
  const P = S.over; if (!P || P.kind !== 'ltest' || P.phase !== 'fb') return;
  P.k++; P.ans = null;
  if (P.k < P.qs.length) { P.phase = 'q'; renderOver(); overTop(); return; }
  if (P.bad.length && P.mode !== 'skip') { P.clean = false; sfNote(P.mode === 'rev' ? P.key : null, false); repInit(P, P.bad, P.pool); save(); renderOver(); overTop(); return; }
  if (P.mode !== 'skip') { P.clean = true; sfNote(P.mode === 'rev' ? P.key : null, true); }
  ltFinish();
}
/* fin du test, une fois les erreurs reprises : un rappel est validé quand chaque notion a eu sa bonne réponse */
function ltFinish() {
  const P = S.over; if (!P || P.kind !== 'ltest') return;
  P.phase = 'end'; P.pass = P.mode === 'after' || (P.mode === 'rev' ? !P.rep || P.rep.L.every(x => x.ok) : P.score >= P.need);
  const d = today(), en = lang() === 'en';
  if (P.mode === 'skip' && P.pass && !S.st.log.some(a => a.t === 'ls' && a.k === P.key && a.n === P.i)) S.st.log.push({id: rid(), t: 'ls', k: P.key, n: P.i, d, ts: Date.now(), en, skip: 1});
  if (P.mode === 'rev' && P.pass && !actOn('rev', P.key, d)) S.st.log.push({id: rid(), t: 'rev', k: P.key, d, ts: Date.now(), en, test: 1});
  if (P.mode === 'after' && !ltDone(P.key, P.i)) S.st.log.push({id: rid(), t: 'lq', k: P.key, n: P.i, d, ts: Date.now(), en, score: P.score, of: P.qs.length});
  if (P.mode !== 'rev' && P.pass) chestAdd(P.key, P.i, P.score === P.qs.length ? 2 : 1);
  RT.on = false; save(); gameUpdate(); renderOver(); overTop(); jrSend();
}
function pageLtest() {
  const P = S.over, c = course(P.id), head = `<div class="pl">${t('lt_' + P.mode)} · ${esc(P.key)}${P.mode === 'rev' ? '' : ' · ' + t('ls_n', P.i + 1)}</div>`;
  if (P.busy) return head + `<p class="muted">${t('opening')}</p>`;
  if (P.phase === 'rep') return head + repHtml(P);
  if (P.phase === 'none') return head + `<p>${t('lt_none')}</p><button class="btn wide" data-act="closeover">${t('continue')}</button>`;
  if (P.phase === 'end') {
    const msg = P.mode === 'after' ? t(P.bad.length ? 'lt_end_bad' : 'lt_end_ok', P.bad.length) : P.pass ? t('lt_pass_' + P.mode) : P.mode === 'rev' ? t('lt_fail_rev') : t('lt_fail_' + P.mode, P.need, P.qs.length);
    const next = P.mode !== 'rev' && P.pass && c && P.i + 1 < nLs(c) ? `<button class="btn wide" data-act="open" data-id="${c.id}" data-k="cc" data-ls="${P.i + 1}">${t('ls_next', P.i + 2)}</button>` : '';
    const read = !P.pass && c ? `<button class="btn primary wide" data-act="open" data-id="${c.id}" data-k="${P.mode === 'rev' ? 'rev' : 'cc'}"${P.mode === 'rev' ? '' : ` data-ls="${P.i}"`}>${t('lt_read_' + P.mode)}</button>` : '';
    return head + `<h1>${P.score} / ${P.qs.length}</h1>${sfLine(P.clean)}<p class="result ${P.pass ? 'ok' : 'ko'}">${msg}</p>${repSum(P)}${P.mode === 'rev' ? `<p>${sfPips(P.key)} ${sfWon(P.key) ? t('sf_won', fmtD(S.st.sf[P.key].won)) : t(P.clean ? 'sf_next' : 'sf_n', sfOf(P.key).n, SF_GOAL)}</p>` : ''}
      ${badList(P.bad)}
      ${P.mode === 'rev' ? '' : chestHtml(P.key, P.i, true)}${read}${next}<button class="btn ${read ? '' : 'primary'} wide" data-act="closeover">${t('continue')}</button>`;
  }
  const q = P.qs[P.k], fb = P.phase === 'fb'; if (!fb) qSeen(q.id);
  return head + `<div class="sdbar"><span>${t('sd_q', P.k + 1, P.qs.length)}</span><span>${P.need ? t('lt_need', P.need, P.qs.length) : '✓ ' + P.score}</span></div>
    ${qFace(q, fb, P.ans, 'ltans')}
    ${fb ? `${qBack(q, P.ok)}<button class="btn primary wide" data-act="ltnext">${P.k + 1 < P.qs.length ? t('sd_next') : t('fq_finish')}</button>` : ''}`;
}
/* boutons de la liseuse */
const ltSkipBtn = (c, i) => ltCount(c, i) >= 3 && !ltTried(c.key, i, 'skip') ? `<p class="center ltskip"><button class="btn small" data-act="ltest" data-id="${c.id}" data-i="${i}" data-m="skip">${t('lt_skip_b', Math.min(LT_SKIP, ltCount(c, i)))}</button></p>` : '';
const ltAfterBtn = (c, i) => { const b = S.texts[c.id], n = b ? ltN(ltQs(c, b, i)) : 0, dn = ltDone(c.key, i); return !n ? '' : dn ? `<p class="done">${t('lt_did', dn.score, dn.of)}</p>` : `<button class="btn primary wide" data-act="ltest" data-id="${c.id}" data-i="${i}" data-m="after">${t('lt_after_b', n)}</button>`; };

/* ---------- avis de Matt sur une leçon (ls ≥ 0), le cours entier (−1) ou la fiche (−2) ---------- */
const AVIS = ['known', 'long', 'abstract', 'more', 'error'];
const avisOf = (k, ls) => (S.st.avis || []).filter(a => a.k === k && a.ls === ls);
function avisCard(c, ls) {
  const L = avisOf(c.key, ls), D = S.avis && S.avis.k === c.key && S.avis.ls === ls ? S.avis : (S.avis = {k: c.key, ls, tag: '', txt: ''});
  return `<section class="card avis"><h3>${t('av_t')}</h3><p class="muted small">${t('av_d')}</p>
    <div class="seg avtags">${AVIS.map(x => `<button class="btn small ${D.tag === x ? 'primary' : ''}" data-act="avtag" data-v="${x}">${t('av_' + x)}</button>`).join('')}</div>
    <textarea data-in="avis" rows="2" placeholder="${esc(t('av_ph'))}" aria-label="${esc(t('av_t'))}">${esc(D.txt)}</textarea>
    <button class="btn wide" data-act="avsave">${t('av_save')}</button>
    ${L.length ? `<ul class="idealist">${L.map(a => `<li><p><span class="d">${esc(fmtD(a.d))}</span> ${a.tag ? `<b>${t('av_' + a.tag)}</b> ` : ''}${esc(a.t)}${a.sent ? ` <span class="muted small">${t('av_sent')}</span>` : ''}</p><button class="btn small" data-act="avdel" data-i="${a.id}">${t('idea_del')}</button></li>`).join('')}</ul>` : ''}</section>`;
}
function avisSave() {
  const D = S.avis; if (!D || (!D.tag && !D.txt.trim())) { toast(t('av_empty')); return; }
  const c = byKey(D.k);
  (S.st.avis = S.st.avis || []).unshift({id: rid(), d: today(), k: D.k, ls: D.ls, tag: D.tag, t: D.txt.trim(), v: c ? c.v : ''});
  S.avis = null; save(); toast(t('av_ok')); render();
}

/* ---------- relevé d'activité ---------- */
const TEL = {last: Date.now(), save: 0};
const TCATS = ['read', 'quiz', 'eng', 'audio', 'plan', 'game'], TSTUDY = ['read', 'quiz', 'eng', 'audio'];
const TACT = {lsdone: 'lesson', done: 'sheet', ltans: 'ltest', fqans: 'flash', sdgo: 'sudden', auplay: 'audio', fncheck: 'field', voccheck: 'voc', wsdo: 'session', care: 'care', expgo: 'explore', dfgo: 'defend', evgo: 'event', dig: 'dig', jobs: 'jobs', herdgo: 'herd', avsave: 'opinion', idea_add: 'idea', recruit: 'recruit', chest: 'chest', levels: 'levels', regime: 'regime', reloc: 'move', guide: 'guide'};
function telDay() { const T = S.st.tel || (S.st.tel = {from: today(), d: {}}), d = today(); return T.d[d] || (T.d[d] = {s: {}, a: {}}); }
function telCat() {
  const k = S.over && S.over.kind;
  if (k) return ['sudden', 'flash', 'ltest', 'defend', 'levels', 'notions'].includes(k) ? 'quiz' : k === 'mycard' || k === 'models' ? 'read' : k === 'lesson' || k === 'voc' ? 'eng' : k === 'listen' ? 'audio' : 'game';
  return S.view === 'read' ? 'read' : ['home', 'grad', 'courses', 'more'].includes(S.view) ? 'plan' : 'game';
}
/* toutes les 10 secondes : compté seulement si l'écran est allumé et touché récemment (2 min 30 en lecture, 1 min ailleurs), ou si un cours s'écoute */
function telTick() {
  if (!S.key || !S.idx) return;
  const play = typeof AU !== 'undefined' && AU.el && !AU.el.paused && AU.cur, c = play ? 'audio' : telCat();
  if (!play && (document.visibilityState !== 'visible' || Date.now() - TEL.last > (c === 'read' ? 150e3 : 60e3))) return;
  const D = telDay(); D.s[c] = (D.s[c] || 0) + 10;
  if (++TEL.save >= 6) { TEL.save = 0; const L = Object.keys(S.st.tel.d).sort(); for (const d of L.slice(0, Math.max(0, L.length - 200))) delete S.st.tel.d[d]; save(); }
}
['scroll', 'touchstart', 'keydown', 'pointerdown'].forEach(ev => addEventListener(ev, () => { TEL.last = Date.now(); }, {passive: true, capture: true}));
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible' && S.st.tel) save(); });
document.addEventListener('click', e => { const el = e.target.closest && e.target.closest('[data-act]'), f = el && TACT[el.dataset.act]; if (f && S.idx) { const A = telDay().a; A[f] = (A[f] || 0) + 1; } });
setInterval(telTick, 10e3);

function telSum(n) {
  const T = (S.st.tel || {d: {}}).d, out = {s: {}, a: {}, study: 0, all: 0, days: 0};
  for (let i = 0; i < n; i++) { const D = T[addDays(today(), -i)]; if (!D) continue; let st = 0;
    for (const c in D.s) { out.s[c] = (out.s[c] || 0) + D.s[c]; out.all += D.s[c]; if (TSTUDY.includes(c)) st += D.s[c]; }
    for (const a in D.a) out.a[a] = (out.a[a] || 0) + D.a[a];
    out.study += st; if (st >= 60) out.days++; }
  return out;
}
const hmS = s => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${pad(m % 60)}` : `${m} min`; };
const qRate = p => { const n = p[0] + p[1]; return n ? Math.round(100 * p[0] / n) : null; };
const TUSES = [...new Set(Object.values(TACT))];
function telCard() {
  const W = telSum(7), A = telSum(3650), d = telSum(1), mx = Math.max(1, ...TCATS.map(c => W.s[c] || 0)), un = TUSES.filter(f => !telSum(14).a[f]);
  const K = Object.entries(S.st.qk || {}).filter(([, p]) => p[0] + p[1] >= 4).sort((a, b) => qRate(a[1]) - qRate(b[1])).slice(0, 4);
  return `<section class="card tel"><h3>${t('tl_t')}</h3><p class="muted small">${t('tl_d', fmtD((S.st.tel || {}).from || today()))}</p>
    <div class="kpis"><div><span>${t('tl_today')}</span><b>${hmS(d.study)}</b></div><div><span>${t('tl_week')}</span><b>${hmS(W.study)}</b></div><div><span>${t('tl_all')}</span><b>${hmS(A.study)}</b></div></div>
    <ul class="cdata">${TCATS.map(c => `<li><span>${t('tc_' + c)}<i class="tbar" style="width:${Math.round(60 * (W.s[c] || 0) / mx)}%"></i></span><b>${hmS(W.s[c] || 0)}</b></li>`).join('')}</ul>
    ${K.length ? `<h3>${t('tl_weak')}</h3><ul class="cdata">${K.map(([k, p]) => `<li><span>${esc(k)}</span><b>${qRate(p)} %</b></li>`).join('')}</ul>` : ''}
    <button class="btn wide" data-act="levels">${t('nv_open')}</button>${boxDue().length || Object.keys(S.st.box || {}).length ? `<p class="small">${t('tl_box', Object.keys(S.st.box || {}).length, boxDue().length)}</p>` : ''}
    ${un.length ? `<p class="small">${t('tl_unused')} ${un.map(f => t('tu_' + f)).join(', ')}.</p>` : ''}
    <button class="btn primary wide" data-act="bilan">${t('bl_copy')}</button>${navigator.share ? `<button class="btn wide" data-act="bilan" data-v="share">${t('idea_share')}</button>` : ''}<p class="muted small">${t('bl_d')}</p></section>`;
}
/* le bilan que Matt colle dans sa conversation : assez pour régler les récompenses, la difficulté et les cours */
function bilanText(full) {
  const keep = S.st.prefs.lang; S.st.prefs.lang = 'fr';
  try {
    const W = telSum(7), M = telSum(14), T = (S.st.tel || {d: {}}).d, o = [], h = x => o.push('', '## ' + x), rate = p => `${p[0]} sur ${p[0] + p[1]} (${qRate(p)} %)`;
    o.push(`Bilan « Under the Stone » pour Claude, ${today()}, version ${APP_V}, relevé depuis le ${(S.st.tel || {}).from || today()}`);
    h('Temps réel'); o.push(`7 jours : ${hmS(W.study)} de révision sur ${hmS(W.all)} dans l'appli, ${W.days} jours actifs. Depuis le début : ${hmS(telSum(3650).study)}.`);
    o.push('Par usage, 7 jours : ' + TCATS.map(c => `${t('tc_' + c)} ${hmS(W.s[c] || 0)}`).join(' ; '));
    for (let i = 13; i >= 0; i--) { const d = addDays(today(), -i), D = T[d]; if (D) o.push(`- ${d} : ` + TCATS.filter(c => D.s[c]).map(c => `${c} ${Math.round(D.s[c] / 60)} min`).join(', ')); }
    h('Fonctions, 14 jours'); o.push('Utilisées : ' + (TUSES.filter(f => M.a[f]).map(f => `${t('tu_' + f)} ${M.a[f]}`).join(', ') || 'aucune')); o.push('Jamais : ' + (TUSES.filter(f => !M.a[f]).map(f => t('tu_' + f)).join(', ') || 'aucune'));
    h('Questions'); o.push('Par niveau : ' + ([1, 2, 3, 4].filter(l => (S.st.qlv || {})[l]).map(l => `niveau ${l} ${rate(S.st.qlv[l])}`).join(' ; ') || 'aucune réponse')); for (const k in S.st.qk || {}) o.push(`- ${k} : ${rate(S.st.qk[k])}`);
    o.push(`En attente de répétition : ${Object.keys(S.st.box || {}).length}.`);
    if (S.ctx) o.push(`Série ${S.ctx.streak} j (jour pardonné cette semaine : ${S.ctx.joker ? 'non utilisé' : 'utilisé'}), missions remplies ${S.ctx.rate7} % (7 j), ${S.ctx.rate30} % (30 j), cours lus ${S.idx.courses.filter(c => S.ctx.st.read[c.key]).length} sur ${S.idx.courses.length}, vitesse ${pace()} mots par minute.`);
    if (G) { h('Colonie'); o.push(`${Math.round(G.res.P)} phéromones (${Math.round(G.stats.P)} gagnées en tout), ${G.res.N} nectar, ${Math.round(G.res.F)} nourriture sur ${foodCap()}, ${workers()} ouvrières dont ${G.pop.major} majors, ${G.brood.length} couvain.`);
      const r = rates(S.ctx); o.push(`Récolte ${(r.prod * 24).toFixed(0)} par jour, repas ${(r.eat * 24).toFixed(0)}. Ponte : ${t('rg_' + regime())}. Naissances : ${JSON.stringify(G.care ? G.care.born : {})}, pertes ${G.stats.lost}. Bâtiments : ${JSON.stringify(G.b)}.`);
      const L = (G.sd && G.sd.log || []).slice(-10); if (L.length) o.push('Morts subites : ' + L.map(e => `${e.d} ${e.k} ${e.n != null ? e.n : e.i} justes, +${e.gain || 0} P, +${e.food || 0} nourriture${e.lost ? `, ${e.lost} perdues` : ''}`).join(' ; ')); }
    const A = (S.st.avis || []).filter(a => !a.sent), I = (S.st.ideas || []).filter(x => !x.done);
    h('Avis sur les cours'); if (!A.length) o.push('Aucun nouvel avis.'); for (const a of A) o.push(`- [${a.d}] ${a.k}, ${a.ls === -2 ? 'fiche' : a.ls < 0 ? 'cours entier' : 'leçon ' + (a.ls + 1)} : ${a.tag ? t('av_' + a.tag) + '. ' : ''}${a.t}`);
    if (I.length) { h('Idées'); I.forEach((x, i) => o.push(`${i + 1}. [${x.d.slice(0, 10)}] ${x.t}`)); }
    if (full) o.push(...jrText());
    return o.join('\n');
  } finally { S.st.prefs.lang = keep; }
}
async function bilanCopy(share) {
  const txt = bilanText(true); let ok = false;
  if (share && navigator.share) { try { await navigator.share({title: 'Under the Stone : bilan', text: txt}); ok = true; } catch (e) { return; } }
  else { try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); try { ok = document.execCommand('copy'); } catch (e2) {} ta.remove(); } }
  if (!ok) { toast(t('bl_ko')); return; }
  for (const a of S.st.avis || []) a.sent = 1;
  S.st.bilan = today(); S.st.jrc = S.st.jn || 0; save(); toast(t('bl_ok')); render();
}
/* une fois par semaine, le bilan est proposé en tête d'Aujourd'hui */
const bilanDue = () => !!(S.st.tel && diffDays(S.st.bilan || S.st.tel.from, today()) >= 7);
