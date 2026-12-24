'use strict';
/* Under the Stone — fondation et majors (demandes de Matt du 20/12/2026, 07:04)
   La partie commence avec la reine seule, épuisée, porte fermée. Ses trois premiers œufs sont des œufs alimentaires :
   elle les mange. Ensuite, tant qu'aucune ouvrière n'est née, le joueur choisit pour chaque œuf : le manger (force rendue)
   ou l'élever (force dépensée). La première ouvrière (une naine) prend le couvain en charge ; à cinq ouvrières, le joueur
   ouvre la porte et la vie dehors commence. Porte fermée, l'anglais donne de la force à la reine au lieu de nectar.
   Majors : plus jamais au hasard. Chacune se commande et coûte cher en révisions (phéromones gagnées en français, nectar
   de l'anglais du jour), dans une colonie établie, avec un niveau minimum en mort subite. */
const FOUND_DOOR = 5, F_TRO = 3, F_EGG = 3, F_EAT = 2.5, F_LAYQ = 15, F_GAP = 3, F_CAP = 12, F_NEC = 5, F_WAIT = 12;
const MAJ_COST = {P: 120, N: 6, F: 40}, MAJ_SD = {n: 3, lv: 8};

const founding = () => !!(G && G.f && G.f.ph !== 'open');
function fNew(now) { return {ph: 'tired', Q: 20, t0: now, nt: now + HOUR, tro: 0, ate: 0, raised: 0, forced: 0, first: 0, door: 0}; }
function fStrength(q) { G.f.Q = Math.max(0, Math.min(100, G.f.Q + q)); return q; }
const fPending = () => G.brood.filter(b => b.dec === 0);
function fCel(k) { G.celebrate = (G.celebrate || []).concat([k]); }

