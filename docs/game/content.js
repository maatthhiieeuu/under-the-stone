'use strict';
/* Under the Stone — contenu du jeu (chapitre 1). Textes en anglais, traduction française en regard.
   Les faits naturalistes viennent de sources vérifiées (voir GUIDE.*.src). La magie viendra plus tard, et sera dite. */

const GAME_START = '2026-12-15';

/* ---------- bâtiments ---------- */
const BUILDINGS = {
  royal: {
    name: {en: 'Royal Chamber', fr: 'Chambre royale'}, max: 3, cost: [40, 30], hours: 6,
    effect: {en: lv => `The queen lays up to ${2 + lv} eggs on each English day.`, fr: lv => `La reine pond jusqu’à ${2 + lv} œufs chaque jour d’anglais.`},
    note: {en: 'A colony of Camponotus cruentatus has a single queen. She may live for many years; everything depends on her.',
      fr: 'Une colonie de Camponotus cruentatus n’a qu’une seule reine. Elle peut vivre de nombreuses années : tout dépend d’elle.'}
  },
  nursery: {
    name: {en: 'Nursery', fr: 'Pouponnière'}, max: 3, cost: [30, 20], hours: 4,
    effect: {en: lv => `Room for ${broodCap(lv)} brood. Larvae grow ${lv * 10}% faster.`, fr: lv => `Place pour ${broodCap(lv)} couvains. Les larves grandissent ${lv * 10} % plus vite.`},
    note: {en: 'Nurses sort the brood by stage and carry it to the chambers with the best warmth and moisture.',
      fr: 'Les nourrices trient le couvain par stade et le portent dans les chambres où la chaleur et l’humidité conviennent le mieux.'}
  },
  gate: {
    name: {en: 'Foragers’ Gate', fr: 'Porte des fourrageuses'}, max: 3, cost: [30, 20], hours: 5,
    effect: {en: lv => `Foragers bring back ${Math.round(lv * 25)}% more food.`, fr: lv => `Les fourrageuses rapportent ${Math.round(lv * 25)} % de nourriture en plus.`},
    note: {en: 'In most ants, foraging outside is the job of older workers; the young ones stay inside with the brood.',
      fr: 'Chez la plupart des fourmis, la récolte dehors revient aux ouvrières âgées ; les jeunes restent dedans avec le couvain.'}
  },
  store: {
    name: {en: 'Storeroom', fr: 'Réserve'}, max: 3, cost: [30, 15], hours: 4,
    effect: {en: lv => `Stores up to ${foodCapB(lv)} food, plus what the workers carry in their crops.`, fr: lv => `Stocke jusqu’à ${foodCapB(lv)} de nourriture, en plus de ce que les ouvrières portent dans leur jabot.`},
    note: {en: 'Ants keep liquid food in their crop, a “social stomach”, and share it mouth to mouth: this is called trophallaxis.',
      fr: 'Les fourmis gardent la nourriture liquide dans leur jabot, un « estomac social », et la partagent de bouche à bouche : c’est la trophallaxie.'}
  },
  midden: {
    name: {en: 'Midden', fr: 'Dépotoir'}, max: 3, cost: [25, 10], hours: 3,
    effect: {en: lv => `Cleaner nest: disease risk −${lv * 30}%.`, fr: lv => `Nid plus propre : risque de maladie −${lv * 30} %.`},
    note: {en: 'Ants carry their waste and their dead to a refuse pile, far from the brood. Hygiene is a matter of survival.',
      fr: 'Les fourmis portent leurs déchets et leurs morts sur un tas à l’écart du couvain. L’hygiène est une question de survie.'}
  },
  guard: {
    name: {en: 'Guard Post', fr: 'Poste de garde'}, max: 3, cost: [35, 25], hours: 6,
    effect: {en: lv => `Defence +${lv * 20}%. More larvae become majors.`, fr: lv => `Défense +${lv * 20} %. Plus de larves deviennent des majors.`},
    note: {en: 'Majors, with their large heads and strong mandibles, are often the ones defending the colony.',
      fr: 'Les majors, avec leur grosse tête et leurs mandibules puissantes, sont souvent celles qui défendent la colonie.'}
  }
};
const BUILD_ORDER = ['royal', 'nursery', 'gate', 'store', 'midden', 'guard'];
function broodCap(lv) { return 8 + 6 * lv; }
function foodCapB(lv) { return 60 + 80 * lv; }
function buildCost(id, to) { if (id === 'nursery' && to === 1) return {P: 5, F: 20}; const c = BUILDINGS[id].cost, f = Math.pow(1.45, to - 1); return {P: Math.round(c[0] * f), F: Math.round(c[1] * f)}; }
function buildHours(id, to) { return BUILDINGS[id].hours * Math.pow(1.4, to - 1); }

