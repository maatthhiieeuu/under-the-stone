'use strict';
/* Écrans du jeu : colonie, fiches de chambre, tâches, Field Notes, guide, journal, combat, tableaux de bord. */
const ICON = {   /* icônes des ressources : images Canva (version 2.2) */
  P: '<img class="ic" src="img/game/icon-p.webp" alt="">', N: '<img class="ic" src="img/game/icon-n.webp" alt="">',
  F: '<img class="ic" src="img/game/icon-f.webp" alt="">', W: '<img class="ic" src="img/game/icon-w.webp" alt="">'
};
const res = (k, v) => `<span class="r r${k}" title="${esc(t(k))}">${ICON[k]}<b data-live="${k}">${v}</b></span>`;
const fmtN = n => Math.floor(n).toLocaleString(lang() === 'fr' ? 'fr-FR' : 'en-GB');
const roman = n => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] || String(n);
function dur(ms) { const m = Math.max(0, Math.round(ms / 6e4)); return m >= 60 ? `${Math.floor(m / 60)}\u00a0h\u00a0${pad(m % 60)}` : `${m}\u00a0min`; }
function costHtml(c) { return `<span class="${G.res.P < c.P ? 'short' : ''}">${ICON.P}${c.P}</span> <span class="${G.res.F < c.F ? 'short' : ''}">${ICON.F}${c.F}</span>`; }

/* ---------- modèle pour la scène ---------- */
const SCENE_ROLE = {forage: 'forage', tend: 'forage', nurse: 'nurse', build: 'build', guard: 'guard'};
/* chaque fourmi présente au nid, avec son poste (celles parties en expédition ne se voient pas) */
function sceneAnts(hib) {
  antsSync();
  let help = hib || founding() ? 0 : Math.round(helpers()); const need = help ? helpNeed() : '', hr = need === 'water' ? 'forage' : need, post = String(G.majorPost || 'guard:gate').split(':')[1] || 'gate';
  return G.ants.filter(a => a.job !== 'exp').map(a => { let r = hib ? 'sleep' : SCENE_ROLE[a.job] || 'idle'; if (r === 'idle' && help > 0) { help--; r = hr; } return {id: a.id, r, maj: a.c === 'major', n: a.n, q: a.q || 0, hurt: isHurt(a), fav: !!(G.fav && G.fav[a.id]), post}; });
}
const sceneBrood = () => G.brood.map((b, k) => b.tro ? {t: k + 1, st: 'egg', p: 0, cls: 'normal'} : {i: broodId(b).i, st: b.st, p: stageProg(b), cls: trendCls(b), maj: b.maj ? 1 : 0, wait: b.dec === 0});
function sceneModel() {
  const b = {...G.b}, un = {}, fd = founding(), hib = hibOn(), wx = wxNow(), h = new Date(gNow()).getHours();
  for (const id of BUILD_ORDER) un[id] = !fd && unlocked(id);       // porte fermée : rien à creuser pour l'instant
  return {b, unlocked: un, w: workers(), ants: sceneAnts(hib), bl: sceneBrood(), name: G.name, sealed: fd, food: G.res.F, cap: foodCap(), trail: S.ctx.trail, night: h < 7 || h >= 20, ts: gNow(),
    site: G.site, wx: wx.k, wxo: wx, act: wx.act, hib,
    build: G.build ? {id: G.build.id, pct: Math.min(1, (gNow() - G.build.start) / (G.build.end - G.build.start))} : null};
}

