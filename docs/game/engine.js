'use strict';
/* Under the Stone — moteur : état, temps réel (pas d'une heure), économie, couvain, crédits d'étude, quêtes, combats.
   Tout se calcule à l'ouverture à partir de l'heure : la colonie vit même appli fermée. */
const GK = 'sp1g', HOUR = 36e5, OFFPLAN = 0.8, EN_BONUS = 1.2, FN_PER_DAY = 2, MAJOR_MIN = 30;
let G = null;

const gNow = () => (typeof window !== 'undefined' && window.__gnow ? window.__gnow() : Date.now());
const gDay = ts => ymd(new Date(ts));
const workers = () => G.pop.minor + G.pop.major;
const larvae = () => G.brood.filter(b => b.st === 'larva').length;
const foodCap = () => foodCapB(G.b.store) + Math.round(0.5 * workers());
const jobCount = j => Math.round(workers() * (G.jobs[j] || 0) / 100);   // un poste absent compte zéro (éleveuses, version 2.7)

function newGame(name, site, opt) {
  const now = gNow(), skip = (opt && opt.skip) || (typeof window !== 'undefined' && window.__foundSkip);
  /* version 2.4 (demande de Matt du 20/12) : la partie commence avec la reine seule, épuisée, porte fermée (game/found.js).
     Les tests des autres parties du jeu sautent la fondation : huit naines, porte ouverte. */
  const g = {v: 1, v2: 1, majorFix: 1, fv: 1, created: now, t: now, day: gDay(now), name: name || 'Cruenta', site: SITES[site] ? site : 'stone', siteChosen: true,
    res: {P: 0, N: 0, F: 0, W: 30, A: 0}, pop: {minor: 0, major: 0, nano: 0}, f: fNew(now), xp: {smart: 0, fight: 0, forage: 0, care: 0, dig: 0, explore: 0}, rk: {},
    th: {day: null, ev: [], warn: null, rep: [], unseen: 0, slow: 0, lay: 0, mites: 0, dmg: {}, next: null}, hib: {plan: null, res: 0, done: {}, on: false},
    best: {}, coll: {}, nq: [], exp: {cur: null, log: [], seen: {}, zones: {}}, ms: {cur: [], done: {}, lv: {}, n: 0},
    brood: [],
    jobs: {forage: 50, nurse: 30, build: 10, guard: 10, tend: 0}, diet: 'normal', herds: {}, bpos: 'mid',
    b: {royal: 1, nursery: 0, gate: 0, store: 0, midden: 0, guard: 0, deep: 0},
    build: null, led: {}, eng: {}, lessons: {}, q: {done: {}}, boss: {}, hist: {}, log: [],
    stats: {P: 0, N: 0, eggs: 0, born: 0, lost: 0, starve: 0}, seen: {}, prologue: false};
  if (skip) {
    g.f = {ph: 'open', Q: 60, door: now, skip: 1}; g.pop = {minor: 8, major: 0, nano: 8}; g.res.F = 40; g.res.A = 4;
    g.brood = [{st: 'egg', h: 10}, {st: 'egg', h: 18}, {st: 'larva', h: 20}, {st: 'larva', h: 34}, {st: 'pupa', h: 9, c: 'minor'}];
  }
  return g;
}
function gLoad() { try { const o = JSON.parse(localStorage.getItem(GK) || 'null'); if (o && o.v === 1) { G = o; wMigrate(); if (typeof antsSync === 'function') antsSync(G.t, true); } } catch (e) {} return G; }
function gSave() { try { localStorage.setItem(GK, JSON.stringify(G)); } catch (e) {} }
function gLog(kind, en, fr, ts) { G.log.unshift({ts: ts || gNow(), kind, en, fr}); if (G.log.length > 80) G.log.length = 80; }

