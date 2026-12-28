'use strict';
/* Under the Stone — mener la défense (version 2.9, piste 4 validée par Matt, cahier des charges, section « Pistes du
   21/12/2026 »).
   Quand une attaque arrive, cinq questions tirées des cours à revoir ce jour-là. Chaque bonne réponse donne un coup à la
   meilleure combattante ; chaque erreur blesse ou tue une fourmi nommée. Sans le joueur, les gardes se battent seules, comme
   avant. Une colonne de fourmis ou une araignée se règle deux heures après son arrivée, pour laisser le temps de venir. */

const DEF = {n: 5, hit: 0.15, min: 0.1, wait: 2, heal: 48, lv: [1, 1, 2, 2, 3], lvBig: [1, 2, 2, 3, 3], spider: 3};
const DEF_K = ['raid', 'spider'];
const defLed = e => DEF_K.includes(e.k);                       // attaque dont on peut prendre la tête
const defHour = e => e.h + (defLed(e) ? DEF.wait : 0);         // heure où elle se règle toute seule (wTick)
const defTime = h => Date.parse(gDay(gNow()) + 'T00:00:00') + h * HOUR;

/* l'attaque du jour qui attend encore, s'il y en a une */
function defEvent() {
  if (!G || founding() || hibOn() || G.th.day !== gDay(gNow())) return null;
  return (G.th.ev || []).find(e => !e.done && defLed(e)) || null;
}
const defWaiting = () => !!defEvent();

/* ---------- forces en présence ---------- */
/* comme dans le combat automatique (raidForces, game/world.js), moins les coups déjà portés */
function defForces(e, T) {
  if (e.k === 'spider') { const n = spiderToll(e.sz), ok = T ? T.ok : 0; return {ok, need: DEF.spider, n, ratio: ok / DEF.spider, out: ok >= DEF.spider || n <= 0 ? 'won' : 'hit'}; }
  const F = raidForces(e, gNow(), false), E = F.E * Math.max(DEF.min, 1 - (T ? T.hit : 0)), ratio = F.D / Math.max(0.1, E);
  return {...F, E, ratio, out: raidOut(ratio)};
}
const defHome = () => (G.ants || []).filter(a => a.job !== 'exp');
/* la meilleure combattante au nid : rang de combat, don, taille ; jamais une blessée si une autre peut se battre */
function defBest() {
  const v = a => antScore(a, 'fight') + (a.q > 0 && a.gift === 'fight' ? 150 : a.q < 0 ? -60 : 0) + (a.c === 'major' ? 60 : 0) - (a.n ? 5 : 0) - (isHurt(a) ? 1000 : 0);
  return defHome().sort((x, y) => v(y) - v(x))[0] || null;
}
/* qui prend le coup : une garde valide, à défaut une autre fourmi du nid, à défaut une blessée */
function defVictim(salt) {
  const L = defHome(), ok = L.filter(a => !isHurt(a)), best = defBest(), g = ok.filter(a => a.job === 'guard');
  const others = p => { const o = p.filter(a => a !== best); return o.length ? o : p; };
  const pool = g.length > 1 ? others(g) : ok.length ? others(ok) : L;
  return antVictims(pool, 1, 'fight', salt)[0] || null;
}

