/* Under the Stone — chaque fourmi a son matricule et ses propres rangs (version 2.6)
   Demande de Matt (20/12/2026, 16 h 52) : « un classement pour chaque fourmi que l'on pourrait nommer par un numéro,
   exemple O00001 : ça pourrait conférer un attachement particulier ».
   Les effectifs (G.pop) restent la référence du moteur ; la liste nominative G.ants les suit (antsSync).
   O = ouvrière (les naines aussi, avec la mention « naine »), M = major. Les numéros ne reviennent jamais.
   Rangs individuels D à S, par domaine, nourris par le travail de la fourmi (et l'intelligence par les révisions de Matt) ;
   le rang de la colonie (world.js) reste : il résume le travail de toutes, comme le niveau d'une équipe. */

const ANT_DOMS = ['forage', 'care', 'dig', 'fight', 'explore', 'smart'];
const ANT_RANKS = [['D', 0], ['C', 3], ['B', 10], ['A', 30], ['S', 70]];
const JOB_DOM = {forage: 'forage', nurse: 'care', build: 'dig', guard: 'fight', exp: 'explore', tend: 'forage'};
let ANTS_LAST = [];                                    // matricules des dernières tombées (rapport en cours)

const r2 = x => Math.round(x * 100) / 100;
function antsInit() {
  if (!G) return;
  if (!G.ants) G.ants = [];
  if (!G.serial) G.serial = {O: 0, M: 0};
  if (!G.fallen) G.fallen = [];
  if (!G.fav) G.fav = {};
}
function antId(c) { const k = c === 'major' ? 'M' : 'O'; G.serial[k] = (G.serial[k] || 0) + 1; return k + String(G.serial[k]).padStart(5, '0'); }
/* talent inné, tiré une fois pour toutes (reproductible) : 0,7 à 1,5, et de rares fourmis très douées */
function antApt(id, c, nano) {
  const a = {};
  for (const d of ANT_DOMS) {
    const x = h01(G.created + '|apt|' + id + '|' + d);
    let v = 0.7 + 0.8 * x + (x > 0.97 ? 0.4 : 0);
    if (c === 'major') v *= d === 'fight' ? 1.3 : d === 'dig' ? 1.1 : 1;
    if (nano && d !== 'care') v *= 0.85;
    a[d] = r2(v);
  }
  return a;
}
/* q : −1 chétive (couvain hâté), 0 normale, 1 exceptionnelle avec un don (game/care.js, version 2.8) */
function antNew(c, ts, nano, q, gift) {
  antsInit();
  const id = antId(c), a = {id, c, n: nano ? 1 : 0, born: ts || gNow(), job: 'idle', xp: {}, apt: antApt(id, c, nano), f: {fight: 0, exp: 0, build: 0}};
  for (const d of ANT_DOMS) a.xp[d] = 0;
  if (q < 0) { a.q = -1; for (const d of ANT_DOMS) a.apt[d] = r2(a.apt[d] * 0.75); }
  else if (q > 0) { a.q = 1; a.gift = gift || 'care'; a.apt[a.gift] = r2(Math.max(1.8, a.apt[a.gift] * 1.5)); a.xp[a.gift] = ANT_RANKS[1][1]; }
  G.ants.push(a);
  return a;
}
/* ce que vaut une fourmi dans un travail : une chétive compte pour 0,7, une exceptionnelle pour 2 dans son don et 1,2 ailleurs */
const isHurt = a => !!(a && a.wd && a.wd > G.t);                    // blessée (version 2.9) : elle compte pour moitié
const antW = (a, d) => (a.q < 0 ? 0.7 : a.q > 0 ? (a.gift === d ? 2 : 1.2) : 1) * (isHurt(a) ? 0.5 : 1);
const antWf = a => (a.q < 0 ? 0.7 : a.q > 0 ? (a.gift === 'fight' ? 1.4 : 1.1) : 1) * (isHurt(a) ? 0.5 : 1);
const meanW = (L, d) => L.length ? L.reduce((s, a) => s + antW(a, d), 0) / L.length : 1;
/* bras utiles à un poste : le nombre de fourmis, pesé par ce qu'elles valent */
function jobForce(j) { const n = jobCount(j); return n && G.ants ? n * meanW(G.ants.filter(a => a.job === j), JOB_DOM[j]) : n; }
const antsForce = d => workers() * meanW(G.ants || [], d);