/* ---------- écran colonie ---------- */
function gbar() {
  return `<header class="gbar"><button class="resbar" data-act="reslegend" aria-label="${esc(t('res_t'))}">${res('P', fmtN(G.res.P))}${res('N', fmtN(G.res.N))}${res('F', fmtN(G.res.F))}${res('W', workers())}</button>
    <button class="ideab" data-act="ideaquick" aria-label="${esc(t('idea_t'))}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/></svg></button>
    <button class="langb${S.peek ? ' on' : ''}" data-act="peek" aria-label="${esc(t('peek_t'))}">${lang() === 'en' ? 'FR' : 'EN'}</button></header>`;
}
function questCard() {
  const q = curQuest(), today = gDay(gNow());
  if (!q) return `<section class="card plate"><div class="pl">${t('chapter1')}</div><p>${t('all_done')}</p></section>`;
  const wait = q.from && today < q.from;
  return `<section class="card plate"><div class="pl">${t('chapter1')} · ${t('plate', q.plate)}</div><h2>${esc(L(q.title))}</h2>
    <p>${esc(L(q.text))}</p><p class="goal"><span>${t('goal')}</span> ${esc(L(q.goal))}</p>${wait ? `<p class="muted small">${t('from_date', dateLong(q.from))}</p>` : ''}
    <p class="rew">${q.reward.P ? `${ICON.P}+${q.reward.P}` : ''} ${q.reward.F ? `${ICON.F}+${q.reward.F}` : ''} ${q.reward.N ? `${ICON.N}+${q.reward.N}` : ''}</p></section>`;
}
function queenCard() {
  const d = gDay(gNow()), e = G.eng[d], st = engStreak(d), nec = nectarLeft(), hib = hibOn();
  const full = broodCap(G.b.nursery) - G.brood.length <= 0;
  const msg = hib ? t('queen_hib', esc(G.name)) : nec > 0 ? (full ? t('queen_full', esc(G.name)) : t('queen_laying', esc(G.name), nec)) : t('queen_hungry', esc(G.name));
  const lt = typeof lessonToday === 'function' ? lessonToday() : null;
  return `<section class="card queen ${nec > 0 ? 'fed' : 'hungry'}"><h3>${ICON.N} ${esc(G.name)}</h3><p>${msg}</p>
    <div class="row2">${lt ? `<button class="btn ${nec > 0 ? '' : 'primary'}" data-act="fn">${lt.review ? t('fn_review') : t('field_note')}</button>` : `<span class="muted small">${t('fn_all')}</span>`}
    ${e && e.go ? '' : `<button class="btn" data-act="letsgo">${S.conf === 'letsgo' ? t('letsgo_conf') : t('letsgo')}</button>`}</div>
    <p class="muted small">${t('eng_streak', st)} · ${t('k_eggs2', G.laidD && G.laidD.d === d ? G.laidD.n : 0, eggsToday())}${nec ? ' · ' + t('nec_left', nec) : ''}</p>${regHtml()}</section>`;
}
function buildCard() {
  if (!G.build) return '';
  const B = G.build, pct = Math.min(1, (gNow() - B.start) / (B.end - B.start));
  return `<section class="card"><h3>${t('building', esc(L(BUILDINGS[B.id].name)), roman(B.to))}</h3><div class="prog"><i data-live="bp" style="width:${Math.round(pct * 100)}%"></i></div>
    <p class="muted small" data-live="bt">${t('ends_in', dur(B.end - gNow()))}</p></section>`;
}
function bossCard() {
  if (!G.q.done.q6) return '';
  const B = BOSSES.zodarion, r = bossReady('zodarion'), st = G.boss.zodarion || {};
  if (st.won) return '';
  const why = r.ok ? '' : r.why === 'date' ? t('boss_date', dateLong(B.from)) : r.why === 'guard' ? t('boss_guard') : r.why === 'rest' ? t('boss_rest', new Date(r.at).toLocaleTimeString(lang() === 'fr' ? 'fr-FR' : 'en-GB', {hour: '2-digit', minute: '2-digit'})) : '';
  return `<section class="card boss"><div class="pl">${t('plate', B.plate)}</div><h2>${esc(L(B.name))}</h2><p class="lat">${B.latin}</p><p>${esc(L(B.intro))}</p>
    ${r.ok ? `<button class="btn primary wide" data-act="boss" data-id="zodarion">${t('fight', esc(L(B.name).split(',')[0]))}</button>` : `<p class="muted small">${why}</p>`}</section>`;
}
function colonyKpis() {
  const r = rates(S.ctx);
  return `<section class="card">${wxHtml()}${resKpis()}</section><section class="card kpis"><div><span>${t('net')}</span><b class="${r.net < 0 ? 'neg' : ''}">${r.net >= 0 ? '+' : ''}${(r.net * 24).toFixed(0)}/${lang() === 'fr' ? 'j' : 'd'}</b></div>
    <div><span>${t('k_trail')}</span><b>${Math.round(S.ctx.trail * 100)}%</b></div><div><span>${t('k_combo')}</span><b>×${comboMult(S.ctx.streak).toFixed(2)}</b></div></section>`;
}
function colonyCards() {
  if (founding()) return `${evCard()}${foundCard()}${careCard()}${msCard()}<section class="card">${wxHtml()}</section>
    ${workers() ? `<div class="row3"><button class="btn" data-act="jobs">${t('ants_t')} (${workers()})</button></div>` : ''}
    <div class="row3"><button class="btn" data-act="guide">${t('guide')}</button><button class="btn" data-act="journal">${t('journal')}</button><button class="btn" data-act="best">${t('best_t')}</button></div>`;
  return `${oldCard()}${siteCard()}${attackCard()}${evCard()}${threatCard()}${questCard()}${buildCard()}${queenCard()}${recCard()}${careCard()}${typeof broodCard === 'function' ? broodCard() : ''}${majCard()}${hibCard()}${typeof expCard === 'function' ? expCard() : ''}${typeof herdCard === 'function' ? herdCard() : ''}${typeof msCard === 'function' ? msCard() : ''}${bossCard()}${colonyKpis()}${typeof tomorrowCard === 'function' ? tomorrowCard() : ''}
    <div class="row3"><button class="btn" data-act="jobs">${t('jobs')}</button><button class="btn" data-act="guide">${t('guide')}</button><button class="btn" data-act="journal">${t('journal')}</button></div>
    <div class="row3"><button class="btn" data-act="best">${t('best_t')}</button>${typeof mapBtn === 'function' ? mapBtn() : ''}</div>
    ${season(gNow()) === 'winter' && !hibOn() ? `<p class="muted small center">${t('winter_note2')}</p>` : ''}`;
}
function colonyView() {
  return gbar() + `<div class="scenewrap"><canvas id="cv"></canvas><button class="deepb" data-act="deep" hidden aria-label="${esc(t('deep_btn'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg></button></div><main id="gcards">${colonyCards()}</main>`;
}
function mountScene() {
  const el = $('#cv'); if (!el) return;
  Scene.mount(el, sceneModel(), sceneTap);
}
/* toucher la scène : la caméra suit la fourmi, la reine ou le couvain touché, et sa fiche s'ouvre dessous ; une chambre s'ouvre en grand */
function sceneTap(k, id) {
  if (k === 'room') { Scene.zoom(id); openSheet('bld', {id}); }
  else if (k === 'ant') { Scene.follow(id); openSheet('ant', {id}); }
  else if (k === 'brood') { Scene.follow('b' + id); openSheet('brood', {id}); }
  else if (k === 'queen') { Scene.follow('queen'); openSheet('queen', {}); }
  else if (Scene.zoomed) closeSheet();
  if (k && k !== 'room' && window.scrollY > 0) window.scrollTo({top: 0, behavior: 'smooth'});     // la scène entière au-dessus de la fiche
}
/* fiche ouverte depuis la scène : toucher une autre fourmi passe à elle ; toucher le vide ferme la fiche */
function sceneRetap(e) {
  const c = $('#cv'); if (!Scene.selected || !c || !e.clientY) return false;
  const r = c.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom) return false;
  const [k, id] = Scene.pick(e.clientX, e.clientY); if (!k || (S.sheet && id === (S.sheet.id || 'queen'))) return false;
  sceneTap(k, id); return true;
}
function refreshColony() {
  const g = $('.gbar'); if (g) g.outerHTML = gbar();
  const cards = $('#gcards'); if (cards) cards.innerHTML = colonyCards();
  Scene.update(sceneModel());
}
function liveTick() {
  if (!G) return;
  const rr = rates(S.ctx), dtH = (gNow() - G.t) / HOUR;
  const f = Math.max(0, Math.min(Math.max(foodCap(), G.res.F), G.res.F + rr.net * dtH));
  document.querySelectorAll('[data-live=F]').forEach(e => { e.textContent = fmtN(f); });
  if (G.build) {
    const B = G.build, pct = Math.min(1, (gNow() - B.start) / (B.end - B.start));
    const bp = $('[data-live=bp]'); if (bp) bp.style.width = Math.round(pct * 100) + '%';
    const bt = $('[data-live=bt]'); if (bt) bt.textContent = t('ends_in', dur(B.end - gNow()));
    if (pct >= 1) { gameUpdate(); render(); }
  }
}