/* une heure de fondation : appelée par gTick tant que la porte est fermée */
function fTick(ts) {
  const F = G.f;
  F.Q = Math.min(100, F.Q + 0.3 * evMod('Q', ts));                       // ses réserves (graisses, muscles du vol) se convertissent lentement
  if (F.ph === 'tired') {
    if (F.tro < F_TRO && ts >= F.nt) {
      G.brood.push({st: 'egg', h: 999, tro: 1, at: ts}); F.tro++; F.nt = ts + HOUR; G.stats.eggs++;
      if (F.tro === 1) gLog('found', `${G.name} lays her first egg. It is soft and pale.`, `${G.name} pond son premier œuf. Il est mou et pâle.`, ts);
    } else if (F.tro >= F_TRO && ts >= F.nt) {
      const n = G.brood.filter(b => b.tro).length;
      G.brood = G.brood.filter(b => !b.tro); fStrength(5 * n); F.ate += n;
      F.ph = 'lay'; F.nt = ts + 2 * HOUR; fCel('f:tro');
      gLog('found', `Her first ${n} eggs were food eggs: she ate them and got some strength back.`, `Ses ${n} premiers œufs étaient des œufs alimentaires : elle les a mangés et a repris un peu de force.`, ts);
    }
    return;
  }
  const w = workers(), br = G.brood;
  let eg = 0, lv = 0, pu = 0; for (const b of br) { if (b.st === 'egg') eg++; else if (b.st === 'larva') lv++; else pu++; }
  /* soigner le couvain lui coûte de la force ; les ouvrières prennent le relais, mais elle les nourrit encore */
  F.Q -= (0.04 * eg + 0.12 * lv + 0.02 * pu) * Math.max(0.25, 1 - 0.25 * w) + 0.03 * w;
  for (const b of br) if (b.dec === 0 && ts - b.at >= F_WAIT * HOUR) { b.dec = 1; F.raised++; }   // sans choix, elle garde l'œuf
  if (ts >= F.nt && F.Q >= F_LAYQ && br.length < F_CAP) {
    F.Q -= F_EGG; F.nt = ts + F_GAP * HOUR; G.stats.eggs++;
    br.push({st: 'egg', h: 16, f: 1, at: ts, dec: w > 0 ? 1 : 0});    // après la première ouvrière, chaque œuf est élevé
    if (w > 0) F.raised++;
  }
  if (F.Q <= 0) {                                        // à bout de force : elle mange un œuf, à défaut une larve, le moins soigné d'abord
    let i = -1, best = -1;
    for (let j = 0; j < br.length; j++) { const b = br[j], s = (b.st === 'egg' ? 2 : b.st === 'larva' ? 1 : -1) - 0.01 * careN(b); if (s > best) { best = s; i = j; } }
    if (best > 0) {
      const b = br.splice(i, 1)[0]; fStrength(b.st === 'egg' ? F_EAT : 5); F.ate++; F.forced++;
      gLog('found', b.st === 'egg' ? 'Too weak, the queen ate one of her eggs.' : 'Too weak, the queen ate one of her larvae.',
        b.st === 'egg' ? 'À bout de force, la reine a mangé un de ses œufs.' : 'À bout de force, la reine a mangé une de ses larves.', ts);
    }
    F.Q = Math.max(0, F.Q);
  }
  fPhase(ts);
}
/* première ouvrière, puis porte prête : vérifié à chaque heure, et dès qu'un soin fait éclore un cocon */
function fPhase(ts) {
  const F = G.f, w = workers();
  if (w >= 1 && F.ph === 'lay') {
    F.ph = 'care'; F.first = ts; fCel('f:first');
    gLog('found', 'Your first worker has emerged: a small nanitic. She takes over the brood.', 'Ta première ouvrière est sortie : une petite naine. Elle prend le couvain en charge.', ts);
  }
  if (w >= FOUND_DOOR && F.ph === 'care') {
    F.ph = 'door'; fCel('f:door');
    gLog('found', `${FOUND_DOOR} workers: the colony is ready to open its door.`, `${FOUND_DOOR} ouvrières : la colonie est prête à ouvrir sa porte.`, ts);
  }
}
/* décision du joueur sur l'œuf en attente le plus ancien (ou sur tous) */
function fDecide(eat, all) {
  const P = fPending(); if (!P.length) return 0;
  const xs = all ? P : [P[0]];
  for (const b of xs) {
    if (eat) { G.brood.splice(G.brood.indexOf(b), 1); fStrength(F_EAT); G.f.ate++; }
    else { b.dec = 1; G.f.raised++; }
  }
  return xs.length;
}
function fOpen() {
  if (!G.f || G.f.ph !== 'door') return false;
  const now = gNow(), d = gDay(now);
  G.f.ph = 'open'; G.f.door = now;
  G.res.F = Math.max(G.res.F, 15); G.res.A = Math.max(G.res.A, 2); G.layAcc = 0;
  G.th.day = d; G.th.ev = []; G.th.grace = addDays(d, 3); G.th.next = addDays(d, 5);      // deux jours pleins de calme dehors
  for (const b of G.brood) delete b.dec;
  gLog('door', 'The door is open: the first foragers go out under the stone.', 'La porte est ouverte : les premières fourrageuses sortent de sous la pierre.', now);
  return true;
}

/* ---------- majors : une commande, un vrai coût de révision ---------- */
function sdLevel() { const B = (G.sd && G.sd.best) || {}; return Object.values(B).filter(v => v >= MAJ_SD.lv).length; }
function majCheck() {
  if (founding()) return {ok: false, why: 'found'};
  if (workers() < MAJOR_MIN) return {ok: false, why: 'w'};
  if (sdLevel() < MAJ_SD.n) return {ok: false, why: 'sd'};
  if (!G.brood.some(b => b.st === 'larva' && !b.maj)) return {ok: false, why: 'larva'};
  if (G.res.P < MAJ_COST.P) return {ok: false, why: 'P'};
  if (nectarLeft() < MAJ_COST.N) return {ok: false, why: 'N'};
  if (G.res.F < MAJ_COST.F) return {ok: false, why: 'F'};
  return {ok: true};
}
function majOrder() {
  const k = majCheck(); if (!k.ok) return k;
  const L = G.brood.filter(b => b.st === 'larva' && !b.maj).sort((a, b) => b.h - a.h)[0];
  L.maj = 1; L.h += 36;                                 // une larve de major est nourrie davantage, et plus longtemps
  G.res.P -= MAJ_COST.P; nectarUse(MAJ_COST.N); G.res.F -= MAJ_COST.F; G.stats.majOrd = (G.stats.majOrd || 0) + 1;
  gLog('major', 'A larva is set apart to become a major: she will be fed more, and for longer.', 'Une larve est mise à part pour devenir une major : elle sera nourrie davantage, et plus longtemps.');
  return {ok: true};
}