/* ---------- rangs ---------- */
function antRankIdx(a, d) { const x = (a.xp && a.xp[d]) || 0; let i = 0; for (let k = 0; k < ANT_RANKS.length; k++) if (x >= ANT_RANKS[k][1]) i = k; return i; }
const antRank = (a, d) => ANT_RANKS[antRankIdx(a, d)][0];
function antRankProg(a, d) { const i = antRankIdx(a, d), x = (a.xp && a.xp[d]) || 0; if (i >= ANT_RANKS.length - 1) return 1; return (x - ANT_RANKS[i][1]) / (ANT_RANKS[i + 1][1] - ANT_RANKS[i][1]); }
function antBest(a) { let best = 'forage', bi = -1, bx = -1; for (const d of ANT_DOMS) { const i = antRankIdx(a, d), x = a.xp[d] || 0; if (i > bi || (i === bi && x > bx)) { best = d; bi = i; bx = x; } } return {d: best, i: bi, r: ANT_RANKS[bi][0]}; }
const antScore = (a, d) => antRankIdx(a, d) * 100 + (a.xp[d] || 0) + (a.apt[d] || 1);
function antXp(a, d, v, ts) {
  if (!a || !(v > 0)) return;
  const i0 = antRankIdx(a, d);
  a.xp[d] = Math.round(((a.xp[d] || 0) + v * (a.apt[d] || 1)) * 10000) / 10000;
  const i1 = antRankIdx(a, d);
  if (i1 > i0 && i1 >= 2) {               // C reste discret ; B et plus au journal ; A et S fêtés
    const r = ANT_RANKS[i1][0];
    gLog('rank', `${a.id} reaches rank ${r} in ${DOM_NAME[d].en.toLowerCase()}.`, `${a.id} passe au rang ${r} en ${DOM_NAME[d].fr.toLowerCase()}.`, ts);
    if (i1 >= 3) G.celebrate = (G.celebrate || []).concat(['ant:' + a.id + ':' + d + ':' + r]);
  }
}
/* moyenne des rangs individuels d'un poste : un petit bonus en plus du rang de la colonie (+3 % par niveau) */
function antsJobLevel(job) {
  if (!G || !G.ants) return 0;
  const L = G.ants.filter(a => a.job === job); if (!L.length) return 0;
  return L.reduce((s, a) => s + antRankIdx(a, JOB_DOM[job]), 0) / L.length;
}
const antsB = job => 1 + 0.03 * antsJobLevel(job);

/* ---------- la liste suit les effectifs ---------- */
function antsSync(ts, migrate) {
  if (!G || !G.pop) return;
  const fresh = !G.ants;
  antsInit();
  const want = {minor: G.pop.minor || 0, major: G.pop.major || 0};
  for (const c of ['minor', 'major']) {
    const have = G.ants.filter(a => a.c === c);
    for (let k = have.length; k < want[c]; k++) antNew(c, ts || G.t || gNow(), false);
    if (have.length > want[c]) {          // effectifs changés hors du moteur : les plus jeunes s'effacent, sans mémorial
      const drop = new Set(have.sort((x, y) => y.born - x.born).slice(0, have.length - want[c]).map(a => a.id));
      G.ants = G.ants.filter(a => !drop.has(a.id));
    }
  }
  /* naines : autant de fourmis marquées que G.pop.nano, les plus anciennes d'abord */
  const mins = G.ants.filter(a => a.c === 'minor'), nn = Math.min(G.pop.nano || 0, mins.length), fl = mins.filter(a => a.n);
  if (fl.length > nn) fl.sort((x, y) => y.born - x.born).slice(0, fl.length - nn).forEach(a => { a.n = 0; });
  else if (fl.length < nn) mins.filter(a => !a.n).sort((x, y) => x.born - y.born).slice(0, nn - fl.length).forEach(a => { a.n = 1; });
  /* ancienne partie : l'expérience de la colonie est partagée entre ses fourmis, une seule fois */
  if ((fresh || migrate) && G.xp && G.ants.length && !G.antsMig) {
    const w = G.ants.length;
    for (const a of G.ants) for (const d of ANT_DOMS) a.xp[d] = r2(Math.min(ANT_RANKS[3][1] - 1, ((G.xp[d] || 0) / w) * 0.5 * (a.apt[d] || 1)));
  }
  G.antsMig = 1;
  antsAssign();
}
/* postes : les effectifs de G.jobs, remplis par les fourmis les plus douées pour chacun ; on garde chacune à son poste tant que possible */
function antsAssign() {
  if (!G.ants) return;
  const away = new Set((G.exp && G.exp.cur && G.exp.cur.ants) || []);
  const mp = typeof majorPost === 'function' ? majorPost() : {room: 'gate'};
  for (const a of G.ants) if (away.has(a.id)) a.job = 'exp';
  for (const a of G.ants) if (a.c === 'major' && !away.has(a.id)) a.job = mp.forage ? 'forage' : 'guard';
  const mins = G.ants.filter(a => a.c !== 'major' && !away.has(a.id));
  if (typeof founding === 'function' && founding()) { for (const a of mins) a.job = 'nurse'; return; }
  for (const a of mins) if (a.job === 'exp') a.job = 'idle';
  const jobs = typeof JOBS !== 'undefined' ? JOBS : ['forage', 'nurse', 'build', 'guard'];
  let left = mins.length; const target = {};
  for (const j of jobs) { target[j] = Math.min(left, jobCount(j)); left -= target[j]; }
  for (const j of jobs) {
    const cur = mins.filter(a => a.job === j).sort((x, y) => antScore(y, JOB_DOM[j]) - antScore(x, JOB_DOM[j]));
    cur.slice(target[j]).forEach(a => { a.job = 'idle'; });
  }
  for (const j of jobs) {
    const need = target[j] - mins.filter(a => a.job === j).length; if (need <= 0) continue;
    mins.filter(a => !jobs.includes(a.job)).sort((x, y) => antScore(y, JOB_DOM[j]) - antScore(x, JOB_DOM[j])).slice(0, need).forEach(a => { a.job = j; });
  }
  for (const a of mins) if (!jobs.includes(a.job)) a.job = 'idle';
}

