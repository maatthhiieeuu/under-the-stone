'use strict';
/* Under the Stone — exploration, carte du territoire, collection d'espèces, déménagement (version 2.5, cahier des charges
   « Chapitre I complet »). Porte ouverte et au moins 8 ouvrières : une équipe de 2 à 4 éclaireuses part explorer une zone
   autour du nid ; à son retour, nourriture, nouvelles zones, espèces pour la collection, parfois une perte.
   Les planches du monde se gagnent en anglais : chaque Field Note sur une fourmi d'ailleurs réussie ajoute sa planche. */
const EXP_MIN = 8;
const ZONES = [
  {id: 'thyme', x: 0.30, y: 0.28, h: 4, risk: 0.04, food: 12, finds: ['messor', 'lycaenid'], name: {en: 'Thyme patch', fr: 'Touffe de thym'}},
  {id: 'path', x: 0.58, y: 0.76, h: 4, risk: 0.07, food: 10, finds: ['tetramorium', 'myrmeleon'], name: {en: 'Edge of the path', fr: 'Bord du sentier'}},
  {id: 'wall', x: 0.76, y: 0.24, h: 5, risk: 0.06, food: 8, finds: ['crematogaster', 'zodarion'], name: {en: 'Old dry-stone wall', fr: 'Vieux muret de pierres sèches'}},
  {id: 'meadow', x: 0.12, y: 0.50, h: 6, risk: 0.05, food: 15, finds: ['lycaenid', 'lasius'], name: {en: 'Dry meadow', fr: 'Pelouse sèche'}},
  {id: 'oak', x: 0.22, y: 0.80, h: 6, risk: 0.05, food: 14, site: 'oak', finds: ['crematogaster', 'myrmecophilus'], name: {en: 'Holm oak roots', fr: 'Racines du chêne vert'}},
  {id: 'rocks', x: 0.52, y: 0.08, h: 7, risk: 0.09, food: 9, site: 'stone', finds: ['cursor', 'messor'], name: {en: 'Sunny rock field', fr: 'Pierrier ensoleillé'}},
  {id: 'stream', x: 0.90, y: 0.56, h: 8, risk: 0.08, food: 16, site: 'stream', finds: ['lasius', 'pheidole'], name: {en: 'Stream bank', fr: 'Bord du ruisseau'}},
  {id: 'pine', x: 0.84, y: 0.90, h: 9, risk: 0.10, food: 12, finds: ['paussus', 'pheidole'], name: {en: 'Pine litter', fr: 'Litière de pins'}}
];
const NEST_XY = [0.50, 0.48];
/* planches de la collection : espèces trouvées autour du nid, et planches du monde gagnées en anglais (fn = Field Note) */
const COLL = {
  messor: {g: 'local', lat: 'Messor barbarus', name: {en: 'Harvester ant', fr: 'Fourmi moissonneuse'},
    t: {en: 'A Mediterranean ant that collects seeds and stores them in underground granaries. Its big-headed workers crush the seeds into food for the colony.',
      fr: 'Une fourmi méditerranéenne qui récolte des graines et les stocke dans des greniers souterrains. Ses ouvrières à grosse tête broient les graines pour nourrir la colonie.'}, src: 'AntWiki, Messor barbarus'},
  crematogaster: {g: 'local', lat: 'Crematogaster scutellaris', name: {en: 'Acrobat ant', fr: 'Fourmi acrobate'},
    t: {en: 'It raises its heart-shaped abdomen over its back when it is disturbed. Around the Mediterranean it often nests in the wood or bark of trees, such as cork oaks.',
      fr: 'Elle relève son abdomen en forme de cœur au-dessus de son dos quand on la dérange. Autour de la Méditerranée, elle niche souvent dans le bois ou l’écorce des arbres, comme les chênes-lièges.'}, src: 'AntWiki, Crematogaster scutellaris'},
  cursor: {g: 'local', lat: 'Cataglyphis cursor', name: {en: 'Running desert ant', fr: 'Fourmi coureuse'},
    t: {en: 'A fast, heat-loving ant of dry and sunny places in southern Europe. It forages alone during the hottest hours, when many of its predators hide.',
      fr: 'Une fourmi rapide qui aime la chaleur, dans les lieux secs et ensoleillés du sud de l’Europe. Elle récolte seule aux heures les plus chaudes, quand beaucoup de ses prédateurs se cachent.'}, src: 'AntWiki, Cataglyphis cursor'},
  lasius: {g: 'local', lat: 'Lasius niger', name: {en: 'Black garden ant', fr: 'Fourmi noire des jardins'},
    t: {en: 'One of the most common ants in Europe. It tends aphids on plants, and its queens can live for decades: a queen kept in a laboratory lived almost 29 years.',
      fr: 'L’une des fourmis les plus communes d’Europe. Elle élève des pucerons sur les plantes, et ses reines peuvent vivre des décennies : une reine gardée en laboratoire a vécu presque 29 ans.'}, src: 'AntWiki, Lasius niger · Hölldobler et Wilson, The Ants (1990)'},
  myrmecophilus: {g: 'local', lat: 'Myrmecophilus acervorum', name: {en: 'Ant cricket', fr: 'Grillon des fourmilières'},
    t: {en: 'A tiny wingless cricket that lives inside ant nests. It steals food from the ants and can even beg for drops of food like a nestmate.',
      fr: 'Un minuscule grillon sans ailes qui vit dans les fourmilières. Il vole la nourriture des fourmis et peut même quémander des gouttes de nourriture comme une congénère.'}, src: 'Hölldobler et Wilson, The Ants (1990), chapitre 13'},
  lycaenid: {g: 'local', lat: 'Lycaenidae', name: {en: 'Blue butterfly caterpillar', fr: 'Chenille d’azuré'},
    t: {en: 'Many caterpillars of blue butterflies offer ants sugary droplets from a special gland. In return, the ants protect them from parasites and predators.',
      fr: 'Beaucoup de chenilles d’azurés offrent aux fourmis des gouttelettes sucrées produites par une glande spéciale. En échange, les fourmis les protègent des parasites et des prédateurs.'}, src: 'Pierce et al. (2002), Annual Review of Entomology'},
  paussus: {g: 'local', lat: 'Paussus favieri', name: {en: 'Ant-nest beetle', fr: 'Paussus, le coléoptère des fourmilières'},
    t: {en: 'A beetle with strange swollen antennae that lives in nests of Pheidole pallidula, in Spain and North Africa. It uses chemical secretions, and even imitates the ants’ sounds, to be accepted.',
      fr: 'Un coléoptère aux étranges antennes renflées qui vit dans les nids de Pheidole pallidula, en Espagne et en Afrique du Nord. Il utilise des sécrétions chimiques, et imite même les sons des fourmis, pour être accepté.'}, src: 'Di Giulio et al. (2015), PLoS ONE'},
  linepithema: {g: 'world', fn: 'fn36', lat: 'Linepithema humile', name: {en: 'Argentine ant', fr: 'Fourmi d’Argentine'},
    t: {en: 'Its European supercolony stretches about 6,000 km, from Italy to the Atlantic coast of Spain.', fr: 'Sa supercolonie européenne s’étend sur environ 6 000 km, de l’Italie à la côte atlantique de l’Espagne.'}, src: 'Giraud et al. (2002), PNAS'},
  odontomachus: {g: 'world', fn: 'fn38', lat: 'Odontomachus bauri', name: {en: 'Trap-jaw ant', fr: 'Fourmi à mâchoires-pièges'},
    t: {en: 'Its jaws snap shut at 35 to 64 metres per second.', fr: 'Ses mâchoires se referment à 35 à 64 mètres par seconde.'}, src: 'Patek et al. (2006), PNAS'},
  fortis: {g: 'world', fn: 'fn40', lat: 'Cataglyphis fortis', name: {en: 'Salt-pan desert ant', fr: 'Fourmi des chotts'},
    t: {en: 'It finds its way home in the Sahara by counting its steps.', fr: 'Elle retrouve son nid dans le Sahara en comptant ses pas.'}, src: 'Wittlinger, Wehner et Wolf (2006), Science'},
  oecophylla: {g: 'world', fn: 'fn42', lat: 'Oecophylla smaragdina', name: {en: 'Weaver ant', fr: 'Fourmi tisserande'},
    t: {en: 'Workers glue leaves together with silk made by their larvae.', fr: 'Les ouvrières collent les feuilles avec la soie de leurs larves.'}, src: 'Hölldobler et Wilson, The Ants (1990)'},
  myrmecocystus: {g: 'world', fn: 'fn44', lat: 'Myrmecocystus mimicus', name: {en: 'Honeypot ant', fr: 'Fourmi à miel'},
    t: {en: 'Living food stores, the repletes, hang from the ceiling of the nest.', fr: 'Des réserves vivantes, les réplètes, pendent au plafond du nid.'}, src: 'AntWiki, Myrmecocystus'},
  eciton: {g: 'world', fn: 'fn46', lat: 'Eciton burchellii', name: {en: 'Army ant', fr: 'Fourmi légionnaire'},
    t: {en: 'Its nest is a bivouac made of the workers’ own bodies.', fr: 'Son nid est un bivouac fait du corps des ouvrières.'}, src: 'AntWiki, Eciton burchellii'},
  atta: {g: 'world', fn: 'fn48', lat: 'Atta cephalotes', name: {en: 'Leafcutter ant', fr: 'Fourmi coupeuse de feuilles'},
    t: {en: 'It grows a fungus on the leaves it cuts, and eats the fungus.', fr: 'Elle cultive un champignon sur les feuilles qu’elle découpe, et mange le champignon.'}, src: 'Hölldobler et Wilson, The Leafcutter Ants (2010)'},
  solenopsis: {g: 'world', fn: 'fn50', lat: 'Solenopsis invicta', name: {en: 'Fire ant', fr: 'Fourmi de feu'},
    t: {en: 'During floods, workers build a living raft with their bodies.', fr: 'Pendant les inondations, les ouvrières construisent un radeau vivant avec leur corps.'}, src: 'Mlot, Tovey et Hu (2011), PNAS'}
};

