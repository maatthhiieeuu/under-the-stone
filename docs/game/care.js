'use strict';
/* Under the Stone — soin du couvain (version 2.8, piste 9 validée par Matt le 24/12/2026, cahier des charges, section
   « Piste 9 : le soin du couvain »).
   Les durées de croissance ne changent pas. Les révisions chargent une jauge ; chaque soin, donné à un œuf, une larve ou un
   cocon choisi, le hâte (6 heures gagnées, future fourmi plus faible) ou le fortifie (petite chance d'une fourmi
   exceptionnelle). La balance entre les deux décide de la fourmi qui sort du cocon : chétive, normale ou exceptionnelle.
   Base réelle : le couvain grandit plus vite au chaud (Abril et al., 2010), et le soin des nourrices compte pour l'adulte
   (Falibene et al., 2016, sur Camponotus mus). */

const CARE = {cost: 10, cap: 6, hours: 6, stage: 2, nec: 3, base: 2, step: 3, top: 20, frail: -2, freeMax: 3};
const STAGES = ['egg', 'larva', 'pupa'];
const GIFTS = ['care', 'forage', 'dig', 'fight', 'explore'];

/* ---------- état ---------- */
const careNew = () => ({pts: 0, n: 0, h: 0, f: 0, told: 0, day: {d: '', n: 0, free: 0}, born: {frail: 0, normal: 0, gifted: 0}, news: []});
/* partie commencée avant la 2.8 : la jauge démarre avec les révisions des trois derniers jours */
function careInit() {
  if (!G || G.care) return;
  G.care = careNew();
  const from = addDays(gDay(gNow()), -3); let p = 0;
  for (const k in (G.led || {})) { const e = G.led[k]; if (e && !e.pre && e.d >= from) p += e.p || 0; }
  for (const d in (G.eng || {})) if (d >= from) p += (G.eng[d].nec || 0) * CARE.nec;
  G.care.pts = Math.min(CARE.cap * CARE.cost, Math.round(p));
}
const careDay = () => { const d = gDay(gNow()), D = G.care.day; if (D.d !== d) G.care.day = {d, n: 0, free: 0}; return G.care.day; };
/* chaque révision charge la jauge (gCredit, mort subite, anglais) */
function careCharge(n) { if (!G) return; careInit(); G.care.pts = Math.max(0, Math.min(CARE.cap * CARE.cost, G.care.pts + Math.max(0, Math.round(n || 0)))); }
const careStock = () => Math.floor(G.care.pts / CARE.cost);
/* une fourmi exceptionnelle douée pour le couvain offre un soin par jour tant qu'elle est nourrice */
const giftedNurses = () => (G.ants || []).filter(a => a.q > 0 && a.gift === 'care' && a.job === 'nurse');
const careFree = () => Math.max(0, Math.min(CARE.freeMax, giftedNurses().length) - careDay().free);
const careReady = () => careStock() + careFree();

/* ---------- le couvain, un par un ---------- */
function broodId(b) { if (!b.i) { G.bseq = (G.bseq || 0) + 1; b.i = G.bseq; } return b; }
const broodList = () => G.brood.filter(b => !b.tro).map(broodId);
const broodById = id => broodList().find(b => b.i === id) || null;
const careSi = b => Math.max(0, STAGES.indexOf(b.st));
const careN = b => (b.cs || [0, 0, 0]).reduce((x, y) => x + y, 0);
const careTrend = b => (b.fz || 0) - (b.hz || 0);
/* chance d'une fourmi exceptionnelle, en % : 2 sans soin, 3 de plus par « Fortifier », jamais si « Hâter » l'emporte */
const chanceOf = x => x < 0 ? 0 : Math.min(CARE.top, CARE.base + CARE.step * x);
/* rg : points gagnés ou perdus à la ponte (game/life.js) */
const chanceB = (b, x) => x < 0 ? 0 : Math.max(0, Math.min(CARE.top + Math.max(0, b.rg || 0), CARE.base + CARE.step * x + (b.rg || 0)));
const careChance = b => chanceB(b, careTrend(b));
const trendOf = x => x <= CARE.frail ? 'frail' : 'normal';
function careOutcome(b) {
  if (trendOf(careTrend(b)) === 'frail') return 'frail';
  broodId(b);
  return h01(G.created + '|exc|' + b.i) * 100 < careChance(b) ? 'gifted' : 'normal';
}
const careGift = b => founding() ? 'care' : GIFTS[Math.floor(h01(G.created + '|don|' + b.i) * GIFTS.length)];