/* ---------- travail de l'heure (appelé par wTick) ---------- */
function antsWork(ts, act) {
  if (!G || !G.ants || !G.ants.length) return;
  const fd = typeof founding === 'function' && founding();
  const help = fd ? 0 : Math.round(helpers()), need = help ? helpNeed() : null;
  const helping = new Set(G.ants.filter(a => a.job === 'idle').sort((x, y) => (y.xp.smart || 0) - (x.xp.smart || 0)).slice(0, help).map(a => a.id));
  const lv = larvae(), build = !!G.build;
  for (const a of G.ants) {
    if (a.job === 'forage') antXp(a, 'forage', 0.01 * act, ts);
    else if (a.job === 'tend') antXp(a, 'forage', 0.01, ts);
    else if (a.job === 'nurse') antXp(a, 'care', lv ? 0.012 : 0.004, ts);
    else if (a.job === 'build') antXp(a, 'dig', build ? 0.015 : 0.004, ts);
    else if (a.job === 'guard') antXp(a, 'fight', 0.004, ts);
    else if (helping.has(a.id)) antXp(a, {nurse: 'care', build: 'dig'}[need] || 'forage', 0.006, ts);
  }
}
/* révisions de Matt : chaque fourmi vivante y gagne en intelligence (wCredit) */
function antsLearn(p, ts) { if (!G || !G.ants) return; for (const a of G.ants) antXp(a, 'smart', p * 0.01, ts); }
/* fin de chantier : les bâtisseuses comptent un ouvrage de plus */
function antsBuilt(ts) { if (!G || !G.ants) return; for (const a of G.ants) if (a.job === 'build') { a.f.build = (a.f.build || 0) + 1; antXp(a, 'dig', 0.5, ts); } }
/* menace repoussée, contenue ou perdue : les gardes survivantes apprennent le combat */
function antsBattle(out, big, ts) {
  if (!G || !G.ants) return;
  const v = ({won: 0.5, held: 0.3, lost: 0.2}[out] || 0) * (big ? 2 : 1); if (!v) return;
  for (const a of G.ants) if (a.job === 'guard') { a.f.fight = (a.f.fight || 0) + 1; antXp(a, 'fight', v, ts); }
}