/* ---------- histoire du chapitre 1 ---------- */
const QUESTS = [
  {id: 'q1', plate: 'II',
    title: {en: 'The first chamber', fr: 'La première chambre'},
    text: {en: 'The queen’s brood lies in a corner of her own cell. The workers need a proper nursery. Your study is the colony’s pheromone: it tells the workers what to dig.',
      fr: 'Le couvain de la reine est entassé dans un coin de sa cellule. Il faut une vraie pouponnière. Tes révisions sont la phéromone de la colonie : elles disent aux ouvrières quoi creuser.'},
    goal: {en: 'Dig the Nursery.', fr: 'Creuse la pouponnière.'},
    check: g => g.b.nursery >= 1, reward: {F: 20}},
  {id: 'q2', plate: 'III',
    title: {en: 'Royal nectar', fr: 'Le nectar royal'},
    text: {en: 'A queen does not lay for nothing. Each day you work your English, she is fed royally and lays. A day without English is a day without eggs.',
      fr: 'Une reine ne pond pas pour rien. Chaque jour où tu travailles ton anglais, elle est nourrie royalement et elle pond. Un jour sans anglais est un jour sans œufs.'},
    goal: {en: 'Complete today’s English: a Field Note or your “Let’s go” session.', fr: 'Fais l’anglais du jour : une Field Note ou ta séance « Let’s go ».'},
    check: g => Object.keys(g.eng).length > 0, reward: {P: 10}},
  {id: 'q3', plate: 'IV',
    title: {en: 'Open the gate', fr: 'Ouvrir la porte'},
    text: {en: 'The colony lives on what its foragers bring back: honeydew, nectar, the bodies of small insects. A real gate under the stone will let them come and go safely.',
      fr: 'La colonie vit de ce que rapportent ses fourrageuses : miellat, nectar, petits insectes morts. Une vraie porte sous la pierre les laissera aller et venir à l’abri.'},
    goal: {en: 'Build the Foragers’ Gate.', fr: 'Construis la porte des fourrageuses.'},
    check: g => g.b.gate >= 1, reward: {F: 15}},
  {id: 'q4', plate: 'V',
    title: {en: 'The scent of the trail', fr: 'Le parfum de la piste'},
    text: {en: 'Trails of scent guide the foragers. They fade when nobody walks them. In this colony, your regular study keeps them strong: miss a day and the workers lose their way.',
      fr: 'Des pistes odorantes guident les fourrageuses. Elles s’effacent quand personne ne les emprunte. Ici, ce sont tes révisions régulières qui les entretiennent : manque un jour et les ouvrières se perdent.'},
    goal: {en: 'Complete a full daily mission.', fr: 'Termine une mission du jour complète.'},
    check: (g, c) => c.missionDays > 0, reward: {N: 1, P: 10}},
  {id: 'q5', plate: 'VI',
    title: {en: 'A clean house', fr: 'Une maison propre'},
    text: {en: 'Waste, dead prey and dead workers must leave the brood chambers. A midden, far from the nursery, keeps moulds and mites away.',
      fr: 'Déchets, restes de proies et ouvrières mortes doivent quitter les chambres du couvain. Un dépotoir, loin de la pouponnière, éloigne moisissures et acariens.'},
    goal: {en: 'Dig the Midden.', fr: 'Creuse le dépotoir.'},
    check: g => g.b.midden >= 1, reward: {P: 10}},
  {id: 'q6', plate: 'VII',
    title: {en: 'Stores for winter', fr: 'Des réserves pour l’hiver'},
    text: {en: 'The days are short and the hillside is cold at night. Soon the colony will rest. It must enter its winter with full crops and a full storeroom.',
      fr: 'Les jours raccourcissent et les nuits sont froides sur la colline. Bientôt la colonie se reposera. Elle doit entrer dans l’hiver le jabot et la réserve pleins.'},
    goal: {en: 'Build the Storeroom and hold 80 food.', fr: 'Construis la réserve et garde 80 de nourriture.'},
    check: g => g.b.store >= 1 && g.res.F >= 80, reward: {P: 15}},
  {id: 'q7', plate: 'VIII', from: '2026-12-20',
    title: {en: 'A shadow at dusk', fr: 'Une ombre au crépuscule'},
    text: {en: 'Two foragers did not come back. At dusk, near the stone, you see a small dark spider waiting, very still. It is Zodarion, the ant-hunter. Prepare the guard.',
      fr: 'Deux fourrageuses ne sont pas rentrées. Au crépuscule, près de la pierre, tu vois une petite araignée sombre qui attend, immobile. C’est Zodarion, la chasseuse de fourmis. Prépare la garde.'},
    goal: {en: 'Build the Guard Post, then face the ant-hunter (from 22 December).', fr: 'Construis le poste de garde, puis affronte la chasseuse (à partir du 22 décembre).'},
    check: g => !!(g.boss.zodarion && g.boss.zodarion.won), reward: {P: 20, F: 30}},
  {id: 'q8', plate: 'IX', from: '2026-12-29',
    title: {en: 'Before the cold', fr: 'Avant le froid'},
    text: {en: 'The colony is ready, or nearly. Deep in the soil, the cold will soon stop everything for a while. What the colony becomes in spring depends on what you do this winter.',
      fr: 'La colonie est prête, ou presque. Au fond du sol, le froid va bientôt tout arrêter pour un temps. Ce que deviendra la colonie au printemps dépend de ce que tu feras cet hiver.'},
    goal: {en: 'Reach 20 workers. Chapter 2 opens in January.', fr: 'Atteins 20 ouvrières. Le chapitre 2 s’ouvre en janvier.'},
    check: g => g.pop.minor + g.pop.major >= 20, reward: {P: 25, N: 2}}
];

