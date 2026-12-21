'use strict';
/* Under the Stone — élevage de pucerons (version 2.7, piste 2 validée par Matt le 21/12/2026, cahier des charges,
   section « Pistes du 21/12/2026 »).
   Fait vérifié : la première source de nourriture de Camponotus cruentatus est le miellat des pucerons qu'elle élève sur
   les plantes voisines, et c'est une espèce agressive qui défend ses sources de nourriture contre les autres fourmis
   (Alsina, Cerdá, Retana et Bosch, 1988, Miscel·lània Zoològica 12 : 195-204). Les fourmis qui gardent des pucerons les
   protègent de leurs prédateurs, comme les coccinelles.
   Règles : un troupeau s'installe sur une zone explorée (chêne, prairie, pins, ruisseau). Les éleveuses sont un poste,
   pris sur la récolte ; elles se répartissent entre les troupeaux selon leur taille. Chaque éleveuse trait une douzaine
   de « parts » de troupeau : au-delà, elle ne sert à rien. Le troupeau grandit quand il est bien gardé (vite au
   printemps, lentement l'hiver), fond quand il ne l'est pas, et subit coccinelles et fourmis rivales. Le miellat donne
   de la nourriture et un peu d'eau. Tout s'arrête pendant le repos d'hiver. */

const HERD_Z = {oak: {cap: 100, rival: 'crematogaster'}, meadow: {cap: 80, rival: 'lasius'}, pine: {cap: 120, rival: null}, stream: {cap: 90, rival: 'lasius'}};
const HERD_START = 20, HERD_PER_TENDER = 12, HONEY = 0.7, HERD_MIN = 3;
const HERD_G = {spring: 1.5, summer: 0.8, autumn: 1.0, winter: 0.35};     // croissance selon la saison
const HERD_Y = {spring: 1.15, summer: 0.95, autumn: 1.0, winter: 0.55};   // miellat selon la saison
const LADY_P = {spring: 0.3, summer: 0.25, autumn: 0.15, winter: 0.05};   // chance par jour d'une coccinelle sur un troupeau
const RIVAL_NAME = {crematogaster: {en: 'Crematogaster', fr: 'Crematogaster'}, lasius: {en: 'Lasius', fr: 'Lasius'}};

