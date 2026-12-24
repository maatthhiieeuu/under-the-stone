'use strict';
/* Under the Stone — décisions au retour (version 2.9, piste 3 validée par Matt, cahier des charges, section « Pistes du
   21/12/2026 »).
   Un ou deux événements par jour au plus, chacun avec deux choix qui ont un prix ou un risque. Le résultat arrive quelques
   heures plus tard : c'est une raison de revenir. Sans réponse, la colonie choisit seule. Chaque événement repose sur un fait
   naturaliste vérifié, donné avec le résultat (ENF-04). Tout est tiré d'avance (h01) : rouvrir l'appli ne change rien.
   Les révisions des trois derniers jours (force des pistes) améliorent les chances. */

const EV_LATE = 36;                                            // au-delà de 36 h sans ouvrir l'appli, plus de nouvel événement
const evNew = () => ({d: '', plan: [], cur: null, run: [], rep: [], last: {}, mod: [], n: 0, open: gNow()});
function evInit() { if (G && !G.evt) G.evt = evNew(); }

/* ---------- outils des événements ---------- */
const EV_AT = {
  '': {en: 'a few steps from the nest', fr: 'à quelques pas du nid'}, thyme: {en: 'near the thyme patch', fr: 'près de la touffe de thym'}, path: {en: 'at the edge of the path', fr: 'au bord du sentier'},
  wall: {en: 'along the old wall', fr: 'le long du vieux muret'}, meadow: {en: 'in the dry meadow', fr: 'dans la pelouse sèche'}, oak: {en: 'among the roots of the holm oak', fr: 'entre les racines du chêne vert'},
  rocks: {en: 'in the rock field', fr: 'dans le pierrier'}, stream: {en: 'on the bank of the stream', fr: 'au bord du ruisseau'}, pine: {en: 'in the pine litter', fr: 'dans la litière de pins'}
};
const evR = id => k => h01(G.created + '|' + id + '|' + k);
/* chances : la force des pistes pèse de −7 à +7 points */
const evP = (p, ctx) => Math.max(0.05, Math.min(0.97, p + 0.25 * (((ctx && ctx.trail) != null ? ctx.trail : 0.8) - 0.8)));
const evFood = n => Math.max(2, Math.round(n * (0.6 + workers() / 25)));
function evGive(n) { G.res.F = Math.min(foodCap() + n, G.res.F + n); return n; }
function evTake(n) { n = Math.round(Math.min(G.res.F, n)); G.res.F -= n; return n; }
function evGrow(h, only) {                                     // heures de croissance offertes à tout le couvain, ou à un seul
  const R = broodRates(G.t || gNow());
  for (const b of only ? [only] : broodList()) if (b.dec !== 0) b.h = Math.max(0.4, b.h - h * (b.st === 'larva' ? R.speed : R.dev));
}
/* une fourmi du poste demandé : ses préférées reviennent plus souvent dans les histoires */
function evAnt(R, job, not) {
  const L = (G.ants || []).filter(a => a.job !== 'exp' && a.c !== 'major' && a.id !== not), ok = L.filter(a => !isHurt(a)), P = ok.filter(a => a.job === job), pool = P.length ? P : ok.length ? ok : L;
  if (!pool.length) return '';
  const fav = pool.filter(a => G.fav && G.fav[a.id]), from = fav.length && R('fav') < 0.5 ? fav : pool;
  return from[Math.floor(R('ant' + job) * from.length)].id;
}
const evThe = id => (G.ants || []).find(a => a.id === id);
const evPlace = R => { const z = ZONES.filter(z => zoneSeen(z.id)); return z.length ? z[Math.floor(R('z') * z.length)].id : ''; };
const evLeast = st => broodList().filter(b => b.st === st && !b.maj).sort((x, y) => careN(x) - careN(y) || y.h - x.h)[0];
function evDrop(id) { const i = G.brood.findIndex(b => b.i === id); if (i >= 0) G.brood.splice(i, 1); return i >= 0; }
const evXp = (id, d, v) => { const a = evThe(id); if (a) antXp(a, d, v, G.t); };
const evWet = ts => weather(gDay(ts)).rain > 0;

/* ---------- les événements ----------
   on : quand il peut arriver ; mk : ce qui le compose (fourmi, lieu…) ; t : titre, p : situation (en, fr) ; a et b : les deux choix
   (l : libellé, c : prix ou risque, need : payé tout de suite, mod : récolte réduite [facteur, heures], h : heures avant le résultat) ;
   idle : ce que la colonie fait seule ; end : applique le résultat et rend sa clé ; r : texte de chaque résultat ; good : 1, 0 ou −1.
   {q} la reine, {a} la fourmi, {d} une autre fourmi, {p} le lieu, {n} et {f} des quantités. */
