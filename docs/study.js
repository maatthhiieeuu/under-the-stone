'use strict';
/* Under the Stone — questions éclair (version 2.3, cahier des charges EF-21 et décision « Dimanche » validée par Matt).
   Dix questions tirées des banques de la mort subite, seulement sur les cours déjà lus. Le dimanche, la mission en compte
   deux séries : une le matin, une le soir (à partir de 16 h). Les autres jours, une série « en appoint » reste possible.
   Une bonne réponse rapporte 1 phéromone ; trois séries sont comptées par jour au plus. Aucune mise, aucun risque :
   c'est l'entraînement le plus utile à la mémoire (se tester, puis espacer). Les questions vues récemment passent après. */
const FQ_N = 10, FQ_PM = 16;
function fqSlotFree(k) { return !S.st.log.some(a => a.t === 'fq' && a.k === k && a.d === today()); }
async function fqPool() {
  const st = S.ctx ? S.ctx.st : effective(), seen = S.st.fqs || {}, pool = [], box = new Set(boxDue()), due = new Set([...box].map(id => id.split('|')[0]));
  for (const c of S.idx.courses.filter(x => x.nq && (st.read[x.key] || due.has(x.key)))) {
    let body; try { body = await text(c); } catch (e) { continue; }
    (body.quiz || []).forEach((q, i) => (st.read[c.key] || box.has(c.key + '|' + i)) && pool.push({id: c.key + '|' + i, key: c.key, ...q, box: box.has(c.key + '|' + i) ? 1 : 0, last: seen[c.key + '|' + i] || ''}));
  }
  return pool;
}
function fqPick(pool, seed) {
  const mix = shuffled(pool, seed).map(o => o.a);
  mix.sort((a, b) => (b.box || 0) - (a.box || 0) || a.last.localeCompare(b.last));      // ratées à reposer, puis jamais vues, puis les plus anciennes
  const out = [], per = {};
  for (const q of mix) {                                          // au plus 3 questions par cours dans une série
    if (out.length >= FQ_N) break;
    if (!q.box && (per[q.key] || 0) >= 3) continue;
    per[q.key] = (per[q.key] || 0) + 1; out.push(q);
  }
  for (const q of mix) { if (out.length >= FQ_N) break; if (!out.includes(q)) out.push(q); }
  return out.sort((a, b) => a.lv - b.lv).map((q, i) => {
    const o = shuffled(q.a.map((x, j) => ({x, ok: j === 0})), seed + 'o' + i);
    return {id: q.id, key: q.key, q: q.q, lv: q.lv, ex: q.ex, opts: o.map(y => y.a.x), good: o.findIndex(y => y.a.ok)};
  });
}
async function fqOpen(slot) {
  const d = today(), h = new Date(gNow()).getHours();
  let k = slot === 'am' || slot === 'pm' ? slot : 'x';
  if (k === 'pm' && h < FQ_PM) { toast(t('fq_pm_wait', FQ_PM)); return; }
  if (k !== 'x' && !fqSlotFree(k)) k = 'x';
  openOver('flash', {slot: k, busy: true, i: 0, score: 0});
  const pool = await fqPool();
  const P = S.over; if (!P || P.kind !== 'flash') return;
  P.busy = false;
  if (!pool.length) { P.none = true; renderOver(); return; }
  P.qs = fqPick(pool, d + k + S.st.log.filter(a => a.t === 'fq' && a.d === d).length);
  P.phase = 'q'; renderOver();
}
function fqAnswer(j) {
  const P = S.over; if (!P || P.kind !== 'flash' || P.phase !== 'q') return;
  const q = P.qs[P.i]; P.ans = j; P.ok = j === q.good; if (P.ok) P.score++;
  (S.st.fqs = S.st.fqs || {})[q.id] = today(); qNote(q.id, q.key, q.lv, P.ok); save();
  P.phase = 'fb'; renderOver();
}
function fqNext() {
  const P = S.over; if (!P || P.kind !== 'flash' || P.phase !== 'fb') return;
  P.i++; P.ans = null;
  if (P.i < P.qs.length) { P.phase = 'q'; renderOver(); overTop(); return; }
  P.phase = 'end';
  S.st.log.push({id: rid(), t: 'fq', k: P.slot, d: today(), ts: Date.now(), score: P.score, n: P.qs.length, en: lang() === 'en'});
  const keep = new Set(Object.entries(S.st.fqs || {}).sort((a, b) => b[1].localeCompare(a[1])).slice(0, 600).map(e => e[0]));
  for (const id in S.st.fqs) if (!keep.has(id)) delete S.st.fqs[id];
  save(); gameUpdate(); renderOver(); overTop();
}
function pageFlash() {
  const P = S.over, head = `<div class="pl">⚡ ${t('fq_t')}${P.slot === 'am' ? ' · ' + t('fq_am') : P.slot === 'pm' ? ' · ' + t('fq_pm') : ''}</div>`;
  if (P.busy) return head + `<p class="muted">${t('opening')}</p>`;
  if (P.none) return head + `<h1>${t('fq_t')}</h1><p>${t('fq_none')}</p><button class="btn wide" data-act="closeover">${t('continue')}</button>`;
  if (P.phase === 'end') {
    const n = S.st.log.filter(a => a.t === 'fq' && a.d === today()).length;
    return head + `<h1>${P.score} / ${P.qs.length}</h1><p class="result ok">${t('fq_end', P.score)}${n > 3 ? '<br>' + t('fq_cap') : ''}</p>
      <p class="muted small">${t('fq_why')}</p><button class="btn primary wide" data-act="closeover">${t('continue')}</button>`;
  }
  const q = P.qs[P.i], fb = P.phase === 'fb';
  return head + `<div class="sdbar"><span>${t('sd_q', P.i + 1, P.qs.length)} · ${esc(q.key)}</span><span>✓ ${P.score}</span></div>
    <div class="q"><p><b>${esc(q.q)}</b></p><div class="opts">${q.opts.map((o, j) => `<button class="opt ${fb ? (j === q.good ? 'ok' : j === P.ans ? 'ko' : '') : ''}" data-act="fqans" data-j="${j}" ${fb ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div></div>
    ${fb ? `<p class="result ${P.ok ? 'ok' : 'ko'}">${P.ok ? t('sd_ok') : t('sd_good', esc(q.opts[q.good]))}${q.ex ? '<br><span class="small">' + esc(q.ex) + '</span>' : ''}</p>
      <button class="btn primary wide" data-act="fqnext">${P.i + 1 < P.qs.length ? t('sd_next') : t('fq_finish')}</button>` : ''}`;
}
/* carte « en appoint » d'Aujourd'hui et entrée de Plus */
function fqCard() {
  const st = S.ctx ? S.ctx.st : effective(), due = boxDue().length;
  if (!due && !S.idx.courses.some(c => c.nq && st.read[c.key])) return '';
  const n = S.st.log.filter(a => a.t === 'fq' && a.d === today()).length;
  return `<section class="card"><h3>⚡ ${t('fq_t')}</h3><p class="small">${due ? `<b>${t('fq_due', due)}</b>` : t('fq_extra')}</p>
    <button class="btn wide" data-act="flash" data-k="x">${t('fq_go')}</button>${n ? `<p class="muted small center">${t('fq_today', n)}</p>` : ''}</section>`;
}