/* ---------- pertes : on sait qui tombe ---------- */
const CAUSE_DOM = {raid: 'fight', spider: 'fight', boss: 'fight', antlion: 'forage', flood: 'forage', heat: 'forage', thirst: 'forage', exp: 'explore', winter: 'smart', wound: 'fight'};
function antVictims(pool, k, dom, salt) {
  /* les plus aguerries s'en sortent plus souvent : on tombe d'autant plus facilement qu'on a un rang bas, avec une part de hasard */
  return pool.map(a => ({a, key: antRankIdx(a, dom) + 2.5 * h01(salt + a.id) - (a.n ? 0.8 : 0) + (a.q < 0 ? -1.2 : a.q > 0 ? 0.8 : 0)})).sort((x, y) => x.key - y.key).slice(0, k).map(x => x.a);
}
function antsKill(nMin, nMaj, nNano, who, cause, ts) {
  ANTS_LAST = [];
  if (!G || !G.ants) return [];
  const t = ts || gNow(), dom = CAUSE_DOM[cause] || 'fight', salt = String(t) + (cause || '');
  const team = who && typeof who === 'object' && who.team ? new Set(who.team) : null;
  const pref = a => team ? team.has(a.id) : who === 'guards' ? a.job === 'guard' : who === 'foragers' ? a.job === 'forage' : true;
  const out = [];
  const take = (pool, k) => {
    if (k <= 0) return;
    const first = antVictims(pool.filter(pref), k, dom, salt), rest = k - first.length;
    const more = rest > 0 ? antVictims(pool.filter(a => !pref(a)), rest, dom, salt + 'b') : [];
    out.push(...first, ...more);
  };
  take(G.ants.filter(a => a.c === 'major'), nMaj);
  /* les ouvrières du poste exposé d'abord ; parmi elles, les naines (plus frêles) tombent plus souvent */
  take(G.ants.filter(a => a.c === 'minor'), nMin);
  const ids = new Set(out.map(a => a.id));
  for (const a of out) {
    const b = antBest(a);
    G.fallen.unshift({id: a.id, c: a.c, n: a.n, q: a.q || 0, born: a.born, died: t, cause: cause || 'other', r: b.r, d: b.d, f: a.f});
  }
  if (G.fallen.length > 400) G.fallen.length = 400;
  G.ants = G.ants.filter(a => !ids.has(a.id));
  G.pop.nano = G.ants.filter(a => a.c === 'minor' && a.n).length;        // la liste décide qui tombe : le compte des naines la suit
  ANTS_LAST = out.map(a => a.id);
  return ANTS_LAST;
}
/* ---------- blessées (version 2.9) ----------
   Une blessée compte pour moitié pendant deux jours, un seul si une nourrice exceptionnelle la soigne. Sans aucune nourrice,
   la plaie peut la tuer. La décision « couper la patte ou nettoyer la plaie » (game/events.js) règle la blessure plus tôt. */