const EVENTS = {
  /* porte fermée : la reine, puis ses premières filles */
  sick: {fd: 1, w: 1.2, gap: 3, on: () => broodList().filter(b => b.st === 'larva').length >= 2, mk: () => ({b: evLeast('larva').i}), idle: 'a',
    t: ['A larva smells of mould', 'Une larve sent la moisissure'],
    p: ['{q} keeps going back to larva no. {b}. Its skin has lost its shine, and spores cling to it. In the sealed chamber, everything touches everything.', '{q} revient sans cesse vers la larve n° {b}. Sa peau ne brille plus, et des spores s’y accrochent. Dans la chambre fermée, tout se touche.'],
    a: {l: ['Eat the larva', 'Manger la larve'], c: ['Price: one larva', 'Prix : une larve'], h: 3},
    b: {l: ['Nurse the larva', 'Soigner la larve'], c: ['Price: 4 strength. Risk: the mould spreads', 'Prix : 4 de force. Risque : la moisissure se répand'], need: {Q: 4}, h: 6},
    end(x, c, R, ctx) {
      const b = broodById(x.b);
      if (c === 'a') { if (b) { evDrop(x.b); fStrength(6); G.f.ate++; } return 'a'; }
      if (R('o') < evP(0.45, ctx)) { if (b) b.fz = (b.fz || 0) + 1; return 'b1'; }
      evDrop(x.b); loseBrood(1); return 'b0';
    },
    r: {a: ['{q} spent hours on it. Nothing is left of the larva, and the rest of the brood is safe. She has 6 strength back.', '{q} y a passé des heures. Il ne reste rien de la larve, et le reste du couvain est sauf. Elle a repris 6 de force.'],
      b1: ['{q} licked the larva clean, spore by spore. Its skin shines again, and it is stronger than before.', '{q} a léché la larve, spore après spore. Sa peau brille de nouveau, et elle est plus forte qu’avant.'],
      b0: ['The larva is dead, and the mould has taken another of the brood with it.', 'La larve est morte, et la moisissure a emporté un autre petit avec elle.']}, good: {a: 0, b1: 1, b0: -1},
    real: ['Founding queens of the black garden ant were given infected larvae. They ate 92% of them before the mould could spread, against 6% of the healthy ones. They then laid 55% more eggs than queens that had eaten none.', 'Des reines fondatrices de la fourmi noire des jardins ont reçu des larves infectées. Elles en ont mangé 92 % avant que la moisissure ne se répande, contre 6 % des larves saines. Elles ont ensuite pondu 55 % d’œufs de plus que des reines qui n’en avaient pas mangé.'],
    src: 'Bizzell et Pull, Current Biology (2024)'},
  stone: {fd: 1, w: 1, gap: 2, on: ts => ['sun', 'cloud', 'heat'].includes(weather(gDay(ts)).k) && broodList().length >= 2, idle: 'b',
    t: ['The ceiling is warm', 'Le plafond est tiède'],
    p: ['The sun has warmed the ground above. The ceiling of the chamber is warm, the floor is still cold. {q} lifts one of her young in her jaws, and hesitates.', 'Le soleil a réchauffé le sol au-dessus. Le plafond de la chambre est tiède, le bas reste froid. {q} soulève un de ses petits entre ses mandibules, et hésite.'],
    a: {l: ['Carry the brood up', 'Monter le couvain'], c: ['Price: 4 strength. Risk: one of them dries out', 'Prix : 4 de force. Risque : un petit se dessèche'], need: {Q: 4}, h: 5},
    b: {l: ['Leave it below', 'Le laisser en bas'], c: ['Price: the brood gains nothing', 'Prix : le couvain n’y gagne rien'], h: 3},
    end(x, c, R, ctx) { if (c === 'b') { fStrength(2); return 'b'; } evGrow(4); if (R('o') < evP(0.8, ctx)) return 'a1'; loseBrood(1); return 'a0'; },
    r: {a1: ['The whole brood has gained 4 hours of growth.', 'Tout le couvain a gagné 4 heures de croissance.'], a0: ['The brood has gained 4 hours of growth, but one of them dried out against the ceiling.', 'Le couvain a gagné 4 heures de croissance, mais un petit s’est desséché contre le plafond.'],
      b: ['{q} rested beside her brood: she has 2 strength back.', '{q} s’est reposée près de son couvain : elle a repris 2 de force.']}, good: {a1: 1, a0: 0, b: 0},
    real: ['Within limits, the warmer the nest, the faster the brood grows: this was measured in the Argentine ant.', 'Dans certaines limites, plus il fait chaud, plus le couvain grandit vite : on l’a mesuré chez la fourmi d’Argentine.'], src: 'Abril et al., Journal of Insect Science (2010)'},
  damp: {fd: 1, w: 1, gap: 2, on: ts => ['rain', 'storm', 'frost'].includes(weather(gDay(ts)).k) && broodList().length >= 2, idle: 'b',
    t: ['Water on the walls', 'De l’eau sur les murs'],
    p: ['The ground above is cold and damp. Drops bead on the walls of the chamber, and mould loves water. {q} gathers the brood under her.', 'Au-dessus, le sol est froid et humide. Des gouttes perlent sur les murs de la chambre, et la moisissure aime l’eau. {q} rassemble le couvain sous elle.'],
    a: {l: ['Spread her acid on the brood', 'Étaler son acide sur le couvain'], c: ['Price: 3 strength', 'Prix : 3 de force'], need: {Q: 3}, h: 3}, b: {l: ['Carry the brood to a dry corner', 'Porter le couvain dans un coin sec'], c: ['Price: 2 hours of growth', 'Prix : 2 heures de croissance'], h: 4},
    end(x, c, R, ctx) { if (c === 'a') { G.evt.last.sick = addDays(gDay(G.t), 2); return 'a'; } evGrow(-2); if (R('o') < evP(0.7, ctx)) return 'b1'; loseBrood(1); return 'b0'; },
    r: {a: ['The brood smells of acid from end to end: no mould will take hold there for five days.', 'Le couvain sent l’acide d’un bout à l’autre : aucune moisissure n’y prendra pendant cinq jours.'], b1: ['The corner stayed dry. The brood lost 2 hours, and nothing else.', 'Le coin est resté sec. Le couvain a perdu 2 heures, et rien d’autre.'],
      b0: ['The water came in there too: one of the brood is lost.', 'L’eau est venue là aussi : un petit est perdu.']}, good: {a: 1, b1: 0, b0: -1},
    real: ['Garden ants fight mould with formic acid: they take it from their poison gland into the mouth and spread it over the brood, which stops the spores from growing.', 'Les fourmis des jardins combattent la moisissure à l’acide formique : elles le prennent dans leur bouche à la glande à venin et l’étalent sur le couvain, ce qui empêche les spores de germer.'], src: 'Tragust et al., Current Biology (2013)'},
  soft: {fd: 1, w: 1, gap: 3, on: () => G.f.ph !== 'tired' && larvae() >= 1, idle: 'b',
    t: ['A soft egg', 'Un œuf mou'],
    p: ['{q} has laid a soft, pale egg. It will never hatch: it is food. Around her, the larvae lift their heads.', '{q} a pondu un œuf mou et pâle. Il n’éclora jamais : c’est de la nourriture. Autour d’elle, les larves lèvent la tête.'],
    a: {l: ['Give it to a larva', 'Le donner à une larve'], c: ['Price: nothing for the queen', 'Prix : rien pour la reine'], h: 2}, b: {l: ['Eat it', 'Le manger'], c: ['Price: nothing for the larvae', 'Prix : rien pour les larves'], h: 2},
    end(x, c) {
      if (c === 'b') { fStrength(5); return 'b'; }
      const v = broodRates(G.t).speed, L = broodList().filter(b => b.st === 'larva').sort((p, q) => p.h - q.h), b = L.find(y => y.h >= 8 * v) || L[L.length - 1];
      if (!b) { fStrength(5); return 'b'; } x.b = b.i; evGrow(8, b); return 'a';
    },
    r: {a: ['Larva no. {b} swallowed it whole: 8 hours of growth gained.', 'La larve n° {b} l’a avalé d’un coup : 8 heures de croissance gagnées.'], b: ['{q} ate it slowly: she has 5 strength back.', '{q} l’a mangé lentement : elle a repris 5 de force.']}, good: {a: 1, b: 0},
    real: ['Many ant queens lay trophic eggs: eggs that never hatch, and that serve as food.', 'Beaucoup de reines de fourmis pondent des œufs trophiques : des œufs qui n’éclosent jamais, et qui servent de nourriture.'], src: 'AntWiki, Colony Foundation · Hölldobler et Wilson, The Ants (1990), chapitre 3'},
  queen2: {fd: 1, w: 0.9, gap: 6, on: () => G.f.ph === 'lay' && F_CAP - G.brood.length >= 2, idle: 'b',
    t: ['Another queen behind the wall', 'Une autre reine derrière le mur'],
    p: ['Something scratches at the wall of the chamber. It is a queen, as young as {q}, with no nest and no brood. She asks for nothing: she digs.', 'Quelque chose gratte au mur de la chambre. C’est une reine, aussi jeune que {q}, sans nid ni couvain. Elle ne demande rien : elle creuse.'],
    a: {l: ['Let her in', 'La laisser entrer'], c: ['Risk: the two queens fight', 'Risque : les deux reines se battent'], h: 8}, b: {l: ['Seal the wall', 'Murer le passage'], c: ['Price: 3 strength', 'Prix : 3 de force'], need: {Q: 3}, h: 3},
    end(x, c, R, ctx) {
      if (c === 'b') { evGrow(2); return 'b'; }
      if (R('o') < evP(0.55, ctx)) { x.n = Math.max(2, Math.min(3, F_CAP - G.brood.length)); for (let i = 0; i < x.n; i++) G.brood.push({st: 'egg', h: 16, f: 1, at: G.t, dec: 1}); G.stats.eggs += x.n; fStrength(-4); return 'a1'; }
      fStrength(-12); return 'a0';
    },
    r: {a1: ['The two queens worked side by side in the dark. The stranger laid {n} eggs, then {q} drove her out. It cost her 4 strength, and the eggs are yours.', 'Les deux reines ont travaillé côte à côte dans le noir. L’étrangère a pondu {n} œufs, puis {q} l’a chassée. Il lui en a coûté 4 de force, et les œufs sont à toi.'],
      a0: ['They fought in the dark. {q} won, but it cost her 12 strength.', 'Elles se sont battues dans le noir. {q} a gagné, mais il lui en a coûté 12 de force.'], b: ['The scratching has stopped. The chamber is quiet, and the brood has gained 2 hours of growth.', 'Le grattement a cessé. La chambre est calme, et le couvain a gagné 2 heures de croissance.']}, good: {a1: 1, a0: -1, b: 0},
    real: ['In the black garden ant, several queens can found a nest together and raise a larger first brood. Once the first workers emerge, the queens fight, usually until only one is left.', 'Chez la fourmi noire des jardins, plusieurs reines peuvent fonder un nid ensemble et élever un premier couvain plus nombreux. Quand les premières ouvrières sortent, les reines se battent, en général jusqu’à ce qu’il n’en reste qu’une.'], src: 'Sommer et Hölldobler, Animal Behaviour (1995)'},
  wings: {fd: 1, w: 0.8, gap: 99, on: () => G.f.ph === 'lay' && G.f.Q < 80, idle: 'b',
    t: ['The muscles of her last flight', 'Les muscles de son dernier vol'],
    p: ['{q} will never fly again. The big muscles that carried her are still there, unused, and they can feed her. She can draw on them all at once, or little by little.', '{q} ne volera plus jamais. Les gros muscles qui l’ont portée sont encore là, inutiles, et peuvent la nourrir. Elle peut y puiser d’un coup, ou petit à petit.'],
    a: {l: ['Use them now', 'Les brûler maintenant'], c: ['Price: no recovery for 36 hours', 'Prix : aucune récupération pendant 36 heures'], h: 2}, b: {l: ['Make them last', 'Les faire durer'], c: ['Price: you have to wait', 'Prix : il faut attendre'], h: 4},
    end(x, c) { if (c === 'a') { fStrength(14); G.evt.mod.push({k: 'Q', x: 0, until: G.t + 36 * HOUR}); return 'a'; } G.evt.mod.push({k: 'Q', x: 2, until: G.t + 48 * HOUR}); return 'b'; },
    r: {a: ['A wave of warmth: {q} has 14 strength back. She will recover nothing on her own for 36 hours.', 'Une vague de chaleur : {q} a repris 14 de force. Elle ne récupérera rien d’elle-même pendant 36 heures.'], b: ['For two days, {q} will recover her strength twice as fast.', 'Pendant deux jours, {q} récupérera ses forces deux fois plus vite.']}, good: {a: 1, b: 1},
    real: ['A founding queen breaks down her flight muscles, now useless, to feed herself and her first brood.', 'Une reine fondatrice dégrade ses muscles du vol, devenus inutiles, pour se nourrir et nourrir son premier couvain.'], src: 'AntWiki, Colony Foundation · Hölldobler et Wilson, The Ants (1990), chapitre 3'},
  outing: {fd: 1, w: 1.6, gap: 2, on: () => workers() >= 1 && (G.ants || []).some(a => !isHurt(a)), mk: R => ({a: evAnt(R, 'nurse')}), idle: 'b',
    t: ['{a} has found a way out', '{a} a trouvé un passage'],
    p: ['{a} has found the thinnest spot in the wall. A smell of sugar comes through it. {q} is tired, and the door is still closed.', '{a} a trouvé l’endroit le plus mince du mur. Une odeur de sucre passe au travers. {q} est fatiguée, et la porte est encore fermée.'],
    a: {l: ['Let her go out', 'La laisser sortir'], c: ['Risk: she comes back wounded', 'Risque : elle revient blessée'], h: 4}, b: {l: ['Keep her with the brood', 'La garder près du couvain'], c: ['Price: no sugar for the queen', 'Prix : pas de sucre pour la reine'], h: 4},
    end(x, c, R, ctx) {
      const a = evThe(x.a); if (c === 'b') { const F = careForecast(), b = broodSorted().find(y => F[y.i]); if (b) evGrow(4, b); evXp(x.a, 'care', 0.6); return 'b'; }
      evXp(x.a, 'explore', 1.5); if (R('o') < evP(0.75, ctx)) { fStrength(12); return 'a1'; } fStrength(6); if (a) antHurt(a, G.t); return 'a0';
    },
    r: {a1: ['{a} is back, her belly round with sugar. She gave it all to {q}: 12 strength.', '{a} est revenue, le ventre rond de sucre. Elle a tout donné à {q} : 12 de force.'], a0: ['{a} came back with sugar and a bite on her leg: 6 strength for {q}, two days of rest for her.', '{a} est revenue avec du sucre et une morsure à la patte : 6 de force pour {q}, deux jours de repos pour elle.'],
      b: ['{a} did not leave the brood. The next ant to be born has gained 4 hours.', '{a} n’a pas quitté le couvain. La prochaine fourmi à naître a gagné 4 heures.']}, good: {a1: 1, a0: 0, b: 1},
    real: ['The first workers of a new colony are small. They soon reopen the sealed chamber and start foraging: from then on, the colony lives on what they bring back.', 'Les premières ouvrières d’une jeune colonie sont petites. Elles rouvrent bientôt la chambre scellée et partent récolter : dès lors, la colonie vit de ce qu’elles rapportent.'], src: 'AntWiki, Colony Foundation · Hölldobler et Wilson, The Ants (1990), chapitre 3'},

  /* porte ouverte */
  storm: {w: 2.2, gap: 3, on: evWet, mk: R => ({a: evAnt(R, 'guard')}), idle: 'b',
    t: ['The air smells of rain', 'L’air sent la pluie'],
    p: ['The foragers come home early. Clouds are piling up over the hill. If the water finds the entrance, it will run down to the stores.', 'Les fourrageuses rentrent tôt. Les nuages s’entassent sur la colline. Si l’eau trouve l’entrée, elle coulera jusqu’aux réserves.'],
    a: {l: ['Plug the entrance', 'Boucher l’entrée'], c: ['Price: no foraging for 6 hours', 'Prix : pas de récolte pendant 6 heures'], mod: [0, 6], h: 6}, b: {l: ['Keep foraging', 'Continuer la récolte'], c: ['Risk: water in the galleries', 'Risque : de l’eau dans les galeries'], h: 5},
    end(x, c, R, ctx) {
      if (c === 'a') { evXp(x.a, 'fight', 1); return 'a'; }
      if (R('o') < evP(weather(gDay(G.t)).k === 'storm' ? 0.3 : 0.55, ctx) - 0.1 * (siteOf().risk.flood > 1 ? 1 : 0)) { x.f = evGive(evFood(8)); return 'b1'; }
      x.f = evTake(G.res.F * 0.2); x.n = loseBrood(Math.max(1, Math.round(G.brood.length * 0.12))); G.res.W = wCap(); return 'b0';
    },
    r: {a: ['{a} blocked the entrance with her head until the rain stopped. Not a drop came in.', '{a} a bouché l’entrée avec sa tête jusqu’à la fin de la pluie. Pas une goutte n’est entrée.'], b1: ['The rain passed beside the nest. The foragers brought back {f} food.', 'La pluie est passée à côté du nid. Les fourrageuses ont rapporté {f} de nourriture.'],
      b0: ['The water came in. Losses: {f} food, {n} brood.', 'L’eau est entrée. Pertes : {f} de nourriture, {n} de couvain.']}, good: {a: 0, b1: 1, b0: -1},
    real: ['Some ants close the door with their own body. In the mangroves, workers of Camponotus anderseni plug the entrance with their heads at high tide. In the bamboos of Malaysia, Cataulacus muticus does the same when it rains hard.', 'Certaines fourmis ferment la porte avec leur corps. Dans les mangroves, des ouvrières de Camponotus anderseni bouchent l’entrée avec leur tête à marée haute. Dans les bambous de Malaisie, Cataulacus muticus fait de même quand il pleut fort.'],
    src: 'Maschwitz et Moog, Naturwissenschaften (2000) · Scientific Reports 5 : 13716 (2015)'},
  trail: {w: 1, gap: 4, on: () => true, mk: R => ({a: evAnt(R, 'guard'), p: evPlace(R)}), idle: 'b',
    t: ['Strangers on the trail', 'Des étrangères sur la piste'],
    p: ['{a} met foragers from another colony of her own species {p}. They carry the smell of another queen, and they are helping themselves.', '{a} a croisé des fourrageuses d’une autre colonie de son espèce {p}. Elles portent l’odeur d’une autre reine, et elles se servent.'],
    a: {l: ['Drive them off', 'Les chasser'], c: ['Risk: {a} is wounded', 'Risque : {a} est blessée'], h: 3}, b: {l: ['Share the ground', 'Partager le terrain'], c: ['Price: foraging down 15% for a day', 'Prix : 15 % de récolte en moins pendant un jour'], mod: [0.85, 24], h: 4},
    end(x, c, R, ctx) {
      const a = evThe(x.a); if (c === 'b') return 'b';
      const p = evP(0.5 + 0.08 * (a ? antRankIdx(a, 'fight') : 0) + 0.04 * Math.min(5, jobCount('guard')), ctx);
      if (R('o') < p) { x.f = evGive(evFood(10)); evXp(x.a, 'fight', 1.2); G.xp.fight += 2; return 'a1'; } if (a) antHurt(a, G.t); return 'a0';
    },
    r: {a1: ['{a} stood her ground. The strangers left {f} food behind them.', '{a} a tenu bon. Les étrangères ont laissé {f} de nourriture derrière elles.'], a0: ['There were more of them than expected. {a} came home wounded.', 'Elles étaient plus nombreuses que prévu. {a} est rentrée blessée.'], b: ['Each colony kept to its side. Nobody was hurt.', 'Chaque colonie est restée de son côté. Personne n’a été blessé.']}, good: {a1: 1, a0: -1, b: 0},
    real: ['Colonies of Camponotus cruentatus share much of their ground: in one study, the foraging areas of neighbours overlapped by more than 44%. The workers were as aggressive towards neighbours as towards strangers from further away.', 'Les colonies de Camponotus cruentatus partagent une bonne part de leur terrain : dans une étude, les zones de récolte de colonies voisines se recouvraient à plus de 44 %. Les ouvrières étaient aussi agressives envers leurs voisines qu’envers des étrangères venues de plus loin.'],
    src: 'Boulay et al., Animal Behaviour (2007)'},
  cater: {w: 1, gap: 6, on: ts => season(ts) !== 'winter', mk: R => ({a: evAnt(R, 'forage'), p: evPlace(R)}), idle: 'b',
    t: ['A sweet caterpillar', 'Une chenille sucrée'],
    p: ['{a} found a small green caterpillar {p}. She touches it with her antennae, and a drop of sugar appears on its back.', '{a} a trouvé une petite chenille verte {p}. Elle la touche de ses antennes, et une goutte de sucre apparaît sur son dos.'],
    a: {l: ['Guard it', 'La garder'], c: ['Price: foraging down 10% for 12 hours', 'Prix : 10 % de récolte en moins pendant 12 heures'], mod: [0.9, 12], h: 12}, b: {l: ['Eat it', 'La manger'], c: ['Price: the source of sugar is gone', 'Prix : la source de sucre disparaît'], h: 2},
    end(x, c, R, ctx) { x.new = G.coll.lycaenid ? 0 : 1; if (x.new) G.coll.lycaenid = {first: G.t, z: x.p || 'thyme'}; if (c === 'b') { x.f = evGive(evFood(8)); return 'b'; } if (R('o') < evP(0.75, ctx)) { x.f = evGive(evFood(20)); evXp(x.a, 'forage', 1); return 'a1'; } return 'a0'; },
    r: {a1: ['{a} kept the wasps away. The caterpillar gave {f} food in sugar.', '{a} a tenu les guêpes à distance. La chenille a donné {f} de nourriture en sucre.'], a0: ['A wasp was faster than {a}. The caterpillar is gone.', 'Une guêpe a été plus rapide que {a}. La chenille n’est plus là.'], b: ['A good meal: {f} food.', 'Un bon repas : {f} de nourriture.']}, good: {a1: 1, a0: -1, b: 0},
    real: ['Many caterpillars of blue butterflies offer ants sugary drops from a special gland. In return, the ants protect them from parasites and predators.', 'Beaucoup de chenilles d’azurés offrent aux fourmis des gouttes sucrées produites par une glande spéciale. En échange, les fourmis les protègent des parasites et des prédateurs.'], src: 'Pierce et al., Annual Review of Entomology (2002)'},
  wound: {w: 50, gap: 0, any: 1, on: () => (G.ants || []).some(a => isHurt(a) && !a.wt), mk() { const a = G.ants.filter(z => isHurt(z) && !z.wt).sort((x, y) => (y.q || 0) - (x.q || 0) || antBest(y).i - antBest(x).i)[0]; return {a: a.id, leg: a.wl || 'f'}; }, idle: 'b',
    t: ['{a} is wounded', '{a} est blessée'],
    p: x => x.leg === 'f' ? ['{a} has a deep bite on the thigh, high on the leg. Soil has got into the wound. The others gather around her and wait.', '{a} a une morsure profonde à la cuisse, en haut de la patte. De la terre est entrée dans la plaie. Les autres l’entourent et attendent.']
      : ['{a} has a deep bite on the shin, low on the leg. Soil has got into the wound. The others gather around her and wait.', '{a} a une morsure profonde au tibia, en bas de la patte. De la terre est entrée dans la plaie. Les autres l’entourent et attendent.'],
    a: {l: ['Cut the leg off', 'Couper la patte'], c: ['Price: one leg, for good', 'Prix : une patte, pour toujours'], h: 3}, b: {l: ['Clean the wound', 'Nettoyer la plaie'], c: ['Risk: the infection spreads', 'Risque : l’infection gagne'], h: 5},
    end(x, c, R) {
      const a = evThe(x.a); if (!a) return 'gone'; a.wt = c;
      const live = c === 'a' ? (x.leg === 'f' ? 0.92 : 0.4) : (x.leg === 'f' ? 0.45 : 0.78), ok = R('o') < live;
      if (!ok && antDie(a, 'wound', G.t)) return c + '0';
      delete a.wd; delete a.wl; delete a.wt;
      if (c === 'a') { a.leg = (a.leg || 0) + 1; for (const d of ['forage', 'explore']) a.apt[d] = r2(a.apt[d] * 0.9); }
      return c + '1';
    },
    r: {a1: ['{a} has lost a leg, but she is alive, and already back at work.', '{a} a perdu une patte, mais elle est vivante, et déjà de retour au travail.'], a0: ['The infection had gone further than the cut. {a} is dead.', 'L’infection était déjà plus haut que la coupure. {a} est morte.'],
      b1: ['They licked the wound for hours. {a} has kept her leg, and she is back at work.', 'Elles ont léché la plaie pendant des heures. {a} a gardé sa patte, et elle est de retour au travail.'], b0: ['The infection spread from the wound. {a} is dead.', 'L’infection a gagné depuis la plaie. {a} est morte.'], gone: ['{a} is no longer there.', '{a} n’est plus là.']}, good: {a1: 1, a0: -1, b1: 1, b0: -1, gone: 0},
    real: ['In the carpenter ant Camponotus floridanus, nestmates treat the wounded. When the thigh (the femur) is hit, they cut the leg off: about nine ants in ten survive, against fewer than four in ten without care. When the shin (the tibia) is hit, they only clean the wound: about three in four survive.', 'Chez la fourmi charpentière Camponotus floridanus, les congénères soignent les blessées. Si la cuisse (le fémur) est touchée, elles coupent la patte : environ neuf fourmis sur dix survivent, contre moins de quatre sur dix sans soin. Si le tibia est touché, elles nettoient seulement la plaie : environ trois sur quatre survivent.'],
    src: 'Frank et al., Current Biology (2024)'},
  cocoon: {w: 1, gap: 5, on: ts => broodList().filter(b => b.st === 'pupa' && !b.maj).length >= 1 && (evWet(ts) || season(ts) === 'winter' || !G.b.midden), mk: R => ({a: evAnt(R, 'nurse'), b: evLeast('pupa').i, m: R('m') < 0.55 ? 1 : 0}), idle: 'b',
    t: ['A cocoon smells of mould', 'Un cocon sent la moisissure'],
    p: ['{a} will not leave cocoon no. {b}. She walks around it, her antennae on the silk. The smell is faint: it may be nothing.', '{a} ne quitte plus le cocon n° {b}. Elle en fait le tour, les antennes sur la soie. L’odeur est légère : ce n’est peut-être rien.'],
    a: {l: ['Open and destroy it', 'L’ouvrir et le détruire'], c: ['Price: one cocoon and 2 acid', 'Prix : un cocon et 2 d’acide'], need: {A: 2}, h: 2}, b: {l: ['Wait and watch', 'Attendre et surveiller'], c: ['Risk: the mould spreads', 'Risque : la moisissure se répand'], h: 7},
    end(x, c, R, ctx) { evXp(x.a, 'care', 0.6); if (c === 'a') { evDrop(x.b); return x.m ? 'a1' : 'a0'; } if (!x.m) return 'b1'; const one = evDrop(x.b) ? 1 : 0; if (R('o') < evP(0.3, ctx)) return 'b2'; x.n = one + loseBrood(2); return 'b0'; },
    r: {a1: ['The cocoon was full of mould. {a} burnt it all with formic acid: the rest of the brood is safe.', 'Le cocon était plein de moisissure. {a} a tout brûlé à l’acide formique : le reste du couvain est sauf.'], a0: ['The cocoon was healthy. The brood is safe, but one ant will never be born.', 'Le cocon était sain. Le couvain est sauf, mais une fourmi ne naîtra jamais.'],
      b2: ['The mould came through the silk. {a} pulled the cocoon out in time: it is the only one lost.', 'La moisissure a traversé la soie. {a} a sorti le cocon à temps : c’est le seul perdu.'], b1: ['A false alarm: the cocoon is healthy.', 'Fausse alerte : le cocon est sain.'],
      b0: ['The cocoon split, and the spores flew. Losses: {n} brood.', 'Le cocon s’est fendu, et les spores se sont envolées. Pertes : {n} de couvain.']}, good: {a1: 1, a0: 0, b1: 1, b2: 0, b0: -1},
    real: ['In the ant Lasius neglectus, workers detect infected pupae before the mould can spread. They take them out of the cocoon, bite them and spray them with poison, which stops the infection.', 'Chez la fourmi Lasius neglectus, les ouvrières repèrent les nymphes infectées avant que la moisissure ne se répande. Elles les sortent du cocon, les mordent et les aspergent de venin, ce qui arrête l’infection.'], src: 'Pull et al., eLife (2018)'},
  bodies: {w: 1.4, gap: 4, on: ts => (G.fallen || []).length > 0 && G.fallen[0].died > ts - 72 * HOUR && G.fallen[0].cause !== 'exp' && larvae() >= 2, mk: () => ({d: G.fallen[0].id}), idle: 'b',
    t: ['A body near the brood', 'Une morte près du couvain'],
    p: ['The body of {d} still lies at the end of the gallery, a few steps from the larvae. The nurses walk around it.', 'Le corps de {d} est encore au bout de la galerie, à quelques pas des larves. Les nourrices le contournent.'],
    a: {l: ['Carry her outside', 'La porter dehors'], c: ['Price: foraging down 20% for 6 hours', 'Prix : 20 % de récolte en moins pendant 6 heures'], mod: [0.8, 6], h: 4}, b: {l: ['Leave her there', 'La laisser là'], c: ['Risk: disease near the brood', 'Risque : la maladie près du couvain'], h: 7},
    end(x, c, R, ctx) { if (c === 'a') { evGrow(3); return 'a'; } if (R('o') < evP(0.45, ctx) + 0.1 * (G.b.midden || 0)) return 'b1'; x.n = loseBrood(2); return 'b0'; },
    r: {a: ['Two workers carried {d} far from the nest. The gallery is clean, and the brood has gained 3 hours of growth.', 'Deux ouvrières ont porté {d} loin du nid. La galerie est propre, et le couvain a gagné 3 heures de croissance.'], b1: ['Nothing happened: the body dried out.', 'Il ne s’est rien passé : le corps a séché.'],
      b0: ['The disease reached the larvae. Losses: {n} brood.', 'La maladie a atteint les larves. Pertes : {n} de couvain.']}, good: {a: 1, b1: 0, b0: -1},
    real: ['Ants carry their dead away from the nest. In Myrmica rubra, workers and larvae survive better when the bodies can be removed.', 'Les fourmis emportent leurs mortes loin du nid. Chez Myrmica rubra, les ouvrières et les larves survivent mieux quand les corps peuvent être retirés.'], src: 'Diez et al., Biology Letters (2014)'},
  noon: {w: 1.6, gap: 3, slot: 'a', on: ts => { const w = weather(gDay(ts)), m = new Date(ts).getMonth(); return w.k === 'heat' || (w.k === 'sun' && m >= 5 && m <= 8); }, mk: R => ({a: evAnt(R, 'forage')}), idle: 'b',
    t: ['The ground will burn', 'Le sol va brûler'],
    p: ['The day will be scorching. At noon the others will hide, and the insects killed by the heat will lie in the open. {a} waits at the gate.', 'La journée sera brûlante. À midi, les autres se cacheront, et les insectes morts de chaleur resteront à découvert. {a} attend à la porte.'],
    a: {l: ['Go out at noon', 'Sortir à midi'], c: ['Risk: the heat kills', 'Risque : la chaleur tue'], h: 7}, b: {l: ['Wait for the evening', 'Attendre le soir'], c: ['Price: the best food will be gone', 'Prix : le meilleur sera parti'], h: 9},
    end(x, c, R, ctx) { if (c === 'b') { x.f = evGive(evFood(7)); return 'b'; } x.f = evGive(evFood(18)); evXp(x.a, 'forage', 1.2); if (R('o') < evP(0.62, ctx)) return 'a1'; x.d = evAnt(R, 'forage', x.a); const d = evThe(x.d); return d && antDie(d, 'heat', G.t) ? 'a0' : 'a1'; },
    r: {a1: ['{a} and the foragers ran from shade to shade. They brought back {f} food.', '{a} et les fourrageuses ont couru d’ombre en ombre. Elles rapportent {f} de nourriture.'], a0: ['They brought back {f} food, but {d} did not come home.', 'Elles rapportent {f} de nourriture, mais {d} n’est pas rentrée.'], b: ['In the cool of the evening, the foragers found {f} food.', 'À la fraîche, les fourrageuses ont trouvé {f} de nourriture.']}, good: {a1: 1, a0: -1, b: 0},
    real: ['Around the Mediterranean, some ants stop foraging long before the heat becomes dangerous. Others forage close to the temperature that would kill them, and lose many workers.', 'Autour de la Méditerranée, certaines fourmis cessent de récolter bien avant que la chaleur ne devienne dangereuse. D’autres récoltent tout près de la température qui les tuerait, et perdent beaucoup d’ouvrières.'], src: 'Cerdá, Retana et Cros, Functional Ecology (1998)'},
  cricket: {w: 0.9, gap: 8, on: () => workers() >= 8, mk: R => ({a: evAnt(R, 'nurse')}), idle: 'a',
    t: ['A guest in the nest', 'Une invitée dans le nid'],
    p: ['Something small taps {a} with its antennae, like a sister asking for food. It has no wings, it jumps, and it is not an ant.', 'Une petite chose tapote {a} de ses antennes, comme une sœur qui demande à manger. Elle n’a pas d’ailes, elle saute, et ce n’est pas une fourmi.'],
    a: {l: ['Chase it out', 'La chasser'], c: ['Risk: it runs off with food', 'Risque : elle file avec de la nourriture'], h: 2}, b: {l: ['Let it stay', 'La laisser rester'], c: ['Price: 6 food', 'Prix : 6 de nourriture'], need: {F: 6}, h: 6},
    end(x, c, R, ctx) { if (c === 'a') { if (R('o') < evP(0.6, ctx)) { evXp(x.a, 'fight', 0.6); return 'a1'; } x.f = evTake(4); return 'a0'; } x.new = G.coll.myrmecophilus ? 0 : 1; if (x.new) G.coll.myrmecophilus = {first: G.t, z: 'oak'}; return 'b'; },
    r: {a1: ['{a} caught it at the gate. It will not come back.', '{a} l’a rattrapée à la porte. Elle ne reviendra pas.'], a0: ['Too fast for {a}. It left with {f} food.', 'Trop rapide pour {a}. Elle est partie avec {f} de nourriture.'], b: ['It ate its share, and you had time to look at it closely: an ant cricket.', 'Elle a mangé sa part, et tu as eu le temps de la regarder de près : c’était un grillon des fourmilières.']}, good: {a1: 0, a0: -1, b: 1},
    real: ['Ant crickets are tiny wingless crickets that live in ant nests. They steal food from the ants, and can even beg for drops of it like a nestmate.', 'Les grillons des fourmilières sont de minuscules grillons sans ailes qui vivent dans les nids de fourmis. Ils volent leur nourriture, et peuvent même en quémander des gouttes comme une congénère.'], src: 'Hölldobler et Wilson, The Ants (1990), chapitre 13'},
  foreign: {w: 0.9, gap: 8, on: () => workers() >= 8 && broodCap(G.b.nursery) - G.brood.length >= 2, mk: R => ({a: evAnt(R, 'forage'), p: evPlace(R)}), idle: 'b',
    t: ['Cocoons without a nest', 'Des cocons sans nid'],
    p: ['{a} found cocoons {p}. Their colony is gone. They carry the smell of another queen, but something is moving inside.', '{a} a trouvé des cocons {p}. Leur colonie a disparu. Ils portent l’odeur d’une autre reine, mais quelque chose bouge à l’intérieur.'],
    a: {l: ['Adopt them', 'Les adopter'], c: ['Price: 8 food. Risk: mites', 'Prix : 8 de nourriture. Risque : des acariens'], need: {F: 8}, h: 5}, b: {l: ['Eat them', 'Les manger'], c: ['Price: ants you will never have', 'Prix : des fourmis que tu n’auras jamais'], h: 2},
    end(x, c, R, ctx) {
      if (c === 'b') { x.f = evGive(evFood(14)); return 'b'; }
      const ok = R('o') < evP(0.72, ctx); for (let i = 0; i < (ok ? 2 : 1); i++) G.brood.push({st: 'pupa', h: 10 + 5 * i, c: 'minor'});
      if (ok) return 'a1'; G.th.mites = G.t + 48 * HOUR; return 'a0';
    },
    r: {a1: ['{a} and the nurses carried two cocoons home. Two ants will emerge in the next few hours, and your nest will be theirs.', '{a} et les nourrices ont porté deux cocons au nid. Deux fourmis en sortiront dans les prochaines heures, et ton nid sera le leur.'], a0: ['Only one cocoon was alive, and it came with mites. Foraging slows down for two days.', 'Un seul cocon était vivant, et il est arrivé avec des acariens. La récolte ralentit pendant deux jours.'], b: ['A rich meal: {f} food.', 'Un repas riche : {f} de nourriture.']}, good: {a1: 1, a0: 0, b: 0},
    real: ['In carpenter ants, the smell of the nest is learned. Workers of different species raised together accept one another, and reject their own sisters raised by another queen.', 'Chez les fourmis charpentières, l’odeur du nid s’apprend. Des ouvrières d’espèces différentes élevées ensemble s’acceptent, et rejettent leurs propres sœurs élevées par une autre reine.'], src: 'Carlin et Hölldobler, Science (1983)'},
  prey: {w: 1.2, gap: 4, on: () => jobCount('forage') >= 1, mk: R => ({a: evAnt(R, 'forage'), p: evPlace(R)}), idle: 'b',
    t: ['A big catch', 'Une grosse prise'],
    p: ['{a} found a dead cricket {p}. It is far too heavy for her, and small big-headed ants are already on their way.', '{a} a trouvé un grillon mort {p}. Il est bien trop lourd pour elle, et de petites fourmis à grosse tête arrivent déjà.'],
    a: {l: ['Fetch the others', 'Aller chercher les autres'], c: ['Price: foraging down 30% for 4 hours. Risk: too late', 'Prix : 30 % de récolte en moins pendant 4 heures. Risque : arriver trop tard'], mod: [0.7, 4], h: 4}, b: {l: ['Cut off what she can carry', 'Découper ce qu’elle peut porter'], c: ['Price: the rest is for the others', 'Prix : le reste est pour les autres'], h: 2},
    end(x, c, R, ctx) { evXp(x.a, 'forage', 0.8); if (c === 'b') { x.f = evGive(evFood(6)); return 'b'; } bestSeen('pheidole', G.t); if (R('o') < evP(0.62, ctx)) { x.f = evGive(evFood(20)); return 'a1'; } x.f = evGive(evFood(3)); return 'a0'; },
    r: {a1: ['The group came back with the whole cricket: {f} food.', 'Le groupe est revenu avec le grillon entier : {f} de nourriture.'], a0: ['The big-headed ants had already covered the cricket. Your group came back with {f} food.', 'Les fourmis à grosse tête avaient déjà recouvert le grillon. Ton groupe revient avec {f} de nourriture.'], b: ['{a} made three trips, a piece of cricket in her jaws each time: {f} food.', '{a} a fait trois voyages, un morceau de grillon entre les mandibules : {f} de nourriture.']}, good: {a1: 1, a0: -1, b: 0},
    real: ['When a scout of Aphaenogaster senilis, a Mediterranean ant, finds a cricket, she goes back to fetch a group. On large prey, small species that arrive in numbers, such as Pheidole pallidula, often win.', 'Quand une éclaireuse d’Aphaenogaster senilis, une fourmi méditerranéenne, trouve un grillon, elle rentre chercher un groupe. Sur les grosses proies, les petites espèces qui arrivent en nombre, comme Pheidole pallidula, l’emportent souvent.'],
    src: 'Cerdá et al., Behavioral Ecology and Sociobiology (2009) · Cerdá, Retana et Cros, Oikos (1998)'},
  spy: {w: 0.9, gap: 7, on: () => jobCount('forage') >= 2, mk: R => ({a: evAnt(R, 'guard'), spy: R('spy') < 0.6 ? 1 : 0}), idle: 'b',
    t: ['One ant too many', 'Une fourmi de trop'],
    p: ['At the gate, {a} meets an ant carrying a dead worker. She taps her with her antennae. The answer comes, a little too slowly.', 'À la porte, {a} croise une fourmi qui porte une ouvrière morte. Elle la tapote de ses antennes. La réponse arrive, un peu trop lentement.'],
    a: {l: ['Check every ant', 'Contrôler tout le monde'], c: ['Price: foraging down 40% for 5 hours', 'Prix : 40 % de récolte en moins pendant 5 heures'], mod: [0.6, 5], h: 3}, b: {l: ['Let her through', 'La laisser passer'], c: ['Risk: it was not an ant', 'Risque : ce n’était pas une fourmi'], h: 4},
    end(x, c, R) {
      if (c === 'a') { if (!x.spy) return 'a0'; evXp(x.a, 'fight', 1.5); bestSeen('zodarion', G.t); return 'a1'; }
      if (!x.spy) return 'b1'; bestSeen('zodarion', G.t); x.d = evAnt(R, 'forage', x.a); const d = evThe(x.d); if (d && antDie(d, 'spider', G.t)) return 'b0'; if (d) antHurt(d, G.t); return 'b2';
    },
    r: {a1: ['It was a spider, hidden behind her catch. {a} and the guards drove her out.', 'C’était une araignée, cachée derrière sa prise. {a} et les gardes l’ont chassée.'], a0: ['{a} checked everyone. It was only a funeral.', '{a} a contrôlé tout le monde. Ce n’était qu’un enterrement.'], b1: ['It was only a funeral. The dead worker now lies far from the nest.', 'Ce n’était qu’un enterrement. La morte repose maintenant loin du nid.'],
      b0: ['It was a spider. {d} did not come home.', 'C’était une araignée. {d} n’est pas rentrée.'], b2: ['It was a spider. {d} got away from her, wounded.', 'C’était une araignée. {d} lui a échappé, blessée.']}, good: {a1: 1, a0: 0, b1: 0, b0: -1, b2: -1},
    real: ['Zodarion spiders hunt ants and deceive them. A spider carrying her catch taps the ants she meets with her front legs, then shows them the dead ant, and they let her pass.', 'Les araignées Zodarion chassent les fourmis et les trompent. Une araignée qui porte sa prise tapote les fourmis qu’elle croise avec ses pattes avant, puis leur montre la morte, et elles la laissent passer.'], src: 'Pekár et Král, Biological Journal of the Linnean Society (2002)'}
};