/* ---------- saisons et rythme ---------- */
function season(ts) { const m = new Date(ts).getMonth(); return m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn'; }
const SEASON_F = {winter: 0.6, spring: 1.0, summer: 1.2, autumn: 0.9};

/* production et consommation par heure, pour la simulation et le tableau de bord */
function rates(ctx, ts) {
  if (founding()) return {prod: 0, eat: 0, net: 0};          // porte fermée : la colonie vit sur la force de la reine
  const w = workers(), trail = ctx && ctx.trail != null ? ctx.trail : 1;
  /* les majors qu'on envoie chercher à manger rapportent de plus grosses charges (version 2.2.3) */
  const mf = G.majorPost === 'forage' ? G.pop.major * 0.3 : 0;
  const t = ts || gNow(), wx = wxNow(t), hib = hibOn(t);
  const hf = helpers() > 0 && helpNeed() === 'forage' ? helpers() * 0.5 : 0;   // intelligence C et plus : les désœuvrées aident
  const forage = hib ? 0 : ((jobCount('forage') + hf) * 0.4 * nanoF() + mf) * (typeof moving === 'function' && moving(t) ? 0.4 : 1) * (1 + 0.25 * G.b.gate * (G.th.dmg.gate ? 0.5 : 1)) * wx.act * siteOf().forage * rankB('forage') * (typeof antsB === 'function' ? antsB('forage') : 1) * trail * (G.th.mites > t ? 0.9 : 1);
  const eat = (w * 0.02 + 0.05 + larvae() * 0.1 * (G.diet === 'rich' ? 1.8 : 1)) * (hib ? 0.1 : 1);
  const honey = typeof herdYield === 'function' ? herdYield(t, wx) : 0;     // miellat des troupeaux de pucerons (version 2.7)
  return {prod: forage + honey, eat, net: forage + honey - eat, honey};
}

function gTick(ts, ctx) {
  if (!G.ants && typeof antsSync === 'function') antsSync(ts);     // chaque fourmi a son matricule (version 2.6)
  const r = rates(ctx, ts), fd = founding();
  G.res.F = Math.max(0, Math.min(foodCap(), G.res.F + r.net));
  const hungry = !fd && G.res.F <= 0.01 && r.net < 0;
  const nurses = fd ? workers() + 1 : jobCount('nurse'), nl = Math.max(1, larvae()), wx = wxNow(ts);
  if (hibOn(ts)) { G.res.F = Math.max(0, G.res.F); wTick(ts, ctx); if (G.build && ts >= G.build.end) gFinishBuild(ts); const d0 = gDay(ts); if (d0 !== G.day) { gSnap(G.day); G.day = d0; } return; }
  const dev = (fd ? Math.max(0.8, broodT(wx.nest)) : typeof nestDev === 'function' ? nestDev(ts, wx) : broodT(wx.nest)) * (G.res.W <= 0 ? 0.5 : 1);   // 2.7 : la place du couvain compte (game/nest.js)   // la reine garde son premier couvain au plus chaud
  const hn = helpers() > 0 && helpNeed() === 'nurse' ? helpers() * 0.5 : 0;
  const speed = (0.7 + 0.6 * Math.min(1, (nurses + hn) / nl)) * (1 + 0.1 * G.b.nursery) * dev * rankB('care') * (typeof antsB === 'function' ? antsB('nurse') : 1);
  const next = [];
  for (const b of G.brood) {
    if (b.tro) { next.push(b); continue; }                     // œufs alimentaires : ils n'écloront jamais
    if (b.st === 'egg') { if ((b.h -= dev) <= 0) { b.st = 'larva'; b.h = b.f ? 30 : 48; } next.push(b); continue; }
    if (b.st === 'larva') {
      if (hungry) { b.s = (b.s || 0) + 1; b.hs = (b.hs || 0) + 1; if (b.s >= 24 && Math.random() < 0.15) { G.stats.starve++; continue; } next.push(b); continue; }
      b.s = 0;
      if ((b.h -= speed) <= 0) {
        /* la taille dépend de la nourriture de la larve : affamée, ou élevée par une toute jeune colonie, elle donne une naine */
        /* une major ne naît jamais par hasard (demandes de Matt du 20/12) : seule une larve commandée devient major (game/found.js) */
        b.st = 'pupa'; b.c = b.maj ? 'major' : 'minor'; b.h = b.maj ? 60 : b.f ? 30 : 48;
        if (b.c === 'minor' && ((b.hs || 0) >= 6 || workers() < 6)) b.n = 1;
      }
      next.push(b); continue;
    }
    if ((b.h -= dev) <= 0) {
      G.pop[b.c === 'major' ? 'major' : 'minor']++; G.stats.born++; if (b.n) G.pop.nano = (G.pop.nano || 0) + 1;
      if (b.c === 'major') { G.stats.majors = (G.stats.majors || 0) + 1; if (G.stats.majors === 1) { G.firstMajor = ts; G.celebrate = (G.celebrate || []).concat(['major']); } }
      const nb = typeof antBorn === 'function' ? antBorn(b, ts) : null;
      if (nb) gLog('born', `${nb.id} emerged from her cocoon${b.c === 'major' ? ': a major' : b.n ? ' (nanitic)' : ''}.`, `${nb.id} est sortie de son cocon${b.c === 'major' ? ' : une major' : b.n ? ' (naine)' : ''}.`, ts);
      else gLog('born', b.c === 'major' ? 'A major emerged from her cocoon.' : 'A new worker emerged from her cocoon.', b.c === 'major' ? 'Une major est sortie de son cocon.' : 'Une nouvelle ouvrière est sortie de son cocon.', ts);
      continue;
    }
    next.push(b);
  }
  G.brood = next;
  if (fd) fTick(ts);
  wTick(ts, ctx);
  if (G.build && ts >= G.build.end) gFinishBuild(ts);
  if (typeof antsSync === 'function') antsSync(ts);
  const d = gDay(ts);
  if (d !== G.day) { gSnap(G.day); G.day = d; }
}
function gSnap(day) { G.hist[day] = {w: workers(), maj: G.pop.major, br: G.brood.length, F: Math.round(G.res.F), P: Math.round(G.stats.P), N: G.stats.N, W: Math.round(G.res.W || 0), A: Math.round(G.res.A || 0)}; }

/* fait avancer la colonie jusqu'à maintenant (au plus 45 jours d'absence) */
function gSim(ctx) {
  const now = gNow();
  let n = Math.floor((now - G.t) / HOUR);
  if (n > 24 * 45) { G.t = now - 24 * 45 * HOUR; n = 24 * 45; }
  for (let i = 0; i < n; i++) { G.t += HOUR; gTick(G.t, ctx); }
  if (G.build && now >= G.build.end) gFinishBuild(now);
  return n;
}

/* ---------- construction ---------- */
function canBuild(id) {
  if (founding()) return {ok: false, why: 'found'};
  const lv = G.b[id], to = lv + 1, B = BUILDINGS[id];
  if (to > B.max) return {ok: false, why: 'max'};
  if (G.build) return {ok: false, why: 'busy'};
  const c = buildCost(id, to);
  if (G.res.P < c.P) return {ok: false, why: 'P', c};
  if (G.res.F < c.F) return {ok: false, why: 'F', c};
  return {ok: true, c};
}
function buildTime(id) { const to = G.b[id] + 1, hb = helpers() > 0 && helpNeed() === 'build' ? helpers() * 0.5 : 0; return buildHours(id, to) * HOUR / (1 + 0.08 * (jobCount('build') + hb)) / rankB('dig') / (typeof antsB === 'function' ? antsB('build') : 1); }
function gStartBuild(id) {
  const k = canBuild(id); if (!k.ok) return k;
  G.res.P -= k.c.P; G.res.F -= k.c.F;
  const now = gNow();
  G.build = {id, to: G.b[id] + 1, start: now, end: now + buildTime(id)};
  return {ok: true};
}
function gFinishBuild(ts) {
  const {id, to} = G.build; G.b[id] = to; G.build = null;
  gLog('build', `${BUILDINGS[id].name.en} reached level ${to}.`, `${BUILDINGS[id].name.fr} : niveau ${to} atteint.`, ts);
  G.seen['b_' + id + to] = 0;
  if (typeof antsBuilt === 'function') antsBuilt(ts);
}

/* ---------- reine et anglais ---------- */
function engStreak(today) {
  let n = 0, d = today;
  if (!G.eng[d]) d = addDays(d, -1);
  for (let i = 0; i < 400; i++) {
    if (G.eng[d]) n++;
    else if (parseD(d).getDay() !== 0) break;
    d = addDays(d, -1);
  }
  return n;
}
function eggsToday() { return Math.round(layRate() * 12); }   // ponte possible en une journée de nectar (version 2.4)
function gEnglish(kind, id, extra) {
  const d = gDay(gNow()), e = G.eng[d] || (G.eng[d] = {fn: [], go: false, laid: 0});
  let nec = 0;
  if (kind === 'fn') { if (e.fn.includes(id)) return null; e.fn.push(id); nec = (extra && extra.review ? 1 : 2) + (extra && extra.noFr ? 1 : 0); }
  else if (kind === 'ms') { nec = extra && extra.nec || 3; (e.ms = e.ms || []).push(id); }
  else { if (e.go) return null; e.go = true; nec = 2; }
  G.stats.N += nec; e.nec = (e.nec || 0) + nec;
  if (founding()) { const q = fStrength(nec * F_NEC); return {nec, laid: 0, q}; }   // porte fermée : l'anglais rend des forces à la reine
  nectarIn(nec);
  return {nec, laid: 0};
}
/* la reine pond une fois par jour d'anglais ; si la pouponnière est pleine, elle pondra dès qu'il y aura de la place */
function gTryLay(first) { return 0; }   // version 2.4 : la reine pond en continu (layTick, game/world.js)
function gTryLayOld(first) {
  const d = gDay(gNow()), e = G.eng[d];
  if (!e || e.laid) return 0;
  const free = broodCap(G.b.nursery) - G.brood.length, laid = Math.max(0, Math.min(free, eggsToday()));
  if (!laid) { if (first && !e.full) { e.full = true; gLog('full', 'No room in the nursery: the queen will lay as soon as there is space.', 'Plus de place dans la pouponnière : la reine pondra dès qu’il y aura de la place.'); } return 0; }
  for (let i = 0; i < laid; i++) G.brood.push({st: 'egg', h: 24 + i * 2});
  e.laid = laid; e.full = false; G.stats.eggs += laid;
  gLog('lay', `${G.name} laid ${laid} eggs.`, `${G.name} a pondu ${laid} œufs.`);
  return laid;
}

/* ---------- révisions → phéromones ---------- */
function comboMult(streak) { return 1 + 0.05 * Math.min(10, streak || 0); }
function gCredit(events, streak) {
  const out = [];
  for (const e of events) {
    if (G.led[e.id]) continue;
    const p = Math.max(1, Math.round(e.base * (e.planned ? 1 : OFFPLAN) * comboMult(streak) * (e.en ? EN_BONUS : 1)));
    G.led[e.id] = {p, d: e.d};
    G.res.P += p; G.stats.P += p; wCredit(p);
    out.push({...e, p});
  }
  return out;
}

/* ---------- quêtes ---------- */
function unlocked(id) {
  const q = G.q.done;
  return id === 'royal' || id === 'nursery' || (id === 'gate' && q.q1) || (id === 'midden' && q.q4) || (id === 'store' && q.q5) || (id === 'guard' && q.q6) || (id === 'deep' && q.q6);
}
function curQuest() { return QUESTS.find(q => !G.q.done[q.id]) || null; }
function gQuests(ctx) {
  const done = [], today = gDay(gNow());
  if (founding()) return done;
  for (let i = 0; i < 12; i++) {
    const q = curQuest(); if (!q) break;
    if (q.from && today < q.from) break;
    if (!q.check(G, ctx)) break;
    const r = q.reward, m = ctx.lang === 'en' ? EN_BONUS : 1;
    G.q.done[q.id] = gNow();
    if (r.P) { const p = Math.round(r.P * m); G.res.P += p; G.stats.P += p; }
    if (r.F) G.res.F = Math.min(foodCap() + r.F, G.res.F + Math.round(r.F * m));
    if (r.N) { G.res.N += r.N; G.stats.N += r.N; }
    gLog('quest', `Plate ${q.plate} completed: ${q.title.en}.`, `Planche ${q.plate} terminée : ${q.title.fr}.`);
    done.push(q);
  }
  return done;
}

/* ---------- combats ---------- */
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 10000) / 10000; }; }
function bossReady(id) {
  const B = BOSSES[id], st = G.boss[id] || {};
  if (st.won) return {ok: false, why: 'won'};
  if (gDay(gNow()) < B.from) return {ok: false, why: 'date'};
  if (id === 'zodarion' && G.b.guard < 1) return {ok: false, why: 'guard'};
  if (st.last && gNow() - st.last < 6 * HOUR) return {ok: false, why: 'rest', at: st.last + 6 * HOUR};
  return {ok: true};
}
/* simule le combat d'avance ; la scène ne fait que le raconter */
function gFight(id, tactic, n, opts) {
  const B = BOSSES[id], T = TACTICS[tactic], R = rng(gNow());
  const maj = Math.min(G.pop.major, n), mins = Math.min(G.pop.minor, n - maj);
  const ants = [];
  /* version 2.6 : les combattantes sont de vraies fourmis, les plus aguerries devant ; leur rang de combat compte */
  const named = typeof antsFighters === 'function' ? antsFighters(maj, mins) : null;
  if (named && named.length === maj + mins) named.forEach((a, i) => {
    const k = antRankIdx(a, 'fight'), base = a.c === 'major' ? {hp: 5, atk: 3} : a.n ? {hp: 1.5, atk: 0.7} : {hp: 2, atk: 1};
    ants.push({id: i, c: a.c === 'major' ? 'major' : 'minor', hp: base.hp * (1 + 0.05 * k), atk: base.atk * (1 + 0.08 * k), n: a.n ? 1 : 0, aid: a.id});
  });
  else {
    for (let i = 0; i < maj; i++) ants.push({id: i, c: 'major', hp: 5, atk: 3});
    const nn = Math.min(G.pop.nano || 0, mins);
    for (let i = 0; i < mins; i++) ants.push(i >= mins - nn ? {id: maj + i, c: 'minor', hp: 1.5, atk: 0.7, n: 1} : {id: maj + i, c: 'minor', hp: 2, atk: 1});
  }
  const mult = (1 + 0.2 * G.b.guard) * (opts.trail || 1) * (opts.scout ? 1.1 : 1) * (opts.en ? 1.1 : 1) * T.dmg * rankB('fight');
  const width = tactic === 'swarm' ? 10 : 6;
  let hp = B.hp, away = false;
  const ev = [], foodCost = 0, acidCost = T.acid || 0;
  if (acidCost) G.res.A = Math.max(0, G.res.A - acidCost);
  for (let r = 1; r <= 12 && hp > 0; r++) {
    const alive = ants.filter(a => a.hp > 0);
    if (!alive.length) break;
    const front = alive.slice(0, width);
    let reach = away ? (tactic === 'hold' ? 0.6 : 0) : 1;
    if (reach > 0) {
      let dmg = front.reduce((s, a) => s + a.atk, 0) * mult * reach * (0.85 + 0.3 * R());
      if (r === 1 && T.opener) { dmg *= T.opener; ev.push({r, k: 'acid'}); }
      dmg = Math.round(dmg * 10) / 10;
      hp = Math.max(0, Math.round((hp - dmg) * 10) / 10);
      ev.push({r, k: 'hit', dmg, hp, n: front.length, big: dmg >= B.hp * 0.3});
      if (hp <= 0) break;
    } else ev.push({r, k: 'miss'});
    if (!away || !B.retreat) {
      const tgt = front[Math.floor(R() * front.length)];
      const bite = B.atk * 3 * T.loss * (0.8 + 0.4 * R());
      tgt.hp -= bite;
      ev.push({r, k: 'bite', t: tgt.id, dead: tgt.hp <= 0, c: tgt.c, nm: tgt.aid || ''});
      if (B.retreat) { away = true; ev.push({r, k: 'retreat'}); }
    } else { away = false; ev.push({r, k: 'return'}); }
  }
  const win = hp <= 0, lost = ants.filter(a => a.hp <= 0);
  const lmin = lost.filter(a => a.c === 'minor').length, lmaj = lost.length - lmin;
  const lnano = lost.filter(a => a.n).length;
  G.pop.minor -= lmin; G.pop.major -= lmaj; G.pop.nano = Math.max(0, (G.pop.nano || 0) - lnano); G.stats.lost += lost.length;
  G.xp.fight += 3 + (win ? 4 : 1); bestSeen(id);
  if (named && named.length === maj + mins) antsAfterBoss(named, lost.map(a => a.aid).filter(Boolean), win, 'boss', gNow());
  const st = G.boss[id] || (G.boss[id] = {tries: 0});
  st.tries++; st.last = gNow();
  let rew = null;
  if (win) {
    st.won = gNow();
    const m = opts.en ? EN_BONUS : 1;
    rew = {P: Math.round(B.reward.P * m), F: Math.round(B.reward.F * m)};
    G.res.P += rew.P; G.stats.P += rew.P; G.res.F = Math.min(foodCap() + rew.F, G.res.F + rew.F);
    gLog('win', `${B.name.en} defeated.`, `${B.name.fr} vaincue.`);
  } else gLog('lose', `${B.name.en} escaped. ${lost.length} workers lost.`, `${B.name.fr} s’est enfuie. ${lost.length} ouvrières perdues.`);
  return {win, ev, ants, hp0: B.hp, lost: {minor: lmin, major: lmaj}, rew, foodCost, acidCost};
}