/* ---------- zones accessibles et équipes ---------- */
const zoneById = id => ZONES.find(z => z.id === id);
const zoneSeen = id => !!(G.exp.zones && G.exp.zones[id]);
function zonesOpen() { const n = ZONES.filter(z => zoneSeen(z.id)).length; return ZONES.filter((z, i) => zoneSeen(z.id) || i < n + 2); }
const teamMax = () => Math.max(2, Math.min(4, Math.floor(workers() / 6)));
function expCan() {
  if (founding()) return {ok: false, why: 'found'};
  if (workers() < EXP_MIN) return {ok: false, why: 'w'};
  if (hibOn()) return {ok: false, why: 'hib'};
  if (G.exp.cur) return {ok: false, why: 'busy'};
  return {ok: true};
}
function expHours(z) { return z.h * (1 - 0.08 * rankIdx('explore')) * (G.site === 'stream' && z.id === 'stream' ? 0.7 : 1); }
function expStart(id, team) {
  const k = expCan(); if (!k.ok) return k;
  const z = zoneById(id); if (!z || !zonesOpen().includes(z)) return {ok: false, why: 'zone'};
  team = Math.max(2, Math.min(teamMax(), team || 2));
  const now = gNow(), food = 2 * team;
  if (G.res.F < food) return {ok: false, why: 'F'};
  G.res.F -= food;
  const ants = typeof antsTeam === 'function' ? antsTeam(team) : [];      // les meilleures exploratrices partent (version 2.6)
  G.exp.cur = {id: rid(), z: id, team, start: now, end: now + expHours(z) * HOUR, ants};
  if (typeof antsAssign === 'function') antsAssign();
  const who = ants.length ? ` (${ants.join(', ')})` : '';
  gLog('exp', `${team} scouts${who} set off towards: ${z.name.en.toLowerCase()}.`, `${team} éclaireuses${who} partent vers : ${z.name.fr.toLowerCase()}.`, now);
  return {ok: true};
}
/* retour d'expédition : appelé à chaque mise à jour ; le résultat est tiré d'avance (reproductible) */
function expResolve() {
  const C = G.exp && G.exp.cur; if (!C || gNow() < C.end) return null;
  const z = zoneById(C.z), R = k => h01(G.created + '|' + C.id + '|' + k), first = !zoneSeen(z.id);
  const r = {id: C.id, z: z.id, team: C.team, ts: C.end, first, find: null, F: 0, lost: 0};
  const notYet = z.finds.filter(f => COLL[f] ? !G.coll[f] : !(G.best[f] && G.best[f].n));
  if (notYet.length && (first || R('f') < 0.5)) r.find = notYet[0];
  else if (!first && R('g') < 0.25) r.find = z.finds[Math.floor(R('h') * z.finds.length)];
  r.F = Math.round(z.food * (0.6 + 0.2 * C.team) * wxNow(C.end).act);
  G.res.F = Math.min(foodCap(), G.res.F + r.F);
  const tl = C.ants && C.ants.length && typeof antsInit === 'function' ? (G.ants || []).filter(a => C.ants.includes(a.id)).reduce((s, a) => s + antRankIdx(a, 'explore'), 0) / C.ants.length : 0;
  if (R('l') < z.risk * (1 - 0.1 * rankIdx('explore')) * (1 - 0.08 * tl)) { r.lost = loseWorkers(1, C.ants && C.ants.length ? {team: C.ants} : 'foragers', 'exp'); if (r.lost && ANTS_LAST.length) r.fallen = ANTS_LAST.slice(); }
  if (typeof antsBack === 'function') antsBack((C.ants || []).filter(x => !(r.fallen || []).includes(x)), first, C.end);
  if (r.find) { if (COLL[r.find]) { if (!G.coll[r.find]) G.coll[r.find] = {first: C.end, z: z.id}; } else bestSeen(r.find, C.end); }
  const zs = G.exp.zones[z.id] || (G.exp.zones[z.id] = {first: C.end, n: 0}); zs.n++;
  G.xp.explore = (G.xp.explore || 0) + 8 * C.team;
  G.exp.log.unshift(r); if (G.exp.log.length > 20) G.exp.log.length = 20; G.exp.cur = null; G.exp.unseen = (G.exp.unseen || 0) + 1;
  const fn = r.find ? (COLL[r.find] ? COLL[r.find] : BEST[r.find]) : null, nm = fn ? (fn.name.en || fn.name) : '';
  gLog('exp', `The scouts are back from ${z.name.en.toLowerCase()}: +${r.F} food${fn ? ', new find: ' + nm : ''}${r.lost ? ', one scout lost' + (r.fallen ? ' (' + r.fallen.join(', ') + ')' : '') : ''}.`,
    `Les éclaireuses reviennent de ${z.name.fr.toLowerCase()} : +${r.F} de nourriture${fn ? ', nouvelle trouvaille : ' + (fn.name.fr || nm) : ''}${r.lost ? ', une éclaireuse perdue' + (r.fallen ? ' (' + r.fallen.join(', ') + ')' : '') : ''}.`, C.end);
  return r;
}
/* planches du monde : gagnées en réussissant la Field Note correspondante */
function collWorld() { for (const [k, c] of Object.entries(COLL)) if (c.fn && G.lessons[c.fn] && G.lessons[c.fn].pass && !G.coll[k]) G.coll[k] = {first: gNow(), fn: c.fn}; }