/* ---------- prologue ---------- */
const PROLOGUE = {
  title: {en: 'Plate I — Under the Stone', fr: 'Planche I — Sous la pierre'},
  text: {en: 'On a warm hillside of thyme and rosemary, you turn over a flat limestone. Beneath it, in a tiny chamber of packed earth, a large black ant lies still. The back of her thorax and the base of her gaster are dark red, as if stained with blood: she is a queen of Camponotus cruentatus — cruentatus means “bloodstained” in Latin. A few days ago she flew off for her wedding flight; then she broke off her wings, dug this chamber and sealed it behind her. She is alone and exhausted, and everything now depends on the reserves in her body. You put the stone back gently. From now on, you will watch over her.',
    fr: 'Sur une colline chaude de thym et de romarin, tu soulèves une pierre calcaire plate. Dessous, dans une minuscule chambre de terre tassée, une grande fourmi noire est immobile. L’arrière de son thorax et la base de son gastre sont rouge sombre, comme tachés de sang : c’est une reine de Camponotus cruentatus — cruentatus veut dire « ensanglanté » en latin. Il y a quelques jours, elle s’est envolée pour son vol nuptial ; puis elle a cassé ses ailes, creusé cette chambre et l’a refermée derrière elle. Elle est seule et épuisée, et tout dépend maintenant des réserves de son corps. Tu reposes la pierre doucement. Désormais, tu veilleras sur elle.'},
  ask: {en: 'Give your queen a name.', fr: 'Donne un nom à ta reine.'}
};

