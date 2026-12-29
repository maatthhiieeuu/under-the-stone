'use strict';
/* Under the Stone — questions éclair (version 2.3, cahier des charges EF-21 et décision « Dimanche » validée par Matt).
   Dix questions, seulement sur les cours déjà lus. Le dimanche, la mission en compte deux séries : une le matin, une le soir
   (à partir de 16 h). Les autres jours, une série « en appoint » reste possible. Trois séries rapportent par jour, au plus.
   Aucune mise, aucun risque : c'est l'entraînement le plus utile à la mémoire (se tester, puis espacer).
   Depuis la 3.3, la série suit Matt : les écarts à refaire d'abord, autrement posés, puis les cours les plus faibles, au
   niveau de chacun. La question suivante est choisie après chaque réponse : trois réussites, et le cours monte d'un cran. */
const FQ_N = 10, FQ_PM = 16, FQ_GAP = 6, FQ_PER = 3;
function fqSlotFree(k) { return !S.st.log.some(a => a.t === 'fq' && a.k === k && a.d === today()); }
/* les questions des cours lus (ou d'un seul cours) et les écarts à refaire aujourd'hui, même d'un cours pas encore lu */
async function fqPool(only) {
  const st = S.ctx ? S.ctx.st : effective(), pool = {}, box = new Set(boxDue()), due = new Set([...box].map(id => id.split('|')[0]));
  for (const c of S.idx.courses.filter(x => x.nq && (only ? x.key === only : st.read[x.key] || due.has(x.key)))) {
    let body; try { body = await text(c); } catch (e) { continue; }
    const L = bank(c, body).filter(q => only || st.read[c.key] || box.has(q.id)); if (L.length) pool[c.key] = L;
  }
  return pool;
}
/* le plan d'une série : des écarts (id) et des cours (key) ; la question d'un cours n'est choisie qu'au moment de la poser */
function fqPlan(pool, seed, only) {
  const all = Object.values(pool).flat(), d = today(), fresh = q => !(famOf(q.id) && famOf(q.id).d === d), st = S.ctx ? S.ctx.st : effective();
  const gaps = shuffled(all.filter(q => adBox(q.id) && adBox(q.id).due <= d), seed).map(o => o.a).sort((a, b) => adBox(a.id).n - adBox(b.id).n || adBox(a.id).due.localeCompare(adBox(b.id).due)).slice(0, only ? FQ_N : FQ_GAP);
  const per = {}, turn = []; for (const q of gaps) per[q.key] = (per[q.key] || 0) + 1;
  /* cours : le plus faible d'abord ; à égalité, celui qui est le plus près de son palier */
  const K = shuffled(Object.keys(pool).filter(k => only || st.read[k]), seed + 'k').map(o => o.a).map(k => ({k, a: adStat(k), left: pool[k].filter(q => fresh(q) && !gaps.includes(q)).length}))
    .filter(x => x.left).sort((x, y) => x.a.pal - y.a.pal || (y.a.pal < 3 ? y.a.R[y.a.pal + 2] : 0) - (x.a.pal < 3 ? x.a.R[x.a.pal + 2] : 0));
  const need = Math.min(FQ_N, all.length) - gaps.length, take = {};
  for (const x of K) { const n = only ? need : Math.min(FQ_PER - (per[x.k] || 0), x.left, need - Object.values(take).reduce((s, v) => s + v, 0)); if (n > 0) take[x.k] = Math.min(n, x.left); }
  let miss = need - Object.values(take).reduce((s, v) => s + v, 0);
  for (const x of K) { const more = Math.min(miss, x.left - (take[x.k] || 0)); if (more > 0) { take[x.k] = (take[x.k] || 0) + more; miss -= more; } }
  if (miss > 0) for (const k of Object.keys(pool)) { const more = Math.min(miss, pool[k].filter(q => !gaps.includes(q)).length - (take[k] || 0)); if (more > 0) { take[k] = (take[k] || 0) + more; miss -= more; } }   // tout a déjà été posé aujourd'hui
  while (Object.values(take).some(v => v > 0)) for (const k of Object.keys(take)) if (take[k] > 0) { take[k]--; turn.push({key: k}); }
  /* les cours se relaient, les écarts s'intercalent */
  const G1 = gaps.map(q => ({id: q.id, key: q.key})), out = [];
  while (G1.length || turn.length) { if (G1.length) out.push(G1.shift()); if (turn.length) out.push(turn.shift()); }
  return out;
}
function fqNextQ(P) {
  const x = P.plan[P.i], L = P.pool[x.key], out = new Set(P.qs.map(q => q.id).concat(P.plan.slice(P.i + 1).map(y => y.id)));
  const rest = L.filter(y => !out.has(y.id)), ok = rest.filter(y => !adBox(y.id) || adBox(y.id).due > today());      // les écarts en trop attendent la série suivante
  return adAsk(x.id ? L.find(y => y.id === x.id) : adSort(ok.length ? ok : rest, adStat(x.key).W, P.seed + P.i)[0], P.seed + P.i);
}
async function fqOpen(slot) {
  const d = today(), h = new Date(gNow()).getHours(), only = String(slot || '').startsWith('c:') ? slot.slice(2) : '';
  let k = slot === 'am' || slot === 'pm' ? slot : 'x';
  if (k === 'pm' && h < FQ_PM) { toast(t('fq_pm_wait', FQ_PM)); return; }
  if (k !== 'x' && !fqSlotFree(k)) k = 'x';
  openOver('flash', {slot: k, only, busy: true, i: 0, score: 0, pts: 0, qs: [], bad: []}); overTop();
  const P = S.over; await adReady(); P.pool = await fqPool(only);
  if (S.over !== P) return;
  P.busy = false; P.seed = d + k + S.st.log.filter(a => a.t === 'fq' && a.d === d).length; P.plan = fqPlan(P.pool, P.seed, only);
  if (!P.plan.length) { P.none = true; renderOver(); return; }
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
  S.st.log.push({id: rid(), t: 'fq', k: P.slot, d: today(), ts: Date.now(), score: P.score, n: P.qs.length, p: P.pts, en: lang() === 'en'});
  save(); gameUpdate(); renderOver(); overTop(); jrSend();
}
function pageFlash() {
  const P = S.over, head = `<div class="pl">⚡ ${t('fq_t')}${P.only ? ' · ' + esc(P.only) : P.slot === 'am' ? ' · ' + t('fq_am') : P.slot === 'pm' ? ' · ' + t('fq_pm') : ''}</div>`;
  if (P.busy) return head + `<p class="muted">${t('opening')}</p>`;
  if (P.none) return head + `<h1>${t('fq_t')}</h1><p>${t('fq_none')}</p><button class="btn wide" data-act="closeover">${t('continue')}</button>`;
  if (P.phase === 'end') {
    const n = S.st.log.filter(a => a.t === 'fq' && a.d === today()).length;
    return head + `<h1>${P.score} / ${P.qs.length}</h1><p class="result ok">${t('fq_end', P.pts)}${n > 3 ? '<br>' + t('fq_cap') : ''}</p>
      ${levelLine()}${badList(P.bad)}<p class="muted small">${t('fq_why')}</p>
      <button class="btn primary wide" data-act="closeover">${t('continue')}</button><button class="btn wide" data-act="levels">${t('nv_open')}</button>`;
  }
  const q = P.qs[P.i], fb = P.phase === 'fb'; if (!fb) qSeen(q.id);
  return head + `<div class="sdbar"><span>${t('sd_q', P.i + 1, P.plan.length)} · ${esc(q.key)} · ${lvStars(q.lv)}</span><span>✓ ${P.score}</span></div>
    <div class="q">${adHead(q)}<p><b>${esc(q.q)}</b></p><div class="opts">${q.opts.map((o, j) => `<button class="opt ${fb ? (j === q.good ? 'ok' : j === P.ans ? 'ko' : '') : ''}" data-act="fqans" data-j="${j}" ${fb ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div></div>
    ${fb ? `<p class="result ${P.ok ? 'ok' : 'ko'}">${P.ok ? t('sd_ok') : t('sd_good', esc(q.opts[q.good]))}${q.ex ? '<br><span class="small">' + esc(q.ex) + '</span>' : ''}</p>${adFoot(q)}
      <button class="btn primary wide" data-act="fqnext">${P.i + 1 < P.plan.length ? t('sd_next') : t('fq_finish')}</button>` : ''}`;
}
/* carte « en appoint » d'Aujourd'hui et entrée de Plus */
function fqCard() {
  const st = S.ctx ? S.ctx.st : effective(), due = boxDue().length;
  if (!due && !S.idx.courses.some(c => c.nq && st.read[c.key])) return '';
  const n = S.st.log.filter(a => a.t === 'fq' && a.d === today()).length;
  return `<section class="card"><h3>⚡ ${t('fq_t')}</h3><p class="small">${due ? `<b>${t('fq_due', due)}</b>` : t('fq_extra')}</p>${levelLine()}
    <div class="row2"><button class="btn primary" data-act="flash" data-k="x">${t('fq_go')}</button><button class="btn" data-act="levels">${t('nv_open')}</button></div>${n ? `<p class="muted small center">${t('fq_today', n)}</p>` : ''}</section>`;
}