/* ---------- déménagement vers un autre site du territoire ---------- */
const RELOC = {P: 60, F: 40, w: 20, days: 30};
function relocCan(id) {
  const z = zoneById(id);
  if (!z || !z.site || !zoneSeen(z.id)) return {ok: false, why: 'zone'};
  if (z.site === G.site) return {ok: false, why: 'same'};
  if (founding() || hibOn()) return {ok: false, why: 'found'};
  if (workers() < RELOC.w) return {ok: false, why: 'w'};
  if (G.exp.cur) return {ok: false, why: 'busy'};
  if (G.reloc && gNow() - G.reloc.ts < RELOC.days * 24 * HOUR) return {ok: false, why: 'recent'};
  if (G.res.P < RELOC.P) return {ok: false, why: 'P'};
  if (G.res.F < RELOC.F) return {ok: false, why: 'F'};
  return {ok: true};
}
function relocate(id) {
  const k = relocCan(id); if (!k.ok) return k;
  const z = zoneById(id), now = gNow(), from = G.site;
  G.res.P -= RELOC.P; G.res.F -= RELOC.F; G.site = z.site; G.reloc = {ts: now, from, to: z.site, until: now + 24 * HOUR};
  gLog('reloc', `The colony moves house: workers carry the brood and the queen walks to ${z.name.en.toLowerCase()}.`,
    `La colonie déménage : les ouvrières portent le couvain et la reine marche jusqu’à ${z.name.fr.toLowerCase()}.`, now);
  return {ok: true};
}
const moving = ts => !!(G.reloc && (ts || gNow()) < G.reloc.until);

