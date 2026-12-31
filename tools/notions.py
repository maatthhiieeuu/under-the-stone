"""Carte des notions (version 3.4) : chaque petite fiche est une notion ; chaque question et chaque partie du cours s'y rattachent.

C'est ce lien qui permet à l'appli de changer le cours, la fiche et les questions à partir d'une seule réponse :
- fiche : champ « id » (stable, jamais changé même si le titre change) et « p » (titre de la partie du cours qui l'explique) ;
- question : champ « no » (id de la notion). Dans un nouveau FICHE.json, écrire « card » (numéro de la fiche, 1 à 9) suffit ;
- réponses fausses des exercices : « x » (au moins 3 étiquettes crédibles, absentes du schéma) et « vo » (3 notions voisines,
  [mot, sa vraie définition]) : après une erreur, l'appli dit ce que désigne vraiment la réponse choisie ;
- « sig » (au niveau de la fiche entière) : {sigle: [3 sens faux mais crédibles, mêmes initiales]} ;
- « dr »: 0 (aucun exercice), schéma « noh »: 1 (pas d'élément caché), « ord »: 0 (liste sans ordre à apprendre).
"""
import html, re, math, unicodedata
import render

FIGS = ('wheel', 'pyramid', 'stairs', 'rings', 'venn', 'matrix', 'tri', 'fish', 'cheese')
STOP = set('dans avec pour cette quel quelle quels quelles sont plus moins elle elles leur leurs entre comme sans tout tous toute toutes être fait faire doit peut deux trois quatre cinq nous vous votre notre celui celle ceux aussi alors donc mais encore après avant selon chaque même autre autres dont lors vers sous une des les par sur est aux qui que pas ses son'.split())


FACILE = re.compile(r'^(publicité|slogan|logo\b|paie$|météo|vestiaire|facturation|factures?$|hasard|immobilier|recette)', re.I)     # hors sujet : la bonne réponse se devine


def faciles(k, fiche):
    """étiquettes fausses qu'on écarte sans connaître le cours (« slogan » reste du métier en Communication)"""
    return [f"{c['title']} : {x}" for c in fiche['cards'] for x in c.get('x') or [] if FACILE.match(x) and not (k.startswith('Communication') and x.lower().startswith(('slogan', 'publicité')))]


def coherence(md, fiche):
    """schémas dont les mots ne se lisent pas dans leur partie du cours : on interrogerait sur ce qui n'a pas pu être lu"""
    n = lambda t: re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFD', re.sub(r'<[^>]+>|\*\*|==', '', html.unescape(t)).lower().replace('œ', 'oe')).encode('ascii', 'ignore').decode()).strip()
    P = {n(x.split('\n', 1)[0][3:]): n(x) for x in re.split(r'(?m)^(?=## )', md)[1:]}; out = []
    for c in fiche['cards']:
        I = [x for x in (c.get('schema') or {}).get('items') or [] if not isinstance(x, str)]; t = P.get(n(c.get('p') or ''), '')
        W = [(x[0], [w for w in n(x[0]).split() if len(w) > 3]) for x in I]; miss = [re.sub(r'\*\*|==', '', a) for a, L in W if L and sum(w[:max(4, len(w) - 2)] in t for w in L) / len(L) < .6]
        if I and c.get('dr') != 0 and len(miss) >= max(1, len(I) * .34): out.append(f"{c['title']} : {', '.join(miss)}")
    return out


def toks(t):
    t = re.sub(r'[*=]', '', (t or '').lower())
    return [w[:7] for w in re.findall(r'[a-zà-ÿœ0-9]{3,}', t) if w not in STOP]


HORS = ('col', 'type', 'id', 'p', 'ord', 'x', 'vo', 'noh', 'dr', 'ls')          # réglages et réponses fausses : jamais du contenu


