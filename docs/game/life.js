'use strict';
/* Under the Stone — ponte choisie, piste de recrutement, âge des fourmis, tour de la semaine (version 3.1, demandes de Matt du 27/12/2026). */

/* ---------- ponte : beaucoup d'œufs, ou peu d'œufs mieux nourris ----------
   rate : vitesse de ponte ; cost : nectar par œuf ; exc : points de chance en plus d'une fourmi exceptionnelle ; maj : chance d'une major */
const REG = {many: {rate: 1.5, cost: 1, exc: -2, maj: 0}, even: {rate: 1, cost: 1, exc: 0, maj: 0}, few: {rate: 0.5, cost: 2, exc: 8, maj: 10}}, REG_MAJ = 12;
const regime = () => (G && REG[G.reg] ? G.reg : 'even');
function newEgg(ts) {
  const R = REG[regime()], b = broodId({st: 'egg', h: 24});
  if (R.exc) b.rg = R.exc;
  if (R.maj && workers() >= REG_MAJ && h01(G.created + '|maj|' + b.i) * 100 < R.maj) b.mj = 1;
  return b;
}
function regHtml() {
  const r = regime(), R = REG[r];
  return `<p class="small"><b>${t('rg_t')}</b></p><div class="seg">${Object.keys(REG).map(k => `<button class="btn small ${k === r ? 'primary' : ''}" data-act="regime" data-v="${k}">${t('rg_' + k)}</button>`).join('')}</div>
    <p class="muted small">${t('rg_d_' + r, Math.max(0, CARE.base + R.exc), R.maj, REG_MAJ)}</p>`;
}

/* ---------- piste de recrutement : des phéromones contre de la nourriture ---------- */
const REC = {P: 20, F: 15, h: 3, day: 3};
function recState() { const d = gDay(gNow()); if (!G.rec || (G.rec.d !== d && !(G.rec.end > G.t))) G.rec = {d, n: 0, end: 0}; else if (G.rec.d !== d) { G.rec.d = d; G.rec.n = 0; } return G.rec; }
function recCan() {
  if (founding()) return 'found'; if (hibOn()) return 'hib'; const R = recState();
  return R.end > G.t ? 'run' : R.n >= REC.day ? 'day' : G.res.P < REC.P ? 'P' : jobCount('forage') < 1 ? 'job' : '';
}
function recGo() { const w = recCan(); if (w) return w; const R = recState(); G.res.P -= REC.P; R.n++; R.end = G.t + REC.h * HOUR; gLog('rec', 'A strong trail calls the foragers out.', 'Une forte piste appelle les fourrageuses dehors.'); return ''; }
const recBonus = ts => (G.rec && ts <= G.rec.end ? REC.F / REC.h : 0);
function recCard() {
  if (!G || founding() || hibOn()) return '';
  const w = recCan(), R = recState();
  return `<section class="card rec"><h3>${ICON.P} → ${ICON.F} ${t('rc_t')}</h3><p class="small">${t('rc_d', REC.P, REC.F, REC.h)}</p>
    <button class="btn wide" data-act="recruit" ${w ? 'disabled' : ''}>${w ? t('rc_no_' + w, dur(R.end - gNow())) : t('rc_go', REC.P, REC.F, REC.day - R.n)}</button></section>`;
}

/* ---------- âge : un jour réel compte pour une semaine de fourmi ----------
   Une ouvrière vit 2 à 3 ans de fourmi, soit 104 à 156 jours réels ; un peu moins pour une naine ou une chétive, un peu plus pour une
   exceptionnelle. La reine vieillit aussi, mais ne meurt pas : sa durée de vie (20 à 30 ans) dépasse celle du Master. */