/* ---------- feuilles du bas ---------- */
function sheetBuilding(id) {
  const B = BUILDINGS[id], lv = G.b[id], un = unlocked(id);
  if (!un && !lv) return `<h2>${esc(L(B.name))}</h2><p class="muted">${t('locked_b')}</p>`;
  const k = canBuild(id), to = lv + 1, c = to <= B.max ? buildCost(id, to) : null;
  const busyHere = G.build && G.build.id === id;
  let action = '';
  if (busyHere) action = `<p class="muted">${t('building', esc(L(B.name)), roman(G.build.to))} · ${t('ends_in', dur(G.build.end - gNow()))}</p>`;
  else if (!c) action = `<p class="muted">${t('max_lv')}</p>`;
  else action = `<p class="cost"><span>${t('cost')}</span> ${costHtml(c)} · <span>${t('duration')}</span> ${dur(buildTime(id))}</p>
    ${k.ok ? `<button class="btn primary wide" data-act="dig" data-id="${id}">${lv ? t('upgrade', roman(to)) : t('dig')}</button>` : `<p class="warn">${t(k.why === 'busy' ? 'busy' : k.why === 'P' ? 'miss_P' : 'miss_F')}</p>`}`;
  return `<div class="roomart${lv ? '' : ' todo'}" style="background-image:url(img/game/nest-${id}.webp), radial-gradient(ellipse at 50% 45%, #3a2a1c, #120c08)"></div>
    <div class="pl">${lv ? t('level', roman(lv)) : t('planned')}</div><h2>${esc(L(B.name))}</h2>
    <p class="note">${esc(L(B.note))}</p>
    ${lv ? `<p class="eff"><span>${t('effect_now')}</span> ${esc(B.effect[lang()](lv))}</p>` : ''}
    ${to <= B.max ? `<p class="eff"><span>${t('effect_next')}</span> ${esc(B.effect[lang()](to))}</p>` : ''}${action}`;
}
/* postes (version 2.2.3) : nombre de fourmis par poste, fourmis sans poste (réserve, jamais bloquante), poste des majors */
const JOBS = ['forage', 'nurse', 'build', 'guard', 'tend'];   // 2.7 : éleveuses de pucerons (game/herds.js)
const idleCount = () => Math.max(0, workers() - JOBS.reduce((s, j) => s + jobCount(j), 0));
const MPOSTS = ['gate', 'guard', 'royal', 'store'];
function majorPost() { const m = G.majorPost || 'guard:gate'; return m === 'forage' ? {forage: true} : {room: m.split(':')[1] || 'gate'}; }
function sheetJobs() {
  if (founding()) return `<h2>${t('ants_t')}</h2>${typeof antsSheetHtml === 'function' ? antsSheetHtml() : ''}`;
  const r = rates(S.ctx), w = workers(), mp = majorPost();
  const row = j => `<div class="job"><span><b>${t('j_' + j)}</b> <i>${t('j_' + j + '_d')}</i></span><div class="num"><button class="btn small" data-act="jobd" data-job="${j}" data-d="-1" aria-label="−">−</button><input type="number" inputmode="numeric" pattern="[0-9]*" min="0" max="${w}" value="${jobCount(j)}" data-jobn="${j}" aria-label="${esc(t('j_' + j))}"><button class="btn small" data-act="jobd" data-job="${j}" data-d="1" aria-label="+">+</button></div></div>`;
  const rooms = MPOSTS.filter(id => id === 'royal' || G.b[id] > 0);
  const maj = G.pop.major ? `<h3>${t('maj_t', G.pop.major)}</h3><div class="seg wrap">${rooms.map(id => `<button class="btn small ${!mp.forage && mp.room === id ? 'primary' : ''}" data-act="majpost" data-v="guard:${id}">${t('maj_guard', esc(L(BUILDINGS[id].name)))}</button>`).join('')}<button class="btn small ${mp.forage ? 'primary' : ''}" data-act="majpost" data-v="forage">${t('maj_forage')}</button></div><p class="muted small">${t('maj_d')}</p>` : '';
  return `<h2>${t('jobs_t')}</h2><p class="muted small">${w} ${t('W')} · ${t('k_nano')} ${G.pop.nano || 0}</p>${JOBS.filter(j => j !== 'tend' || (typeof herdsOn === 'function' && herdsOn()) || jobCount('tend')).map(row).join('')}
    <div class="job idle"><span><b>${t('j_idle')}</b> <i>${t('j_idle_d')}</i></span><b class="idlen" data-live="idle">${idleCount()}</b></div>
    ${maj}
    <p class="small"><b>${t('diet')}</b></p><div class="seg"><button class="btn small ${G.diet === 'normal' ? 'primary' : ''}" data-act="diet" data-v="normal">${t('diet_n')}</button><button class="btn small ${G.diet === 'rich' ? 'primary' : ''}" data-act="diet" data-v="rich">${t('diet_r')}</button></div>
    <p class="muted small">${t('diet_d')}</p>
    <div class="kpis"><div><span>${t('prod')}</span><b data-live="prod">${(r.prod * 24).toFixed(1)}</b></div><div><span>${t('eat')}</span><b data-live="eat">${(r.eat * 24).toFixed(1)}</b></div><div><span>${t('net')}</span><b data-live="net" class="${r.net < 0 ? 'neg' : ''}">${(r.net * 24).toFixed(1)}</b></div></div>
    <p class="muted small center">${t('per_day')}</p>${typeof antsSheetHtml === 'function' ? antsSheetHtml() : ''}<h3>${t('ranks_t')}</h3>${ranksHtml()}<p class="muted small">${t('ranks_d')}</p>`;
}
/* mise à jour sur place des chiffres de la fiche des postes, sans la refermer ni la rouvrir */
function refreshJobs() {
  const sh = $('#sheet'); if (!sh || !S.sheet || S.sheet.kind !== 'jobs') return;
  sh.querySelectorAll('input[data-jobn]').forEach(inp => { if (document.activeElement !== inp) inp.value = jobCount(inp.dataset.jobn); });
  const r = rates(S.ctx), set = (k, v) => { const e = sh.querySelector(`[data-live="${k}"]`); if (e) e.textContent = v; };
  set('idle', idleCount()); set('prod', (r.prod * 24).toFixed(1)); set('eat', (r.eat * 24).toFixed(1)); set('net', (r.net * 24).toFixed(1));
  const n = sh.querySelector('[data-live="net"]'); if (n) n.classList.toggle('neg', r.net < 0);
}
function sheetBoss(id) {
  const B = BOSSES[id], sc = S.scout || {}, maxF = Math.max(1, workers() - 2);
  if (S.fighters == null || S.fighters > maxF) S.fighters = Math.min(maxF, Math.max(3, jobCount('guard') + G.pop.major));
  const tac = S.tactic || 'hold';
  const opts = shuffled(B.scout.a, 'scout' + id);
  const power = Math.round(S.fighters * (1 + 0.2 * G.b.guard) * (S.ctx.trail) * (sc.ok ? 1.1 : 1) * (lang() === 'en' ? 1.1 : 1) * TACTICS[tac].dmg * rankB('fight') * 10) / 10;
  return `<div class="bossart"><img src="img/game/spider.webp" alt=""></div><div class="pl">${t('plate', B.plate)}</div><h2>${esc(L(B.name))}</h2>
    <h3>${t('scout')}</h3><p>${esc(L(B.scout.text))}</p><p><b>${esc(L(B.scout.q))}</b></p>
    <div class="opts">${opts.map(o => `<button class="opt ${sc.ans === o.i ? (o.i === B.scout.c ? 'ok' : 'ko') : ''}" data-act="scout" data-i="${o.i}" ${sc.ans != null ? 'disabled' : ''}>${esc(L(o.a))}</button>`).join('')}</div>
    ${sc.ans != null ? `<p class="small">${sc.ok ? t('scout_ok') : t('scout_ko')}</p>` : ''}
    <h3>${t('tactic')}</h3><div class="tacs">${Object.keys(TACTICS).map(k => `<button class="tac ${tac === k ? 'on' : ''}" data-act="tactic" data-v="${k}" ${TACTICS[k].acid && G.res.A < TACTICS[k].acid ? 'disabled' : ''}><b>${esc(L(TACTICS[k].name))}</b><span>${esc(L(TACTICS[k].desc))}</span></button>`).join('')}</div>
    <h3>${t('fighters', S.fighters)}</h3><div class="num"><button class="btn small" data-act="fightd" data-d="-1" aria-label="−">−</button><input type="number" inputmode="numeric" pattern="[0-9]*" min="1" max="${maxF}" value="${S.fighters}" data-fighters><button class="btn small" data-act="fightd" data-d="1" aria-label="+">+</button></div><p class="muted small">${t('fighters_d')}</p>
    <p class="kpis"><span>${t('power')}</span> <b>${power}</b></p>
    <button class="btn primary wide" data-act="fight" data-id="${id}">${t('go_fight')}</button>`;
}
/* légende des ressources : ce que c'est, comment on la gagne, à quoi elle sert */
function sheetRes() {
  const row = (k, v) => `<div class="resrow">${ICON[k]}<div><b>${esc(t(k))} · ${v}</b><p class="small">${t('res_' + k)}</p></div></div>`;
  const row2 = (ic, k, v) => `<div class="resrow"><span class="ic2">${ic}</span><div><b>${esc(t(k))} · ${v}</b><p class="small">${t('res_' + k)}</p></div></div>`;
  return `<h2>${t('res_t')}</h2>${row('P', fmtN(G.res.P))}${row('N', fmtN(G.res.N))}${row('F', `${fmtN(G.res.F)} / ${foodCap()}`)}${row('W', `${G.pop.minor} + ${G.pop.major} major${G.pop.major > 1 ? 's' : ''}`)}
    ${row2('💧', 'W2', `${Math.floor(G.res.W)} / ${wCap()}`)}${row2('⚗', 'A2', `${Math.floor(G.res.A)} / ${aCap()}`)}`;
}
/* tableaux de bord : ce que montre l'indicateur, comment il se calcule, comment le faire monter */
function sheetTile(k) { return `<h2>${t(k)}</h2><p>${t('h_' + k)}</p>`; }
function sheetIdea() {
  const n = (S.st.ideas || []).filter(x => !x.done).length;
  return `<h2>${t('idea_t')}</h2><p class="muted small">${t('idea_p')}</p>
    <textarea data-in="idea" rows="4" placeholder="${esc(t('idea_ph'))}">${esc(S.ideaDraft || '')}</textarea>
    <button class="btn primary wide" data-act="idea_add">${t('idea_add')}</button><p class="muted small center">${t('idea_n', n)}</p>`;
}
const peekBtn = cls => `<button class="langb ${cls}${S.peek ? ' on' : ''}" data-act="peek" aria-label="${esc(t('peek_t'))}">${lang() === 'en' ? 'FR' : 'EN'}</button>`;
function sheetBody() {
  const k = S.sheet.kind;
  return k === 'bld' ? sheetBuilding(S.sheet.id) : k === 'jobs' ? sheetJobs() : k === 'boss' ? sheetBoss(S.sheet.id) : k === 'res' ? sheetRes() : k === 'idea' ? sheetIdea() : k === 'tile' ? sheetTile(S.sheet.k) : k === 'brood' ? sheetBrood(S.sheet.id) : k === 'ant' ? sheetAnt(S.sheet.id) : k === 'queen' ? sheetQueen() : '';
}
function sheetInner() { return `<button class="x" data-act="closesheet" aria-label="Close">×</button>${peekBtn('shl')}${sheetBody()}`; }
function overInner() {
  const k = S.over.kind;
  const body = k === 'lesson' ? pageLesson() : k === 'guide' ? pageGuide() : k === 'journal' ? pageJournal() : k === 'prologue' ? pagePrologue() : k === 'battle' ? pageBattle() : k === 'sudden' ? pageSudden() : k === 'story' ? pageStory() : k === 'voc' ? pageVoc() : k === 'listen' ? pageListen() : k === 'flash' ? pageFlash() : k === 'best' ? pageBest() : k === 'major' ? pageMajor() : k === 'map' && typeof pageMap === 'function' ? pageMap() : k === 'coll' && typeof pageColl === 'function' ? pageColl() : k === 'ants' ? pageAnts() : k === 'ant' ? pageAnt() : k === 'memorial' ? pageMemorial() : k === 'gift' ? pageGift() : k === 'defend' ? pageDefend() : k === 'ltest' ? pageLtest() : k === 'news' ? pageNews() : '';
  return (k === 'prologue' || k === 'battle' ? '' : `<button class="back" data-act="closeover" aria-label="Back">←</button>`) + (k === 'prologue' || k === 'battle' ? '' : peekBtn('ovl')) + `<div class="page">${body}</div>`;
}
function openSheet(kind, o) { S.sheet = {kind, ...o}; renderSheet(); }
function closeSheet() { S.sheet = null; renderSheet(); if (Scene.zoomed) Scene.zoom(null); }
function renderSheet() {
  let el = $('#sheet');
  if (!S.sheet) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'sheet'; document.body.appendChild(el); }
  el.className = Scene.selected ? 'see' : '';                        // fiche ouverte depuis la scène : le nid reste éclairé derrière
  el.innerHTML = `<div class="sheet-bg" data-act="closesheet"></div><div class="sheet">${sheetInner()}</div>`;
}

