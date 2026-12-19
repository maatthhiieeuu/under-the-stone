'use strict';
/* Under the Stone — moteur : état, temps réel (pas d'une heure), économie, couvain, crédits d'étude, quêtes, combats.
   Tout se calcule à l'ouverture à partir de l'heure : la colonie vit même appli fermée. */
const GK = 'sp1g', HOUR = 36e5, OFFPLAN = 0.8, EN_BONUS = 1.2, FN_PER_DAY = 2;
let G = null;

const gNow = () => (typeof window !== 'undefined' && window.__gnow ? window.__gnow() : Date.now());
const gDay = ts => ymd(new Date(ts));
const workers = () => G.pop.minor + G.pop.major;
const larvae = () => G.brood.filter(b => b.st === 'larva').length;
const foodCap = () => foodCapB(G.b.store) + Math.round(0.5 * workers());
const jobCount = j => Math.round(workers() * G.jobs[j] / 100);

function newGame(name) {
  const now = gNow();
  return {v: 1, created: now, t: now, day: gDay(now), name: name || 'Cruenta',
    res: {P: 0, N: 0, F: 40}, pop: {minor: 8, major: 0},
    brood: [{st: 'egg', h: 10}, {st: 'egg', h: 18}, {st: 'larva', h: 20}, {st: 'larva', h: 34}, {st: 'pupa', h: 9, c: 'minor'}],
    jobs: {forage: 50, nurse: 30, build: 10, guard: 10}, diet: 'normal',
    b: {royal: 1, nursery: 0, gate: 0, store: 0, midden: 0, guard: 0},
    build: null, led: {}, eng: {}, lessons: {}, q: {done: {}}, boss: {}, hist: {}, log: [],
    stats: {P: 0, N: 0, eggs: 0, born: 0, lost: 0, starve: 0}, seen: {}, prologue: false};
}
function gLoad() { try { const o = JSON.parse(localStorage.getItem(GK) || 'null'); if (o && o.v === 1) G = o; } catch (e) {} return G; }
function gSave() { try { localStorage.setItem(GK, JSON.stringify(G)); } catch (e) {} }
function gLog(kind, en, fr, ts) { G.log.unshift({ts: ts || gNow(), kind, en, fr}); if (G.log.length > 80) G.log.length = 80; }

