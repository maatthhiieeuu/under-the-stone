'use strict';
/* Under the Stone — contenu du monde (version 2.4) : bestiaire, chambre d'hivernage.
   Chaque fait naturaliste est vérifié et sourcé (ENF-04). Forces et faiblesses : règles du jeu, dites comme telles. */

/* ---------- chambre d'hivernage ---------- */
BUILDINGS.deep = {
  name: {en: 'Winter Chamber', fr: 'Chambre d’hivernage'}, max: 1, cost: [35, 25], hours: 8,
  effect: {en: () => 'Lets the colony rest for 7 to 10 days, between December and March.', fr: () => 'Permet à la colonie de se reposer 7 à 10 jours, entre décembre et mars.'},
  note: {en: 'In winter, ants of temperate climates slow down: the queen stops laying and the larvae stop growing until spring. This pause is called diapause.',
    fr: 'En hiver, les fourmis des climats tempérés ralentissent : la reine cesse de pondre et les larves cessent de grandir jusqu’au printemps. Cette pause s’appelle la diapause.'}
};
BUILD_ORDER.push('deep');

/* ---------- bestiaire ---------- */
const BEST = {
  zodarion: {latin: 'Zodarion sp.', kind: 'spider', img: 'img/game/spider.webp',
    name: {en: 'Zodarion, the ant-hunter', fr: 'Zodarion, la chasseuse de fourmis'},
    str: {en: 'Picks off lone foragers at dusk.', fr: 'Attrape les fourrageuses isolées au crépuscule.'},
    weak: {en: 'Guards near the trail cut its catch.', fr: 'Des gardes près de la piste réduisent ses prises.'},
    text: {en: ['A small spider that eats almost only ants. It bites, retreats to a safe distance and waits until its victim stops moving.'],
      fr: ['Une petite araignée qui ne mange presque que des fourmis. Elle mord, recule à distance de sécurité et attend que sa victime ne bouge plus.']},
    src: ['Pekár et al., études sur les Zodarion (Journal of Animal Ecology 2012)']},
  pheidole: {latin: 'Pheidole pallidula (Nylander, 1849)', kind: 'ant', tint: '#b07a3c', scale: 0.55,
    name: {en: 'The pale big-headed ant', fr: 'La fourmi à grosse tête'},
    str: {en: 'Comes in large numbers; its soldiers have huge heads and strong jaws.', fr: 'Arrive en nombre ; ses soldats ont une tête énorme et des mâchoires puissantes.'},
    weak: {en: 'Small: your majors and a volley of formic acid break its columns.', fr: 'Petite : tes majors et une salve d’acide formique brisent ses colonnes.'},
    text: {en: ['A common ant of the western Mediterranean, from Italy to Spain and North Africa, living in warm open places, scrub and roadsides.',
      'Its workers come in two sizes: tiny minors and big-headed soldiers. They recruit nestmates in mass to food, and are known as aggressive and dominant in Mediterranean ant communities.',
      'In a famous experiment, colonies that sensed a foreign colony of their own species raised more soldiers.'],
      fr: ['Une fourmi commune de la Méditerranée occidentale, de l’Italie à l’Espagne et à l’Afrique du Nord, qui vit dans les lieux chauds et ouverts, la garrigue et les bords de route.',
      'Ses ouvrières ont deux tailles : de minuscules minors et des soldats à grosse tête. Elles recrutent en masse vers la nourriture et passent pour agressives et dominantes dans les communautés de fourmis méditerranéennes.',
      'Dans une expérience célèbre, des colonies qui percevaient une colonie étrangère de leur espèce élevaient plus de soldats.']},
    src: ['AntWiki, Pheidole pallidula', 'Passera, Roncin, Kaufmann et Keller, Nature 1996 (production de soldats)', 'AntScout, Pheidole pallidula']},
  tetramorium: {latin: 'Tetramorium sp.', kind: 'ant', tint: '#5b3a22', scale: 0.5,
    name: {en: 'The pavement ant', fr: 'La fourmi des trottoirs'},
    str: {en: 'Fights in dense masses for every centimetre of ground.', fr: 'Se bat en masses serrées pour chaque centimètre de terrain.'},
    weak: {en: 'Battles end quickly: hold the gallery and it gives up.', fr: 'Ses batailles finissent vite : tiens la galerie et elle renonce.'},
    text: {en: ['Small brown ants that nest under stones and in lawns, very common in Europe.',
      'Neighbouring colonies defend their territory: in spring, when colonies set their borders, huge battles break out, sometimes leaving thousands of dead ants.',
      'Most of these “ant wars” are settled within a few hours.'],
      fr: ['De petites fourmis brunes qui nichent sous les pierres et dans les pelouses, très communes en Europe.',
      'Les colonies voisines défendent leur territoire : au printemps, quand elles fixent leurs frontières, d’immenses batailles éclatent et laissent parfois des milliers de fourmis mortes.',
      'La plupart de ces « guerres de fourmis » se règlent en quelques heures.']},
    src: ['AntWiki, Tetramorium immigrans', 'Ohio State University, BYGL « Ant Wars »', 'UC IPM, pavement ant']},
  myrmeleon: {latin: 'Myrmeleon (Neuroptera)', kind: 'insect',
    name: {en: 'The antlion', fr: 'Le fourmilion'},
    str: {en: 'Waits unseen at the bottom of a sand funnel.', fr: 'Attend, invisible, au fond d’un entonnoir de sable.'},
    weak: {en: 'Only on sandy soil; foragers that travel in groups lose fewer workers.', fr: 'Seulement en terrain sableux ; des fourrageuses en groupe perdent moins d’ouvrières.'},
    text: {en: ['The antlion is the larva of an insect related to lacewings. It digs a cone-shaped pit in loose sand by walking backwards in circles and flicking sand away with its head.',
      'It buries itself at the bottom with only its jaws showing. An ant that slides in is seized, injected with venom and enzymes, and sucked dry. If it tries to climb out, the antlion throws sand at it.',
      'The adults look like small dragonflies and live only about a month.'],
      fr: ['Le fourmilion est la larve d’un insecte proche des chrysopes. Il creuse un entonnoir dans le sable meuble en tournant à reculons et en projetant le sable d’un coup de tête.',
      'Il s’enterre au fond, seules ses mâchoires dépassent. La fourmi qui glisse est saisie, reçoit venin et enzymes, puis est vidée. Si elle tente de remonter, le fourmilion lui lance du sable.',
      'Les adultes ressemblent à de petites libellules et ne vivent qu’environ un mois.']},
    src: ['University of Florida IFAS, antlions', 'Missouri Department of Conservation, antlion larvae', 'CU Boulder, « An ingenious predator digs pit traps » (2017)']},
  metarhizium: {latin: 'Metarhizium (Hypocreales)', kind: 'fungus',
    name: {en: 'Insect-killing mould', fr: 'La moisissure tueuse d’insectes'},
    str: {en: 'Spreads in damp chambers and kills brood.', fr: 'Se répand dans les chambres humides et tue le couvain.'},
    weak: {en: 'Formic acid and a clean midden stop it.', fr: 'L’acide formique et un dépotoir propre l’arrêtent.'},
    text: {en: ['Metarhizium is a soil fungus whose spores infect insects through the skin.',
      'Ants fight it together: they groom exposed nestmates to remove spores, and garden ants were shown to take formic acid from their poison gland into the mouth and spread it on their brood, which stops the spores from growing.',
      'Biologists call this collective protection “social immunity”.'],
      fr: ['Metarhizium est un champignon du sol dont les spores infectent les insectes à travers la peau.',
      'Les fourmis le combattent ensemble : elles toilettent les sœurs exposées pour enlever les spores, et l’on a montré que des fourmis des jardins prennent dans leur bouche l’acide formique de leur glande à venin et l’étalent sur le couvain, ce qui empêche les spores de germer.',
      'Les biologistes appellent cette protection collective « immunité sociale ».']},
    src: ['Tragust et al., Current Biology 2013', 'Konrad et al., PLOS Biology 2012']},
  mites: {latin: 'Acari', kind: 'mite',
    name: {en: 'Nest mites', fr: 'Les acariens du nid'},
    str: {en: 'Ride on workers and steal food: foraging slows for three days.', fr: 'Montent sur les ouvrières et volent de la nourriture : la récolte ralentit trois jours.'},
    weak: {en: 'A well-kept midden makes them rarer.', fr: 'Un dépotoir bien tenu les rend plus rares.'},
    text: {en: ['Many mites live in ant nests. Some ride on the workers themselves: Antennophorus, for example, clings to garden ants and takes food when they exchange it mouth to mouth.'],
      fr: ['Beaucoup d’acariens vivent dans les fourmilières. Certains voyagent sur les ouvrières elles-mêmes : Antennophorus, par exemple, s’accroche aux fourmis des jardins et prend de la nourriture quand elles se la passent de bouche à bouche.']},
    src: ['Hölldobler et Wilson, The Ants (1990), chapitre 13', 'AntWiki, Mites']}
};