/* ---------- moteur : tirage du jour, choix, résultat ---------- */
/* effet passager d'un choix sur la récolte (forage) ou sur les forces de la reine (Q) */
const evMod = (k, ts) => G.evt ? G.evt.mod.filter(m => m.k === k && m.until > ts).reduce((p, m) => p * m.x, 1) : 1;
/* un événement tôt le matin (5 h à 7 h), parfois un second l'après-midi (15 h à 17 h) */
function evPlan(d) {
  const R = evR(d + '|ev'), fd = founding(), P = [];
  if (R('a') < (fd ? 1 : 0.85)) P.push({s: 'a', h: 5 + Math.floor(R('ah') * 3)});
  if (R('b') < (fd ? 0.5 : 0.4)) P.push({s: 'b', h: 15 + Math.floor(R('bh') * 3)});
  return P;
}
function evStart(ts, slot) {
  const d = gDay(ts), id = d + slot, R = evR(id), E = G.evt, fd = founding() ? 1 : 0;
  const L = Object.entries(EVENTS).filter(([k, v]) => (v.any || (v.fd || 0) === fd) && (!v.slot || v.slot === slot) && (!E.last[k] || diffDays(E.last[k], d) >= v.gap) && v.on(ts));
  if (!L.length) return false;
  const tot = L.reduce((s, [, v]) => s + v.w, 0); let x = R('k') * tot, k = L[L.length - 1][0];
  for (const [kk, v] of L) { x -= v.w; if (x <= 0) { k = kk; break; } }
  const b = slot === 'a' && E.plan.find(p => p.s === 'b' && !p.done);
  const exp = slot === 'a' ? Date.parse(d + 'T00:00:00') + (b ? b.h : 22) * HOUR : Date.parse(addDays(d, 1) + 'T05:00:00');
  E.cur = {id, k, at: ts, exp, x: EVENTS[k].mk ? EVENTS[k].mk(R) : {}}; E.last[k] = d;
  return true;
}
/* ce qui manque pour payer un choix : F nourriture, A acide, Q force de la reine */
function evLack(o) {
  const n = o.need || {};
  if (n.F && G.res.F < n.F) return 'F'; if (n.A && G.res.A < n.A) return 'A'; if (n.Q && G.f.Q < n.Q) return 'Q';
  return '';
}
function evChoose(c, ts, auto) {
  const E = G.evt, C = E && E.cur; if (!C) return {ok: false, why: 'gone'};
  const o = EVENTS[C.k][c], lack = evLack(o);
  if (lack && !auto) return {ok: false, why: lack};
  const n = o.need || {}; if (n.F) G.res.F = Math.max(0, G.res.F - n.F); if (n.A) G.res.A = Math.max(0, G.res.A - n.A); if (n.Q) fStrength(-n.Q);
  if (o.mod) E.mod.push({k: 'forage', x: o.mod[0], until: ts + o.mod[1] * HOUR});
  const end = G.t + Math.round((ts - G.t) / HOUR + o.h) * HOUR;              // l'heure annoncée est celle d'un pas du moteur : le résultat y est
  E.run.push({id: C.id, k: C.k, c, at: ts, end, x: C.x, ...(auto ? {auto: 1} : {})}); E.cur = null; if (!auto) E.n++;
  return {ok: true, end};
}
function evResolve(r, ts, ctx) {
  const V = EVENTS[r.k], o = V.end(r.x, r.c, evR(r.id), ctx || S.ctx);
  const q = {id: r.id, k: r.k, c: r.c, o, x: r.x, ts, g: V.good[o] || 0, ...(r.auto ? {auto: 1} : {})};
  G.evt.rep.unshift(q); if (G.evt.rep.length > 12) G.evt.rep.length = 12;
  gLog('ev', evTxt(V.t, r.x, 'en') + '. ' + evTxt(V.r[o], r.x, 'en'), evTxt(V.t, r.x, 'fr') + '. ' + evTxt(V.r[o], r.x, 'fr'), ts);
}
/* une heure de décisions : appelée par gTick, porte ouverte ou fermée */
function evTick(ts, ctx) {
  evInit(); if (typeof window !== 'undefined' && window.__evOff) return;      // tests des autres parties du jeu
  const E = G.evt, d = gDay(ts), hour = new Date(ts).getHours();
  for (const r of E.run.filter(r => ts >= r.end)) { E.run.splice(E.run.indexOf(r), 1); evResolve(r, ts, ctx); }
  E.mod = E.mod.filter(m => m.until > ts);
  if (E.d !== d) { E.d = d; E.plan = evPlan(d); }
  if (E.cur && ts >= E.cur.exp) evChoose(EVENTS[E.cur.k].idle, ts, true);
  if (hibOn(ts) || ts - (E.open || ts) > EV_LATE * HOUR) return;
  for (const p of E.plan.filter(p => !p.done && hour >= p.h)) { p.done = 1; if (!E.cur) evStart(ts, p.s); }
}
const evWaiting = () => !!(G && G.evt && G.evt.cur);