def flat(x, skip=HORS):
    if isinstance(x, str): return x
    if isinstance(x, (list, tuple)): return ' '.join(flat(y, skip) for y in x)
    if isinstance(x, dict): return ' '.join(flat(v, skip) for k, v in x.items() if k not in skip)
    return ''


def ids(fiche):
    """un identifiant stable par petite fiche"""
    seen = {c['id'] for c in fiche['cards'] if c.get('id')}
    for c in fiche['cards']:
        if c.get('id'): continue
        b = re.sub(r'-(de|du|des|la|le|les|l|d|et|ou|a|en|un|une)(?=-|$)', '', render.slug(c['title']))[:26].strip('-') or 'n'
        i, n = b, 2
        while i in seen: i = f'{b}-{n}'; n += 1
        c['id'] = i; seen.add(i)


def parts(md):
    """parties du cours qui se lisent (titres « ## »), sans les sources, le glossaire et les liens"""
    out = []
    for x in re.split(r'(?m)^(?=## )', md)[1:]:
        h = x.split('\n', 1)[0][3:].strip()
        if not render.folded(x) and not h.lower().startswith(('ce qu', 'à retenir')): out.append((h, x))
    return out


def best(words, docs):
    """indice du document le plus proche (mots rares en commun)"""
    S = [set(d) for d in docs]; N = len(docs)
    idf = lambda w: math.log((N + 1) / (sum(w in s for s in S) + .5))
    sc = [sum(idf(w) * (1 + .6 * (d.count(w) > 1)) for w in set(words) if w in s) for s, d in zip(S, docs)]
    o = sorted(range(N), key=lambda i: -sc[i])
    return o[0], (sc[o[0]] - sc[o[1]] if N > 1 else 99)


def link(md, fiche):
    """rattache ce qui ne l'est pas encore ; ne touche jamais à un lien déjà écrit"""
    ids(fiche); cards = fiche['cards']; known = {c['id'] for c in cards}
    docs = [toks((c['title'] + ' ') * 3 + flat(c, HORS + ('title',))) for c in cards]
    for q in fiche.get('quiz') or []:
        if q.get('card'): q['no'] = cards[int(q.pop('card')) - 1]['id']
        if q.get('no') not in known: q['no'] = cards[best(toks(q['q'] + ' ' + q['a'][0] + ' ' + (q.get('ex') or '')), docs)[0]]['id']
    P = parts(md); titles = [h for h, _ in P]; pd = [toks((h + ' ') * 3 + x) for h, x in P]
    for c, d in zip(cards, docs):
        if P and c.get('p') not in titles: c['p'] = titles[best(d, pd)[0]]
    return fiche


SIG = re.compile(r"\b([A-ZÉ][A-Za-zÉé0-9]{1,9}(?:[- /][A-Z][A-Za-z0-9]{0,6})?)\*{0,2}\s\(([^()]{6,110})\)")


PAS_UN_MOT = {'SA', 'SARL', 'SCOP', 'MIT', 'IA', 'AP', 'OPEP', 'QHSE', 'QHSSE', 'QHSSEE', 'IIA', 'CRDI', 'SST', 'CARE', 'JUSE'}         # rien à apprendre, ou double sens


def glossary(md, fiche):
    """sigles et leur sens, tels que le cours les développe : « SME (système de management environnemental) »"""
    out = {}
    for m in SIG.finditer(flat(fiche.get('cards')) + ' ' + md):
        s, x = m[1], m[2].replace('*', '').strip().rstrip('.')
        if s in PAS_UN_MOT or len(set(s.split())) < len(s.split()): continue
        if sum(ch.isupper() for ch in s) < 2 or re.search(r'\d{4}|https?:|^(ex|voir|soit|dont|article|et|ou|en|la|le|les|au|depuis)\b', x): continue
        x = re.split(r' ?[;:] ', x)[0].strip()
        ini = ''.join(w[0] for w in re.findall(r'[A-Za-zÀ-ÿ]+', x)).lower(); up = [ch.lower() for ch in s if ch.isupper()]
        it = iter(render.slug(ini).replace('-', ''))
        if len(x.split()) < 2 or not all(any(c == y for y in it) for c in [render.slug(u) for u in up][:3]): continue
        out.setdefault(s, x[0].upper() + x[1:])
    return sorted(out.items())