const AGE_X = 7, YEAR = 365 * 24 * HOUR;
const antYears = (a, ts) => Math.max(0, ((ts || gNow()) - a.born) * AGE_X / YEAR);
const antLife = a => (2 + h01(G.created + '|life|' + a.id)) * (a.n ? 0.85 : 1) * (a.q < 0 ? 0.85 : a.q > 0 ? 1.15 : 1);
const ageStage = a => { const p = antYears(a) / antLife(a); return p < 0.15 ? 'young' : p < 0.75 ? 'adult' : 'old'; };
const y1 = x => { const s = x.toFixed(1); return lang() === 'fr' ? s.replace('.', ',') : s; };
const ageLine = a => t('ag_line', t('ag_' + ageStage(a)), y1(antYears(a)), y1(antLife(a)));
const queenYears = () => Math.max(0, (gNow() - G.created) * AGE_X / YEAR);
function ageTick(ts) {
  for (const a of (G.ants || []).filter(x => antYears(x, ts) >= antLife(x) && x.job !== 'exp')) {
    if (antDie(a, 'age', ts)) gLog('age', `${a.id} died of old age, after a full life.`, `${a.id} est morte de vieillesse, après une vie complète.`, ts);
  }
}

/* ---------- tour de la semaine : les révisions et les fonctions qui servent le plus, une fois chacune ---------- */
const TOUR = [
  ['ls', w => S.st.log.some(a => (a.t === 'ls' || a.t === 'cc') && a.d >= w), 'nav', 'courses'], ['lq', w => S.st.log.some(a => a.t === 'lq' && a.d >= w), 'nav', 'courses'],
  ['rev', w => S.st.log.some(a => a.t === 'rev' && a.d >= w), 'nav', 'courses'], ['fq', w => S.st.log.some(a => a.t === 'fq' && a.d >= w), 'flash', 'x'],
  ['sd', w => !!(G.sd && G.sd.log.some(e => !e.open && e.d >= w)), 'sudden', ''], ['fn', w => Object.keys(G.eng).some(d => d >= w && (G.eng[d].fn || []).length), 'fn', ''],
  ['au', w => Object.values(S.st.au || {}).some(d => d >= w), 'listen', ''], ['ws', w => S.st.log.some(a => a.t === 'ws' && a.d >= w), 'nav', 'grad'],
  ['care', w => (G.care && G.care.day && G.care.day.n > 0 && G.care.day.d >= w) || Object.entries((S.st.tel || {d: {}}).d).some(([d, D]) => d >= w && D.a.care), 'careall', '']];
const TOUR_AT = [3, 6, 9], TOUR_F = [10, 20, 30], TOUR_Q = [3, 5, 8];
const weekOf = d => addDays(d, -((parseD(d).getDay() + 6) % 7));
const tourDone = () => { const w = weekOf(today()); return TOUR.map(x => !!x[1](w)); };
function tourCheck() {
  const out = [], w = weekOf(today()); if (!G) return out;
  if (!G.tour || G.tour.w !== w) G.tour = {w, got: 0};
  const n = tourDone().filter(Boolean).length;
  while (G.tour.got < TOUR_AT.length && n >= TOUR_AT[G.tour.got]) {
    const i = G.tour.got++;
    if (founding()) { fStrength(TOUR_Q[i]); out.push(t('to_got_q', TOUR_AT[i], TOUR_Q[i])); } else { G.res.F += TOUR_F[i]; out.push(t('to_got', TOUR_AT[i], TOUR_F[i])); }
    if (i === TOUR_AT.length - 1) careCharge(3 * CARE.cost);
  }
  return out;
}
function tourCard() {
  if (!G) return '';
  const D = tourDone(), n = D.filter(Boolean).length, nx = TOUR_AT.findIndex(x => n < x);
  return `<section class="card tour"><h3>${t('to_t')} · ${n}/${TOUR.length}</h3><p class="muted small">${nx < 0 ? t('to_all') : t('to_d', TOUR_AT[nx] - n, founding() ? t('to_r_q', TOUR_Q[nx]) : t('to_r', TOUR_F[nx]))}</p><div class="prog"><i style="width:${Math.round(100 * n / TOUR.length)}%"></i></div>
    <ul class="mslist">${TOUR.map((x, i) => `<li class="${D[i] ? 'ok' : ''}"><span>${D[i] ? '✓' : '○'} ${t('to_' + x[0])}</span>${D[i] ? '' : `<button class="btn small" data-act="${x[2]}"${x[3] ? ` data-v="${x[3]}" data-k="${x[3]}"` : ''}>${t('to_go')}</button>`}</li>`).join('')}</ul></section>`;
}