/* ---------- croissance : vitesses, passage d'un stade à l'autre, naissance (appelées par gTick) ---------- */
/* nourrices : porte fermée, la reine et toutes ses filles ; ensuite, le poste de soins et les désœuvrées qui aident */
function nurseForce() {
  if (founding()) return 1 + antsForce('care');
  return jobForce('nurse') + (helpers() > 0 && helpNeed() === 'nurse' ? helpers() * 0.5 : 0);
}
/* dev : œufs et cocons (température, eau) ; speed : larves (en plus : assez de nourrices, pouponnière, rang de soins) */
function broodRates(ts, o) {
  o = o || {};
  const wx = wxNow(ts), nl = Math.max(1, o.nl != null ? o.nl : larvae()), nf = o.nurses != null ? o.nurses : nurseForce();
  const dev = (founding() ? Math.max(0.8, broodT(wx.nest)) : typeof nestDev === 'function' ? nestDev(ts, wx) : broodT(wx.nest)) * (G.res.W <= 0 ? 0.5 : 1);
  return {dev, speed: (0.7 + 0.6 * Math.min(1, nf / nl)) * (1 + 0.1 * G.b.nursery) * dev * rankB('care') * antsB('nurse') * (G.diet === 'rich' && !founding() ? 1.15 : 1)};
}
function broodNext(b) {
  if (b.st === 'egg') { b.st = 'larva'; b.h = b.f ? 30 : 48; if (b.mj) { b.maj = 1; b.h += 36; } return; }
  /* la taille dépend de la nourriture de la larve : affamée, ou élevée par une toute jeune colonie, elle donne une naine.
     Une major ne naît jamais par hasard : seule une larve mise à part devient major (game/found.js). */
  b.st = 'pupa'; b.c = b.maj ? 'major' : 'minor'; b.h = b.maj ? 60 : b.f ? 30 : 48;
  if (b.c === 'minor' && ((b.hs || 0) >= 6 || workers() < 6)) b.n = 1;
}
function broodHatch(b, ts) {
  const maj = b.c === 'major', out = careOutcome(b), gift = out === 'gifted' ? careGift(b) : '';
  G.pop[maj ? 'major' : 'minor']++; G.stats.born++; if (b.n) G.pop.nano = (G.pop.nano || 0) + 1;
  if (maj) { G.stats.majors = (G.stats.majors || 0) + 1; if (G.stats.majors === 1) { G.firstMajor = ts; G.celebrate = (G.celebrate || []).concat(['major']); } }
  careInit(); G.care.born[out]++;
  const a = antNew(maj ? 'major' : 'minor', ts, !!b.n, out === 'frail' ? -1 : out === 'gifted' ? 1 : 0, gift);
  if (out === 'gifted') {
    G.celebrate = (G.celebrate || []).concat(['gift:' + a.id]);
    gLog('gift', `${a.id} emerged from her cocoon: an exceptional ant, gifted in ${DOM_NAME[gift].en.toLowerCase()}.`, `${a.id} est sortie de son cocon : une fourmi exceptionnelle, douée en ${DOM_NAME[gift].fr.toLowerCase()}.`, ts);
  } else {
    const en = [maj ? 'a major' : b.n ? 'nanitic' : '', out === 'frail' ? 'frail' : ''].filter(Boolean).join(', '), fr = [maj ? 'une major' : b.n ? 'naine' : '', out === 'frail' ? 'chétive' : ''].filter(Boolean).join(', ');
    gLog('born', `${a.id} emerged from her cocoon${en ? maj ? ': ' + en : ` (${en})` : ''}.`, `${a.id} est sortie de son cocon${fr ? maj ? ' : ' + fr : ` (${fr})` : ''}.`, ts);
  }
  G.care.news = (G.care.news || []).concat([a.id]).slice(-12);        // annoncées à la prochaine ouverture
  return a;
}