/* ---------- vues ---------- */
function foundCard() {
  const F = G.f, nm = esc(G.name), w = workers(), P = fPending();
  let eg = 0, lv = 0, pu = 0; for (const b of G.brood) { if (b.tro) continue; if (b.st === 'egg') eg++; else if (b.st === 'larva') lv++; else pu++; }
  const msg = F.ph === 'tired' ? t('f_tired', nm, F.tro) : F.ph === 'lay' ? t('f_lay') : F.ph === 'care' ? t('f_care', FOUND_DOOR, w) : t('f_door');
  const lt = typeof lessonToday === 'function' ? lessonToday() : null, e = G.eng[gDay(gNow())];
  const q = Math.round(F.Q), low = F.ph !== 'tired' && q < F_LAYQ;
  /* quand arrive le prochain choix : l'heure du premier œuf bien formé, puis de chaque œuf suivant (demande de Matt du 21/12) */
  const at = ts => { const d = new Date(ts), h = d.getHours(), m = String(d.getMinutes()).padStart(2, '0'); return lang() === 'fr' ? `${h}\u00a0h\u00a0${m}` : `${String(h).padStart(2, '0')}:${m}`; };
  const next = F.ph === 'tired' ? t('f_next1', at(F.tro < F_TRO ? F.nt + (F_TRO - F.tro + 2) * HOUR : F.nt + 2 * HOUR))
    : F.ph === 'lay' && !P.length ? (q >= F_LAYQ && G.brood.length < F_CAP ? t('f_next', at(Math.max(F.nt, gNow()))) : q < F_LAYQ ? '' : t('f_full'))
    : F.ph !== 'lay' && F.ph !== 'tired' ? t('f_auto') : '';
  return `<section class="card found"><div class="pl">${t('f_t')}</div><h3>${ICON.N} ${nm}</h3>
    <div class="fq"><span>${t('f_Q')}</span><div class="prog ${low ? 'low' : ''}"><i style="width:${q}%"></i></div><b>${q}</b></div>
    <p>${msg}</p>${low ? `<p class="warnbox">${t('f_low')}</p>` : ''}${next ? `<p class="small"><b>${next}</b></p>` : ''}
    ${P.length ? `<div class="fdec"><p><b>${t('f_pend', P.length)}</b></p><div class="row2"><button class="btn" data-act="feat">${t('f_eat', lang() === 'fr' ? String(F_EAT).replace('.', ',') : F_EAT)}</button><button class="btn primary" data-act="fraise">${t('f_raise')}</button></div>
      ${P.length > 1 ? `<button class="link" data-act="fraiseall">${t('f_raiseall')}</button>` : ''}</div>` : ''}
    ${F.ph === 'door' ? `<button class="btn primary wide" data-act="fopen">${t('f_open')}</button>` : ''}
    ${F.ph !== 'tired' ? `<p class="muted small">${t('f_brood', eg, lv, pu)}${w ? ' · ' + t('f_workers', w) : ''}</p>` : ''}
    <div class="row2">${lt ? `<button class="btn" data-act="fn">${lt.review ? t('fn_review') : t('field_note')}</button>` : `<span class="muted small">${t('fn_all')}</span>`}
    ${e && e.go ? '' : `<button class="btn" data-act="letsgo">${S.conf === 'letsgo' ? t('letsgo_conf') : t('letsgo')}</button>`}</div>
    <p class="muted small">${t('f_eng', F_NEC)}</p></section>`;
}
function majCard() {
  if (founding()) return '';
  const w = workers(), lv = sdLevel(), k = majCheck(), grow = G.brood.filter(b => b.maj).length;
  if (w < 15 && !grow && !G.pop.major) return '';
  const row = (ok, txt) => `<li class="${ok ? 'ok' : ''}">${ok ? '✓' : '○'} ${txt}</li>`;
  return `<section class="card maj"><h3>${t('mo_t')}</h3><p class="muted small">${t('mo_d')}</p>
    <ul class="chk">${row(w >= MAJOR_MIN, t('maj_w', w, MAJOR_MIN))}${row(lv >= MAJ_SD.n, t('maj_sd', lv, MAJ_SD.n, MAJ_SD.lv))}</ul>
    <p class="small">${t('maj_cost', MAJ_COST.P, MAJ_COST.N, MAJ_COST.F)}</p>${grow ? `<p class="small"><b>${t('maj_prog', grow)}</b></p>` : ''}
    <button class="btn ${k.ok ? 'primary' : ''} wide" data-act="majord"${k.ok ? '' : ' disabled'}>${t('maj_btn')}</button>
    ${k.ok ? '' : `<p class="muted small">${t('maj_why_' + k.why)}</p>`}</section>`;
}
/* ancienne partie (avant la fondation) : proposer de recommencer, sans rien imposer */
function oldCard() {
  if (!G.f || !G.f.old || G.f.oldSeen) return '';
  return `<section class="card plate"><div class="pl">${t('chapter1')}</div><h3>${t('old_t')}</h3><p>${t('old_p')}</p>
    <div class="row2"><button class="btn primary" data-act="refound">${S.conf === 'refound' ? t('old_conf') : t('old_go')}</button><button class="btn" data-act="keepold">${t('old_keep')}</button></div></section>`;
}
const STORY = {
  'f:tro': {t: ['The first eggs', 'Les premiers œufs'],
    p: ['Her first three eggs are soft and pale. They will never hatch: they are food eggs. {0} eats them, and a little strength comes back. The next eggs will be well formed: each one can be eaten or raised.',
      'Ses trois premiers œufs sont mous et pâles. Ils n’écloront jamais : ce sont des œufs alimentaires. {0} les mange, et un peu de force lui revient. Les prochains seront bien formés : chacun pourra être mangé ou élevé.'],
    real: ['Many ant queens lay trophic eggs: eggs that will never hatch and serve as food. A founding queen also breaks down her big flight muscles, now useless, to feed herself and her first brood.',
      'Beaucoup de reines de fourmis pondent des œufs trophiques : des œufs qui n’écloront jamais et servent de nourriture. Une reine fondatrice dégrade aussi ses gros muscles du vol, devenus inutiles, pour se nourrir et nourrir son premier couvain.']},
  'f:first': {t: ['Your first daughter', 'Ta première fille'],
    p: ['A small worker has come out of her cocoon. She is a nanitic, smaller than the workers that will follow, because her mother raised her alone, on her own reserves. She already licks the eggs and feeds the larvae: {0} can rest a little.',
      'Une petite ouvrière est sortie de son cocon. C’est une naine, plus petite que les ouvrières qui suivront, parce que sa mère l’a élevée seule, sur ses réserves. Elle lèche déjà les œufs et nourrit les larves : {0} peut souffler un peu.'],
    real: ['Nanitics are the first, small workers of a new colony. They quickly take over brood care and foraging, so that the queen can concentrate on laying.',
      'Les naines sont les premières ouvrières, toutes petites, d’une jeune colonie. Elles prennent vite en charge le couvain et la récolte, pour que la reine se consacre à la ponte.']},
  'f:door': {t: ['Time to open the door', 'Le moment d’ouvrir la porte'],
    p: ['Five workers now share the chamber. The queen’s reserves are running low: it is time to open the door and look for food outside.',
      'Cinq ouvrières partagent maintenant la chambre. Les réserves de la reine s’épuisent : il est temps d’ouvrir la porte et d’aller chercher à manger dehors.'],
    real: ['In nature, the first workers soon reopen the sealed chamber and start foraging. From then on, the colony lives on what they bring back.',
      'Dans la nature, les premières ouvrières rouvrent bientôt la chambre scellée et partent récolter. Dès lors, la colonie vit de ce qu’elles rapportent.']}
};
function pageStory() {
  const k = S.over.k, s = STORY[k], i = lang() === 'fr' ? 1 : 0; if (!s) return '';
  const p = s.p[i].replace('{0}', esc(G.name));
  return `<div class="pl">${t('f_t')}</div><h1>${s.t[i]}</h1><p class="lesson">${p}</p><h3>${t('best_real')}</h3><p>${s.real[i]}</p>
    <p class="muted small"><b>${t('sources')}</b> · AntWiki, Colony Foundation · Hölldobler et Wilson, The Ants (1990), chapitre 3</p>
    ${k === 'f:door' && G.f.ph === 'door' ? `<button class="btn primary wide" data-act="fopen">${t('f_open')}</button>` : ''}
    <button class="btn wide" data-act="closeover">${t('continue')}</button>`;
}
