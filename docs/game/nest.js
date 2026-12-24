'use strict';
/* Under the Stone — nid à optimiser et carte « Demain dans la colonie » (version 2.7, pistes 1 et 6 validées par Matt
   le 21/12/2026, cahier des charges, section « Pistes du 21/12/2026 »).
   Le couvain dort à l'une des trois places du nid : en haut (sous la pierre, ou près de la surface ailleurs), dans la
   pouponnière, ou au fond. Chaque place a sa température, qui suit l'heure et la saison : la vitesse du couvain en dépend.
   Chaque place a aussi ses risques : chaleur et gel en haut, moisissure et inondation au fond. Base réelle : les nourrices
   portent le couvain là où la chaleur et l'humidité conviennent le mieux (note de la pouponnière, content.js).
   Les nourrices savent suivre la chaleur seules à partir de l'intelligence B. La place des chambres reste celle de la
   coupe peinte : le choix porte sur l'endroit où dort le couvain. */

const BPOS = ['up', 'mid', 'deep'];
const BPOS_MOVE_H = 3;           // heures de déménagement : le couvain grandit moins vite pendant que les nourrices le portent
const T_DEEP = 15;               // le sol profond reste proche de la température moyenne de l'année
const BPOS_RISK = {up: {heat: 2, mold: 0.7, flood: 0.4, dry: 1.15}, mid: {}, deep: {heat: 0.5, mold: 1.5, flood: 1.5, dry: 0.9}};
const BPOS_NAME = {up: {en: 'near the surface', fr: 'près de la surface'}, ups: {en: 'under the stone', fr: 'sous la pierre'},
  mid: {en: 'in the nursery', fr: 'dans la pouponnière'}, deep: {en: 'deep down', fr: 'au fond'}};

const bposOf = () => G && ['up', 'mid', 'deep', 'auto'].includes(G.bpos) ? G.bpos : 'mid';
const bposAutoOk = () => smart() >= 2;                            // intelligence B
const bposKey = p => p === 'up' && G && G.site === 'stone' ? 'ups' : p;

/* température d'une place à une heure donnée : la surface chauffe l'après-midi et se refroidit la nuit, le fond bouge peu */
function posT(pos, ts, wx) {
  wx = wx || wxNow(ts);
  const D = new Date(ts), h = D.getHours() + D.getMinutes() / 60, d = Math.sin(2 * Math.PI * (h - 9) / 24);   // au plus chaud vers 15 h
  if (pos === 'up') return wx.nest + 2 + 4 * d - (wx.k === 'frost' ? 3 : 0);
  if (pos === 'deep') return 0.55 * wx.nest + 0.45 * T_DEEP + 0.3 * d;
  return wx.nest + d;
}
/* vitesse du couvain selon la température : bloquée au froid, au mieux vers 26-32 °C, freinée par la grosse chaleur */
const devT = T => T < 5 ? 0.4 : T <= 32 ? broodT(T) : Math.max(0.5, 1.1 - (T - 32) * 0.06);

/* les nourrices qui suivent la chaleur évitent le haut par canicule ou gel, et le fond par temps de pluie */
function autoPos(ts, wx) {
  wx = wx || wxNow(ts);
  const safe = BPOS.filter(p => !(p === 'up' && (wx.k === 'heat' || wx.k === 'frost')) && !(p === 'deep' && wx.rain >= 1.2));
  return safe.reduce((b, p) => devT(posT(p, ts, wx)) > devT(posT(b, ts, wx)) + 1e-9 ? p : b, safe.includes('mid') ? 'mid' : safe[0]);
}
function posNow(ts, wx) {
  const p = bposOf();
  if (p !== 'auto') return p;
  return bposAutoOk() && jobCount('nurse') > 0 ? autoPos(ts, wx) : 'mid';
}
/* vitesse du couvain de l'heure (appelée par gTick, hors fondation) */
function nestDev(ts, wx) {
  wx = wx || wxNow(ts);
  const moving = G.bmove && ts < G.bmove ? 0.7 : 1;
  return devT(posT(posNow(ts, wx), ts, wx)) * moving * (bposOf() === 'auto' ? 0.95 : 1);
}
/* risques de la place : multiplicateurs appliqués aux menaces et à l'eau (game/world.js) */
function nestRisk(k, ts) {
  if (!G || founding()) return 1;
  const R = BPOS_RISK[posNow(ts || gNow())] || {};
  return R[k] || 1;
}
function setBpos(p) {
  if (!['up', 'mid', 'deep', 'auto'].includes(p) || (p === 'auto' && !bposAutoOk()) || founding()) return false;
  if (p === bposOf()) return true;
  const now = gNow(), from = posNow(now);
  G.bpos = p;
  const to = posNow(now);
  if (to !== from && G.brood.length) G.bmove = now + BPOS_MOVE_H * HOUR;
  if (p === 'auto') gLog('nest', 'The nurses will follow the warmth on their own.', 'Les nourrices suivront la chaleur toutes seules.', now);
  else gLog('nest', `The nurses carry the brood ${BPOS_NAME[bposKey(p)].en}.`, `Les nourrices portent le couvain ${BPOS_NAME[bposKey(p)].fr}.`, now);
  return true;
}