/* ---------- boss ---------- */
const BOSSES = {
  zodarion: {
    plate: 'VIII', from: '2026-12-22', hp: 26, atk: 1, retreat: true,
    name: {en: 'Zodarion, the Ant-Hunter', fr: 'Zodarion, la chasseuse de fourmis'},
    latin: 'Zodarion sp.',
    intro: {en: 'A spider that eats almost only ants. It bites, runs back to a safe distance, and waits for its victim to stop moving.',
      fr: 'Une araignée qui ne mange presque que des fourmis. Elle mord, recule à distance de sécurité, et attend que sa victime ne bouge plus.'},
    scout: {
      text: {en: 'The spider hunts at dusk. It never fights a group: it bites one worker, then runs back and waits. Ants that stay together are hard to catch.',
        fr: 'L’araignée chasse au crépuscule. Elle n’affronte jamais un groupe : elle mord une ouvrière, recule et attend. Des fourmis qui restent groupées sont difficiles à attraper.'},
      q: {en: 'What is the best way to fight this spider?', fr: 'Quelle est la meilleure façon d’affronter cette araignée ?'},
      a: [{en: 'Stay together and hold the gallery', fr: 'Rester groupées et tenir la galerie'}, {en: 'Send workers out one by one', fr: 'Envoyer les ouvrières une par une'}, {en: 'Hide the queen outside', fr: 'Cacher la reine dehors'}],
      c: 0, best: 'hold'},
    win: {en: 'The spider is driven off and does not come back. Your foragers walk the trail again.', fr: 'L’araignée est chassée et ne revient pas. Tes fourrageuses reprennent la piste.'},
    lose: {en: 'The spider escapes with its prey. It will try again tomorrow.', fr: 'L’araignée s’enfuit avec sa proie. Elle recommencera demain.'},
    reward: {P: 40, F: 30}, guide: 'zodarion'
  }
};
const TACTICS = {
  swarm: {name: {en: 'Swarm', fr: 'Déferlante'}, desc: {en: 'All guards charge. More damage, more losses.', fr: 'Toute la garde charge. Plus de dégâts, plus de pertes.'}, dmg: 1.3, loss: 1.6},
  hold: {name: {en: 'Hold the gallery', fr: 'Tenir la galerie'}, desc: {en: 'A tight line in the tunnel. Less damage, far fewer losses.', fr: 'Une ligne serrée dans le tunnel. Moins de dégâts, beaucoup moins de pertes.'}, dmg: 0.9, loss: 0.5},
  acid: {name: {en: 'Acid volley', fr: 'Salve d’acide'}, desc: {en: 'Formic acid sprayed at the start (costs 6 acid). A heavy first strike.', fr: 'Acide formique projeté d’entrée (coûte 6 d’acide). Un premier coup très lourd.'}, dmg: 1.0, loss: 1.0, opener: 2.2, acid: 6}
};