/* ---------- pages plein écran ---------- */
function shuffled(arr, seed) {
  let h = 2166136261; for (const ch of seed) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  const rnd = () => { h += 0x6D2B79F5; let x = h; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const o = arr.map((a, i) => ({a, i}));
  for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
  return o;
}
function fnLimit() { return false; }   // version 2.4 : plus de limite par jour (demande de Matt du 19/12 : l'anglais au centre)
function lessonToday() {
  const d = gDay(gNow()), done = (G.eng[d] || {fn: []}).fn, Ls = G.lessons;
  const fresh = LESSONS.find(l => !(Ls[l.id] && Ls[l.id].pass) && !(Ls[l.id] && Ls[l.id].d === d) && !done.includes(l.id));
  if (fresh) return fresh;
  const rev = LESSONS.filter(l => Ls[l.id] && Ls[l.id].pass && Ls[l.id].d <= addDays(d, -7) && !done.includes(l.id)).sort((a, b) => Ls[a.id].d.localeCompare(Ls[b.id].d))[0];
  return rev ? {...rev, review: true} : null;
}
function pageLesson() {
  const P = S.over, l = LESSONS.find(x => x.id === P.id);
  if (!l) return `<h1>${t('fn_t')}</h1><p>${t('fn_all')}</p>`;
  const n = LESSONS.indexOf(l) + 1, done = P.result;
  const qs = l.q.map((q, qi) => {
    const opts = shuffled(q.a, l.id + qi);
    return `<div class="q"><p><b>${qi + 1}.</b> ${esc(q.q)}</p><div class="opts">${opts.map(o => {
      const sel = P.ans[qi] === o.i, cls = done ? (o.i === q.c ? 'ok' : sel ? 'ko' : '') : sel ? 'sel' : '';
      return `<button class="opt ${cls}" data-act="fnans" data-q="${qi}" data-i="${o.i}" ${done ? 'disabled' : ''}>${esc(o.a)}</button>`; }).join('')}</div></div>`;
  }).join('');
  return `<div class="pl">${t('fn_t')} ${n} · ${l.topic === 'ants' ? 'Myrmecology' : 'QHSE'}${P.review ? ' · ' + t('fn_review') : ''}</div><h1>${esc(l.title)}</h1>
    <p class="lesson">${esc(l.text)}</p>
    <button class="link" data-act="fnfr">${P.fr ? t('fn_hide_fr') : t('fn_show_fr')}</button>
    ${P.fr ? `<p class="lesson fr">${esc(l.fr)}</p>` : ''}${qs}
    ${done ? `<p class="result ${done.pass ? 'ok' : 'ko'}">${done.pass ? t('fn_ok', done.score, done.nec) : t('fn_ko', done.score)}${done.pass && done.noFr ? '<br>' + t('fn_bonus') : ''}${done.pass ? '<br><b>' + (done.q ? t('fn_found', esc(G.name), Math.round(done.q)) : t('fn_queen', esc(G.name), done.nec)) + '</b>' : ''}</p>
      <button class="btn wide" data-act="closeover">${t('continue')}</button>` : `<button class="btn primary wide" data-act="fncheck">${t('fn_check')}</button>`}`;
}
function pageGuide() {
  const P = S.over;
  if (P.id) {
    const g = GUIDE[P.id];
    return `<div class="pl">${t('plate', g.plate)}</div><h1>${esc(L(g.name))}</h1><p class="lat">${esc(g.latin)}</p>
      <canvas id="platecv" class="platecv"></canvas>${g.text[lang()].map(p => `<p>${esc(p)}</p>`).join('')}
      <p class="muted small"><b>${t('sources')}</b> · ${g.src.map(esc).join(' · ')}</p>`;
  }
  const kept = (S.st.kept || {}).guide || [];
  return `<h1>${t('guide')}</h1><p><button class="btn small" data-act="best">${t('best_t')} →</button></p>${Object.keys(GUIDE).map(k => {
    const g = GUIDE[k], open = !g.locked || (k === 'zodarion' && G.boss.zodarion && G.boss.zodarion.won) || kept.includes(k);
    return open ? `<button class="entry" data-act="guideid" data-id="${k}"><span class="pl">${t('plate', g.plate)}</span><b>${esc(L(g.name))}</b><i>${esc(g.latin)}</i></button>`
      : `<div class="entry locked"><span class="pl">${t('plate', g.plate)}</span><b>?</b><i>${t('unknown')}</i></div>`;
  }).join('')}`;
}
function pageJournal() {
  const qs = QUESTS.filter(q => G.q.done[q.id]);
  const fmt = ts => { const d = new Date(ts); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  return `<h1>${t('journal')}</h1><p class="pl">${t('chapter1')}</p>
    ${qs.map(q => `<p class="jq"><span class="pl">${t('plate', q.plate)}</span> ${esc(L(q.title))}</p>`).join('') || `<p class="muted">—</p>`}
    ${evHtml()}${reportsHtml()}<h3>${lang() === 'fr' ? 'Carnet' : 'Notebook'}</h3><ul class="log">${G.log.slice(0, 40).map(l => `<li><span class="muted small">${fmt(l.ts)}</span> ${esc(lang() === 'fr' ? l.fr : l.en)}</li>`).join('')}</ul>`;
}
function pagePrologue() {
  const dn = S.st.deathNote;
  return `<div class="pl">${t('chapter1')}</div><h1>${esc(L(PROLOGUE.title))}</h1>${dn ? `<p class="warn">${t('dead_note', esc(dn.name), dn.days)}</p>` : ''}<img class="keyart" src="img/key.jpg" alt="">
    <p class="lesson">${esc(L(PROLOGUE.text))}</p><form data-form="queen"><p><b>${esc(L(PROLOGUE.ask))}</b></p>
    <input name="qn" maxlength="24" value="Cruenta" aria-label="${esc(t('name_ph'))}" autocomplete="off">
    <p><b>${t('site_t')}</b></p>${siteOpts('stone')}<button class="btn primary wide">${t('begin')}</button></form>
    <p class="center"><button class="langb" data-act="lang">${lang() === 'fr' ? 'EN' : 'FR'}</button></p>`;
}
function pageBattle() {
  const R = S.over.res, done = S.over.done, B = BOSSES[S.over.id];
  const lost = R.lost.minor + R.lost.major;
  return `<div class="battle"><canvas id="bcv"></canvas>${done ? '' : `<button class="btn small skip" data-act="bskip">${t('skip')}</button>`}</div>
    ${done ? `<div class="bres ${R.win ? 'win' : 'lose'}">${peekBtn('bresl')}<h1>${R.win ? t('victory') : t('defeat')}</h1><p>${esc(L(R.win ? B.win : B.lose))}</p>
      <p>${t('losses', lost ? lost : t('none'))}</p>${R.rew ? `<p class="rew">${ICON.P}+${R.rew.P} ${ICON.F}+${R.rew.F}</p>` : ''}
      <button class="btn primary wide" data-act="closeover">${t('continue')}</button></div>` : ''}`;
}
function renderOver() {
  let el = $('#over');
  if (!S.over) { if (el) el.remove(); document.body.classList.remove('noscroll'); return; }
  if (!el) { el = document.createElement('div'); el.id = 'over'; document.body.appendChild(el); }
  document.body.classList.add('noscroll');
  const k = S.over.kind;
  if (k === 'battle' && S.over.started && !S.over.done) return;
  if (k === 'battle' && S.over.done && $('#bcv')) {
    const sk = $('.battle .skip'); if (sk) sk.remove();
    if (!$('.bres')) { const tmp = document.createElement('div'); tmp.innerHTML = pageBattle(); const r = tmp.querySelector('.bres'); if (r) el.querySelector('.page').appendChild(r); }
    return;
  }
  el.className = k === 'battle' ? 'dark' : '';
  el.innerHTML = overInner();
  const pc = $('#platecv');
  if (pc) { const w = pc.clientWidth; pc.width = Math.round(w * 2); pc.height = Math.round(w * 2 * 0.62); drawPlate(pc, k === 'prologue' ? 'cruentatus' : S.over.id); }
  const bc = $('#bestcv'); if (bc) { const w = bc.clientWidth; bc.width = Math.round(w * 2); bc.height = Math.round(w * 2 * 0.62); drawBestAnt(bc); }
  const dc = $('#dcv'); if (dc) DScene.mount(dc);                 // la scène de la défense (game/defend.js)
  if (typeof afterOver === 'function') afterOver();
  if (k === 'battle' && !S.over.started) {
    S.over.started = true;
    const bc = $('#bcv');
    Battle.start(bc, BOSSES[S.over.id], S.over.res, () => { S.over.done = true; renderOver(); gSave(); });
  }
}
/* une nouvelle page plein écran s'ouvre en haut ; dessous, l'écran garde sa place (la page a son propre défilement) */
function overTop() { const el = $('#over'); if (el) el.scrollTop = 0; }
function openOver(kind, o) { if (!S.over) history.pushState({o: 1}, ''); S.over = {kind, ...o}; renderOver(); overTop(); }
function closeOver() { S.over = null; renderOver(); render(); }

/* ---------- tableaux de bord ---------- */
function bars(vals, labels, max, cls) {
  const w = 300, h = 110, n = vals.length, bw = w / n;
  return `<svg viewBox="0 0 ${w} ${h + 18}" class="chart ${cls || ''}">${vals.map((v, i) => {
    const a = v[0] || 0, b = v[1] || 0, ha = max ? a / max * h : 0, hb = max ? b / max * h : 0;
    return `<rect x="${i * bw + 2}" y="${h - ha}" width="${bw - 4}" height="${ha}" class="b1"/><rect x="${i * bw + 2}" y="${h - ha - hb}" width="${bw - 4}" height="${hb}" class="b2"/>
      <text x="${i * bw + bw / 2}" y="${h + 13}" text-anchor="middle">${labels[i]}</text>`; }).join('')}<line x1="0" y1="${h}" x2="${w}" y2="${h}" class="axis"/></svg>`;
}
function line(vals, labels) {
  const w = 300, h = 100, max = Math.max(1, ...vals), n = vals.length;
  const pts = vals.map((v, i) => `${(i / Math.max(1, n - 1)) * w},${h - v / max * (h - 6)}`).join(' ');
  return `<svg viewBox="0 0 ${w} ${h + 18}" class="chart"><polyline points="${pts}" class="ln"/>${vals.map((v, i) => `<circle cx="${(i / Math.max(1, n - 1)) * w}" cy="${h - v / max * (h - 6)}" r="2.6" class="pt"/>`).join('')}
    ${labels.map((l, i) => l ? `<text x="${(i / Math.max(1, n - 1)) * w}" y="${h + 14}" text-anchor="middle">${l}</text>` : '').join('')}<line x1="0" y1="${h}" x2="${w}" y2="${h}" class="axis"/></svg>`;
}
function reportsView() {
  const tab = S.rtab || (G ? 'colony' : 'study'), C = S.ctx, d0 = gDay(gNow());
  const seg = `<div class="seg big">${G ? `<button class="btn small ${tab === 'colony' ? 'primary' : ''}" data-act="rtab" data-v="colony">${t('r_colony')}</button>` : ''}<button class="btn small ${tab === 'study' ? 'primary' : ''}" data-act="rtab" data-v="study">${t('r_study')}</button></div>`;
  const tile = (k, big, sub, cls) => `<button class="tile ${cls || ''}" data-act="tilehelp" data-k="${k}"><span>${t(k)} <em class="qi">?</em></span><b>${big}</b>${sub ? `<i>${sub}</i>` : ''}</button>`;
  let body = '';
  if (tab === 'study') {
    const days = []; for (let i = 13; i >= 0; i--) days.push(addDays(d0, -i));
    const vals = days.map(d => { const m = C.minutes[d] || {on: 0, off: 0}; return [m.on, m.off]; });
    const max = Math.max(30, ...vals.map(v => v[0] + v[1]));
    const hm = m => `${Math.floor(m / 60)} h ${pad(m % 60)}`;
    const wk = days.slice(-7).reduce((s, d) => s + ((C.minutes[d] || {}).on || 0) + ((C.minutes[d] || {}).off || 0), 0);
    const td = (C.minutes[d0] || {on: 0, off: 0}); const tot = Object.keys(C.minutes).filter(d => d >= GAME_START).reduce((s, d) => s + C.minutes[d].on + C.minutes[d].off, 0);
    const onTot = Object.keys(C.minutes).filter(d => d >= addDays(d0, -29)).reduce((s, d) => s + C.minutes[d].on, 0), allTot = Object.keys(C.minutes).filter(d => d >= addDays(d0, -29)).reduce((s, d) => s + C.minutes[d].on + C.minutes[d].off, 0);
    const month = d0.slice(0, 7), engM = Object.keys(G.eng).filter(d => d.startsWith(month)).length;
    const nRead = S.idx.courses.filter(c => C.st.read[c.key]).length;
    body = `<div class="tiles">${tile('k_time', hm(td.on + td.off), `${t('k_week')} : ${hm(wk)} · ${t('k_total')} : ${hm(tot)}`)}
      ${tile('k_combo', C.streak + (lang() === 'fr' ? ' j' : ' d'), t('k_combo_d', comboMult(C.streak).toFixed(2), C.best) + ' · ' + t(C.joker ? 'jk_ok' : 'jk_used'))}
      ${tile('k_missions', `${C.rate7}%`, `7 ${lang() === 'fr' ? 'jours' : 'days'} · 30 : ${C.rate30}%`)}
      ${tile('k_onplan', allTot ? Math.round(100 * onTot / allTot) + '%' : '—', lang() === 'fr' ? '30 derniers jours' : 'last 30 days')}
      ${tile('k_eng', engStreak(d0) + (lang() === 'fr' ? ' j' : ' d'), t('k_eng_d', engM))}
      ${tile('k_courses', `${nRead}/${S.idx.courses.length}`, '')}
      ${tile('k_exam', `${Math.round(100 * nRead / S.idx.courses.length)}%`, t('k_exam_d', diffDays(d0, S.idx.conj)))}</div>
      <section class="card"><h3>${t('c_minutes')}</h3>${bars(vals, days.map(d => parseD(d).getDate()), max)}
      <p class="legend"><i class="b1"></i>${t('c_onplan')} <i class="b2"></i>${t('c_offplan')}</p></section>${telCard()}`;
  } else {
    const r = rates(C), hist = Object.keys(G.hist).sort().slice(-13);
    const pop = hist.map(d => G.hist[d].w).concat([workers()]), food = hist.map(d => G.hist[d].F).concat([Math.round(G.res.F)]);
    const lab = hist.map(d => parseD(d).getDate()).concat([parseD(d0).getDate()]);
    const w7 = G.hist[addDays(d0, -7)] ? G.hist[addDays(d0, -7)].w : (hist.length ? G.hist[hist[0]].w : workers());
    const br = {egg: 0, larva: 0, pupa: 0}; for (const x of G.brood) br[x.st]++;
    const auto = r.net >= 0 ? '∞' : t('k_days', Math.floor(G.res.F / (-r.net * 24)));
    const def = Math.round((jobCount('guard') + 2 * (majorPost().forage ? 0 : G.pop.major)) * (1 + 0.2 * G.b.guard) * C.trail * 10) / 10;
    body = `${careBoard()}<div class="tiles">${tile('k_workers', workers(), `${G.pop.minor} minors · ${G.pop.major} majors · ${t('k_growth', workers() - w7)}`)}
      ${tile('k_brood', G.brood.length, t('br_line', br.egg, br.larva, br.pupa))}
      ${tile('k_food', `${fmtN(G.res.F)}/${foodCap()}`, `${t('prod')} ${(r.prod * 24).toFixed(0)} · ${t('eat')} ${(r.eat * 24).toFixed(0)} ${lang() === 'fr' ? 'par jour' : 'per day'}`)}
      ${tile('k_net', `${r.net >= 0 ? '+' : ''}${(r.net * 24).toFixed(1)}`, `${t('k_autonomy')} : ${auto}`, r.net < 0 ? 'neg' : '')}
      ${tile('k_trail', Math.round(C.trail * 100) + '%', lang() === 'fr' ? 'selon tes 3 derniers jours de révision' : 'from your last 3 days of study')}
      ${tile('k_def', def, `${jobCount('guard')} ${lang() === 'fr' ? 'gardes' : 'guards'}`)}
      ${tile('k_queen', `${eggsToday()}`, lang() === 'fr' ? 'œufs au plus par jour, nourrie à l’anglais' : 'eggs a day at most, fed by English')}
      ${tile('k_water', `${Math.floor(G.res.W)}/${wCap()}`, `${t('wx_' + wxNow().k)} · ${fmt1(wxNow().nest)} °C`, G.res.W < wCap() * 0.15 ? 'neg' : '')}
      ${tile('k_acid', `${Math.floor(G.res.A)}/${aCap()}`, t('k_acid_d'))}
      ${tile('k_ranks', DOMAINS.map(rankOf).join(' '), DOMAINS.map(dm => t('dom_' + dm).slice(0, 4)).join(' · '))}
      ${tile('k_threat', `${Math.round(threatLevel(gNow()))}`, t('k_threat_d', (G.th.rep || []).filter(r => r.ts > gNow() - 7 * 24 * HOUR).length))}</div>
      <section class="card"><h3>${t('c_pop')}</h3>${line(pop, lab)}</section><section class="card"><h3>${t('c_food')}</h3>${line(food, lab)}</section>
      <section class="card"><h3>${t('buildings')}</h3><ul class="log">${BUILD_ORDER.filter(id => G.b[id]).map(id => `<li>${esc(L(BUILDINGS[id].name))} · ${roman(G.b[id])}</li>`).join('')}</ul></section>`;
  }
  return `<header class="top"><h1>${t('nav_reports')}</h1></header><main>${seg}${body}</main>`;
}

/* ---------- défis « mort subite » (version 2.2.10, demande de Matt du 19/12/2026) ----------
   Sur un cours déjà lu en entier : 12 questions de plus en plus dures (niveaux 1 à 3). L'équipe engagée (1 à 3 ouvrières)
   multiplie le gain (niveau × équipe par bonne réponse). Paliers après les questions 4 et 8 : le gain y est mis à l'abri.
   Une erreur arrête le défi ; avant le premier palier, c'est un accident et l'équipe meurt (la colonie garde au moins
   4 ouvrières, la reine ne meurt jamais). Un défi par cours et par jour ; quitter en cours de route compte comme une erreur. */
const SD_PAL = [4, 8], SD_FLOOR = 4, SD_P = [0, 1, 2, 2, 3], SD_F = [5, 8, 12];      // phéromones par niveau ; nourriture : palier 4, palier 8, sans faute
const sdTeamMax = () => Math.max(1, Math.min(3, Math.floor(workers() / 4)));
const sdLog = () => (G.sd = G.sd || {log: [], best: {}}).log;
const sdToday = key => sdLog().find(x => x.k === key && x.d === gDay(gNow()));
function sdAvail() { const st = S.ctx ? S.ctx.st : effective(); return S.idx.courses.filter(c => c.nq && st.read[c.key]); }
function sdBtn(c, st) {
  if (!G || !c.nq || !st.read[c.key]) return '';
  return `<button class="btn small sdb" data-act="sudden" data-id="${c.id}">${sdToday(c.key) ? '✓ ' : '☠ '}${t('sd_btn')}</button>`;
}
async function openSudden(id) {
  const c = S.idx.courses.find(x => x.id === id);
  if (!c) { openOver('sudden', {phase: 'pick'}); return; }
  openOver('sudden', {id, key: c.key, phase: 'setup', team: Math.min(2, sdTeamMax()), busy: true});
  try {
    const body = await text(c), seed = c.key + gDay(gNow());
    /* niveau partiel (version 3.1) : 2 questions de niveau 2, 4 de niveau 3, 6 cas de niveau 4 ; sans niveau 4, l'ancienne série */
    const all = (body.quiz || []).map((q, n) => ({...q, id: c.key + '|' + n})), mix = all.filter(q => q.lv === 4).length >= 6 ? [[2, 2], [3, 4], [4, 6]] : [[1, 4], [2, 4], [3, 4]];
    const qs = mix.flatMap(([lv, n]) => shuffled(all.filter(q => q.lv === lv), seed + lv).map(o => o.a).slice(0, n))
      .map((q, i) => { const o = shuffled(q.a.map((x, j) => ({x, ok: j === 0})), seed + 'q' + i); return {id: q.id, q: q.q, lv: q.lv, ex: q.ex, opts: o.map(y => y.a.x), good: o.findIndex(y => y.a.ok)}; });
    if (S.over && S.over.kind === 'sudden' && S.over.id === id) { S.over.qs = qs; S.over.busy = false; renderOver(); }
  } catch (e) { if (S.over && S.over.kind === 'sudden') { S.over.busy = false; S.over.err = true; renderOver(); } }
}
function sdStart() {
  const P = S.over; if (!P || !P.qs || sdToday(P.key)) return;
  P.team = Math.max(1, Math.min(sdTeamMax(), P.team || 1));
  P.run = rid(); P.i = 0; P.pot = 0; P.bank = 0; P.phase = 'q'; P.ans = null;
  sdLog().push({id: P.run, d: gDay(gNow()), k: P.key, team: P.team, i: 0, pot: 0, bank: 0, open: 1}); gSave(); renderOver(); overTop();
}
function sdAnswer(j) {
  const P = S.over; if (!P || P.phase !== 'q') return;
  const q = P.qs[P.i], e = sdLog().find(x => x.id === P.run); P.ans = j; P.ok = j === q.good; qNote(q.id, P.key, q.lv, P.ok); (S.st.fqs = S.st.fqs || {})[q.id] = today(); save();
  if (P.ok) {
    P.pot += SD_P[q.lv] * P.team;
    const n = P.i + 1;
    if (SD_PAL.includes(n) || n === P.qs.length) { P.bank += P.pot; P.pot = 0; P.pal = n < P.qs.length ? n : 0; } else P.pal = 0;
  }
  if (e) { e.i = P.i; e.pot = P.pot; e.bank = P.bank; }
  P.phase = 'fb'; gSave(); renderOver();
}
function sdNext() {
  const P = S.over; if (!P || P.phase !== 'fb') return;
  if (!P.ok) return sdFinish(false);
  P.i++; P.ans = null; P.pal = 0;
  if (P.i >= P.qs.length) return sdFinish(true);
  P.phase = 'q'; renderOver(); overTop();
}
/* fin d'un défi : réussite complète, erreur, ou défi quitté (journal resté ouvert) */
function sdSettle(e, total, perfect) {
  const early = !perfect && e.i < SD_PAL[0];
  const lost = early ? Math.max(0, Math.min(e.team, G.pop.minor, workers() - SD_FLOOR)) : 0;
  const gain = early ? 0 : e.bank + (perfect ? 5 * e.team : 0);
  const n = perfect ? total : e.i, food = early || founding() ? 0 : (n >= SD_PAL[0] ? SD_F[0] : 0) + (n >= SD_PAL[1] ? SD_F[1] : 0) + (perfect ? SD_F[2] : 0);
  G.pop.minor -= lost; G.stats.lost += lost; G.res.P += gain; G.stats.P += gain; G.res.F += food; careCharge(gain);
  Object.assign(e, {open: 0, n, gain, food, lost, perfect: !!perfect});
  const B = G.sd.best; B[e.k] = Math.max(B[e.k] || 0, n);
  gLog('sudden', perfect ? `Sudden death on ${e.k}: perfect run, +${gain} pheromones.` : lost ? `Sudden death on ${e.k}: accident, ${pl(lost, 'worker', 'workers', 'en')} lost.` : `Sudden death on ${e.k}: stopped at question ${e.i + 1}, +${gain} pheromones kept.`,
    perfect ? `Mort subite sur ${e.k} : sans faute, +${gain} phéromones.` : lost ? `Mort subite sur ${e.k} : accident, ${pl(lost, 'ouvrière perdue', 'ouvrières perdues', 'fr')}.` : `Mort subite sur ${e.k} : arrêt à la question ${e.i + 1}, +${gain} phéromones gardées.`);
  gSave();
  return {n, gain, food, lost, perfect: !!perfect, i: e.i};
}
function sdFinish(perfect) {
  const P = S.over, e = sdLog().find(x => x.id === P.run); if (!e) return;
  P.res = sdSettle(e, P.qs.length, perfect); P.phase = 'end'; P.run = null;
  renderOver(); overTop(); if (typeof refreshColony === 'function' && $('#cv')) refreshColony();
}
/* un défi resté ouvert (fenêtre fermée, appli quittée) compte comme une erreur à la question en cours */
function sdResolveOpen() {
  if (!G || !G.sd) return;
  for (const e of G.sd.log) if (e.open && !(S.over && S.over.kind === 'sudden' && S.over.run === e.id)) { const r = sdSettle(e, 12, false); toast(r.lost ? t('sd_res_acc', e.i + 1, r.lost) : t('sd_res_stop', e.i + 1, r.gain)); }
}
function pageSudden() {
  const P = S.over;
  if (P.phase === 'pick') {
    const av = sdAvail();
    return `<div class="pl">${t('sd_sub')}</div><h1>${t('sd_t')}</h1><p class="lesson">${t('sd_rules')}</p>` + (av.length ? av.map(c => {
      const done = sdToday(c.key), best = (G.sd && G.sd.best[c.key]) || 0;
      return `<button class="entry" data-act="sudden" data-id="${c.id}"><span class="pl">${done ? '✓ ' + t('sd_today_s') : '☠'}</span><b>${esc(c.key)}</b><i>${esc(c.title)}${best ? ' · ' + t('sd_best', best) : ''}</i></button>`; }).join('') : `<p class="muted">${t('sd_none')}</p>`);
  }
  const head = `<div class="pl">${t('sd_t')} · ${esc(P.key)}</div>`;
  if (P.busy) return head + `<p class="muted">${t('opening')}</p>`;
  if (P.err || !P.qs || !P.qs.length) return head + `<p>${t('sd_none')}</p>`;
  if (P.phase === 'setup') {
    const done = sdToday(P.key), max = sdTeamMax();
    return head + `<h1>${t('sd_t')}</h1><p class="lesson">${t('sd_rules')}</p>
      ${done ? `<p class="result ${done.lost ? 'ko' : 'ok'}">${t('sd_today')}</p>` : `<h3>${t('sd_team', P.team)}</h3>
      <div class="seg">${[1, 2, 3].filter(n => n <= max).map(n => `<button class="btn small ${P.team === n ? 'primary' : ''}" data-act="sdteam" data-n="${n}">${n}</button>`).join('')}</div>
      <p class="muted small">${t('sd_team_d', workers())}</p><button class="btn primary wide" data-act="sdgo">${t('sd_go')}</button>`}`;
  }
  if (P.phase === 'end') {
    const r = P.res;
    return head + `<h1>${r.perfect ? '🏆' : r.lost ? '☠' : '⚑'} ${t('sd_t')}</h1>
      <p class="result ${r.lost ? 'ko' : 'ok'}">${r.perfect ? t('sd_res_win', r.n, P.qs.length, r.gain) : r.lost ? t('sd_res_acc', r.i + 1, r.lost) : t('sd_res_stop', r.i + 1, r.gain)}${r.food ? `<br>${ICON.F} ${t('sd_food', r.food)}` : ''}</p>
      <button class="btn wide" data-act="closeover">${t('continue')}</button>`;
  }
  const q = P.qs[P.i], stars = '★'.repeat(q.lv) + '☆'.repeat(Math.max(0, (P.qs.some(x => x.lv > 3) ? 4 : 3) - q.lv)), fb = P.phase === 'fb';
  return head + `<div class="sdbar"><span>${t('sd_q', P.i + 1, P.qs.length)} · ${stars}</span><span>${t('sd_pot', P.pot, P.bank)}</span></div>
    <div class="sdpal">${P.qs.map((x, i) => `<i class="${i < P.i || (fb && P.ok && i === P.i) ? 'ok' : i === P.i ? 'cur' : ''}${SD_PAL.includes(i + 1) ? ' pal' : ''}"></i>`).join('')}</div>
    <div class="q"><p><b>${esc(q.q)}</b></p><div class="opts">${q.opts.map((o, j) => `<button class="opt ${fb ? (j === q.good ? 'ok' : j === P.ans ? 'ko' : '') : ''}" data-act="sdans" data-j="${j}" ${fb ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div></div>
    ${fb ? `<p class="result ${P.ok ? 'ok' : 'ko'}">${P.ok ? t('sd_ok') : t('sd_ko')}${P.ok ? '' : '<br>' + t('sd_good', esc(q.opts[q.good]))}${q.ex ? '<br><span class="small">' + esc(q.ex) + '</span>' : ''}${P.ok && P.pal ? '<br><b>' + t('sd_pal', P.bank) + '</b>' : ''}</p>
      <button class="btn primary wide" data-act="sdnext">${P.ok && P.i + 1 < P.qs.length ? t('sd_next') : t('sd_end')}</button>` : `<p class="muted small center">${t('sd_quit')}</p>`}`;
}