const HURT_H = 48;
function antHurt(a, ts, h) {
  const nurse = (G.ants || []).some(x => x !== a && x.q > 0 && x.gift === 'care' && x.job === 'nurse' && !isHurt(x));
  a.wd = ts + (h || HURT_H) * (nurse ? 0.5 : 1) * HOUR; a.wl = h01(a.id + '|' + ts) < 0.5 ? 'f' : 't'; delete a.wt;
}
/* mort d'une fourmi précise ; floor : la colonie garde toujours au moins ce nombre d'ouvrières */
function antDie(a, cause, ts, floor) {
  if (!a || !G.ants.includes(a) || workers() - 1 < (floor != null ? floor : floorW(workers()))) return false;
  const b = antBest(a);
  G.pop[a.c === 'major' ? 'major' : 'minor']--; G.stats.lost++;
  G.fallen.unshift({id: a.id, c: a.c, n: a.n, q: a.q || 0, born: a.born, died: ts || gNow(), cause: cause || 'other', r: b.r, d: b.d, f: a.f});
  if (G.fallen.length > 400) G.fallen.length = 400;
  G.ants = G.ants.filter(x => x !== a); G.pop.nano = G.ants.filter(x => x.c === 'minor' && x.n).length;
  return true;
}
/* à chaque heure : les blessées guéries reprennent le travail */
function antsHeal(ts) {
  for (const a of (G.ants || []).filter(x => x.wd && x.wd <= ts)) {
    const nursed = founding() || jobCount('nurse') > 0;
    if (!nursed && !a.wt && h01(a.id + '|w|' + a.wd) < 0.4 && antDie(a, 'wound', ts)) {
      gLog('hurt', `${a.id} died of her wounds: no nurse was there to clean them.`, `${a.id} est morte de ses blessures : aucune nourrice n’était là pour les nettoyer.`, ts); continue;
    }
    delete a.wd; delete a.wl; delete a.wt;
    gLog('hurt', `${a.id} has recovered: she is back at work.`, `${a.id} est remise : elle reprend le travail.`, ts);
  }
}
/* combat de boss (gFight) : les combattantes sont de vraies fourmis, les meilleures en premier */
function antsFighters(maj, mins) {
  antsInit();
  const v = a => antScore(a, 'fight') - (isHurt(a) ? 1000 : 0), by = L => L.slice().sort((x, y) => v(y) - v(x));       // les blessées en dernier
  const M = by(G.ants.filter(a => a.c === 'major')).slice(0, maj);
  const m = by(G.ants.filter(a => a.c === 'minor' && !a.n)).concat(by(G.ants.filter(a => a.c === 'minor' && a.n))).slice(0, mins);
  return M.concat(m);
}
function antsAfterBoss(fighters, deadIds, win, cause, ts) {
  const dead = new Set(deadIds);
  for (const a of fighters) if (!dead.has(a.id)) { a.f.fight = (a.f.fight || 0) + 1; antXp(a, 'fight', win ? 1 : 0.5, ts); }
  ANTS_LAST = [];
  const out = G.ants.filter(a => dead.has(a.id));
  for (const a of out) { const b = antBest(a); G.fallen.unshift({id: a.id, c: a.c, n: a.n, q: a.q || 0, born: a.born, died: ts || gNow(), cause, r: b.r, d: b.d, f: a.f}); }
  if (G.fallen.length > 400) G.fallen.length = 400;
  G.ants = G.ants.filter(a => !dead.has(a.id));
  ANTS_LAST = out.map(a => a.id);
}
/* expédition : les meilleures exploratrices partent (jamais les majors), elles reviennent avec de l'expérience */
function antsTeam(n) {
  antsInit();
  const v = a => antScore(a, 'explore') - (isHurt(a) ? 1000 : 0);
  return G.ants.filter(a => a.c !== 'major' && a.job !== 'exp').sort((x, y) => v(y) - v(x)).slice(0, n).map(a => a.id);
}
function antsBack(ids, first, ts) {
  const S2 = new Set(ids || []);
  for (const a of (G.ants || [])) if (S2.has(a.id)) { a.f.exp = (a.f.exp || 0) + 1; antXp(a, 'explore', 1.5 + (first ? 0.5 : 0), ts); if (a.job === 'exp') a.job = 'idle'; }
}
/* matricule lisible : la lettre (O ou M) se distingue des zéros */
const antLabel = id => `<span class="aidl"><span class="pfx">${id[0]}</span>${id.slice(1)}</span>`;
const namesOf = (ids, n) => !ids || !ids.length ? '' : ids.slice(0, n || 4).join(', ') + (ids.length > (n || 4) ? ' …' : '');