/* ---------- guide de terrain ---------- */
const GUIDE = {
  cruentatus: {
    latin: 'Camponotus cruentatus (Latreille, 1802)', plate: 'I',
    name: {en: 'The bloodstained ant', fr: 'La fourmi ensanglantée'},
    text: {en: [
      'A large ant of the subfamily Formicinae, living around the western Mediterranean: Spain, Portugal, southern France, Italy and North Africa.',
      'Workers are matt black, with the back of the thorax and the base of the gaster reddish. They range from about 6 to 14 mm: small minors and big-headed majors. The queen measures 14 to 18 mm.',
      'It likes warm, open places and nests under stones. Colonies have a single queen and grow steadily, to several thousand workers.',
      'The queen founds her colony alone, in a closed chamber, feeding her first brood from her own reserves: this is claustral founding.',
      'It eats insects and sugary liquids such as honeydew. In southern Spain, it made 45% of the ant visits and 67% of the removals of seeds that carry a fatty reward for ants.',
      'It has no sting. Like other Formicinae, it can spray formic acid. It needs a cool winter rest, and its nuptial flights take place in early summer, mostly in June and July.'],
      fr: [
      'Une grande fourmi de la sous-famille des Formicinés, qui vit autour de la Méditerranée occidentale : Espagne, Portugal, sud de la France, Italie et Afrique du Nord.',
      'Les ouvrières sont d’un noir mat, l’arrière du thorax et la base du gastre rougeâtres. Elles mesurent d’environ 6 à 14 mm : de petites minors et des majors à grosse tête. La reine mesure de 14 à 18 mm.',
      'Elle aime les milieux chauds et ouverts et niche sous les pierres. Les colonies n’ont qu’une reine et grandissent régulièrement, jusqu’à plusieurs milliers d’ouvrières.',
      'La reine fonde seule sa colonie, dans une chambre fermée, en nourrissant son premier couvain sur ses propres réserves : c’est la fondation claustrale.',
      'Elle mange des insectes et des liquides sucrés comme le miellat. Dans le sud de l’Espagne, elle assurait 45 % des visites de fourmis et 67 % des enlèvements de graines qui portent une récompense grasse pour les fourmis.',
      'Elle n’a pas de dard. Comme les autres Formicinés, elle peut projeter de l’acide formique. Il lui faut un repos hivernal au frais, et ses vols nuptiaux ont lieu au début de l’été, surtout en juin et juillet.']},
    src: ['AntWiki, Camponotus cruentatus', 'Boulay et al., Espagne du Sud (cité par AntWiki)', 'Guide d’identification des fourmis, Dictionnaire amoureux des fourmis', 'Fiches d’élevage (FormicaMarket, AntScout)']
  },
  brood: {
    latin: 'Ovum · larva · pupa', plate: 'II',
    name: {en: 'The brood', fr: 'Le couvain'},
    text: {en: [
      'Ants grow by complete metamorphosis: egg, larva, pupa, adult. The larva is a soft white grub with no legs; workers feed it and keep it clean.',
      'In Camponotus, as in most Formicinae, the larva spins a silk cocoon before becoming a pupa. Keepers often call these cocoons “ant eggs”, but they are pupae.',
      'Protein makes larvae grow. In polymorphic species, how well a larva is fed helps decide whether it becomes a minor or a major.'],
      fr: [
      'Les fourmis grandissent par métamorphose complète : œuf, larve, nymphe, adulte. La larve est un petit ver blanc sans pattes ; les ouvrières la nourrissent et la nettoient.',
      'Chez les Camponotus, comme chez la plupart des Formicinés, la larve file un cocon de soie avant de devenir nymphe. On appelle souvent ces cocons des « œufs de fourmis », mais ce sont des nymphes.',
      'Les protéines font grandir les larves. Chez les espèces polymorphes, la qualité de l’alimentation d’une larve contribue à décider si elle deviendra minor ou major.']},
    src: ['AntWiki, The Ants (Hölldobler et Wilson), chapitre 3', 'Espace pour la vie, fourmis charpentières']
  },
  trail: {
    latin: 'Pheromonum semitae', plate: 'V',
    name: {en: 'Trails of scent', fr: 'Les pistes odorantes'},
    text: {en: [
      'Many ants mark the way between food and nest with a trail pheromone, a chemical laid on the ground by returning foragers.',
      'Nestmates follow the scent with their antennae. A busy trail is reinforced; an unused one evaporates and disappears.'],
      fr: [
      'Beaucoup de fourmis marquent le chemin entre la nourriture et le nid avec une phéromone de piste, un produit chimique déposé au sol par les fourrageuses qui rentrent.',
      'Les autres suivent l’odeur avec leurs antennes. Une piste fréquentée se renforce ; une piste abandonnée s’évapore et disparaît.']},
    src: ['AntWiki, The Ants (Hölldobler et Wilson)']
  },
  zodarion: {
    latin: 'Zodarion (Araneae, Zodariidae)', plate: 'VIII', locked: true,
    name: {en: 'Zodarion, the ant-hunter', fr: 'Zodarion, la chasseuse de fourmis'},
    text: {en: [
      'Zodarion is a genus of small spiders, very diverse around the Mediterranean, that eat almost only ants. Biologists call such strict diets stenophagy, and eating ants myrmecophagy.',
      'Their hunting is cautious: the spider bites an ant, retreats to a safe distance and waits until the victim stops moving. This keeps it away from the mandibles and the acid.',
      'Each species tends to specialise on certain ants. In the Iberian Peninsula, the most widespread species feed mostly on harvester ants (Messor); others take Formicinae.'],
      fr: [
      'Zodarion est un genre de petites araignées, très diversifié autour de la Méditerranée, qui ne mangent presque que des fourmis. On parle de sténophagie pour un régime aussi strict, et de myrmécophagie pour le fait de manger des fourmis.',
      'Leur chasse est prudente : l’araignée mord une fourmi, recule à distance de sécurité et attend que la victime ne bouge plus. Elle reste ainsi loin des mandibules et de l’acide.',
      'Chaque espèce tend à se spécialiser sur certaines fourmis. Dans la péninsule Ibérique, les espèces les plus répandues mangent surtout des fourmis moissonneuses (Messor) ; d’autres s’attaquent aux Formicinés.']},
    src: ['Pekár et al., études sur les Zodarion (Journal of Animal Ecology 2012, Ecological Entomology 2022)', 'Pekár et al., Zodarion hamatum et Z. italicum, Journal of Natural History 2005']
  }
};