/* ---------- soigner ---------- */
function careWhy(b) {
  if (!b) return 'gone';
  if (hibOn()) return 'hib';
  if ((b.cs || [0, 0, 0])[careSi(b)] >= CARE.stage) return b.st === 'pupa' ? 'last' : 'stage';
  return careReady() < 1 ? 'empty' : '';
}
/* la meilleure nourrice donne le soin ; tant qu'il n'y a personne, c'est la reine */
function careGiver() {
  const L = (G.ants || []).filter(a => a.job === 'nurse').sort((x, y) => antScore(y, 'care') - antScore(x, 'care'));
  return L[0] || null;
}
function careDo(id, kind) {
  const b = broodById(id), why = careWhy(b); if (why) return {ok: false, why};
  const D = careDay(), who = careGiver(), nm = broodName(b, 1);
  if (careFree() > 0) D.free++; else G.care.pts -= CARE.cost;
  D.n++; G.care.n++; G.care.told = careReady();
  if (b.dec === 0) { b.dec = 1; G.f.raised++; }                       // soigner un œuf, c'est choisir de l'élever
  b.cs = b.cs || [0, 0, 0]; b.cs[careSi(b)]++;
  G.xp.care += 0.3; if (who) antXp(who, 'care', 0.4);
  const by = who ? who.id : G.name;
  if (kind === 'f') { b.fz = (b.fz || 0) + 1; G.care.f++; return {ok: true, msg: trendOf(careTrend(b)) === 'frail' ? t('care_ok_f0', by, nm) : t('care_ok_f', by, nm, careChance(b))}; }
  b.hz = (b.hz || 0) + 1; G.care.h++;
  /* six heures d'un coup : ce qui dépasse le stade en cours passe au suivant ; un cocon mûr s'ouvre aussitôt */
  const R = broodRates(gNow()); let H = CARE.hours, born = null;
  while (H > 1e-6) {
    const v = b.st === 'larva' ? R.speed : R.dev, need = Math.max(0, b.h) / v;
    if (need > H) { b.h -= H * v; H = 0; }
    else if (b.st === 'pupa') { G.brood.splice(G.brood.indexOf(b), 1); born = broodHatch(b, gNow()); if (founding()) fPhase(gNow()); break; }
    else { H -= need; broodNext(b); }
  }
  return {ok: true, born: born && born.id, msg: born ? t('care_ok_born', by, nm) : t('care_ok_h', by, nm, CARE.hours)};
}
/* reste-t-il un soin à donner ? (pastille de l'onglet Colonie) */
const careWaiting = () => !!(G && G.care && careReady() > 0 && !hibOn() && broodList().some(b => b.dec !== 0 && !careWhy(b)));