/* ---------- questions : les cours à revoir aujourd'hui, puis les prochains à revoir ---------- */
function defKeys() {
  const st = S.ctx ? S.ctx.st : effective(), d = today(), ok = k => { const c = byKey(k); return !!(c && c.nq && st.read[k]); };
  const due = [...new Set(mission().items.filter(it => it.type === 'rev').map(it => it.key))].filter(ok);
  if (due.length) return {due: true, keys: due.slice(0, 5)};
  const next = c => { for (let i = 0; i < 60; i++) { const D = addDays(d, i); if (st.read[c.key] < D && nextRev(st.read[c.key], st.rem[c.key] || {}, D, c.i || 0)) return i; } return 99; };
  return {due: false, keys: S.idx.courses.filter(c => ok(c.key)).map(c => ({k: c.key, n: next(c)})).sort((a, b) => a.n - b.n).slice(0, 3).map(x => x.k)};
}
async function defPool(keys) {
  const pool = [];
  for (const k of keys) {
    const c = byKey(k); if (!c) continue;
    let body; try { body = await text(c); } catch (err) { continue; }
    (body.quiz || []).forEach((q, i) => pool.push({id: k + '|' + i, key: k, q: q.q, lv: q.lv, ex: q.ex, a: q.a}));
  }
  /* aucun cours lu : les questions des Field Notes */
  if (!pool.length) for (const l of LESSONS) l.q.forEach((q, i) => pool.push({id: 'fn|' + l.id + '|' + i, key: '', q: q.q, lv: 1 + i % 3, ex: '', a: [q.a[q.c]].concat(q.a.filter((_, j) => j !== q.c))}));
  return pool;
}
/* une question par niveau demandé : les cours se relaient, les questions déjà ratées reviennent d'abord, puis les moins vues */
function defPick(pool, e, seed) {
  const seen = S.st.fqs || {}, miss = S.st.miss || {}, out = [], per = {};
  (e.big ? DEF.lvBig : DEF.lv).forEach((lv, i) => {
    const c = shuffled(pool.filter(q => !out.includes(q)), seed + i).map(o => o.a);
    c.sort((x, y) => Math.abs(x.lv - lv) - Math.abs(y.lv - lv) || (per[x.key] || 0) - (per[y.key] || 0) || (miss[y.id] ? 1 : 0) - (miss[x.id] ? 1 : 0) || (seen[x.id] || '').localeCompare(seen[y.id] || ''));
    if (c[0]) { out.push(c[0]); per[c[0].key] = (per[c[0].key] || 0) + 1; }
  });
  return out;
}
const defAsk = (q, seed) => { const o = shuffled(q.a.map((x, j) => ({x, ok: j === 0})), seed + q.id); return {id: q.id, key: q.key, q: q.q, lv: q.lv, ex: q.ex, opts: o.map(y => y.a.x), good: o.findIndex(y => y.a.ok)}; };