/* ---------- saisons et rythme ---------- */
function season(ts) { const m = new Date(ts).getMonth(); return m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn'; }
const SEASON_F = {winter: 0.6, spring: 1.0, summer: 1.2, autumn: 0.9};

/* production et consommation par heure, pour la simulation et le tableau de bord */
function rates(ctx, ts) {
  const w = workers(), trail = ctx && ctx.trail != null ? ctx.trail : 1;
  /* les majors qu'on envoie chercher à manger rapportent de plus grosses charges (version 2.2.3) */
  const mf = G.majorPost === 'forage' ? G.pop.major * 0.3 : 0;
  const forage = (jobCount('forage') * 0.4 + mf) * (1 + 0.25 * G.b.gate) * SEASON_F[season(ts || gNow())] * trail;
  const eat = w * 0.02 + 0.05 + larvae() * 0.1 * (G.diet === 'rich' ? 1.8 : 1);
  return {prod: forage, eat, net: forage - eat};
}

function gTick(ts, ctx) {
  const r = rates(ctx, ts);
  G.res.F = Math.max(0, Math.min(foodCap(), G.res.F + r.net));
  const hungry = G.res.F <= 0.01 && r.net < 0;
  const nurses = jobCount('nurse'), nl = Math.max(1, larvae());
  const speed = (0.7 + 0.6 * Math.min(1, nurses / nl)) * (1 + 0.1 * G.b.nursery);
  const next = [];
  for (const b of G.brood) {
    if (b.st === 'egg') { if ((b.h -= 1) <= 0) { b.st = 'larva'; b.h = 48; } next.push(b); continue; }
    if (b.st === 'larva') {
      if (hungry) { b.s = (b.s || 0) + 1; if (b.s >= 24 && Math.random() < 0.15) { G.stats.starve++; continue; } next.push(b); continue; }
      b.s = 0;
      if ((b.h -= speed) <= 0) { const pm = 0.08 + 0.02 * G.b.guard + (G.diet === 'rich' ? 0.22 : 0); b.st = 'pupa'; b.h = 48; b.c = Math.random() < pm ? 'major' : 'minor'; }
      next.push(b); continue;
    }
    if ((b.h -= 1) <= 0) {
      G.pop[b.c === 'major' ? 'major' : 'minor']++; G.stats.born++;
      gLog('born', b.c === 'major' ? 'A major emerged from her cocoon.' : 'A new worker emerged from her cocoon.', b.c === 'major' ? 'Une major est sortie de son cocon.' : 'Une nouvelle ouvrière est sortie de son cocon.', ts);
      continue;
    }
    next.push(b);
  }
  G.brood = next;
  if (G.build && ts >= G.build.end) gFinishBuild(ts);
  const d = gDay(ts);
  if (d !== G.day) { gSnap(G.day); G.day = d; }
}
function gSnap(day) { G.hist[day] = {w: workers(), maj: G.pop.major, br: G.brood.length, F: Math.round(G.res.F), P: Math.round(G.stats.P), N: G.stats.N}; }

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
  const lv = G.b[id], to = lv + 1, B = BUILDINGS[id];
  if (to > B.max) return {ok: false, why: 'max'};
  if (G.build) return {ok: false, why: 'busy'};
  const c = buildCost(id, to);
  if (G.res.P < c.P) return {ok: false, why: 'P', c};
  if (G.res.F < c.F) return {ok: false, why: 'F', c};
  return {ok: true, c};
}
function buildTime(id) { const to = G.b[id] + 1; return buildHours(id, to) * HOUR / (1 + 0.08 * jobCount('build')); }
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
function eggsToday() { const s = engStreak(gDay(gNow())); return 2 + G.b.royal + (s >= 14 ? 3 : s >= 7 ? 2 : s >= 3 ? 1 : 0); }
function gEnglish(kind, id, extra) {
  const d = gDay(gNow()), e = G.eng[d] || (G.eng[d] = {fn: [], go: false, laid: 0});
  let nec = 0;
  if (kind === 'fn') { if (e.fn.includes(id)) return null; e.fn.push(id); nec = 2 + (extra && extra.noFr ? 1 : 0); }
  else { if (e.go) return null; e.go = true; nec = 2; }
  G.res.N += nec; G.stats.N += nec;
  const laid = gTryLay(true);
  return {nec, laid};
}
/* la reine pond une fois par jour d'anglais ; si la pouponnière est pleine, elle pondra dès qu'il y aura de la place */
function gTryLay(first) {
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
    G.res.P += p; G.stats.P += p;
    out.push({...e, p});
  }
  return out;
}

/* ---------- quêtes ---------- */
function unlocked(id) {
  const q = G.q.done;
  return id === 'royal' || id === 'nursery' || (id === 'gate' && q.q1) || (id === 'midden' && q.q4) || (id === 'store' && q.q5) || (id === 'guard' && q.q6);
}
function curQuest() { return QUESTS.find(q => !G.q.done[q.id]) || null; }
function gQuests(ctx) {
  const done = [], today = gDay(gNow());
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
  for (let i = 0; i < maj; i++) ants.push({id: i, c: 'major', hp: 5, atk: 3});
  for (let i = 0; i < mins; i++) ants.push({id: maj + i, c: 'minor', hp: 2, atk: 1});
  const mult = (1 + 0.2 * G.b.guard) * (opts.trail || 1) * (opts.scout ? 1.1 : 1) * (opts.en ? 1.1 : 1) * T.dmg;
  const width = tactic === 'swarm' ? 10 : 6;
  let hp = B.hp, away = false;
  const ev = [], foodCost = T.food || 0;
  if (foodCost) G.res.F = Math.max(0, G.res.F - foodCost);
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
      ev.push({r, k: 'bite', t: tgt.id, dead: tgt.hp <= 0, c: tgt.c});
      if (B.retreat) { away = true; ev.push({r, k: 'retreat'}); }
    } else { away = false; ev.push({r, k: 'return'}); }
  }
  const win = hp <= 0, lost = ants.filter(a => a.hp <= 0);
  const lmin = lost.filter(a => a.c === 'minor').length, lmaj = lost.length - lmin;
  G.pop.minor -= lmin; G.pop.major -= lmaj; G.stats.lost += lost.length;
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
  return {win, ev, ants, hp0: B.hp, lost: {minor: lmin, major: lmaj}, rew, foodCost};
}
