'use strict';
/* Under the Stone — le monde autour de la colonie (version 2.4, clôture du chapitre 1 demandée par Matt le 20/12/2026).
   Site du nid, météo et température, eau et acide formique, rangs de D à S, ouvrières naines, menaces qui grandissent
   avec la colonie (sans jamais la tuer), rapports de bataille, hibernation courte, bestiaire.
   Tout est déterministe : le même jour donne la même météo et les mêmes menaces, appli ouverte ou fermée. */

/* ---------- hasard reproductible ---------- */
function h01(str) {
  let h = 2166136261; for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  h += 0x6D2B79F5; let x = h; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

/* ---------- sites du nid (forêt et garrigue du sud de la France) ---------- */
const SITES = {
  stone: {warm: 4, wet: 0.16, forage: 1.0, risk: {raid: 1.0, heat: 1.6, flood: 0.3, mold: 0.5},
    name: {en: 'Under a stone in the sun', fr: 'Sous une pierre au soleil'},
    desc: {en: 'Warm and dry. The stone soaks up the sun and warms the brood, but water is scarce and summer heatwaves hit hard.', fr: 'Chaud et sec. La pierre chauffe au soleil et réchauffe le couvain, mais l’eau est rare et les canicules frappent fort en été.'}},
  oak: {warm: 1, wet: 0.36, forage: 1.15, risk: {raid: 1.1, heat: 0.6, flood: 0.5, mold: 1.6},
    name: {en: 'At the foot of a holm oak', fr: 'Au pied d’un chêne vert'},
    desc: {en: 'Shade and damp soil. Aphids on the oak give honeydew, but mould loves the moisture.', fr: 'Ombre et terre humide. Les pucerons du chêne donnent du miellat, mais la moisissure aime l’humidité.'}},
  stream: {warm: 0, wet: 0.8, forage: 1.1, risk: {raid: 0.9, heat: 0.5, flood: 2.0, mold: 1.1},
    name: {en: 'By a stream', fr: 'Près d’un ruisseau'},
    desc: {en: 'Water all year and plenty of small insects. After a storm, the stream can flood the galleries.', fr: 'De l’eau toute l’année et beaucoup de petits insectes. Après un orage, le ruisseau peut inonder les galeries.'}}
};
const siteOf = () => SITES[(G && G.site) || 'stone'] || SITES.stone;

/* ---------- météo : normales d'une colline méditerranéenne, en °C, de janvier à décembre ---------- */
const TMEAN = [7.5, 8.5, 11.5, 14, 17.5, 21.5, 24.5, 24, 20.5, 16.5, 11.5, 8.5];
const RAINP = [0.25, 0.22, 0.22, 0.25, 0.2, 0.12, 0.06, 0.1, 0.2, 0.3, 0.3, 0.25];
const WX_ICON = {sun: '☀', cloud: '⛅', rain: '🌧', storm: '⛈', heat: '🔥', frost: '❄'};
function weather(day, site) {
  const m = parseD(day).getMonth(), r1 = h01(day + 'w'), r2 = h01(day + 't'), S = SITES[site || (G && G.site) || 'stone'] || SITES.stone;
  const rain = r1 < RAINP[m], storm = rain && r1 < RAINP[m] * ([8, 9, 10].includes(m) ? 0.4 : [5, 6, 7].includes(m) ? 0.3 : 0.1);
  const heat = !rain && [5, 6, 7, 8].includes(m) && r2 > 0.86, frost = [11, 0, 1].includes(m) && r2 < 0.12;
  const k = storm ? 'storm' : rain ? 'rain' : heat ? 'heat' : frost ? 'frost' : r1 < RAINP[m] + 0.25 ? 'cloud' : 'sun';
  const t = Math.round((TMEAN[m] + (r2 - 0.5) * 8 - (rain ? 2 : 0) + (heat ? 7 : 0) - (frost ? 6 : 0)) * 10) / 10;
  const nest = Math.round((t + S.warm + (k === 'sun' && S.warm > 2 ? 2 : 0)) * 10) / 10;
  return {k, t, nest, act: actOf(nest), rain: rain ? (storm ? 2.5 : 1.2) : 0};
}
/* activité des fourmis selon la température du nid : lente au frais, au mieux vers 25-32 °C, gênée par les fortes chaleurs */
function actOf(T) { return T <= 32 ? Math.max(0.45, Math.min(1.15, 0.45 + (T - 8) * 0.035)) : Math.max(0.6, 1.15 - (T - 32) * 0.06); }
const broodT = T => Math.max(0.7, Math.min(1.1, 0.7 + (T - 10) * 0.025));
const wxNow = ts => weather(gDay(ts || gNow()));

/* ---------- rangs de D à S par domaine (façon Metal Gear Solid V, demande de Matt du 19/12) ---------- */
/* demande de Matt du 20/12 : des rangs qui se méritent (seuils triplés, chaque rang fêté), et un rang d'intelligence
   nourri par ses révisions, qui rend les fourmis proactives */
const DOMAINS = ['smart', 'fight', 'forage', 'care', 'dig', 'explore'];
const RANKS = [['D', 0], ['C', 45], ['B', 150], ['A', 400], ['S', 900]];
function rankIdx(dom) { const x = (G.xp && G.xp[dom]) || 0; let i = 0; for (let k = 0; k < RANKS.length; k++) if (x >= RANKS[k][1]) i = k; return i; }
const rankOf = dom => RANKS[rankIdx(dom)][0];
const rankB = dom => 1 + 0.06 * rankIdx(dom);
const smart = () => rankIdx('smart');          // 0 (D) à 4 (S) : niveau de proactivité
/* consécration : chaque nouveau rang est noté au journal et annoncé */
function rankCheck(ts) {
  G.rk = G.rk || {};
  for (const dm of DOMAINS) {
    const i = rankIdx(dm), was = G.rk[dm] || 0;
    if (i > was) {
      G.rk[dm] = i; const r = RANKS[i][0];
      gLog('rank', `Consecration: rank ${r} in ${DOM_NAME[dm].en.toLowerCase()}.`, `Consécration : rang ${r} en ${DOM_NAME[dm].fr.toLowerCase()}.`, ts);
      G.celebrate = (G.celebrate || []).concat(['rank:' + dm + ':' + r]);
    } else if (G.rk[dm] == null) G.rk[dm] = i;
  }
}
const DOM_NAME = {smart: {en: 'Intelligence', fr: 'Intelligence'}, fight: {en: 'Combat', fr: 'Combat'}, forage: {en: 'Foraging', fr: 'Récolte'}, care: {en: 'Brood care', fr: 'Soins'}, dig: {en: 'Digging', fr: 'Creusement'}, explore: {en: 'Exploration', fr: 'Exploration'}};
/* proactivité : la part des désœuvrées qui vont d'elles-mêmes aider là où il faut */
const HELP = [0, 0.3, 0.5, 0.7, 0.9];
function helpers() { return typeof idleCount === 'function' ? idleCount() * HELP[smart()] : 0; }
function helpNeed() {      // où les désœuvrées proactives vont : manque d'eau, de nourriture, couvain nombreux, chantier
  if (G.res.W < wCap() * 0.3 && smart() >= 3) return 'water';
  if (G.res.F < foodCap() * 0.35) return 'forage';
  if (larvae() > jobCount('nurse') * 2) return 'nurse';
  if (G.build) return 'build';
  return 'forage';
}
function rankProg(dom) { const i = rankIdx(dom), x = (G.xp && G.xp[dom]) || 0; if (i >= RANKS.length - 1) return 1; return (x - RANKS[i][1]) / (RANKS[i + 1][1] - RANKS[i][1]); }

/* ---------- eau et acide formique ---------- */
const wCap = () => 40 + 25 * (G.b.store || 0);
const aCap = () => 10 + Math.round(workers() * 0.6);
const heatF = T => 1 + Math.max(0, T - 24) * 0.07;
const nanoF = () => 1 - 0.3 * ((G.pop.nano || 0) / Math.max(1, workers()));

/* ---------- mise à niveau d'une partie commencée avant la 2.4 ---------- */
function wMigrate() {
  if (!G) return;
  if (!G.site) G.site = 'stone';
  if (G.res.W == null) G.res.W = 30;
  if (G.res.A == null) G.res.A = 4;
  if (!G.xp) G.xp = {fight: 0, forage: 0, care: 0, dig: 0, explore: 0};
  if (G.xp.smart == null) G.xp.smart = 0;
  /* les « majors » nées avant la 2.4 dans une jeune colonie redeviennent des minors : la vraie première major reste à gagner */
  if (!G.majorFix) { if (G.pop.major > 0 && workers() < MAJOR_MIN) { const n = G.pop.major; G.pop.minor += n; G.pop.major = 0;
    gLog('major', `The ${n} big workers born too early were large minors: true majors only appear in an established colony.`, `Les ${n} grosses ouvrières nées trop tôt étaient de grandes minors : les vraies majors n’apparaissent que dans une colonie établie.`); }
    G.majorFix = 1; }
  if (G.pop.nano == null) G.pop.nano = Math.min(G.pop.minor, Math.max(0, 8 - (G.stats.lost || 0)));
  if (!G.th) G.th = {day: null, ev: [], warn: null, rep: [], unseen: 0, slow: 0, lay: 0, mites: 0, dmg: {}, next: null};
  if (!G.hib) G.hib = {plan: null, res: 0, done: {}, on: false};
  if (!G.best) G.best = {};
  if (!G.coll) G.coll = {};
  if (G.b.deep == null) G.b.deep = 0;
  if (!G.nq) G.nq = [];                 // réserve de nectar de la reine : lots de 24 h
  if (G.v2 == null) {                   // le nectar déjà gagné devient la réserve de la reine (valable 24 h)
    if (G.res.N > 0) G.nq.push({n: G.res.N, exp: gNow() + 24 * HOUR});
    G.v2 = 1;
  }
  if (!G.exp) G.exp = {cur: null, log: [], seen: {}, zones: {}};
  if (!G.ms) G.ms = {cur: [], done: {}, lv: {}, n: 0};
  if (G.jobs.tend == null) G.jobs.tend = 0;   // version 2.7 : éleveuses de pucerons, place du couvain
  if (!G.herds) G.herds = {};
  if (!G.bpos) G.bpos = 'mid';
  careInit();                                 // version 2.8 : jauge de soin du couvain (game/care.js)
  evInit();                                   // version 2.9 : décisions au retour (game/events.js)
  /* partie commencée avant la fondation (2.4) : porte déjà ouverte ; une carte propose de recommencer avec la reine seule */
  if (!G.f) G.f = {ph: 'open', Q: 60, door: G.created, old: 1};
}

/* ---------- ponte continue nourrie par l'anglais (décision « Field Notes et ponte », validée par Matt) ----------
   L'anglais donne du nectar à la reine ; elle pond petit à petit, 1 nectar par œuf, tant qu'il en reste et qu'il y a de la place.
   Le nectar ne se garde que 24 heures : l'anglais reste quotidien. */
function nectarIn(n, ts) { G.nq.push({n, exp: (ts || gNow()) + 24 * HOUR}); G.res.N = nectarLeft(ts); }
function nectarLeft(ts) { const now = ts || gNow(); return G.nq.filter(b => b.exp > now).reduce((s, b) => s + b.n, 0); }
function nectarUse(n, ts) {
  const now = ts || gNow(); let left = n;
  G.nq = G.nq.filter(b => b.exp > now).sort((a, b) => a.exp - b.exp);
  for (const b of G.nq) { const x = Math.min(b.n, left); b.n -= x; left -= x; if (!left) break; }
  G.nq = G.nq.filter(b => b.n > 0); G.res.N = nectarLeft(now);
  return n - left;
}
function layRate(ts) {      // œufs par heure, au plus
  const now = ts || gNow(), s = engStreak(gDay(now));
  let r = (2 + G.b.royal + (s >= 14 ? 3 : s >= 7 ? 2 : s >= 3 ? 1 : 0)) / 12;
  if (G.th && G.th.lay > now) r *= 0.5;                                   // après une attaque violente
  if (noDiapausePenalty(now)) r *= 0.7;                                   // pas d'hibernation cet hiver
  r *= REG[regime()].rate;                                                // ponte choisie (game/life.js)
  return r;
}
function layTick(ts) {
  if (hibOn(ts)) return;
  const free = broodCap(G.b.nursery) - G.brood.length; if (free <= 0) return;
  G.layAcc = (G.layAcc || 0) + layRate(ts);
  const c = REG[regime()].cost, k = Math.min(free, Math.floor(G.layAcc), Math.floor(nectarLeft(ts) / c)); if (k <= 0) return;
  nectarUse(k * c, ts); G.layAcc -= k;
  for (let i = 0; i < k; i++) G.brood.push(newEgg(ts));
  G.stats.eggs += k;
  /* œufs du jour, comptés à part : G.eng ne note que les jours d'anglais (la série d'anglais en dépend) */
  const d = gDay(ts); if (!G.laidD || G.laidD.d !== d) G.laidD = {d, n: 0}; G.laidD.n += k;
}

/* ---------- hibernation courte (décision « Hibernation » validée : 7 à 10 jours, entre décembre et mars) ---------- */
const winterOf = d => { const D = parseD(d), m = D.getMonth(); return m === 11 ? D.getFullYear() + 1 : D.getFullYear(); };
const inHibWindow = d => { const m = parseD(d).getMonth(); return m === 11 || m <= 2; };
function hibOn(ts) { const P = G.hib && G.hib.plan; if (!P) return false; const d = gDay(ts || gNow()); return d >= P.from && d < addDays(P.from, P.days); }
function noDiapausePenalty(ts) {     // d'avril à novembre, si l'hiver qui vient de finir s'est passé sans hibernation
  const d = gDay(ts || gNow()), D = parseD(d), m = D.getMonth();
  if (m === 11 || m <= 2) return false;
  if (d < '2027-04-01') return false;                 // le premier hiver de la partie ne compte qu'à partir du printemps 2027
  return !(G.hib.done && G.hib.done[D.getFullYear()]);
}
function hibPlan(from, days) {
  if (G.b.deep < 1) return {ok: false, why: 'deep'};
  if (!inHibWindow(from) || !inHibWindow(addDays(from, days - 1))) return {ok: false, why: 'window'};
  if (from < gDay(gNow())) return {ok: false, why: 'past'};
  if (G.hib.done[winterOf(from)]) return {ok: false, why: 'done'};
  G.hib.plan = {from, days: Math.max(7, Math.min(10, days))}; G.hib.res = 0;
  return {ok: true};
}
function hibWake(ts) {
  const P = G.hib.plan, res = G.hib.res || 0;
  const deaths = Math.max(0, Math.round(workers() * 0.05 - res / 40));
  const lost = loseWorkers(deaths, 'any', 'winter');
  const food = Math.round(res / 2), eggs = Math.min(broodCap(G.b.nursery) - G.brood.length, Math.floor(res / 10));
  G.res.F = Math.min(foodCap(), G.res.F + food);
  for (let i = 0; i < eggs; i++) G.brood.push({st: 'egg', h: 24});
  G.hib.done[winterOf(P.from)] = gDay(ts); G.hib.last = {from: P.from, days: P.days, res, lost, food, eggs}; G.hib.plan = null; G.hib.res = 0;
  gLog('hib', `The colony wakes up after ${P.days} days of winter rest: +${food} food, ${pl(eggs, 'egg', 'eggs', 'en')}, ${pl(lost, 'worker', 'workers', 'en')} lost in the cold.`,
    `La colonie se réveille après ${P.days} jours de repos d’hiver : +${food} de nourriture, ${pl(eggs, 'œuf', 'œufs', 'fr')}, ${pl(lost, 'ouvrière perdue', 'ouvrières perdues', 'fr')} dans le froid.`, ts);
}

/* ---------- pertes : jamais la mort de la colonie (décision du 19/12 : pertes réelles, la reine survit toujours) ---------- */
const FLOOR_MIN = 3;
function floorW(before) { return Math.max(FLOOR_MIN, Math.ceil(0.35 * before)); }
function loseWorkers(n, who, cause) {     // les naines tombent d'abord chez les minors ; who = 'any' | 'foragers' | 'guards' | {team: [matricules]}
  const w0 = workers(), can = Math.max(0, w0 - floorW(w0)); n = Math.max(0, Math.min(Math.round(n * (G.xp && smart() >= 4 ? 0.8 : 1)), can));
  let left = n, lost = 0, kMaj = 0, kMin = 0, kNano = 0;
  const takeMinor = k => { const x = Math.min(k, G.pop.minor); const nn = Math.min(x, G.pop.nano || 0); G.pop.minor -= x; G.pop.nano = Math.max(0, (G.pop.nano || 0) - nn); kMin += x; kNano += nn; return x; };
  if (who === 'guards' && G.pop.major) { const x = Math.min(Math.ceil(left / 3), G.pop.major); G.pop.major -= x; left -= x; lost += x; kMaj += x; }
  const m = takeMinor(left); left -= m; lost += m;
  if (left > 0 && G.pop.major) { const x = Math.min(left, G.pop.major); G.pop.major -= x; lost += x; kMaj += x; }
  G.stats.lost += lost;
  if (typeof antsKill === 'function') antsKill(kMin, kMaj, kNano, who, cause || (who === 'guards' ? 'raid' : 'other'), gNow());   // on sait qui tombe (version 2.6)
  return lost;
}
function loseBrood(n) {
  n = Math.max(0, Math.min(n, G.brood.length - 1));
  const order = ['egg', 'larva', 'pupa']; let lost = 0;
  /* les nourrices sauvent d'abord les larves et nymphes de major (elles ont coûté cher en révisions), puis le couvain le mieux soigné */
  for (const keep of [false, true]) for (const st of order) { while (lost < n) { let i = -1; G.brood.forEach((b, j) => { if (b.st === st && !!b.maj === keep && (i < 0 || careN(b) < careN(G.brood[i]))) i = j; }); if (i < 0) break; G.brood.splice(i, 1); lost++; } }
  return lost;
}

/* ---------- menaces qui grandissent avec la colonie (EF-20, décisions « Attaques » et du 19/12) ---------- */
const THREATS = {
  raid: {h: 19, who: ['pheidole', 'tetramorium'], icon: '⚔'},
  spider: {h: 18, who: ['zodarion'], icon: '🕷'},
  antlion: {h: 14, who: ['myrmeleon'], icon: '◎'},
  flood: {h: 3, who: [], icon: '🌊'},
  heat: {h: 15, who: [], icon: '🔥'},
  mold: {h: 2, who: ['metarhizium'], icon: '✺'},
  mites: {h: 10, who: ['mites'], icon: '·'},
  collapse: {h: 11, who: [], icon: '▼'}
};
function threatLevel(ts) {
  const d = gDay(ts), w = workers(), w7 = G.hist[addDays(d, -7)] ? G.hist[addDays(d, -7)].w : w;
  return 2 + 0.9 * Math.pow(w, 0.85) * (1 + Math.max(0, w - w7) / 20);
}
/* tirage du jour, fait une fois à minuit (ou au premier passage du jour) */
function threatsPlan(d, ts) {
  const S = siteOf(), wx = weather(d), m = parseD(d).getMonth(), winter = m === 11 || m <= 1, summer = m >= 5 && m <= 8;
  const R = k => h01(G.created + '|' + d + '|' + k), ev = [];
  if (hibOn(ts)) { if (R('m') < 0.15 * S.risk.mold * (1 - 0.25 * G.b.midden)) ev.push({k: 'mold', h: THREATS.mold.h, sz: 1}); G.th.ev = ev; return; }
  if (G.th.grace && d < G.th.grace) { G.th.ev = ev; return; }          // les deux premiers jours après l'ouverture de la porte
  /* grosse attaque annoncée la veille (environ tous les 8 à 12 jours) */
  if (G.th.warn && G.th.warn.day === d) ev.push({k: 'raid', h: 19, big: true, sp: G.th.warn.sp, sz: G.th.warn.sz});
  else if (G.th.next == null) G.th.next = addDays(d, 5);              // jamais de grosse attaque les premiers jours
  else if (!G.th.warn && d >= G.th.next && workers() >= 10 && G.b.guard >= 1) {      // pas de grosse attaque avant le poste de garde
    const day2 = addDays(d, 1), sp = R('sp') < 0.6 ? 'pheidole' : 'tetramorium';
    /* taille calée pour qu'une colonie préparée (révisions de la veille, acide formique) puisse la repousser */
    G.th.warn = {day: day2, sp, sz: Math.round(threatLevel(ts) * (1.2 + 0.6 * R('bz'))), at: Date.parse(day2 + 'T19:00:00'), p0: G.stats.P};
    G.th.next = addDays(d, 8 + Math.floor(R('nx') * 5));
    gLog('warn', `Scouts report a large ${sp === 'pheidole' ? 'Pheidole' : 'Tetramorium'} column: attack expected tomorrow at dusk.`,
      `Les éclaireuses signalent une grosse colonne de ${sp === 'pheidole' ? 'Pheidole' : 'Tetramorium'} : attaque attendue demain au crépuscule.`, ts);
  }
  /* petites menaces du jour */
  const p = Math.max(0.18, Math.min(0.55, 0.18 + 0.02 * Math.pow(workers(), 0.6))) * (winter ? 0.7 : 1);
  if (R('p') < p) {
    const idle = typeof idleCount === 'function' ? idleCount() : 0;
    const wts = {raid: 1 * S.risk.raid * (winter ? 0.4 : 1), spider: 0.6, antlion: (G.site === 'stone' ? 0.6 : 0.25) * (summer ? 1.5 : winter ? 0.3 : 1),
      flood: wx.k === 'storm' ? 3 * S.risk.flood : 0, heat: wx.k === 'heat' ? 3 * S.risk.heat : 0, mold: (wx.rain || winter ? 1 : 0.3) * S.risk.mold * (1 - 0.25 * G.b.midden) * (typeof nestRisk === 'function' ? nestRisk('mold', ts) : 1),
      mites: 0.4 * (1 - 0.2 * G.b.midden), collapse: idle > workers() / 3 ? 0.8 : 0};
    const tot = Object.values(wts).reduce((a, b) => a + b, 0); let x = R('k') * tot, k = 'raid';
    for (const [kk, v] of Object.entries(wts)) { x -= v; if (x <= 0) { k = kk; break; } }
    const T = THREATS[k], sp = T.who.length ? T.who[Math.floor(R('w') * T.who.length)] : null;
    ev.push({k, h: T.h, sp, sz: Math.max(1, Math.round(threatLevel(ts) * (0.5 + R('s') * 0.7)))});
  }
  /* première attaque après les jours de calme : petite, mais certaine ; on y découvre comment mener la défense (2.9) */
  if (G.th.grace && !G.th.first) { G.th.first = d; if (!ev.some(e => defLed(e))) ev.push({k: 'raid', h: THREATS.raid.h, sp: 'tetramorium', sz: Math.max(3, Math.round(threatLevel(ts) * 0.5))}); }
  G.th.ev = ev.filter(e => !(e.big && ev.some(o => o !== e && o.k === 'raid' && !o.big)));
}
function report(r, ts) {
  r.id = (ts || gNow()).toString(36) + r.k; r.ts = ts || gNow();
  G.th.rep.unshift(r); if (G.th.rep.length > 30) G.th.rep.length = 30; G.th.unseen = (G.th.unseen || 0) + 1;
  for (const c of [r.sp].filter(Boolean)) bestSeen(c, ts);
  gLog('threat', reportLine(r, 'en'), reportLine(r, 'fr'), ts);
}
function defenseNow(ts) {
  const mp = G.majorPost || 'guard:gate', majG = mp === 'forage' ? 0 : G.pop.major, majF = G.pop.major - majG;
  const base = jobForce('guard') + 2.5 * majG + 1.2 * majF + 0.15 * Math.max(0, workers() - jobCount('guard') - G.pop.major);
  const dmg = G.th.dmg.guard ? 0.5 : 1, slow = G.th.slow > (ts || gNow()) ? 0.8 : 1;
  return base * (1 + 0.2 * G.b.guard * dmg) * rankB('fight') * (typeof antsB === 'function' ? antsB('guard') : 1) * slow * (G.th.dmg.gate ? 0.9 : 1);
}
/* forces d'une attaque de fourmis : D, la défense de la colonie ; E, la force de la colonne ; spend : l'acide est dépensé */
function raidForces(e, ts, spend) {
  const sz = e.sz, wx = weather(gDay(ts)), o = {E: sz * ((e.sp || 'pheidole') === 'pheidole' ? 1.0 : 0.85)};
  let D = defenseNow(ts);
  if (e.big && G.th.warn) { const prep = Math.min(0.5, Math.max(0, G.stats.P - G.th.warn.p0) / 100); D *= 1 + prep; o.prep = Math.round(prep * 100); }
  if (e.big && smart() >= 2) { D *= 1.15; o.smart = 1; }       // intelligence B : la colonie se prépare seule à l'attaque annoncée
  if (smart() >= 4) D *= 1.1;
  const acid = Math.min(G.res.A, Math.ceil(sz / 2)); if (acid >= 3) { if (spend) G.res.A -= acid; D *= 1 + 0.3 * Math.min(1, acid / (sz / 2)); o.acid = acid; }
  D *= wx.act / 0.8 > 1 ? 1 : 0.9 + 0.1 * wx.act / 0.8;
  return {...o, D};
}
const raidOut = q => q >= 1.2 ? 'won' : q >= 0.8 ? 'held' : 'lost';
/* fourrageuses qu'une araignée emporte quand personne ne mène la défense : moins s'il y a des gardes près de la piste */
function spiderToll(sz) {
  const forag = jobCount('forage'), guards = jobCount('guard') + (G.majorPost === 'forage' ? 0 : G.pop.major);
  return Math.max(0, Math.round((1 + sz / 12) * (1 - Math.min(0.8, guards / (forag + 2)))));
}
/* led : défense menée par le joueur (game/defend.js) ; les pertes viennent alors de ses erreurs, et du débordement s'il y en a un */
function resolveThreat(e, ts, led) {
  const S = siteOf(), sz = e.sz, wx = weather(gDay(ts)), r = {k: e.k, sp: e.sp, big: !!e.big, sz, loss: {w: 0, br: 0, F: 0, W: 0}, gain: {F: 0}};
  const own = led ? led.log.filter(x => x.dead).map(x => x.id) : [];
  ANTS_LAST = [];
  if (e.k === 'raid') {
    const F = raidForces(e, ts, true), D = F.D, E = F.E * (led ? Math.max(DEF.min, 1 - led.hit) : 1), ratio = D / Math.max(0.1, E);
    for (const k of ['prep', 'smart', 'acid']) if (F[k] != null) r[k] = F[k];
    r.D = Math.round(D * 10) / 10; r.E = Math.round(E * 10) / 10; r.out = raidOut(ratio);
    if (r.out === 'won') { r.loss.w = led ? 0 : loseWorkers(Math.round(sz * 0.05 / ratio * (e.big ? 2 : 1)), 'guards', 'raid'); r.gain.F = Math.round(sz * 1.5); G.res.F = Math.min(foodCap(), G.res.F + r.gain.F); G.xp.fight += sz * 0.3; }
    else if (r.out === 'held') { r.loss.w = led ? 0 : loseWorkers(Math.round(sz * (e.big ? 0.12 : 0.15)), 'guards', 'raid'); r.loss.F = Math.round(Math.min(G.res.F, sz)); G.res.F -= r.loss.F; G.xp.fight += sz * 0.2; }
    else {
      const n = Math.round(sz * (e.big ? 0.25 : 0.2) * (led ? 1 - 0.15 * led.ok : 1)) - own.length;
      r.loss.w = n > 0 ? loseWorkers(n, 'guards', 'raid') : 0; r.loss.br = loseBrood(Math.round(sz * 0.15)); r.loss.F = Math.round(Math.min(G.res.F, sz * 2)); G.res.F -= r.loss.F; G.xp.fight += sz * 0.1;
      if (e.big) { const b = G.b.gate ? 'gate' : 'guard'; if (G.b[b]) { G.th.dmg[b] = true; r.dmg = b; } G.th.slow = ts + 48 * HOUR; G.th.lay = ts + 48 * HOUR; }
    }
    if (e.big) G.th.warn = null;
  } else if (e.k === 'spider') {
    const n = spiderToll(sz) - (led ? led.ok >= DEF.spider ? 1e3 : led.ok + own.length : 0);
    r.loss.w = n > 0 ? loseWorkers(n, 'foragers', e.k) : 0; r.out = r.loss.w || (led && led.ok < DEF.spider) ? 'hit' : 'won';
  } else if (e.k === 'antlion') {
    const forag = jobCount('forage'), guards = jobCount('guard') + (G.majorPost === 'forage' ? 0 : G.pop.major);
    const n = Math.round((1 + sz / 12) * (1 - Math.min(0.8, guards / (forag + 2))) * 0.6);
    r.loss.w = loseWorkers(Math.max(1, n), 'foragers', e.k); r.out = r.loss.w ? 'hit' : 'won';
  } else if (e.k === 'flood') {
    const save = Math.min(0.8, jobCount('nurse') / Math.max(1, G.brood.length)) + 0.08 * rankIdx('dig') + (smart() >= 2 ? 0.3 : 0);   // intelligence B : couvain monté à l'abri avant l'orage
    r.loss.br = loseBrood(Math.round(G.brood.length * 0.4 * S.risk.flood / 2 * (1 - save) * (typeof nestRisk === 'function' ? nestRisk('flood', ts) : 1))); r.loss.F = Math.round(G.res.F * 0.15); G.res.F -= r.loss.F;
    G.res.W = wCap(); r.out = r.loss.br || r.loss.F ? 'hit' : 'held';
  } else if (e.k === 'heat') {
    const dry = G.res.W < 10, hr = typeof nestRisk === 'function' ? nestRisk('heat', ts) : 1;   // 2.7 : couvain en haut ou au fond
    r.loss.W = Math.round(Math.min(G.res.W, 10 + workers() * 0.5)); G.res.W -= r.loss.W;
    if (dry) r.loss.w = loseWorkers(1 + Math.round(sz / 8), 'foragers', e.k);
    if (dry || hr > 1) r.loss.br = loseBrood(Math.max(1, Math.round((1 + sz / 10) * hr * (dry ? 1 : 0.5))));
    r.out = dry || r.loss.br ? 'hit' : 'held';
  } else if (e.k === 'mold') {
    let n = 1 + Math.round(sz / 6);
    const dose = smart() >= 3 ? 3 : 6;                               // intelligence A : désinfection plus économe
    if (G.res.A >= dose) { G.res.A -= dose; n = Math.floor(n / 2); r.acid = dose; }
    if (G.b.midden >= 2) n = 0;
    n = Math.round(n * (typeof nestRisk === 'function' ? nestRisk('mold', ts) : 1));
    r.loss.br = loseBrood(n); r.out = r.loss.br ? 'hit' : 'held';
  } else if (e.k === 'mites') {
    G.th.mites = ts + 72 * HOUR; r.out = 'hit';
  } else if (e.k === 'collapse') {
    r.loss.F = Math.round(Math.min(G.res.F, 5 + sz)); G.res.F -= r.loss.F;
    if (G.build) { G.build.end += 2 * HOUR; r.delay = 2; }
    r.out = 'hit';
  }
  if (led) { r.led = {ok: led.ok, n: DEF.n}; r.loss.w += own.length; }
  if (own.length || (r.loss.w && ANTS_LAST.length)) r.fallen = own.concat(ANTS_LAST);
  if (e.k === 'raid' || led) antsBattle(r.out === 'hit' ? 'lost' : r.out, e.big, ts);
  report(r, ts);
}
/* une heure de monde : appelée par gTick */
function wTick(ts, ctx) {
  const d = gDay(ts), wx = weather(d), S = siteOf();
  if (founding()) {                    // porte fermée : seulement l'humidité de la chambre, aucune menace, aucun acide
    G.res.W = Math.max(0, Math.min(wCap(), G.res.W + S.wet * 0.5 + wx.rain * 0.3 - (0.02 + workers() * 0.01 + larvae() * 0.02) * heatF(wx.nest)));
    rankCheck(ts); return;
  }
  /* hibernation : début, réserve, réveil */
  const P = G.hib.plan;
  if (P && !G.hib.on && hibOn(ts)) { G.hib.on = true; gLog('hib', `The colony goes down into the winter chamber for ${P.days} days.`, `La colonie descend dans la chambre d’hivernage pour ${P.days} jours.`, ts); }
  if (P && G.hib.on && d >= addDays(P.from, P.days)) { G.hib.on = false; hibWake(ts); }
  /* eau */
  const hib = hibOn(ts);
  const hn = helpers() > 0 ? helpNeed() : null, hw = hn === 'water' ? helpers() * 0.04 : 0;
  const wIn = S.wet + wx.rain + (jobCount('forage') * 0.02 * (smart() >= 3 && G.res.W < wCap() * 0.3 ? 1.5 : 1)) * wx.act + hw, wOut = (workers() * 0.012 + larvae() * 0.03 * (typeof nestRisk === 'function' ? nestRisk('dry', ts) : 1)) * heatF(wx.nest) * (hib ? 0.1 : 1);
  G.res.W = Math.max(0, Math.min(wCap(), G.res.W + wIn - wOut));
  if (G.res.W <= 0 && wx.nest > 26 && h01(ts + 'dry') < 0.02) { const l = loseWorkers(1, 'foragers', 'thirst'); if (l) gLog('dry', 'A worker died of thirst.', 'Une ouvrière est morte de soif.', ts); }
  /* acide formique : produit sans arrêt par les ouvrières bien nourries */
  if (G.res.F > 5 && !hib) G.res.A = Math.min(aCap(), G.res.A + workers() * 0.006 * wx.act);
  /* expérience des rangs */
  if (!hib) {
    if (hn === 'nurse') G.xp.care += helpers() * 0.005; else if (hn === 'build') G.xp.dig += helpers() * 0.007; else if (hn === 'forage') G.xp.forage += helpers() * 0.005 * wx.act;
    G.xp.forage += jobCount('forage') * 0.01 * wx.act; G.xp.care += jobCount('nurse') * 0.01;
    G.xp.dig += jobCount('build') * (G.build ? 0.015 : 0.004); G.xp.fight += jobCount('guard') * 0.004;
    if (typeof antsWork === 'function') antsWork(ts, wx.act);
  }
  /* ponte */
  layTick(ts);
  if (typeof herdTick === 'function') herdTick(ts, wx);                    // troupeaux de pucerons (version 2.7)
  rankCheck(ts);
  /* menaces : tirage du jour, puis chaque menace à son heure */
  if (G.th.day !== d) { G.th.day = d; threatsPlan(d, ts); }
  const hour = new Date(ts).getHours();
  /* colonne de fourmis ou araignée : réglée deux heures après son arrivée, avec ce que le joueur a déjà joué (game/defend.js) */
  for (const e of (G.th.ev || []).filter(x => !x.done && hour >= defHour(x))) { e.done = true; const T = G.th.def && G.th.def.k === e.k ? G.th.def : null; resolveThreat(e, ts, T); if (T) G.th.def = null; }
}
/* phéromones gagnées pendant l'hibernation : elles remplissent aussi la réserve du réveil */
function wCredit(p) { if (!G) return; if (G.hib && G.hib.on) G.hib.res = (G.hib.res || 0) + p; if (G.xp) G.xp.smart = (G.xp.smart || 0) + p * 0.1; if (typeof antsLearn === 'function') antsLearn(p); }

/* ---------- réparation d'un bâtiment abîmé ---------- */
const repairCost = id => ({P: 10 + 8 * (G.b[id] || 1), F: 10});
function repair(id) {
  if (!G.th.dmg[id]) return {ok: false};
  const c = repairCost(id); if (G.res.P < c.P || G.res.F < c.F) return {ok: false, why: G.res.P < c.P ? 'P' : 'F', c};
  G.res.P -= c.P; G.res.F -= c.F; delete G.th.dmg[id];
  gLog('repair', `${BUILDINGS[id].name.en} repaired.`, `${BUILDINGS[id].name.fr} réparée.`);
  return {ok: true};
}

/* ---------- rapports ---------- */
function reportLine(r, lg) {
  const fr = lg === 'fr', B = BEST[r.sp], nm = B ? L2(B.name, lg) : '';
  /* « de » + article : « de la fourmi… », « du fourmilion » */
  const de = x => /^Le /.test(x) ? 'du ' + x.slice(3) : /^La /.test(x) ? 'de la ' + x.slice(3) : /^Les /.test(x) ? 'des ' + x.slice(4) : /^L[’']/.test(x) ? 'de l’' + x.slice(2) : 'de ' + x;
  const what = {raid: fr ? (r.big ? 'Grosse attaque' : 'Attaque') + ` ${de(nm)}` : (r.big ? 'Large attack' : 'Attack') + ` by ${nm}`,
    spider: fr ? `${nm} en embuscade` : `${nm} in ambush`, antlion: fr ? `Piège ${de(nm)}` : `${nm} trap`, flood: fr ? 'Inondation après l’orage' : 'Flood after the storm',
    heat: fr ? 'Canicule' : 'Heatwave', mold: fr ? 'Moisissure dans le couvain' : 'Mould in the brood', mites: fr ? 'Acariens sur les ouvrières' : 'Mites on the workers',
    collapse: fr ? 'Petit éboulement creusé par des désœuvrées' : 'Small cave-in dug by idle workers'}[r.k];
  const out = {won: fr ? 'repoussée' : 'driven off', held: fr ? 'contenue' : 'held', lost: fr ? 'perdue' : 'lost', hit: fr ? 'subie' : 'suffered'}[r.out] || '';
  const ls = [];
  if (r.loss.w) ls.push(fr ? pl(r.loss.w, 'ouvrière', 'ouvrières', 'fr') : pl(r.loss.w, 'worker', 'workers', 'en'));
  if (r.loss.br) ls.push(fr ? `${r.loss.br} de couvain` : `${r.loss.br} brood`);
  if (r.loss.F) ls.push(fr ? `${r.loss.F} de nourriture` : `${r.loss.F} food`);
  if (r.loss.W) ls.push(fr ? `${r.loss.W} d’eau` : `${r.loss.W} water`);
  const fall = r.fallen && r.fallen.length && typeof namesOf === 'function' ? (fr ? ` · tombées : ${namesOf(r.fallen)}` : ` · fallen: ${namesOf(r.fallen)}`) : '';
  return `${what} : ${out}` + (ls.length ? (fr ? ` · pertes : ${ls.join(', ')}` : ` · losses: ${ls.join(', ')}`) : (fr ? ' · aucune perte' : ' · no losses')) + fall + (r.gain && r.gain.F ? (fr ? ` · +${r.gain.F} de nourriture` : ` · +${r.gain.F} food`) : '');
}
const L2 = (o, lg) => o == null ? '' : typeof o === 'string' ? o : (o[lg] != null ? o[lg] : o.en);

/* ---------- bestiaire (EF-09) : chaque créature rencontrée, ses forces, ses faiblesses et sa vraie vie ---------- */
function bestSeen(id, ts) { if (!BEST[id]) return; const b = G.best[id] || (G.best[id] = {n: 0, first: ts || gNow()}); b.n++; }