/* ---------- prévision : la même règle que gTick, heure par heure, sur une copie ---------- */
let CF_KEY = '', CF_VAL = {};
function careForecast() {
  const B = broodList(), fd = founding(), nf0 = nurseForce();
  const hungry = !fd && G.res.F <= 0.01 && rates(S.ctx).net < 0;
  const key = [G.t, G.bpos, G.bmove || 0, fd, hungry, G.res.W <= 0, G.b.nursery, Math.round(nf0 * 100), B.map(b => b.i + b.st[0] + Math.round(b.h * 100) + (b.maj ? 'M' : '')).join(',')].join('|');
  if (key === CF_KEY) return CF_VAL;
  const out = {}; let nf = nf0, L = B.map(b => ({i: b.i, st: b.st, h: b.h, f: b.f, maj: b.maj, mj: b.mj, w: trendOf(careTrend(b)) === 'frail' ? 0.7 : 1}));
  for (let k = 1; k <= 24 * 45 && L.length; k++) {
    const ts = G.t + k * HOUR; if (hibOn(ts)) continue;
    const R = broodRates(ts, {nl: L.filter(b => b.st === 'larva').length, nurses: nf}), next = [];
    for (const b of L) {
      if (b.st === 'egg') { if ((b.h -= R.dev) <= 0) { b.st = 'larva'; b.h = (b.f ? 30 : 48) + (b.mj ? 36 : 0); if (b.mj) b.maj = 1; } }
      else if (b.st === 'larva') { if (!hungry && (b.h -= R.speed) <= 0) { b.st = 'pupa'; b.h = b.maj ? 60 : b.f ? 30 : 48; } }
      else if ((b.h -= R.dev) <= 0) { out[b.i] = ts; if (fd) nf += b.w; continue; }
      next.push(b);
    }
    L = next;
  }
  CF_KEY = key; CF_VAL = out;
  return out;
}
/* tout le couvain, la prochaine naissance d'abord */
function broodSorted() { const F = careForecast(); return broodList().sort((x, y) => (F[x.i] || 9e15) - (F[y.i] || 9e15) || x.i - y.i); }