/* ---------- déroulement ---------- */
async function openDefend() {
  const e = defEvent(); if (!e) { refreshColony(); return; }
  const T = G.th.def && G.th.def.d === G.th.day && G.th.def.k === e.k ? G.th.def : null;
  openOver('defend', {e, T, phase: 'intro', busy: true});
  const P = S.over, seed = G.created + '|' + G.th.day + '|' + e.k, K = defKeys();
  let qs = [];
  if (T) {                                                     // défense interrompue : les mêmes questions, dans le même ordre
    const pool = await defPool([...new Set(T.ids.filter(x => !x.startsWith('fn|')).map(x => x.split('|')[0]))]);
    qs = T.ids.map(id => pool.find(q => q.id === id)).filter(Boolean);
  }
  if (!T || qs.length !== T.ids.length) { qs = defPick(await defPool(K.keys), e, seed); if (T) T.ids = qs.map(q => q.id); }
  if (S.over !== P) return;
  P.qs = qs.map(q => defAsk(q, seed)); P.due = K.due; P.keys = [...new Set(qs.map(q => q.key).filter(Boolean))]; P.busy = false;
  if (T && T.i > 0) P.phase = 'q';
  DScene.reset(e, T); renderOver();
}
function defGo() {
  const P = S.over; if (!P || P.kind !== 'defend' || P.busy || !P.qs.length || P.e.done) return;
  if (!G.th.def) G.th.def = {d: G.th.day, k: P.e.k, big: !!P.e.big, ids: P.qs.map(q => q.id), i: 0, ok: 0, hit: 0, P: 0, w0: workers(), log: []};
  P.T = G.th.def; P.phase = 'q'; gSave(); renderOver(); overTop();
}
function defAnswer(j) {
  const P = S.over, T = P && P.T; if (!P || P.kind !== 'defend' || P.phase !== 'q' || !T) return;
  if (!G.th.def || P.e.done) return defClose();                 // l'heure est passée : les gardes ont fini sans toi
  const q = P.qs[T.i], now = gNow(); P.ans = j; P.ok = j === q.good; P.n = T.i;
  (S.st.fqs = S.st.fqs || {})[q.id] = today(); S.st.miss = S.st.miss || {};
  if (!q.id.startsWith('fn|')) qNote(q.id, q.key, q.lv, P.ok); else if (P.ok) delete S.st.miss[q.id]; else S.st.miss[q.id] = today();
  if (P.ok) defStrike(P.e, T, q, now); else defHit(P.e, T, now);
  T.i++; P.phase = 'fb'; save(); gSave();
  renderOver(); DScene.play(T.log[T.log.length - 1], P.e, T);
}
/* bonne réponse : la meilleure combattante frappe et apprend ; la question compte comme une révision */
function defStrike(e, T, q, ts) {
  const a = defBest(), p = Math.min(0.3, DEF.hit * (a ? antWf(a) * (1 + 0.08 * antRankIdx(a, 'fight')) : 1));
  T.ok++; T.hit = Math.min(1 - DEF.min, T.hit + p); T.P += q.lv;
  G.res.P += q.lv; G.stats.P += q.lv; careCharge(q.lv);
  if (a) antXp(a, 'fight', 0.4 * q.lv, ts);
  T.log.push({ok: 1, id: a ? a.id : '', p: Math.round(p * 100)});
}
/* erreur : une fourmi est blessée ; elle tombe si l'ennemi est bien plus fort, ou si elle était déjà blessée */
function defHit(e, T, ts) {
  const salt = `${G.created}|${T.d}|${T.k}|${T.i}`, v = defVictim(salt), F = defForces(e, T);
  if (!v) { T.log.push({ok: 0, id: ''}); return; }
  const risk = Math.max(0.15, Math.min(0.7, 0.15 + 0.5 * (1 - Math.min(1, F.ratio)) + (e.big ? 0.1 : 0)));
  const dead = (isHurt(v) || h01(salt + '|x') < risk) && antDie(v, e.k, ts, floorW(T.w0));
  if (!dead) antHurt(v, ts);
  T.log.push({ok: 0, id: v.id, dead: dead ? 1 : 0});
}
function defNext() {
  const P = S.over; if (!P || P.kind !== 'defend' || P.phase !== 'fb') return;
  if (P.T.i < P.qs.length && G.th.def && !P.e.done) { P.phase = 'q'; P.ans = null; renderOver(); overTop(); return; }
  defClose();
}
/* fin : le combat se règle avec les coups portés et reçus */
function defClose() {
  const P = S.over, T = P.T, now = gNow();
  if (!P.e.done) { P.e.done = true; resolveThreat(P.e, now, T); G.th.def = null; }
  P.rep = (G.th.rep || []).find(r => r.k === P.e.k) || null; P.phase = 'end';
  if (P.rep) P.rep.seen = 1;                                     // déjà lu ici : la carte des menaces ne le répète pas
  gSave(); gameUpdate(); renderOver(); overTop(); DScene.end(P.rep ? P.rep.out : 'held', P.e, T);
}

