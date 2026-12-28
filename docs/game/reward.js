'use strict';
/* Under the Stone — écran unique des nouvelles, prochain gain, coffres de fin de leçon (version 3.2, accord de Matt du 28/12/2026).
   Le bonus de série pardonne un jour par semaine : voir studyCtx (app.js). */

/* ---------- les nouvelles de la colonie, en un seul écran ---------- */
function newsNext() {
  if (!G || S.over || S.view === 'read') return;
  const L = [];
  if (S.showMajor) L.push({kind: 'major'});
  for (const k of S.story || []) L.push({kind: 'story', k});
  for (const id of S.gifts || []) L.push({kind: 'gift', id});
  if (!L.length) return;
  S.showMajor = false; S.story = []; S.gifts = [];
  if (L.length === 1) { const {kind, ...o} = L[0]; openOver(kind, o); } else openOver('news', {L});
}
function pageNews() {
  const P = S.over, one = o => {
    S.over = o; const h = o.kind === 'major' ? pageMajor() : o.kind === 'gift' ? pageGift() : pageStory(); S.over = P;
    const title = (h.match(/<h1>([\s\S]*?)<\/h1>/) || [])[1] || '';
    return `<details class="card newsit"><summary>${title}${o.id ? ` · ${esc(o.id)}` : ''}</summary>${h.replace(/<div class="pl">[\s\S]*?<\/div>/, '').replace(/<h1>[\s\S]*?<\/h1>/, '').replace(/<button[^>]*data-act="closeover"[^>]*>[\s\S]*?<\/button>/g, '')}</details>`;
  };
  return `<h1>${t('nw_t')}</h1><p class="muted">${t('nw_d', P.L.length)}</p>${P.L.map(one).join('')}<button class="btn primary wide" data-act="closeover">${t('continue')}</button>`;
}

/* ---------- prochain gain : la salle la plus proche, et ce qu'il manque ---------- */
function goalNext() {
  if (!G || founding() || hibOn()) return null;
  const L = [];
  for (const id in BUILDINGS) {
    const lv = G.b[id] || 0; if (lv >= BUILDINGS[id].max || (!lv && !unlocked(id)) || (G.build && G.build.id === id)) continue;
    const c = buildCost(id, lv + 1), p = Math.max(0, Math.ceil(c.P - G.res.P)), f = Math.max(0, Math.ceil(c.F - G.res.F));
    L.push({id, to: lv + 1, c, p, f, r: (Math.min(c.P, G.res.P) / (c.P || 1) + Math.min(c.F, G.res.F) / (c.F || 1)) / 2, far: c.F > foodCap() ? 1 : 0});
  }
  return L.sort((a, b) => a.far - b.far || (a.p + a.f) - (b.p + b.f) || a.c.P - b.c.P)[0] || null;
}
function goalText(g) {
  if (!g.p && !g.f) return G.build ? t('gl_wait') : t('gl_ready');
  const n = Math.max(1, Math.ceil(g.p / (LS_P * comboMult(S.ctx ? S.ctx.streak : 0))));
  return [g.p ? t('gl_p', g.p, n) : '', g.f ? t('gl_f', g.f) : ''].filter(Boolean).join(' ');
}
function goalCard() {
  if (!G) return '';
  const g = goalNext(), pend = chestQ(), left = CH_DAY - chestDay().n;
  const box = pend.length ? `<button class="btn primary wide" data-act="chest" data-id="${pend[0].id}">${t('ch_open')}${pend.length > 1 ? ` (${pend.length})` : ''}</button>` : '';
  if (!g && !box && !S.chestGot) return '';
  return `<section class="card goal">${g ? `<h3>${t('gl_t')} · ${esc(L(BUILDINGS[g.id].name))} ${roman(g.to)}</h3><div class="prog"><i style="width:${Math.round(100 * g.r)}%"></i></div><p class="small">${goalText(g)}</p>${!g.p && !g.f && !G.build ? `<button class="btn wide" data-act="dig" data-id="${g.id}">${t('dig')}</button>` : ''}` : `<h3>${t('ch_t')}</h3>`}
    ${chestGotHtml()}${box}<p class="muted small">${t('ch_left', left)}</p></section>`;
}

/* ---------- coffres : trois par jour au plus, jamais vides ----------
   q 0 : leçon lue ; q 1 : test de fin de leçon fait ; q 2 : test sans faute */
const CH_DAY = 3, CH_X = [1, 1.4, 2], CH_RARE = [0.04, 0.08, 0.2];
function chestDay() { const d = today(); if (!G.ch) G.ch = {d, n: 0, q: []}; if (G.ch.d !== d) { G.ch.d = d; G.ch.n = 0; } return G.ch; }
const chestQ = () => (G ? chestDay().q : []);
function chestAdd(k, i, q) {
  if (!G) return; const C = chestDay(), id = k + '|' + i, e = C.q.find(x => x.id === id);
  if (e) { e.q = Math.max(e.q, q); gSave(); return; }                       // le test améliore le coffre encore fermé
  if (C.n >= CH_DAY || (C.had || (C.had = {}))[id]) return;                 // une leçon ne donne qu'un coffre
  C.n++; C.had[id] = 1; C.q.push({id, q}); gSave();
}
function chestOpen(id) {
  const C = chestDay(), j = C.q.findIndex(x => x.id === id); if (j < 0) return null;
  const e = C.q.splice(j, 1)[0], h = s => h01(G.created + '|coffre|' + id + '|' + s), x = CH_X[e.q], n = (a, b) => Math.round((a + h('n') * (b - a)) * x), got = [];
  if (founding()) { const v = n(2, 4); fStrength(v); got.push(t('ch_g_q', v, esc(G.name))); }
  else {
    const w = h('w');
    if (w < 0.45) { const v = n(6, 12); G.res.P += v; G.stats.P += v; got.push(`${ICON.P} ${t('ch_g_p', v)}`); }
    else if (w < 0.8) { const v = n(5, 10); G.res.F += v; got.push(`${ICON.F} ${t('ch_g_f', v)}`); }
    else { const v = Math.max(1, n(1, 2)); nectarIn(v); got.push(`${ICON.N} ${t('ch_g_n', v)}`); }
    if (h('r') < CH_RARE[e.q]) { careCharge(CARE.cost); got.push(t('ch_g_c')); }
  }
  gLog('chest', 'A lesson chest was opened.', 'Un coffre de leçon a été ouvert.');
  S.chestGot = {id, q: e.q, got}; gSave(); return S.chestGot;
}
const chestGotHtml = id => (S.chestGot && (!id || S.chestGot.id === id) ? `<div class="chgot"><b>${t('ch_got_' + S.chestGot.q)}</b>${S.chestGot.got.map(x => `<span>${x}</span>`).join('')}</div>` : '');
/* au bas de la leçon et à la fin de son test */
function chestHtml(k, i, end) {
  if (!G) return ''; const id = k + '|' + i, e = chestQ().find(x => x.id === id);
  if (!e) { const r = chestGotHtml(id), g = r && goalNext(); return r + (g ? `<p class="small center">${t('gl_t')} · ${esc(L(BUILDINGS[g.id].name))} ${roman(g.to)}. ${goalText(g)}</p>` : ''); }
  return `<button class="btn wide chest" data-act="chest" data-id="${esc(id)}">${t('ch_open')}</button>${end || e.q ? '' : `<p class="muted small center">${t('ch_test')}</p>`}`;
}