/* ---------- textes ---------- */
const broodName = (b, art) => t((art ? 'bra_' : 'brn_') + b.st, b.i);
function etaAt(ts) {
  if (!ts) return t('eta_none');
  const d = gDay(ts), d0 = gDay(gNow()), h = clockAt(ts).replace(/\s00$/, ''), fr = lang() === 'fr';      // « 12 h », « 12 h 20 »
  return d === d0 ? t('eta_today', h) : d === addDays(d0, 1) ? t('eta_tom', h) : t('eta_day', `${dayName(d).slice(0, 3)}${fr ? '.' : ''} ${parseD(d).getDate()}`, h);
}
function etaLeft(ts) {
  if (!ts) return '—';
  const h = (ts - gNow()) / HOUR;
  return h < 1 ? '< 1 h' : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} ${lang() === 'fr' ? 'j' : 'd'}`;
}
/* avancement du stade en cours, de 0 à 1 */
function stageProg(b) { const T = b.st === 'egg' ? (b.f ? 16 : 24) : b.st === 'larva' ? (b.f ? 30 : 48) + (b.maj ? 36 : 0) : b.maj ? 60 : b.f ? 30 : 48; return Math.max(0, Math.min(1, 1 - b.h / T)); }
const trendCls = b => b.dec === 0 ? 'wait' : trendOf(careTrend(b)) === 'frail' ? 'frail' : careTrend(b) > 0 ? 'strong' : 'normal';
const trendTxt = b => b.dec === 0 ? t('tr_wait') : trendOf(careTrend(b)) === 'frail' ? t('tr_frail') : t('tr_chance', careChance(b));

/* ---------- jauge, images et balance ---------- */
function gaugeHtml() {
  const n = careStock(), part = G.care.pts - n * CARE.cost, fr = careFree(), who = fr ? giftedNurses()[0] : null;
  const cells = Array.from({length: CARE.cap}, (_, i) => `<i style="--f:${i < n ? 100 : i === n ? Math.round(100 * part / CARE.cost) : 0}%"></i>`).join('');
  return `<div class="cgauge">${cells}</div><p class="small"><b>${t('care_ready', n, CARE.cap)}</b>${who ? ` ${t('care_free', fr, who.id)}` : ''} · ${n >= CARE.cap ? t('care_full') : t('care_next', CARE.cost - part)}</p>`;
}
const broodImg = (b, cls) => `<span class="bring ${cls || ''}" style="--p:${Math.round(stageProg(b) * 100)}%"><i class="bimg b-${b.st}"></i></span>`;
function broodTile(b, ts) {
  return `<button class="bt ${trendCls(b)}" data-act="brood" data-id="${b.i}" aria-label="${esc(broodName(b))}">${broodImg(b)}<b>${etaLeft(ts)}</b><em>${trendTxt(b)}</em></button>`;
}
/* la balance : de chétive à exceptionnelle, un curseur à la place de la future fourmi */
function balanceHtml(b, mini) {
  const x = Math.max(-6, Math.min(6, careTrend(b))), pos = Math.round((x + 6) / 12 * 100);
  return `<div class="cbal${mini ? ' mini' : ''}"><span class="bar"><i style="left:${pos}%"></i></span>${mini ? '' : `<span class="lab"><em>${t('tr_frail')}</em><em>${t('tr_normal')}</em><em>${t('tr_gifted')}</em></span>`}</div>`;
}

/* ---------- carte de la colonie ---------- */
const CARE_SHOW = 8;
function careCard() {
  if (!G || !G.care || hibOn()) return '';
  const L = broodSorted(), F = careForecast(), first = L.find(b => F[b.i]);
  return `<section class="card care"><h3>${t('care_t')} <button class="qi2" data-act="tilehelp" data-k="care_t" aria-label="?">?</button></h3>${G.care.n ? '' : `<p class="small">${t('h_care_t')}</p>`}${gaugeHtml()}
    ${L.length ? `<p class="small"><b>${first ? t('care_first', etaAt(F[first.i])) : t('care_none')}</b> ${careReady() ? t('care_tap') : t('care_why_empty')}</p>
      <div class="bgrid">${L.slice(0, CARE_SHOW).map(b => broodTile(b, F[b.i])).join('')}</div><p class="muted small">${t('care_leg')}</p>${L.length > CARE_SHOW ? `<button class="btn wide" data-act="careall">${t('care_all', L.length)}</button>` : ''}` : `<p class="muted small">${t('care_nobrood')}</p>`}</section>`;
}

/* ---------- fiche d'un œuf, d'une larve ou d'un cocon ---------- */
function sheetBrood(id) {
  const b = broodById(id); if (!b) return `<h2>${t('care_t')}</h2><p>${t('care_why_gone')}</p>`;
  const F = careForecast(), x = careTrend(b), si = careSi(b), used = (b.cs || [0, 0, 0])[si], why = careWhy(b);
  const life = STAGES.map((s, i) => `<span class="${i < si ? 'done' : i === si ? 'on' : ''}">${t('st_' + s)}${i === si ? ' ' + t('pct', Math.round(stageProg(b) * 100)) : ''}</span>`).join('<i>→</i>') + `<i>→</i><span>${t('st_ant')}</span>`;
  const after = y => trendOf(y) === 'frail' ? `<span class="ko">${t('care_will_frail')}</span>` : t('care_will', chanceB(b, y));
  const btn = (k, sub) => `<button class="btn cbtn c-${k}" data-act="care" data-id="${b.i}" data-k="${k}"${why ? ' disabled' : ''}><b>${t('care_' + k)}</b><span>${sub}</span></button>`;
  const head = `<h2>${broodName(b)}${b.maj ? ` · ${t('caste_major')}` : ''}</h2><div class="bhead">${broodImg(b, 'big')}<div><p><b>${t('care_birth')}</b><br>${etaAt(F[b.i])}</p><p class="small">${careN(b) ? t('care_got', careN(b), b.hz || 0, b.fz || 0) : t('care_got0')}<br>${t('care_stage', used, CARE.stage)}</p></div></div>`;
  const acts = `<div class="cbtns">${btn('h', `${t('care_gain', CARE.hours)}<br>${after(x - 1)}`)}${btn('f', `${t('care_nogain')}<br>${after(x + 1)}`)}</div>${why ? `<p class="warnbox small">${t('care_why_' + why)}</p>` : ''}`;
  const trend = `<p class="blife small">${life}</p><h3>${t('care_trend', trendOf(x) === 'frail' ? `<span class="ko">${t('tr_frail')}</span>` : t('tr_normal'))}</h3>${balanceHtml(b)}
    <p class="small">${trendOf(x) === 'frail' ? t('care_trend_frail') : t('care_trend_ok', careChance(b))}</p>`;
  /* ouverte depuis la scène, la fiche est plus basse : les deux soins passent devant */
  return `${head}${typeof Scene !== 'undefined' && Scene.selected ? acts + trend : trend + acts}${gaugeHtml()}
    <h3>${t('best_real')}</h3><p class="small">${t('care_real')}</p><p class="muted small"><b>${t('sources')}</b> · ${t('care_src')}</p>`;
}

/* ---------- tableau de bord : naissances à venir, données de soin, bilan ---------- */
function careBoard() {
  if (!G || !G.care) return '';
  const L = broodSorted(), F = careForecast(), D = careDay(), C = G.care, d0 = gDay(gNow()), all = S.careAll || L.length <= 7, shown = all ? L : L.slice(0, 6);
  const first = L.find(b => F[b.i]), days = Array.from({length: 7}, (_, i) => addDays(d0, i)), per = days.map(d => [L.filter(b => F[b.i] && gDay(F[b.i]) === d).length, 0]);
  const nFrail = L.filter(b => trendCls(b) === 'frail').length, nStrong = L.filter(b => trendCls(b) === 'strong').length, best = L.reduce((m, b) => Math.max(m, careChance(b)), 0), B = C.born;
  const row = b => `<button class="brow ${trendCls(b)}" data-act="brood" data-id="${b.i}">${broodImg(b)}<span class="bm"><b>${broodName(b)}</b><i>${etaAt(F[b.i])}</i>${balanceHtml(b, 1)}</span><span class="bs"><em>${trendTxt(b)}</em><i>${t('care_row', careN(b), CARE.stage * STAGES.length)}</i></span></button>`;
  const line = (k, v) => `<li><span>${k}</span><b>${v}</b></li>`;
  return `<section class="card care board"><h3>${t('cb_t')}</h3>
    ${L.length ? `<p>${first ? t('care_first', `<b>${etaAt(F[first.i])}</b>`) : t('care_none')}</p>${per.some(v => v[0]) ? `<p class="muted small">${t('cb_days')}</p>${bars(per, days.map(d => dayShort(d)), Math.max(2, ...per.map(v => v[0])), 'births')}` : ''}
      <div class="blist">${shown.map(row).join('')}</div>${all ? '' : `<button class="btn wide" data-act="careall">${t('care_all', L.length)}</button>`}` : `<p class="muted">${t('care_nobrood')}</p>`}
    <h3>${t('cb_care')}</h3>${gaugeHtml()}
    <ul class="cdata">${line(t('cb_given'), t('cb_given_v', D.n, C.n))}${line(t('cb_h'), C.h)}${line(t('cb_f'), C.f)}${line(t('cb_trend_f'), nFrail)}${line(t('cb_trend_n'), L.length - nFrail - nStrong)}${line(t('cb_trend_s'), nStrong)}${line(t('cb_best'), L.length ? t('tr_chance', best) : '—')}</ul>
    <h3>${t('cb_born')}</h3><div class="kpis"><div><span>${t('cb_b_f')}</span><b>${B.frail}</b></div><div><span>${t('cb_b_n')}</span><b>${B.normal}</b></div><div><span>${t('cb_b_g')}</span><b>${B.gifted}</b></div></div></section>`;
}

/* ---------- une fourmi exceptionnelle est née : page plein écran ---------- */
function pageGift() {
  const a = (G.ants || []).find(x => x.id === S.over.id); if (!a) return `<p>${t('ant_gone')}</p>`;
  return `<div class="pl">${t('plate', '★')}</div><h1>${t('gift_t')}</h1><div class="bossart"><img src="img/game/${a.c === 'major' ? 'major' : 'minor'}.webp" alt=""></div>
    <p class="lesson">${t('gift_p', a.id, t('gn_' + a.gift))}${a.gift === 'care' ? ' ' + t('gift_care') : ''}</p><h3>${t('best_real')}</h3><p>${t('care_real')}</p>
    <p class="muted small"><b>${t('sources')}</b> · ${t('care_src')}</p>
    <button class="btn wide" data-act="ant" data-id="${a.id}">${t('gift_see')}</button><button class="btn primary wide" data-act="closeover">${t('continue')}</button>`;
}