/* ---------- vues ---------- */
const defFoe = e => esc(L(BEST[e.sp || (e.k === 'spider' ? 'zodarion' : 'pheidole')].name).split(',')[0]);
/* la balance du combat : perdue, contenue, repoussée ; seuils du moteur (0,8 et 1,2) */
function defBar(e, F) {
  if (e.k === 'spider') return `<div class="dfhits">${Array.from({length: F.need}, (_, i) => `<i class="${i < F.ok ? 'on' : ''}"></i>`).join('')}<span>${t('df_hits', Math.min(F.ok, F.need), F.need)}</span></div>`;
  const pos = Math.round(100 * Math.max(0.04, Math.min(0.96, F.D / (F.D + F.E))));
  return `<div class="cbal df"><span class="bar"><i style="left:${pos}%"></i></span><span class="lab"><em>${t('df_z_lost')}</em><em>${t('df_z_held')}</em><em>${t('df_z_won')}</em></span></div><p class="small">${t('df_vs', fmt1(F.D), fmt1(F.E))}</p>`;
}
/* carte de la colonie : l'attaque arrive */
function attackCard() {
  const e = defEvent(); if (!e) return '';
  const T = G.th.def && G.th.def.k === e.k ? G.th.def : null, F = defForces(e, T), here = gNow() >= defTime(e.h);
  const prep = e.big && G.th.warn ? Math.min(50, Math.round(Math.max(0, G.stats.P - G.th.warn.p0))) : 0;
  return `<section class="card attack"><div class="pl">${here ? t('df_now') : t('df_at', clockAt(defTime(e.h)))}</div>
    <h3>${THREATS[e.k].icon} ${e.k === 'raid' ? t(e.big ? 'df_big' : 'df_raid', defFoe(e), e.sz) : t('df_spider', defFoe(e))}</h3>${defBar(e, F)}
    <p class="small">${t('df_out_' + (e.k === 'spider' ? 's_' : '') + F.out)}${prep ? ' ' + t('df_prep', prep) : ''}</p>
    <button class="btn primary wide" data-act="defend">${T ? t('df_resume', DEF.n - T.i) : t('df_go', DEF.n)}</button>
    <p class="muted small">${t('df_d', clockAt(defTime(defHour(e))))}</p></section>`;
}
/* rappel dans « Aujourd'hui » : les questions portent sur les cours du jour */
function attackLine() {
  const e = defEvent(); if (!e) return '';
  return `<section class="card attack"><h2>${THREATS[e.k].icon} ${t('df_home')}</h2><p class="small">${t('df_home_d', clockAt(defTime(defHour(e))))}</p>
    <button class="btn primary wide" data-act="defend">${G.th.def ? t('df_resume', DEF.n - G.th.def.i) : t('df_go', DEF.n)}</button></section>`;
}
const antBtn = id => `<button class="antn" data-act="ant" data-id="${id}">${antLabel(id)}</button>`;
const antBtns = ids => ids.map(antBtn).join(', ');
function pageDefend() {
  const P = S.over, e = P.e, T = P.T, foe = defFoe(e), head = `<div class="pl">${t('df_t')} · ${foe}</div>`;
  if (P.busy) return head + `<p class="muted">${t('opening')}</p>`;
  const scene = `<div class="dfsc"><canvas id="dcv"></canvas></div>`;
  if (P.phase === 'intro') {
    const F = defForces(e, T), b = defBest(), g = defHome().filter(a => a.job === 'guard').length;
    return head + `<h1>${t('df_h')}</h1>${scene}<p class="lesson">${t(P.due ? 'df_rules' : P.keys.length ? 'df_rules_next' : 'df_rules_fn')}</p>${defBar(e, F)}
      <ul class="cdata">${b ? `<li><span>${t('df_best')}</span><b>${antBtn(b.id)} · ${antRank(b, 'fight')}</b></li>` : ''}<li><span>${t('df_guards')}</span><b>${g}</b></li>${e.k === 'raid' ? `<li><span>${t('A2')}</span><b>${Math.floor(G.res.A)}</b></li>` : ''}${P.keys.length ? `<li><span>${t('df_from')}</span><b>${P.keys.map(esc).join(', ')}</b></li>` : ''}</ul>
      <button class="btn primary wide" data-act="dfgo">${t(e.k === 'spider' ? 'df_start_s' : 'df_start')}</button>`;
  }
  if (P.phase === 'end') {
    const r = P.rep || {out: 'held', loss: {}, gain: {}}, hurt = T.log.filter(x => !x.ok && x.id && !x.dead).map(x => x.id), miss = P.qs.filter((q, i) => T.log[i] && !T.log[i].ok);
    const dead = r.fallen || T.log.filter(x => x.dead).map(x => x.id), cid = k => (byKey(k) || {}).id;
    const hurt2 = [...new Set(hurt)].filter(id => !dead.includes(id));
    return head + `<h1>${t('df_end_' + (e.k === 'spider' ? 's_' : '') + r.out)}</h1>${scene}
      <p class="result ${r.out === 'won' ? 'ok' : r.out === 'held' ? '' : 'ko'}"><b>${t('df_score', T.ok, P.qs.length)}</b>${T.P ? ` · ${t('df_P', T.P)}` : ''}${r.gain && r.gain.F ? ` · ${t('df_F', r.gain.F)}` : ''}</p>
      ${dead.length ? `<p>${t('df_fallen')} ${antBtns(dead)}</p>` : ''}${hurt2.length ? `<p>${t('df_hurtl')} ${antBtns(hurt2)}</p>` : ''}${!dead.length && !hurt2.length ? `<p>${t('df_noloss')}</p>` : ''}
      ${r.loss && (r.loss.br || r.loss.F) ? `<p class="small">${[r.loss.br ? t('df_l_br', r.loss.br) : '', r.loss.F ? t('df_l_F', r.loss.F) : ''].filter(Boolean).join(' · ')}</p>` : ''}
      ${miss.length ? `<h3>${t('df_review')}</h3><ul class="dfrev">${miss.map(q => `<li><b>${esc(q.q)}</b><span>${esc(q.opts[q.good])}</span>${q.ex ? `<i>${esc(q.ex)}</i>` : ''}${cid(q.key) ? `<button class="btn small" data-act="open" data-id="${cid(q.key)}" data-k="rev">${t('df_open', esc(q.key))}</button>` : ''}</li>`).join('')}</ul>` : ''}
      <button class="btn primary wide" data-act="closeover">${t('continue')}</button>`;
  }
  const fb = P.phase === 'fb', i = fb ? P.n : T.i, q = P.qs[i], x = fb ? T.log[T.log.length - 1] : null, stars = '★'.repeat(q.lv) + '☆'.repeat(3 - q.lv);
  const blow = !x ? '' : x.ok ? (e.k === 'spider' ? t('df_hit_s', x.id ? antBtn(x.id) : esc(G.name)) : t('df_hit', x.id ? antBtn(x.id) : esc(G.name), x.p)) : x.id ? t(x.dead ? 'df_dead' : 'df_hurt', antBtn(x.id)) : '';
  return head + `${scene}${defBar(e, defForces(e, T))}<div class="sdbar"><span>${t('sd_q', i + 1, P.qs.length)} · ${stars}</span><span>${esc(q.key)}</span></div>
    <div class="q"><p><b>${esc(q.q)}</b></p><div class="opts">${q.opts.map((o, j) => `<button class="opt ${fb ? (j === q.good ? 'ok' : j === P.ans ? 'ko' : '') : ''}" data-act="dfans" data-j="${j}" ${fb ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div></div>
    ${fb ? `<p class="result ${P.ok ? 'ok' : 'ko'}"><b>${P.ok ? t('df_right') : t('df_wrong')}</b> ${blow}${P.ok ? '' : '<br>' + t('sd_good', esc(q.opts[q.good]))}${q.ex ? '<br><span class="small">' + esc(q.ex) + '</span>' : ''}</p>
      <button class="btn primary wide" data-act="dfnext">${T.i < P.qs.length ? t('sd_next') : t('df_finish')}</button>` : ''}`;
}

/* ---------- la scène : les gardes à gauche, l'ennemi à droite ---------- */
const DScene = (() => {
  const AW = 340, AH = 176, FL = 140;
  let cv = null, c = null, raf = 0, dpr = 1, st = null, last = 0;
  function reset(e, T) {
    const foe = e.k === 'spider' ? 'spider' : 'ants', best = defBest(), g = defHome().filter(a => a !== best).sort((x, y) => (y.job === 'guard') - (x.job === 'guard') || antScore(y, 'fight') - antScore(x, 'fight')).slice(0, 5);
    const mine = (best ? [best] : []).concat(g).map((a, i) => ({id: a.id, c: a.c === 'major' ? 'major' : 'minor', L: (a.c === 'major' ? 78 : a.n ? 44 : 52) * (i % 2 ? 0.88 : 1), row: i % 2, x0: 138 - Math.ceil(i / 2) * 36 - (i % 2) * 6, y: FL - (i % 2) * 15, dx: 0, flash: 0, dead: 0, fall: 0, hurt: isHurt(a) ? 1 : 0, ph: i * 1.7}));
    const n0 = foe === 'ants' ? Math.max(3, Math.min(10, Math.round(e.sz / 2) + 2)) : 1, B = BEST[e.sp] || BEST.pheidole;
    const foes = Array.from({length: n0}, (_, i) => ({L: foe === 'ants' ? 58 * (B.scale || 0.55) * (i % 4 === 3 ? 1.35 : 1) : 0, row: i % 2, x0: 214 + Math.floor(i / 2) * 26 + (i % 2) * 11, y: FL - (i % 2) * 14 + (i % 3) * 2, dx: 0, dead: 0, fall: 0, ph: i * 0.9, vx: 0}));
    st = {foe, tint: {tetramorium: '#a5662f', pheidole: '#d9a052'}[e.sp] || B.tint || '#a5662f', key: 'foe_' + (e.sp || 'pheidole'), mine, foes, sp: {x: 252, x0: 252, lunge: 0, hurt: 0, alpha: 1, ph: 0}, nums: [], fx: [], q: [], t: 0, shake: 0, over: ''};
    if (T) { st.foes.slice(alive(T)).forEach(f => { f.dead = 1; f.fall = 1; }); }
  }
  const alive = T => Math.max(1, Math.round(st.foes.length * Math.max(DEF.min, 1 - T.hit)));
  const at = (s, f) => st.q.push({t: st.t + s, f});
  function spark(x, y, n, col) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 30 + Math.random() * 70; st.fx.push({x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 25, life: 0.5 + Math.random() * 0.3, col}); } }
  function num(x, y, txt, col) { st.nums.push({x, y, txt, col, life: 1.6}); }
  function play(x, e, T) {
    if (!st) return;
    if (x.ok) {
      const a = st.mine.find(m => m.id === x.id && !m.dead) || st.mine.find(m => !m.dead); if (a) a.tx = st.foe === 'ants' ? 58 : 66;
      at(0.32, () => { st.shake = 5;
        if (st.foe === 'spider') { st.sp.hurt = 1; spark(st.sp.x - 22, FL - 28, 16, '#2a1a10'); num(st.sp.x, FL - 78, '✓', '#ecc678'); return; }
        const k = alive(T), up = st.foes.filter(f => !f.dead); up.slice(0, Math.max(0, up.length - k)).forEach((f, i) => { f.dead = 1; f.vx = 60 + i * 16; });
        spark(208, FL - 16, 16, '#5a3216'); num(224, FL - 58, `−${x.p} %`, '#ecc678'); });
    } else {
      let a = st.mine.find(m => m.id === x.id && !m.dead); if (!a && x.id) { a = st.mine.filter(m => !m.dead).pop(); if (a) a.id = x.id; } if (!a) return;
      const f = st.foes.find(z => !z.dead); if (st.foe === 'spider') { st.sp.lunge = 1; st.sp.tx = a.x0 + 46; } else if (f) f.tx = a.x0 + 34 - f.x0;
      at(0.32, () => { a.flash = 1; st.shake = 5; spark(a.x0 + 8, a.y - 14, 12, '#7a2617'); if (x.dead) a.dead = 1; else a.hurt = 1; num(Math.max(44, a.x0), a.y - 40, x.id + (x.dead ? ' †' : ''), x.dead ? '#f2a585' : '#f5ecd9'); });
    }
  }
  function end(out) { if (st) at(0.5, () => { st.over = out; }); }
  function mount(el) {
    cv = el; c = cv.getContext('2d'); dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = cv.clientWidth || 340; cv.width = Math.round(w * dpr); cv.height = Math.round(w * AH / AW * dpr);
    for (const k of ['battle', 'minor', 'major', 'spider']) gfxLoad(k);
    last = 0; cancelAnimationFrame(raf); if (st) raf = requestAnimationFrame(frame);
  }
  function stop() { cancelAnimationFrame(raf); cv = null; }
  function frame(ts) {
    if (!cv || !document.body.contains(cv)) { cv = null; return; }
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016); last = ts; st.t += dt;
    for (const x of st.q.filter(q => q.t <= st.t)) x.f(); st.q = st.q.filter(q => q.t > st.t);
    for (const a of st.mine) {
      if (a.tx) { a.dx += (a.tx - a.dx) * Math.min(1, dt * 14); if (Math.abs(a.tx - a.dx) < 3) a.tx = 0; } else if (a.dx) { a.dx *= Math.pow(0.02, dt); if (Math.abs(a.dx) < 0.5) a.dx = 0; }
      a.flash = Math.max(0, a.flash - dt * 2.4); if (a.dead) a.fall = Math.min(1, a.fall + dt * 2); a.ph += dt * (Math.abs(a.dx) > 2 ? 15 : 1);
      if (st.over === 'lost' && !a.dead) a.x0 -= dt * 26;
    }
    for (const f of st.foes) {
      if (f.tx) { f.dx += (f.tx - f.dx) * Math.min(1, dt * 12); if (Math.abs(f.tx - f.dx) < 3) f.tx = 0; } else if (f.dx) { f.dx *= Math.pow(0.03, dt); if (Math.abs(f.dx) < 0.5) f.dx = 0; }
      if (f.dead) { f.fall = Math.min(1, f.fall + dt * 1.6); f.x0 += f.vx * dt; f.vx *= Math.pow(0.05, dt); }
      else if (st.over) { const v = st.over === 'won' ? 90 : st.over === 'held' ? (f.x0 < 268 ? 34 : 0) : f.x0 > 150 ? -60 : 0; f.x0 += v * dt; f.run = v; }
      f.ph += dt * (f.run || Math.abs(f.dx) > 2 ? 15 : 1.2);
    }
    const sp = st.sp; if (sp.tx) { sp.x += (sp.tx - sp.x) * Math.min(1, dt * 11); if (Math.abs(sp.tx - sp.x) < 3) sp.tx = 0; } else if (!st.over) sp.x += (sp.x0 - sp.x) * Math.min(1, dt * 6);
    if (st.over && st.foe === 'spider') { sp.x += dt * 90; sp.alpha = Math.max(0, sp.alpha - dt * 0.5); }
    sp.lunge = Math.max(0, sp.lunge - dt * 1.8); sp.hurt = Math.max(0, sp.hurt - dt * 2.6); sp.ph += dt * (st.over || Math.abs(sp.x - sp.x0) > 3 ? 14 : 1.5);
    draw(dt);
  }
  function draw(dt) {
    const s = cv.width / AW; st.shake *= Math.pow(0.01, dt);
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#1c120a'; c.fillRect(0, 0, cv.width, cv.height);
    c.setTransform(s, 0, 0, s, (Math.random() - 0.5) * st.shake * s, (Math.random() - 0.5) * st.shake * s);
    const bg = gImg('battle'); if (bg) { const hI = (AW + 30) * 0.75; c.drawImage(bg, -15, FL + 5 - 0.7 * hI, AW + 30, hI); }
    const veil = c.createLinearGradient(0, 0, 0, AH); veil.addColorStop(0, 'rgba(10,6,3,.5)'); veil.addColorStop(0.4, 'rgba(10,6,3,0)'); veil.addColorStop(1, 'rgba(10,6,3,.4)'); c.fillStyle = veil; c.fillRect(-20, -20, AW + 40, AH + 40);
    if (st.foe === 'ants') gTint(st.key, 'minor', st.tint);
    /* ombres au sol : elles détachent les fourmis du fond */
    const sh = (x, y, L, a) => { c.globalAlpha = a; c.fillStyle = '#080402'; c.beginPath(); c.ellipse(x, y + 1, L * 0.46, L * 0.07, 0, 0, 7); c.fill(); c.globalAlpha = 1; };
    for (const a of st.mine) if (!a.dead) sh(a.x0 + a.dx, a.y, a.L, 0.5);
    if (st.foe === 'ants') for (const f of st.foes) if (!f.dead) sh(f.x0 + f.dx, f.y, f.L, 0.5);
    if (st.foe === 'spider') sh(st.sp.x, FL + 3, 78, 0.5 * st.sp.alpha);
    for (const row of [1, 0]) {
      for (const a of st.mine) if (a.row === row) gAnt(c, a.x0 + a.dx, a.y + a.fall * 2, a.L, {caste: a.c, dir: st.over === 'lost' && !a.dead ? -1 : 1, ph: a.ph, t: st.t, seed: a.ph, pose: a.dead ? 'dead' : Math.abs(a.dx) > 2 || st.over === 'lost' ? 'walk' : 'idle', alpha: a.dead ? Math.max(0.3, 1 - a.fall * 0.6) : a.hurt ? 0.72 : row ? 0.88 : 1, flash: a.flash, tilt: a.hurt && !a.dead ? 0.07 : 0});
      if (st.foe === 'ants') for (const f of st.foes) if (f.row === row && !(f.dead && f.fall >= 1)) gCritter(c, st.key, f.x0 + f.dx, f.y, f.L, {dir: (f.run || 0) > 0 ? 1 : -1, ph: f.ph, t: st.t, seed: f.ph, pose: f.dead ? 'dead' : Math.abs(f.dx) > 2 || f.run ? 'walk' : 'idle', alpha: f.dead ? 1 - f.fall : 1});
    }
    if (st.foe === 'spider') gCritter(c, 'spider', st.sp.x, FL + 3, 72, {dir: st.over ? 1 : -1, ph: st.sp.ph, t: st.t, pose: Math.abs(st.sp.x - st.sp.x0) > 3 || st.over ? 'walk' : 'idle', alpha: st.sp.alpha, flash: st.sp.hurt, tilt: -st.sp.lunge * 0.14});
    for (const f of st.fx) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 150 * dt; f.life -= dt; c.globalAlpha = Math.max(0, f.life); c.strokeStyle = f.col; c.lineWidth = 1.4; c.beginPath(); c.moveTo(f.x, f.y); c.lineTo(f.x - f.vx * 0.03, f.y - f.vy * 0.03); c.stroke(); }
    st.fx = st.fx.filter(f => f.life > 0);
    c.textAlign = 'center'; for (const n of st.nums) { n.y -= 16 * dt; n.life -= dt; c.globalAlpha = Math.max(0, Math.min(1, n.life)); c.font = `600 17px ${SERIF}`; c.lineWidth = 3; c.strokeStyle = 'rgba(12,8,5,.75)'; c.strokeText(n.txt, n.x, n.y); c.fillStyle = n.col; c.fillText(n.txt, n.x, n.y); }
    st.nums = st.nums.filter(n => n.life > 0); c.globalAlpha = 1;
  }
  return {reset, mount, play, end, stop, get st() { return st; }};
})();