/* ---------- pages ---------- */
const CASTE = a => (a.c === 'major' ? t('caste_major') : a.n ? t('caste_nano') : t('caste_minor')) + (a.q < 0 ? ', ' + t('q_frail') : a.q > 0 ? ', ' + t('q_gifted') : '') + (a.wd && isHurt(a) ? ', ' + t('q_hurt') : '');
const ageDays = a => Math.max(0, Math.floor((gNow() - a.born) / (24 * HOUR)));
const JOB_LABEL = j => j === 'idle' ? t('j_idle') : j === 'exp' ? t('ant_exp') : t('j_' + j);
function antChip(a) {
  const b = antBest(a);
  return `<button class="antchip${G.fav[a.id] ? ' fav' : ''}${a.q > 0 ? ' exc' : a.q < 0 ? ' frail' : ''}" data-act="ant" data-id="${a.id}"><b>${antLabel(a.id)}</b><span class="rl r${b.r}">${b.r}</span><i>${esc(t('dom_' + b.d))}${isHurt(a) ? ' · ' + t('q_hurt') : ''}</i></button>`;
}
/* dans la fiche des postes : les fourmis de chaque poste, les meilleures d'abord */
function antsSheetHtml() {
  antsSync();
  const L = G.ants, fd = typeof founding === 'function' && founding();
  if (!L.length) return '';
  const order = ['forage', 'tend', 'nurse', 'build', 'guard', 'exp', 'idle'];
  const grp = order.map(j => {
    const A = L.filter(a => a.job === j).sort((x, y) => (G.fav[y.id] ? 1 : 0) - (G.fav[x.id] ? 1 : 0) || antScore(y, JOB_DOM[j] || antBest(y).d) - antScore(x, JOB_DOM[j] || antBest(x).d));
    if (!A.length) return '';
    return `<div class="antgrp"><p class="small"><b>${esc(JOB_LABEL(j))}</b> · ${A.length}</p><div class="antchips">${A.slice(0, 6).map(antChip).join('')}${A.length > 6 ? `<button class="antchip more" data-act="ants">+${A.length - 6}</button>` : ''}</div></div>`;
  }).join('');
  return `<h3>${t('ants_t')} (${L.length})</h3>${fd ? `<p class="muted small">${t('ants_found')}</p>` : `<p class="muted small">${t('ants_d')}</p>`}${grp}
    <div class="row2"><button class="btn small" data-act="ants">${t('ants_all', L.length)}</button>${G.fallen.length ? `<button class="btn small" data-act="memorial">${t('memo_t')} (${G.fallen.length})</button>` : ''}</div>`;
}
function pageAnts() {
  antsSync();
  const P = S.over, by = P.sort || 'rank';
  const L = G.ants.slice().sort((x, y) => (G.fav[y.id] ? 1 : 0) - (G.fav[x.id] ? 1 : 0) || (by === 'age' ? x.born - y.born : by === 'num' ? x.id.localeCompare(y.id) : (antBest(y).i - antBest(x).i) || (antScore(y, antBest(y).d) - antScore(x, antBest(x).d))));
  const row = a => `<button class="antrow${G.fav[a.id] ? ' fav' : ''}${a.q > 0 ? ' exc' : a.q < 0 ? ' frail' : ''}" data-act="ant" data-id="${a.id}"><span class="aid"><b>${antLabel(a.id)}</b><i>${esc(CASTE(a))} · ${esc(JOB_LABEL(a.job))} · ${t('ant_age', ageDays(a))}</i></span><span class="aranks">${ANT_DOMS.map(d => `<em class="rl r${antRank(a, d)}" title="${esc(t('dom_' + d))}">${antRank(a, d)}</em>`).join('')}</span></button>`;
  return `<div class="pl">${t('plate', '♛')}</div><h1>${t('ants_t')}</h1><p class="muted">${t('ants_page_d', L.length)}</p>
    <div class="seg">${[['rank', t('ants_by_rank')], ['age', t('ants_by_age')], ['num', t('ants_by_num')]].map(([v, l]) => `<button class="btn small ${by === v ? 'primary' : ''}" data-act="antsort" data-v="${v}">${l}</button>`).join('')}</div>
    <p class="muted small">${t('ants_cols')}</p><div class="antlist">${L.map(row).join('')}</div>
    ${G.fallen.length ? `<button class="btn wide" data-act="memorial">${t('memo_t')} (${G.fallen.length})</button>` : ''}`;
}
function pageAnt() {
  const a = (G.ants || []).find(x => x.id === S.over.id);
  if (!a) { const f = (G.fallen || []).find(x => x.id === S.over.id); return f ? pageMemorial() : `<p>${t('ant_gone')}</p>`; }
  const b = antBest(a), born = new Date(a.born).toLocaleDateString(lang() === 'fr' ? 'fr-FR' : 'en-GB');
  const rk = ANT_DOMS.map(d => { const r = antRank(a, d), p = Math.round(antRankProg(a, d) * 100), exc = a.q > 0 && a.gift === d, gift = exc || (a.apt[d] || 1) >= 1.3;
    return `<div class="rank"><span class="rl r${r}">${r}</span><div><b>${t('dom_' + d)}${gift ? ` <span class="gift">${t(exc ? 'ant_exc' : 'ant_gift')}</span>` : ''}</b><div class="prog thin"><i style="width:${p}%"></i></div></div></div>`; }).join('');
  return `<div class="pl">${t('plate', a.id)}</div><h1 class="antid">${antLabel(a.id)}</h1>
    <p class="lead">${esc(CASTE(a))} · ${esc(JOB_LABEL(a.job))} · ${t('ant_age', ageDays(a))}</p><p class="small">${ageLine(a)}</p>
    <p class="muted small">${t('ant_born', born)} · ${t('ant_best', b.r, esc(t('dom_' + b.d)))}${a.leg ? ' · ' + t('ant_leg') : ''}</p>${isHurt(a) ? `<p class="warnbox small">${t('ant_hurt', dur(a.wd - gNow()))}</p>` : ''}
    <h3>${t('ant_ranks')}</h3><div class="ranks">${rk}</div>
    <h3>${t('ant_feats')}</h3><div class="kpis"><div><span>${t('ant_f_fight')}</span><b>${a.f.fight || 0}</b></div><div><span>${t('ant_f_exp')}</span><b>${a.f.exp || 0}</b></div><div><span>${t('ant_f_build')}</span><b>${a.f.build || 0}</b></div></div>
    <button class="btn wide ${G.fav[a.id] ? '' : 'primary'}" data-act="antfav" data-id="${a.id}">${G.fav[a.id] ? t('ant_unfav') : t('ant_fav')}</button>
    <p class="muted small">${t('ant_d')}</p>
    <button class="btn wide" data-act="ants">${t('ants_all', G.ants.length)}</button>`;
}
/* ---------- fiches courtes, ouvertes en touchant la scène : la caméra suit la fourmi ou la reine au-dessus (version 3.0) ---------- */
function sheetAnt(id) {
  const a = (G.ants || []).find(x => x.id === id); if (!a) return `<h2>${t('ants_t')}</h2><p>${t('ant_gone')}</p>`;
  return `<h2 class="antid">${antLabel(a.id)}</h2><p class="small">${esc(CASTE(a))} · ${esc(JOB_LABEL(a.job))} · ${t('ant_age', ageDays(a))}${a.leg ? ' · ' + t('ant_leg') : ''}<br>${ageLine(a)}</p>${isHurt(a) ? `<p class="warnbox small">${t('ant_hurt', dur(a.wd - gNow()))}</p>` : ''}
    <div class="rk6">${ANT_DOMS.map(d => { const r = antRank(a, d); return `<span><em class="rl r${r}">${r}</em><i>${t('dom_' + d)}</i></span>`; }).join('')}</div>
    <div class="row2"><button class="btn" data-act="antfav" data-id="${a.id}">${G.fav[a.id] ? t('ant_unfav') : t('ant_fav')}</button><button class="btn primary" data-act="ant" data-id="${a.id}">${t('ant_card')}</button></div>`;
}
function sheetQueen() {
  const fd = founding(), d = gDay(gNow()), days = Math.max(0, Math.floor((gNow() - G.created) / (24 * HOUR))), q = fd ? Math.round(G.f.Q) : 0, nec = fd ? 0 : nectarLeft();
  return `<h2>${esc(G.name)}</h2><p class="small">${t('queen_line', days)}<br>${t('ag_queen', y1(queenYears()))}</p>
    ${fd ? `<div class="fq"><span>${t('f_Q')}</span><div class="prog ${G.f.ph !== 'tired' && q < F_LAYQ ? 'low' : ''}"><i style="width:${q}%"></i></div><b>${q}</b></div>` : `<p class="small">${t('k_eggs2', G.laidD && G.laidD.d === d ? G.laidD.n : 0, eggsToday())}${nec ? ' · ' + t('nec_left', nec) : ''}</p>`}
    <div class="kpis"><div><span>${t('queen_eggs')}</span><b>${G.stats.eggs}</b></div><div><span>${t('queen_born')}</span><b>${G.stats.born}</b></div><div><span>${t('queen_brood')}</span><b>${G.brood.length}</b></div></div>${fd ? '' : regHtml()}`;
}
function pageMemorial() {
  const L = G.fallen || [], fmt = ts => new Date(ts).toLocaleDateString(lang() === 'fr' ? 'fr-FR' : 'en-GB');
  const row = f => `<div class="memo"><b>${antLabel(f.id)}</b><span>${esc(CASTE(f))} · ${t('memo_rank', f.r, esc(t('dom_' + f.d)))}</span><i>${esc(t('cause_' + (f.cause || 'other')))} · ${fmt(f.died)} · ${t('ant_age', Math.max(0, Math.floor((f.died - f.born) / (24 * HOUR))))}</i></div>`;
  return `<div class="pl">${t('plate', '†')}</div><h1>${t('memo_t')}</h1><p class="muted">${t('memo_d')}</p>
    ${L.length ? `<div class="memolist">${L.map(row).join('')}</div>` : `<p>${t('memo_none')}</p>`}`;
}