/* conseil du jour selon la météo */
function bposWarn(wx) {
  if (wx.k === 'heat') return t('bp_w_heat');
  if (wx.k === 'frost') return t('bp_w_frost');
  if (wx.rain >= 1.2) return t('bp_w_rain');
  return '';
}
function broodCard() {
  if (!G || founding()) return '';
  const now = gNow(), wx = wxNow(now), p = bposOf(), cur = posNow(now, wx), base = devT(posT('mid', now, wx));
  const opt = q => {
    const T = posT(q, now, wx), v = Math.round((devT(T) / base - 1) * 100);
    return `<button class="btn small bpo ${p === q ? 'primary' : ''}" data-act="bpos" data-v="${q}"><b>${t('bp_' + bposKey(q))}</b><span>${Math.round(T)} °C${q === 'mid' ? '' : ` · ${v >= 0 ? '+' : '−'}${Math.abs(v)} %`}</span></button>`;
  };
  const auto = bposAutoOk()
    ? `<button class="btn small wide ${p === 'auto' ? 'primary' : ''}" data-act="bpos" data-v="auto">${t('bp_auto')}</button>${p === 'auto' ? `<p class="small">${t('bp_auto_now', t('bp_' + bposKey(cur)).toLowerCase())}</p>` : ''}`
    : `<p class="muted small">${t('bp_auto_lock')}</p>`;
  const warn = bposWarn(wx), mv = G.bmove && G.bmove > now ? `<p class="muted small">${t('bp_moving', dur(G.bmove - now))}</p>` : '';
  return `<section class="card brood"><h3>${t('bp_t')}</h3><p class="muted small">${t('bp_d')}</p>
    <div class="seg bpos">${BPOS.map(opt).join('')}</div>${auto}${warn ? `<p class="warnbox small">${warn}</p>` : ''}${mv}
    <p class="muted small">${t('bp_risks')}</p></section>`;
}

/* ---------- carte « Demain dans la colonie » (piste 6) ---------- */
function clockAt(ts) {
  const D = new Date(ts), h = D.getHours(), m = String(D.getMinutes()).padStart(2, '0');
  return lang() === 'fr' ? `${h}\u00a0h\u00a0${m}` : `${String(h).padStart(2, '0')}:${m}`;      // espaces insécables : l'heure ne se coupe pas en fin de ligne
}
/* le jour ou demain, puis l'heure */
function whenAt(ts) {
  const d = gDay(ts), d0 = gDay(gNow());
  return d === d0 ? t('tm_today_at', clockAt(ts)) : d === addDays(d0, 1) ? t('tm_tom_at', clockAt(ts)) : clockAt(ts);
}
function tmAdvice(wx1, d1) {
  const p = bposOf();                                   // un conseil seulement s'il change quelque chose à la place choisie
  if (p === 'auto') return '';
  if (wx1.k === 'heat') return p !== 'deep' ? t('tm_adv_heat') : '';
  if (wx1.k === 'frost') return p === 'up' ? t('tm_adv_frost') : '';
  if (wx1.rain >= 1.2) return p === 'deep' ? t('tm_adv_rain') : '';
  const s = season(parseD(d1).getTime());
  return (s === 'spring' || s === 'autumn') && wx1.k === 'sun' && p !== 'up' ? t('tm_adv_mild') : '';
}
function tomorrowCard() {
  if (!G || founding()) return '';
  const now = gNow(), d0 = gDay(now), d1 = addDays(d0, 1), lim = Date.parse(d1 + 'T00:00:00') + 24 * HOUR, wx1 = weather(d1), L1 = [];
  if (G.build && G.build.end <= lim) L1.push(['⛏', t('tm_build', esc(L(BUILDINGS[G.build.id].name)), roman(G.build.to), whenAt(G.build.end))]);
  if (!hibOn(now)) {
    const F = careForecast(), out = Object.values(F).filter(ts => ts <= lim).length;                  // même prévision que la carte de soin
    if (out) L1.push(['🐜', t('tm_born', out)]);
  }
  if (G.exp && G.exp.cur && G.exp.cur.end <= lim) L1.push(['🧭', t('tm_exp', whenAt(G.exp.cur.end))]);
  for (const r of (G.evt ? G.evt.run : [])) L1.push(['✦', t('tm_ev', whenAt(r.end))]);
  const at = defEvent(); if (at) L1.push(['⚔', t('tm_raid', whenAt(defTime(at.h)))]);
  else if (G.th && G.th.warn && G.th.warn.at <= lim) L1.push(['⚔', t('tm_raid', whenAt(G.th.warn.at))]);
  const P = G.hib && G.hib.plan;
  if (P && P.from === d1) L1.push(['❄', t('tm_hib')]);
  if (P && addDays(P.from, P.days) === d1) L1.push(['☀', t('tm_hibend')]);
  if (typeof herdTomorrow === 'function') { const h = herdTomorrow(d1); if (h) L1.push(['🌿', h]); }
  const adv = tmAdvice(wx1, d1);
  L1.push([WX_ICON[wx1.k], t('tm_wx', t('wx_' + wx1.k), fmt1(wx1.t), fmt1(wx1.nest)) + (adv ? ' : ' + adv : '')]);
  let study = '';
  try {
    const st = S.ctx ? S.ctx.st : effective(), p = buildPlan(1, st, d1)[0];
    const min = p.items.reduce((n, it) => n + (+it.min || 0), 0);
    study = p.rest ? t('tm_rest') : min ? t('tm_study', min) : typeof dayKind === 'function' && dayKind(d1) === 'sunday' ? t('tm_sunday') : t('tm_light');
  } catch (e) { study = ''; }
  if (study) L1.push(['📖', study]);
  const y = G.hist[addDays(d0, -1)], sg = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
  const today = y ? `<p class="small">${t('tm_today', sg(Math.round(G.stats.P - y.P)), sg(workers() - y.w))}</p>` : '';
  return `<section class="card tomorrow"><h3>${t('tm_t')}</h3>${today}<ul class="tm">${L1.map(([i, s]) => `<li><span class="ic">${i}</span><span>${s}</span></li>`).join('')}</ul></section>`;
}