def place(quiz, cards, cc):
    """leçon de chaque question (champ « ls ») : celle de sa notion, sauf si la réponse se lit clairement ailleurs.
    Le test de fin de leçon ne doit jamais demander ce qui n'a pas encore été lu, et « Relire la leçon » doit mener au bon endroit."""
    nu = lambda h: html.unescape(re.sub(r'<[^>]+>', ' ', h)); P = []
    for i, x in enumerate(cc.split('<!--lesson-->')):
        w = .8                                                                # l'introduction annonce, la partie explique
        for m in re.finditer(r'<h[23][^>]*>(.*?)</h[23]>|<(p|li|tr)[^>]*>(.*?)</\2>', re.sub(r'<details class="extra">.*?</details>', ' ', x, flags=re.S), flags=re.S):
            if m[1] is not None: w = .5 if nu(m[1]).strip().lower().startswith(('ce qu', 'à retenir')) else 1
            else: P.append((i, w, set(toks(nu(m[3])))))
    N = len(P); idf = lambda w: math.log((N + 1) / (sum(w in p[2] for p in P) + .5)); of = {c['id']: c['ls'] for c in cards}
    for q in quiz:
        W = set(toks(q['q'] + ' ' + q['a'][0] + ' ' + (q.get('ex') or ''))); sc = {}
        for i, w, p in P: sc[i] = max(sc.get(i, 0), w * sum(idf(x) for x in W if x in p) / math.sqrt(8 + len(p)))
        top = max(sc, key=lambda i: sc[i]); at = of.get(q.get('no'), top); q['ls'] = at if sc.get(at, 0) >= .55 * sc[top] else top
    return quiz


def body(k, md, fiche, cut=None, chg=None, sig=None):
    """ce que lit le téléphone pour un cours (rend aussi le titre, les mots et les titres de leçon, et la coupe retenue)"""
    link(md, fiche)
    title, cc, lw, lt, cut = render.cc_lessons(md, cut)
    nu = lambda h: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>|\*\*|==', '', h)).replace('\u2019', "'")).strip().lower()   # même titre, quels que soient les espaces insécables
    les = [{nu(h) for h in re.findall(r'<h3[^>]*>(.*?)</h3>', x)} for x in cc.split('<!--lesson-->')]
    cards = []
    for c in fiche['cards']:
        c = dict(c); i = next((i for i, s in enumerate(les) if nu(c['p']) in s), None)
        if i is None: raise SystemExit(f"{k} : la partie « {c['p']} » de la notion « {c['title']} » est introuvable dans le cours")
        c['ls'] = i; cards.append(c)
    quiz = place(fiche.get('quiz') or [], cards, cc)
    W = {**(sig or {}), **(fiche.get('sig') or {})}                          # sens faux mais crédibles de chaque sigle (3 par sigle)
    b = {'key': k, 'cc': cc, 'rev': render.fiche_html(fiche), 'quiz': quiz, 'one': fiche.get('one', ''), 'cards': cards, 'glo': [[s, x, W[s]] if W.get(s) else [s, x] for s, x in glossary(md, fiche)]}
    if chg: b['chg'] = [{**x, 'ls': next((i for i, s in enumerate(les) if nu(x['p']) in s), -1)} for x in chg]
    return b, title, lw, lt, cut


def bare(fiche):
    """notions sans aucune question et sans exercice possible"""
    used = {q.get('no') for q in fiche.get('quiz') or []}
    return [c['title'] for c in fiche['cards'] if c['id'] not in used and not c.get('schema') and not c.get('def')]
