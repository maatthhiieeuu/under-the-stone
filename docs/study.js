'use strict';
/* Under the Stone — questions éclair (version 2.3, cahier des charges EF-21 et décision « Dimanche » validée par Matt).
   Dix questions, seulement sur les cours déjà lus. Le dimanche, la mission en compte deux séries : une le matin, une le soir
   (à partir de 16 h). Les autres jours, une série « en appoint » reste possible. Trois séries rapportent par jour, au plus.
   Aucune mise, aucun risque : c'est l'entraînement le plus utile à la mémoire (se tester, puis espacer).
   Depuis la 3.3, la série suit Matt : les écarts à refaire d'abord, autrement posés, puis les cours les plus faibles, au
   niveau de chacun. La question suivante est choisie après chaque réponse : trois réussites, et le cours monte d'un cran.
   Depuis la 3.4 : exercices de schéma et de définition, un mot du métier par série, un modèle par jour, reprise de chaque erreur
   avant la fin (notion.js) ; une série courte « d » entre dans la mission de chaque jour, sauf le dimanche. */
const FQ_N = 10, FQ_PM = 16, FQ_GAP = 6, FQ_PER = 3;
function fqSlotFree(k) { return !S.st.log.some(a => a.t === 'fq' && a.k === k && a.d === today()); }
/* les questions des cours lus (ou d'un seul cours) et les écarts à refaire aujourd'hui, même d'un cours pas encore lu */
async function fqPool(only, no, mod) {
  const st = S.ctx ? S.ctx.st : effective(), pool = {}, box = new Set(boxDue()), due = new Set([...box].map(id => id.split('|')[0]));
  for (const c of S.idx.courses.filter(x => x.nq && (only ? x.key === only : st.read[x.key] || due.has(x.key)))) {
    let body; try { body = await text(c); } catch (e) { continue; }
    const L = bank(c, body).filter(q => no ? q.no === no : only || st.read[c.key] || box.has(q.id)); if (L.length) pool[c.key] = L;
  }
  if (!only || only === CULT) { const L = modPool(mod).filter(q => !no || q.no === no); if (L.length) pool[CULT] = L; }
  return pool;
}
/* le plan d'une série : des écarts (id) et des cours (key) ; la question d'un cours n'est choisie qu'au moment de la poser */
function fqPlan(pool, seed, only, no) {
  if (no) { const k = Object.keys(pool)[0]; return k ? Array.from({length: Math.min(4, pool[k].length + 1)}, () => ({key: k})) : []; }      // une seule notion : quatre questions
  const all = Object.values(pool).flat(), d = today(), fresh = q => !(famOf(q.id) && famOf(q.id).d === d), st = S.ctx ? S.ctx.st : effective();
  const gaps = shuffled(all.filter(q => adBox(q.id) && adBox(q.id).due <= d), seed).map(o => o.a).sort((a, b) => adBox(a.id).n - adBox(b.id).n || adBox(a.id).due.localeCompare(adBox(b.id).due)).slice(0, only ? FQ_N : FQ_GAP);
  const usual = q => !isSig(q);
  const per = {}, turn = []; for (const q of gaps) per[q.key] = (per[q.key] || 0) + 1;
  /* cours : le plus faible d'abord ; à égalité, celui qui est le plus près de son palier */
  const K = shuffled(Object.keys(pool).filter(k => only || st.read[k]), seed + 'k').map(o => o.a).map(k => ({k, a: adStat(k), left: pool[k].filter(q => usual(q) && fresh(q) && !gaps.includes(q)).length}))
    .filter(x => x.left).sort((x, y) => x.a.pal - y.a.pal || (y.a.pal < 3 ? y.a.R[y.a.pal + 2] : 0) - (x.a.pal < 3 ? x.a.R[x.a.pal + 2] : 0));
  const need = Math.min(FQ_N, all.length) - gaps.length, take = {};
  for (const x of K) { const n = only ? need : Math.min(FQ_PER - (per[x.k] || 0), x.left, need - Object.values(take).reduce((s, v) => s + v, 0)); if (n > 0) take[x.k] = Math.min(n, x.left); }
  let miss = need - Object.values(take).reduce((s, v) => s + v, 0);
  for (const x of K) { const more = Math.min(miss, x.left - (take[x.k] || 0)); if (more > 0) { take[x.k] = (take[x.k] || 0) + more; miss -= more; } }
  if (miss > 0) for (const k of Object.keys(pool)) { if (k === CULT) continue; const more = Math.min(miss, pool[k].filter(q => usual(q) && !gaps.includes(q)).length - (take[k] || 0)); if (more > 0) { take[k] = (take[k] || 0) + more; miss -= more; } }   // tout a déjà été posé aujourd'hui
  while (Object.values(take).some(v => v > 0)) for (const k of Object.keys(take)) if (take[k] > 0) { take[k]--; turn.push({key: k}); }
  /* une place pour un mot du métier, une pour un modèle déjà vu et pas encore acquis */
  if (!only && turn.length > 3) {
    const V = Object.keys(pool).filter(k => pool[k].some(q => isSig(q) && fresh(q) && sigOk(q) < 3)), v = shuffled(V, seed + 'v')[0]; if (v) turn[turn.length - 1] = {key: v.a, voc: 1};
    if ((pool[CULT] || []).some(q => fresh(q) && !adBox(q.id) && !noDone(noState(CULT + '|' + q.no)))) turn[turn.length - 2] = {key: CULT};
  }
  /* les cours se relaient, les écarts s'intercalent */
  const G1 = gaps.map(q => ({id: q.id, key: q.key})), out = [];
  while (G1.length || turn.length) { if (G1.length) out.push(G1.shift()); if (turn.length) out.push(turn.shift()); }
  return out;
}
function fqNextQ(P) {
  const x = P.plan[P.i], L = P.pool[x.key], out = new Set(P.qs.map(q => q.id).concat(P.plan.slice(P.i + 1).map(y => y.id)));
  const kind = L.filter(y => x.voc ? isSig(y) : !isSig(y)), rest = kind.filter(y => !out.has(y.id)), ok = rest.filter(y => !adBox(y.id) || adBox(y.id).due > today());      // les écarts en trop attendent la série suivante
  const last = P.qs.slice(-3).map(q => q.no).filter(Boolean), far = L0 => P.no ? L0 : L0.filter(y => !y.no || !last.includes(y.no)), C = far(ok).length ? far(ok) : ok.length ? ok : rest.length ? rest : kind;      // pas deux fois la même notion à la suite
  const one = x.id && L.find(y => y.id === x.id), S1 = x.voc ? shuffled(C, P.seed + P.i).map(o => o.a).sort((a, b) => sigOk(a) - sigOk(b) || ((famOf(a.id) || {}).d || '').localeCompare((famOf(b.id) || {}).d || '')) : adSort(C, adStat(x.key).W, P.seed + P.i);
  for (const b of one ? [one, ...S1] : S1) { const q = adAsk(b, P.seed + P.i); if (q) return q; }
  return adAsk(L.find(y => !y.dr) || L[0], P.seed + P.i);
}
async function fqOpen(slot) {
  const d = today(), h = new Date(gNow()).getHours(), at = String(slot || ''), nid = at.startsWith('n:') ? at.slice(2) : '', only = at.startsWith('c:') ? at.slice(2) : nid ? nid.split('|')[0] : '', no = nid ? nid.slice(only.length + 1) : '';
  let k = slot === 'am' || slot === 'pm' || slot === 'd' ? slot : 'x';
  if (k === 'pm' && h < FQ_PM) { toast(t('fq_pm_wait', FQ_PM)); return; }
  if (k !== 'x' && !fqSlotFree(k)) k = 'x';
  const P0 = {slot: k, only, no, busy: true, i: 0, score: 0, pts: 0, qs: [], bad: []};
  if (S.over) { S.over = {kind: 'flash', ...P0}; renderOver(); } else openOver('flash', P0); overTop();
  const P = S.over; await adReady(); P.mod = only ? null : modNew(); P.pool = await fqPool(only, no, P.mod || (only === CULT && no ? {id: no} : null));
  if (S.over !== P) return;
  P.busy = false; P.seed = d + k + S.st.log.filter(a => a.t === 'fq' && a.d === d).length; P.plan = fqPlan(P.pool, P.seed, only, no);
  if (!P.plan.length) { P.none = true; renderOver(); return; }
  if (P.mod) {                                                       // le modèle du jour : vu, demandé tout de suite, puis redemandé plus loin dans la série
    const M = (P.pool[CULT] || []).filter(q => q.no === P.mod.id).map(q => ({id: q.id, key: CULT}));
    if (M[0]) P.plan.unshift(M[0]); if (M[1]) P.plan.splice(Math.min(6, P.plan.length), 0, M[1]);
    P.phase = 'mod'; renderOver(); return;
  }
  P.qs.push(fqNextQ(P)); P.phase = 'q'; renderOver();
}
function fqAnswer(j) {
  const P = S.over; if (!P || P.kind !== 'flash' || P.phase !== 'q') return;
  const q = P.qs[P.i]; P.ans = j; P.ok = qDone(q, j, 'f'); if (P.ok) { P.score++; P.pts += AD_PTS[q.lv]; } else P.bad.push(q);
  P.phase = 'fb'; renderOver();
}
function fqNext() {
  const P = S.over; if (!P || P.kind !== 'flash' || P.phase !== 'fb') return;
  P.i++; P.ans = null;
  if (P.i < P.plan.length) { P.qs.push(fqNextQ(P)); P.phase = 'q'; renderOver(); overTop(); return; }
  P.phase = 'end';
  if (!P.no) { S.st.log.push({id: rid(), t: 'fq', k: P.slot, d: today(), ts: Date.now(), score: P.score, n: P.qs.length, p: P.pts, en: lang() === 'en'}); if (P.qs.length > 7) { P.clean = !P.bad.length; sfNote(null, P.clean); } }
  if (P.bad.length) repInit(P, P.bad, P.pool);
  save(); gameUpdate(); renderOver(); overTop(); jrSend();
}
function pageFlash() {
  const P = S.over, head = `<div class="pl">⚡ ${t('fq_t')}${P.only ? ' · ' + esc(P.only === CULT ? t('md_t') : P.only) : P.slot === 'am' ? ' · ' + t('fq_am') : P.slot === 'pm' ? ' · ' + t('fq_pm') : ''}</div>`;
  if (P.busy) return head + `<p class="muted">${t('opening')}</p>`;
  if (P.none) return head + `<h1>${t('fq_t')}</h1><p>${t('fq_none')}</p><button class="btn wide" data-act="closeover">${t('continue')}</button>`;
  if (P.phase === 'mod') return head + pageMod(P);
  if (P.phase === 'rep') return head + repHtml(P);
  if (P.phase === 'end') {
    const n = S.st.log.filter(a => a.t === 'fq' && a.d === today()).length;
    return head + `<h1>${P.score} / ${P.qs.length}</h1>${sfLine(P.clean)}${P.no ? '' : `<p class="result ok">${t('fq_end', P.pts)}${n > 3 ? '<br>' + t('fq_cap') : ''}</p>`}${repSum(P)}
      ${levelLine()}${badList(P.bad)}<p class="muted small">${t('fq_why')}</p>
      <button class="btn primary wide" data-act="closeover">${t('continue')}</button><button class="btn wide" data-act="levels">${t('nv_open')}</button>`;
  }
  const q = P.qs[P.i], fb = P.phase === 'fb'; if (!fb) qSeen(q.id);
  return head + `<div class="sdbar"><span>${t('sd_q', P.i + 1, P.plan.length)} · ${esc(q.key === CULT ? t('md_t') : q.key)} · ${lvStars(q.lv)}</span><span>✓ ${P.score}</span></div>
    ${qFace(q, fb, P.ans, 'fqans')}
    ${fb ? `${qBack(q, P.ok)}
      <button class="btn primary wide" data-act="fqnext">${P.i + 1 < P.plan.length ? t('sd_next') : t('fq_finish')}</button>` : ''}`;
}
/* carte « en appoint » d'Aujourd'hui et entrée de Plus */
function fqCard() {
  const st = S.ctx ? S.ctx.st : effective(), due = boxDue().length;
  if (!due && !S.idx.courses.some(c => c.nq && st.read[c.key])) return '';
  if (mission().items.some(it => it.type === 'flash' && !it.done)) return '';      // déjà dans la mission du jour
  const n = S.st.log.filter(a => a.t === 'fq' && a.d === today()).length;
  return `<section class="card"><h3>⚡ ${t('fq_t')}</h3><p class="small">${due ? `<b>${t('fq_due', due)}</b>` : t('fq_extra')}</p>${levelLine()}
    <div class="row2"><button class="btn primary" data-act="flash" data-k="x">${t('fq_go')}</button><button class="btn" data-act="levels">${t('nv_open')}</button></div>${n ? `<p class="muted small center">${t('fq_today', n)}</p>` : ''}</section>`;
}