const herdsOn = () => !!(G && G.herds && Object.keys(G.herds).length);
const herdMax = () => workers() >= 40 ? 3 : workers() >= 20 ? 2 : 1;
const herdNeed = h => Math.max(1, h.s / HERD_PER_TENDER);
const herdDist = z => 1 / (1 + zoneById(z).h / 12);                      // plus c'est loin, plus le chemin prend du temps
const herdName = z => zoneById(z).name;
function herdCan(z) {
  if (!G || founding()) return {ok: false, why: 'found'};
  if (!HERD_Z[z]) return {ok: false, why: 'no'};
  if (!zoneSeen(z)) return {ok: false, why: 'unseen'};
  if (G.herds[z]) return {ok: false, why: 'have'};
  if (hibOn()) return {ok: false, why: 'hib'};
  if (Object.keys(G.herds).length >= herdMax()) return {ok: false, why: 'max'};
  return {ok: true};
}
/* déplace n fourmis d'un poste à l'autre (en pourcentage, comme setJob) */
function herdMoveJob(from, to, n) {
  const w = workers(); if (!w || n <= 0) return;
  const m = Math.min(n, jobCount(from));
  G.jobs[from] = Math.max(0, (G.jobs[from] || 0) - m / w * 100); G.jobs[to] = (G.jobs[to] || 0) + m / w * 100;
  if (typeof antsAssign === 'function') antsAssign();
}
function herdStart(z) {
  const k = herdCan(z); if (!k.ok) return k;
  const now = gNow(), N = herdName(z);
  G.herds[z] = {s: HERD_START, since: now, ev: null};
  if (jobCount('tend') < 2) herdMoveJob('forage', 'tend', 2 - jobCount('tend'));
  gLog('herd', `A herd of aphids is starting: ${N.en.toLowerCase()}. The herders milk them and guard them.`, `Un troupeau de pucerons s’installe : ${N.fr.toLowerCase()}. Les éleveuses les traient et les gardent.`, now);
  return {ok: true};
}
function herdStop(z) {
  if (!G.herds[z]) return {ok: false};
  const now = gNow(), N = herdName(z);
  delete G.herds[z];
  if (!herdsOn()) herdMoveJob('tend', 'forage', jobCount('tend'));
  gLog('herd', `The colony gives up the herd: ${N.en.toLowerCase()}.`, `La colonie abandonne le troupeau : ${N.fr.toLowerCase()}.`, now);
  return {ok: true};
}
/* éleveuses de chaque troupeau : réparties selon la taille */
function herdShare() {
  const H = G.herds || {}, ks = Object.keys(H), T = jobCount('tend'), tot = ks.reduce((s, k) => s + H[k].s, 0) || 1, o = {};
  for (const k of ks) o[k] = T * H[k].s / tot;
  return o;
}
const herdUseful = (z, sh) => Math.min((sh || herdShare())[z] || 0, herdNeed(G.herds[z]));
/* miellat d'une heure (nourriture), sans rien changer : appelé par rates() */
function herdYield(ts, wx) {
  if (!herdsOn() || founding() || hibOn(ts)) return 0;
  wx = wx || wxNow(ts);
  const sh = herdShare(), sf = HERD_Y[season(ts)], act = 0.6 + 0.4 * Math.min(1, wx.act);
  let y = 0;
  for (const z of Object.keys(G.herds)) y += herdUseful(z, sh) * HONEY * herdDist(z) * sf * act;
  return y * (typeof antsB === 'function' ? antsB('tend') : 1);
}
/* une heure de troupeau (appelée par wTick) : croissance, eau du miellat, événements du jour */
function herdTick(ts, wx) {
  if (!herdsOn() || founding() || hibOn(ts)) return;
  wx = wx || wxNow(ts);
  const sh = herdShare(), g = 0.012 * HERD_G[season(ts)] * (wx.rain >= 1.2 ? 0.7 : 1), d = gDay(ts), hour = new Date(ts).getHours();
  for (const [z, h] of Object.entries(G.herds)) {
    const cap = HERD_Z[z].cap, p = Math.min(1, (sh[z] || 0) / herdNeed(h));
    h.s += h.s * g * (0.3 + 0.7 * p) * (1 - h.s / cap);
    if (p < 0.5) h.s -= h.s * 0.02 * (0.5 - p);                              // mal gardé : les prédateurs se servent
    h.s = Math.max(0, Math.min(cap, h.s));
    /* tirage du jour, fait une fois : une coccinelle, parfois des fourmis rivales */
    if (h.day !== d) {
      h.day = d;
      const R = k => h01(G.created + '|' + d + '|' + z + '|' + k), sea = season(ts);
      h.plan = [];
      if (R('l') < LADY_P[sea]) h.plan.push({k: 'lady', h: 10 + Math.floor(R('lh') * 7)});
      if (HERD_Z[z].rival && sea !== 'winter' && R('r') < 0.08) h.plan.push({k: 'rival', h: 12 + Math.floor(R('rh') * 6)});
    }
    for (const e of (h.plan || []).filter(e => !e.done && hour >= e.h)) { e.done = true; herdEvent(z, h, e, p, ts); }
    if (h.s < HERD_MIN) {
      delete G.herds[z];
      const N = herdName(z);
      gLog('herd', `The herd is gone: ${N.en.toLowerCase()}.`, `Le troupeau a disparu : ${N.fr.toLowerCase()}.`, ts);
      if (!herdsOn()) herdMoveJob('tend', 'forage', jobCount('tend'));
    }
  }
  const water = herdYield(ts, wx) * 0.5;                                     // le miellat est liquide
  if (water > 0) G.res.W = Math.min(wCap(), G.res.W + water);
}
function herdEvent(z, h, e, p, ts) {
  const N = herdName(z);
  if (e.k === 'lady') {
    if (p >= 0.8) { h.ev = {ts, k: 'lady', ok: 1}; G.xp.forage = (G.xp.forage || 0) + 2;
      gLog('herd', `The herders chased a ladybird away from the herd: ${N.en.toLowerCase()}.`, `Les éleveuses ont chassé une coccinelle du troupeau : ${N.fr.toLowerCase()}.`, ts); }
    else { const lost = Math.round(h.s * 0.35 * (1 - p)); h.s -= lost; h.ev = {ts, k: 'lady', ok: 0, n: lost};
      gLog('herd', `A ladybird ate part of the herd (${N.en.toLowerCase()}): too few herders.`, `Une coccinelle a dévoré une partie du troupeau (${N.fr.toLowerCase()}) : trop peu d’éleveuses.`, ts); }
  } else if (e.k === 'rival') {
    const sp = HERD_Z[z].rival, nm = RIVAL_NAME[sp], tz = herdShare()[z] || 0;
    if (typeof bestSeen === 'function') bestSeen(sp, ts);
    if (tz >= 1.5 * herdNeed(h)) { h.ev = {ts, k: 'rival', ok: 1, sp}; G.xp.fight = (G.xp.fight || 0) + 3;
      gLog('herd', `${nm.en} ants came for the herd (${N.en.toLowerCase()}): the herders drove them off.`, `Des ${nm.fr} sont venues pour le troupeau (${N.fr.toLowerCase()}) : les éleveuses les ont chassées.`, ts); }
    else { const lost = Math.round(h.s * 0.5); h.s -= lost; h.ev = {ts, k: 'rival', ok: 0, sp, n: lost};
      gLog('herd', `${nm.en} ants took half of the herd (${N.en.toLowerCase()}).`, `Des ${nm.fr} ont pris la moitié du troupeau (${N.fr.toLowerCase()}).`, ts); }
  }
}
/* ---------- affichage ---------- */
const herdDay = (z, sh, ts) => herdUseful(z, sh) * HONEY * herdDist(z) * HERD_Y[season(ts || gNow())] * 24;
function herdLine(z, sh) {
  const h = G.herds[z], cap = HERD_Z[z].cap, need = herdNeed(h), has = sh[z] || 0;
  const ev = h.ev && gNow() - h.ev.ts < 48 * HOUR ? `<br><span class="${h.ev.ok ? 'okc' : 'neg'}">${t('hd_ev_' + h.ev.k + (h.ev.ok ? '_ok' : '_hit'))}</span>` : '';
  return `<div class="herd"><b>${esc(L(herdName(z)))}</b><div class="prog thin"><i style="width:${Math.round(100 * h.s / cap)}%"></i></div>
    <span class="small">${t('hd_line', Math.round(100 * h.s / cap), Math.round(has), Math.ceil(need), Math.round(herdDay(z, sh)))}${has < need * 0.8 ? ' · <b class="neg">' + t('hd_short') + '</b>' : ''}${ev}</span></div>`;
}
function herdCard() {
  if (!G || founding() || workers() < EXP_MIN) return '';
  const seen = Object.keys(HERD_Z).filter(z => zoneSeen(z));
  if (!herdsOn()) {
    const can = seen.filter(z => herdCan(z).ok);
    return `<section class="card herds"><h3>${t('hd_t')}</h3><p class="muted small">${t('hd_d')}</p>
      <p class="small">${can.length ? t('hd_none_seen', can.map(z => esc(L(herdName(z)).toLowerCase())).join(', ')) : seen.length ? t('hd_later') : t('hd_explore')}</p>
      <button class="btn wide" data-act="map">${t('map_t')}</button></section>`;
  }
  const sh = herdShare(), win = season(gNow()) === 'winter' ? `<p class="muted small">${t('hd_winter')}</p>` : '';
  return `<section class="card herds"><h3>${t('hd_t')}</h3>${Object.keys(G.herds).map(z => herdLine(z, sh)).join('')}${win}
    <div class="job"><span><b>${t('j_tend')}</b> <i>${t('j_tend_d')}</i></span><div class="num"><button class="btn small" data-act="jobd" data-job="tend" data-d="-1" aria-label="−">−</button><b class="tendn">${jobCount('tend')}</b><button class="btn small" data-act="jobd" data-job="tend" data-d="1" aria-label="+">+</button></div></div>
    <button class="btn wide" data-act="map">${t('map_t')}</button></section>`;
}
/* bloc de la zone sur la carte */
function herdZoneHtml(sel) {
  if (!sel || !HERD_Z[sel.id]) return '';
  if (!zoneSeen(sel.id)) return `<p class="muted small">${t('hd_zone_unk')}</p>`;
  const h = G.herds[sel.id];
  if (h) return `<div class="reloc"><h3>${t('hd_t')}</h3>${herdLine(sel.id, herdShare())}
    <button class="btn wide" data-act="herdstop" data-id="${sel.id}">${S.conf === 'herd:' + sel.id ? t('hd_stop_conf') : t('hd_stop')}</button></div>`;
  const k = herdCan(sel.id);
  return `<div class="reloc"><h3>${t('hd_t')}</h3><p class="small">${t('hd_zone', Math.ceil(HERD_Z[sel.id].cap / HERD_PER_TENDER))}</p>
    ${k.ok ? `<button class="btn primary wide" data-act="herdgo" data-id="${sel.id}">${t('hd_go')}</button>` : `<p class="muted small">${t('hd_why_' + k.why, herdMax())}</p>`}</div>`;
}
/* une ligne pour la carte « Demain » */
function herdTomorrow(d1) {
  if (!herdsOn() || hibOn(Date.parse(d1 + 'T12:00:00'))) return '';
  const sh = herdShare(), ts = Date.parse(d1 + 'T12:00:00'), y = Object.keys(G.herds).reduce((s, z) => s + herdDay(z, sh, ts), 0);
  return t('tm_herd', Math.round(y));
}