/* ---------- vues ---------- */
function expCard() {
  if (founding() || workers() < EXP_MIN) return '';
  const C = G.exp.cur;
  if (C) {
    const z = zoneById(C.z), pct = Math.min(1, (gNow() - C.start) / (C.end - C.start));
    return `<section class="card exp"><h3>${t('exp_t')}</h3><p>${t('exp_away', C.team, esc(L(z.name)))}</p><div class="prog thin"><i style="width:${Math.round(pct * 100)}%"></i></div>
      <p class="muted small">${t('exp_back', dur(C.end - gNow()))}</p></section>`;
  }
  const last = G.exp.log[0];
  return `<section class="card exp"><h3>${t('exp_t')}</h3><p class="muted small">${t('exp_d')}</p>
    ${last && G.exp.unseen ? `<p class="small">${expLine(last)}</p>` : ''}<button class="btn primary wide" data-act="map">${t('exp_go')}</button></section>`;
}
function expLine(r) {
  const z = zoneById(r.z), f = r.find ? (COLL[r.find] || BEST[r.find]) : null;
  return t('exp_res', esc(L(z.name)), r.F) + (f ? ' · ' + t('exp_find', esc(L(f.name))) : '') + (r.lost ? ' · ' + t('exp_lost') : '');
}
function mapBtn() { return `<button class="btn" data-act="map">${t('map_t')}</button><button class="btn" data-act="coll">${t('coll_t')}</button>`; }
function pageMap() {
  const P = S.over, open = zonesOpen(), sel = P.z ? zoneById(P.z) : null, W = 340, H = 300, k = expCan();
  G.exp.unseen = 0;
  const pos = z => [Math.round(20 + z.x * (W - 40)), Math.round(20 + z.y * (H - 40))], N = [Math.round(20 + NEST_XY[0] * (W - 40)), Math.round(20 + NEST_XY[1] * (H - 40))];
  const trails = ZONES.filter(z => zoneSeen(z.id)).map(z => { const [x, y] = pos(z); return `<path d="M${N[0]} ${N[1]} Q ${(N[0] + x) / 2 + 12} ${(N[1] + y) / 2 - 10} ${x} ${y}" class="trail"/>`; }).join('');
  const dots = open.map(z => { const [x, y] = pos(z), seen = zoneSeen(z.id), on = sel && sel.id === z.id;
    return `<g class="zone ${seen ? 'seen' : 'new'} ${on ? 'on' : ''}" data-act="mapz" data-id="${z.id}"><circle class="hit" cx="${x}" cy="${y}" r="24"/><circle cx="${x}" cy="${y}" r="${on ? 17 : 14}"/><text x="${x}" y="${y + 4}">${seen ? (z.site ? '⌂' : '✓') : '?'}</text>
      <text class="lab" x="${x}" y="${y + (y > H - 40 ? -22 : 28)}">${esc(seen ? L(z.name) : t('map_unk'))}</text></g>`; }).join('');
  const exp = G.exp.cur ? (() => { const z = zoneById(G.exp.cur.z), [x, y] = pos(z), p = Math.min(1, (gNow() - G.exp.cur.start) / (G.exp.cur.end - G.exp.cur.start)), q = p < 0.5 ? p * 2 : 2 - p * 2;
    return `<circle class="team" cx="${Math.round(N[0] + (x - N[0]) * q)}" cy="${Math.round(N[1] + (y - N[1]) * q)}" r="5"/>`; })() : '';
  let det = `<p class="muted">${t('map_tap')}</p>`;
  if (sel) {
    const seen = zoneSeen(sel.id), zs = G.exp.zones[sel.id], team = Math.max(2, Math.min(teamMax(), P.team || 2)), rk = relocCan(sel.id);
    const found = sel.finds.filter(f => COLL[f] ? G.coll[f] : G.best[f] && G.best[f].n).map(f => esc(L((COLL[f] || BEST[f]).name)));
    det = `<h2>${seen ? esc(L(sel.name)) : t('map_unk')}</h2><p class="small">${t('zone_info', Math.round(expHours(sel) * 10) / 10, Math.round(sel.risk * 100))}${seen ? ' · ' + t('zone_n', zs.n) : ''}</p>
      ${found.length ? `<p class="small">${t('zone_found', found.join(', '))}</p>` : ''}
      ${k.ok ? `<div class="teamsel"><span>${t('team')}</span>${[2, 3, 4].map(n => `<button class="btn small ${n === team ? 'primary' : ''}" data-act="mapteam" data-n="${n}" ${n > teamMax() ? 'disabled' : ''}>${n}</button>`).join('')}</div>
        <button class="btn primary wide" data-act="expgo" data-id="${sel.id}">${t('exp_send', team, 2 * team)}</button>` : `<p class="muted small">${t('exp_why_' + k.why)}</p>`}
      ${sel.site && seen && sel.site !== G.site ? `<div class="reloc"><h3>${t('reloc_t')}</h3><p class="small">${t('reloc_d', esc(L(SITES[sel.site].name)), RELOC.P, RELOC.F)}</p>
        ${rk.ok ? `<button class="btn wide" data-act="reloc" data-id="${sel.id}">${S.conf === 'reloc' ? t('reloc_conf') : t('reloc_btn')}</button>` : `<p class="muted small">${t('reloc_why_' + rk.why, RELOC.w, RELOC.days)}</p>`}</div>` : ''}${typeof herdZoneHtml === 'function' ? herdZoneHtml(sel) : ''}`;
  }
  const log = G.exp.log.slice(0, 5).map(r => `<li>${expLine(r)}</li>`).join('');
  return `<div class="pl">${t('map_t')}</div><h1>${t('map_h')}</h1>
    <svg class="tmap" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t('map_t'))}"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="8" class="bg"/>${trails}
      <g class="nest"><circle cx="${N[0]}" cy="${N[1]}" r="16"/><text x="${N[0]}" y="${N[1] + 5}">♛</text><text class="lab" x="${N[0]}" y="${N[1] + 30}">${esc(G.name)}</text></g>${dots}${exp}</svg>
    <div class="mapdet">${det}</div>${log ? `<h3>${t('exp_log')}</h3><ul class="small">${log}</ul>` : ''}
    <button class="btn wide" data-act="closeover">${t('continue')}</button>`;
}
function pageColl() {
  collWorld();
  const P = S.over, sel = P.id ? COLL[P.id] : null, kept = new Set(((S.st.kept || {}).coll) || []);
  if (sel) {
    const c = G.coll[P.id];
    return `<div class="pl">${t('coll_t')}</div><h1>${esc(L(sel.name))}</h1><p class="lat">${esc(sel.lat)}</p><p class="lesson">${esc(L(sel.t))}</p>
      <p class="muted small">${c && c.z ? t('coll_where', esc(L(zoneById(c.z).name))) : c && c.fn ? t('coll_fn', c.fn.slice(2)) : ''}</p>
      <p class="muted small"><b>${t('sources')}</b> · ${esc(sel.src)}</p><button class="btn wide" data-act="collid" data-id="">${t('back')}</button>`;
  }
  const tile = ([k, c]) => { const got = !!G.coll[k] || kept.has(k);
    return got ? `<button class="entry" data-act="collid" data-id="${k}"><span class="pl">${c.g === 'world' ? '🌍' : '✦'}</span><b>${esc(L(c.name))}</b><i>${esc(c.lat)}</i></button>`
      : `<div class="entry off"><span class="pl">?</span><b>${t('coll_unk')}</b><i>${c.g === 'world' ? t('coll_hint_w', c.fn.slice(2)) : t('coll_hint_l')}</i></div>`; };
  const loc = Object.entries(COLL).filter(([, c]) => c.g === 'local'), wor = Object.entries(COLL).filter(([, c]) => c.g === 'world');
  const n = Object.keys(COLL).filter(k => G.coll[k] || kept.has(k)).length;
  return `<div class="pl">${t('coll_t')}</div><h1>${t('coll_h')}</h1><p class="muted">${t('coll_d', n, Object.keys(COLL).length)}</p>
    <h3>${t('coll_local')}</h3>${loc.map(tile).join('')}<h3>${t('coll_world')}</h3>${wor.map(tile).join('')}
    <button class="btn wide" data-act="closeover">${t('continue')}</button>`;
}
