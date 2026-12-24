'use strict';
/* Under the Stone — écrans du monde (version 2.4) : météo, site, menaces et rapports, hibernation, rangs, bestiaire. */

const fmt1 = x => (Math.round(x * 10) / 10).toLocaleString(lang() === 'fr' ? 'fr-FR' : 'en-GB');
const hm = ts => new Date(ts).toLocaleTimeString(lang() === 'fr' ? 'fr-FR' : 'en-GB', {hour: '2-digit', minute: '2-digit'});

/* ---------- météo ---------- */
function wxHtml() {
  const w = wxNow();
  return `<div class="wx"><span class="wxi">${WX_ICON[w.k]}</span><b>${fmt1(w.t)} °C</b><span>${t('wx_' + w.k)}</span><span class="muted">${t('wx_nest', fmt1(w.nest))} · ${t('wx_act', Math.round(w.act * 100))}</span></div>`;
}
function resKpis() {
  const lowW = G.res.W < wCap() * 0.15;
  return `<div class="kpis res2"><div><span>💧 ${t('W2')}</span><b class="${lowW ? 'neg' : ''}">${Math.floor(G.res.W)}/${wCap()}</b></div><div><span>⚗ ${t('A2')}</span><b>${Math.floor(G.res.A)}/${aCap()}</b></div>
    <div><span>${t('k_nano')}</span><b>${G.pop.nano || 0}</b></div></div>${lowW ? `<p class="warn small">${t('w_low')}</p>` : ''}`;
}

/* ---------- choix du site : au prologue, ou une fois pour une colonie d'avant la 2.4 ---------- */
function siteOpts(cur) {
  return Object.keys(SITES).map(k => `<label class="site ${cur === k ? 'on' : ''}"><input type="radio" name="site" value="${k}" ${cur === k ? 'checked' : ''}><b>${esc(L(SITES[k].name))}</b><span>${esc(L(SITES[k].desc))}</span></label>`).join('');
}
function siteCard() {
  if (G.siteChosen) return '';
  return `<section class="card site-card"><h3>${t('site_t')}</h3><p class="small">${t('site_p')}</p><form data-form="site">${siteOpts(G.site || 'stone')}<button class="btn primary wide">${t('site_ok')}</button></form></section>`;
}

/* ---------- menaces, rapports, réparations ---------- */
function threatCard() {
  const W = G.th.warn, reps = G.th.rep.slice(0, G.th.unseen || 0).filter(r => !r.seen).slice(0, 3), dmg = Object.keys(G.th.dmg || {}).filter(k => G.th.dmg[k]);
  const eve = W && W.day > gDay(gNow());                          // le jour même, la carte d'attaque prend le relais (game/defend.js)
  if (!eve && !reps.length && !dmg.length) return '';
  let h = '';
  if (eve) {
    const prep = Math.min(50, Math.round(Math.max(0, G.stats.P - W.p0)));
    h += `<div class="warnbox"><b>⚔ ${t('th_warn', esc(L(BEST[W.sp].name)), W.sz)}</b><p class="small">${t('th_warn_d', hm(W.at), prep)}</p></div>`;
  }
  for (const r of reps) h += `<div class="rep ${r.out}"><span class="rk">${THREATS[r.k].icon}</span><div><b>${esc(reportLine(r, lang()))}</b><span class="muted small">${dateLong(gDay(r.ts))} · ${hm(r.ts)}${r.D != null ? ` · ${t('th_vs', r.D, r.E)}` : ''}${r.led ? ` · ${t('th_led', r.led.ok, r.led.n)}` : ''}${r.prep ? ` · ${t('th_prep', r.prep)}` : ''}${r.acid ? ` · ⚗ −${r.acid}` : ''}${r.dmg ? ` · ${t('th_dmg', esc(L(BUILDINGS[r.dmg].name)))}` : ''}</span></div></div>`;
  for (const id of dmg) { const c = repairCost(id); h += `<div class="rep lost"><span class="rk">⚒</span><div><b>${t('th_broken', esc(L(BUILDINGS[id].name)))}</b><span class="muted small">${t('th_broken_d')}</span>
    <button class="btn small" data-act="repair" data-id="${id}">${t('th_repair')} · ${ICON.P}${c.P} ${ICON.F}${c.F}</button></div></div>`; }
  return `<section class="card threat"><h3>${t('th_t')}</h3>${h}${reps.length ? `<button class="btn small" data-act="repseen">${t('g_seen')}</button>` : ''}</section>`;
}