/* ---------- textes et cartes ---------- */
/* html : les matricules deviennent des boutons vers la fiche de la fourmi */
function evTxt(pair, x, lg, html) {
  const fr = (lg || lang()) === 'fr', e = s => html ? esc(s) : s, nm = id => !id ? (fr ? 'une ouvrière' : 'a worker') : html ? antBtn(id) : id;
  const V = {q: () => html ? `<b>${esc(G.name)}</b>` : G.name, a: () => nm(x.a), d: () => nm(x.d), p: () => (EV_AT[x.p || ''] || EV_AT[''])[fr ? 'fr' : 'en'], b: () => x.b, n: () => x.n || 0, f: () => x.f || 0};
  return e(pair[fr ? 1 : 0]).replace(/\{([a-z])\}/g, (m, k) => V[k] ? V[k]() : m).replace(/^./, m => m.toUpperCase());
}
const evP2 = (V, x) => typeof V.p === 'function' ? V.p(x) : V.p;
/* carte de la colonie : la décision à prendre, celles en cours, et les résultats pas encore lus */
function evCard() {
  const E = G && G.evt; if (!E) return '';
  let h = '';
  for (const r of E.rep.filter(r => !r.seen).slice(0, 2)) {
    const V = EVENTS[r.k];
    h += `<section class="card evres ${r.g > 0 ? 'good' : r.g < 0 ? 'bad' : ''}"><div class="pl">${t('ev_res')}${r.auto ? ' · ' + t('ev_auto') : ''}</div><h3>${evTxt(V.t, r.x, '', 1)}</h3><p class="muted small">${evTxt(V[r.c].l, r.x, '', 1)} · ${whenAt(r.ts)}</p>
      <p>${evTxt(V.r[r.o], r.x, '', 1)}${r.x.new ? ' ' + t('coll_new') : ''}</p><p class="small"><b>${t('best_real')}.</b> ${esc(V.real[lang() === 'fr' ? 1 : 0])}</p><p class="muted small"><b>${t('sources')}</b> · ${esc(V.src)}</p>
      <button class="btn small" data-act="evseen" data-id="${r.id}">${t('g_seen')}</button></section>`;
  }
  const C = E.cur;
  if (C) {
    const V = EVENTS[C.k], btn = c => { const o = V[c], k = evLack(o); return `<button class="btn evb" data-act="evgo" data-c="${c}"${k ? ' disabled' : ''}><b>${evTxt(o.l, C.x)}</b><span>${evTxt(o.c, C.x)}${k ? `<br><em class="ko">${t('ev_no_' + k)}</em>` : ''}</span></button>`; };
    h += `<section class="card ev"><div class="pl">${t('ev_t')}</div><h3>${evTxt(V.t, C.x, '', 1)}</h3><p>${evTxt(evP2(V, C.x), C.x, '', 1)}</p><div class="evbs">${btn('a')}${btn('b')}</div>
      <p class="muted small">${t('ev_until', whenAt(C.exp))}</p></section>`;
  }
  if (E.run.length) h += `<section class="card evrun">${E.run.map(r => `<p class="small"><b>${evTxt(EVENTS[r.k][r.c].l, r.x)}</b> · ${t('ev_run', whenAt(r.end))}</p>`).join('')}</section>`;
  return h;
}
/* journal : les dernières décisions */
function evHtml() {
  const E = G.evt; if (!E || !E.rep.length) return '';
  return `<h3>${t('ev_log')}</h3><ul class="log">${E.rep.map(r => { const V = EVENTS[r.k]; return `<li><span class="muted small">${pad(new Date(r.ts).getDate())}/${pad(new Date(r.ts).getMonth() + 1)} ${hm(r.ts)}</span> <b>${evTxt(V[r.c].l, r.x)}</b> ${evTxt(V.r[r.o], r.x)}</li>`; }).join('')}</ul>`;
}