/* ---------- hibernation ---------- */
function hibCard() {
  const d = gDay(gNow()), P = G.hib.plan;
  if (hibOn()) {
    const day = diffDays(P.from, d) + 1;
    return `<section class="card hib"><h3>❄ ${t('hib_on', day, P.days)}</h3><p class="small">${t('hib_on_d', Math.round(G.hib.res || 0))}</p></section>`;
  }
  if (!inHibWindow(d) && !P) return '';
  if (G.hib.done[winterOf(d)]) { const l = G.hib.last; return l ? `<section class="card hib"><p class="small">${t('hib_done', l.days, l.food, l.eggs, l.lost)}</p></section>` : ''; }
  if (P) return `<section class="card hib"><h3>❄ ${t('hib_t')}</h3><p class="small">${t('hib_plan', dateLong(P.from), P.days)}</p><button class="btn small" data-act="hibcancel">${t('hib_cancel')}</button></section>`;
  if (G.b.deep < 1) return unlocked('deep') ? `<section class="card hib"><h3>❄ ${t('hib_t')}</h3><p class="small">${t('hib_need')}</p></section>` : '';
  const from = d, end = parseD(d).getMonth() === 11 ? (parseD(d).getFullYear() + 1) + '-03-31' : parseD(d).getFullYear() + '-03-31';
  return `<section class="card hib"><h3>❄ ${t('hib_t')}</h3><p class="small">${t('hib_p')}</p><form data-form="hib" class="mform">
    <label>${t('hib_from')}<input type="date" name="from" value="${from}" min="${from}" max="${end}"></label>
    <label>${t('hib_days')}<select name="days">${[7, 8, 9, 10].map(n => `<option value="${n}" ${n === 7 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <button class="btn primary wide">${t('hib_go')}</button></form><p class="muted small">${t('hib_why')}</p></section>`;
}

/* ---------- rangs ---------- */
function ranksHtml() {
  return `<div class="ranks">${DOMAINS.map(dm => { const r = rankOf(dm), p = Math.round(rankProg(dm) * 100);
    const d = dm === 'smart' ? t('smart_' + rankIdx('smart')) : t('dom_' + dm + '_d', Math.round((rankB(dm) - 1) * 100));
    return `<div class="rank"><span class="rl r${r}">${r}</span><div><b>${t('dom_' + dm)}</b><i>${d}</i><div class="prog thin"><i style="width:${p}%"></i></div></div></div>`; }).join('')}</div>`;
}
/* fête d'une consécration : la première major, en plein écran ; un nouveau rang, en message */
function pageMajor() {
  return `<div class="pl">${t('plate', '★')}</div><h1>${t('major_t')}</h1><div class="bossart"><img src="img/game/major.webp" alt=""></div>
    <p class="lesson">${t('major_p')}</p><h3>${t('best_real')}</h3><p>${t('major_real')}</p>
    <p class="muted small"><b>${t('sources')}</b> · AntWiki, Colony Foundation (Hölldobler et Wilson, The Ants, chapitre 3) · AntWiki, The Ant Life Cycle</p>
    <button class="btn primary wide" data-act="closeover">${t('continue')}</button>`;
}

/* ---------- bestiaire ---------- */
function bestKnown() { const k = new Set(Object.keys(G.best || {})); for (const x of ((S.st.kept || {}).best || [])) k.add(x); return k; }
function pageBest() {
  const P = S.over, known = bestKnown();
  if (P.id) {
    const B = BEST[P.id], b = G.best[P.id] || {n: 0};
    return `<div class="pl">${t('best_t')}</div><h1>${esc(L(B.name))}</h1><p class="lat">${esc(B.latin)}</p>
      ${B.img ? `<div class="bossart"><img src="${B.img}" alt=""></div>` : B.kind === 'ant' ? `<canvas id="bestcv" class="platecv" data-tint="${B.tint}" data-scale="${B.scale}"></canvas>` : ''}
      <p class="eff"><span>${t('best_str')}</span> ${esc(L(B.str))}</p><p class="eff"><span>${t('best_weak')}</span> ${esc(L(B.weak))}</p>
      <h3>${t('best_real')}</h3>${B.text[lang()].map(p => `<p>${esc(p)}</p>`).join('')}
      <p class="muted small">${t('best_seen', b.n || 0)}</p><p class="muted small"><b>${t('sources')}</b> · ${B.src.map(esc).join(' · ')}</p>`;
  }
  return `<h1>${t('best_t')}</h1><p class="muted small">${t('best_p')}</p>${Object.keys(BEST).map(k => known.has(k) ? `<button class="entry" data-act="bestid" data-id="${k}"><span class="pl">${t('best_n', (G.best[k] || {}).n || 0)}</span><b>${esc(L(BEST[k].name))}</b><i>${esc(BEST[k].latin)}</i></button>`
    : `<div class="entry locked"><span class="pl">?</span><b>?</b><i>${t('unknown')}</i></div>`).join('')}`;
}
/* planche d'une fourmi ennemie : l'ouvrière du jeu, à sa taille et teintée de sa couleur */
function drawBestAnt(cv) {
  const im = gImg('minor'); if (!im) return;
  const c = cv.getContext('2d'), W = cv.width, H = cv.height, sc = +cv.dataset.scale || 0.6;
  c.fillStyle = '#16100b'; c.fillRect(0, 0, W, H);
  const w = W * 0.55 * sc / 0.6, h = w * im.height / im.width;
  const off = document.createElement('canvas'); off.width = Math.round(w); off.height = Math.round(h);
  const o = off.getContext('2d'); o.drawImage(im, 0, 0, off.width, off.height); o.globalCompositeOperation = 'source-atop'; o.globalAlpha = 0.55; o.fillStyle = cv.dataset.tint || '#7a4a22'; o.fillRect(0, 0, off.width, off.height);
  c.drawImage(off, (W - w) / 2, (H - h) / 2);
}

/* ---------- rapports dans le journal ---------- */
function reportsHtml() {
  const rs = G.th.rep || [];
  return `<h3>${t('th_all')}</h3>${rs.length ? `<ul class="log">${rs.slice(0, 20).map(r => `<li><span class="muted small">${pad(new Date(r.ts).getDate())}/${pad(new Date(r.ts).getMonth() + 1)} ${hm(r.ts)}</span> ${THREATS[r.k].icon} ${esc(reportLine(r, lang()))}</li>`).join('')}</ul>` : `<p class="muted">—</p>`}`;
}
