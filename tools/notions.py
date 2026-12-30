"""Carte des notions (version 3.4) : chaque petite fiche est une notion ; chaque question et chaque partie du cours s'y rattachent.

C'est ce lien qui permet à l'appli de changer le cours, la fiche et les questions à partir d'une seule réponse :
- fiche : champ « id » (stable, jamais changé même si le titre change) et « p » (titre de la partie du cours qui l'explique) ;
- question : champ « no » (id de la notion). Dans un nouveau FICHE.json, écrire « card » (numéro de la fiche, 1 à 9) suffit ;
- réponses fausses des exercices : « x » (au moins 3 étiquettes crédibles, absentes du schéma) et « vo » (3 notions voisines,
  [mot, sa vraie définition]) : après une erreur, l'appli dit ce que désigne vraiment la réponse choisie ;
- « sig » (au niveau de la fiche entière) : {sigle: [3 sens faux mais crédibles, mêmes initiales]} ;
- « dr »: 0 (aucun exercice), schéma « noh »: 1 (pas d'élément caché), « ord »: 0 (liste sans ordre à apprendre).
"""
import re, math
import render

FIGS = ('wheel', 'pyramid', 'stairs', 'rings', 'venn', 'matrix', 'tri', 'fish', 'cheese')
STOP = set('dans avec pour cette quel quelle quels quelles sont plus moins elle elles leur leurs entre comme sans tout tous toute toutes être fait faire doit peut deux trois quatre cinq nous vous votre notre celui celle ceux aussi alors donc mais encore après avant selon chaque même autre autres dont lors vers sous une des les par sur est aux qui que pas ses son'.split())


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


def body(k, md, fiche, cut=None, chg=None, sig=None):
    """ce que lit le téléphone pour un cours (rend aussi le titre, les mots et les titres de leçon, et la coupe retenue)"""
    link(md, fiche)
    title, cc, lw, lt, cut = render.cc_lessons(md, cut)
    quiz = render.quiz_lessons(fiche.get('quiz') or [], cc)
    les = [set(re.sub(r'<[^>]+>', '', h).strip() for h in re.findall(r'<h3>(.*?)</h3>', x)) for x in cc.split('<!--lesson-->')]
    cards = []
    for c in fiche['cards']:
        h = render.e(c['p'], quote=False); c = dict(c)
        c['ls'] = next((i for i, s in enumerate(les) if h in s or c['p'] in s), 0); cards.append(c)
    W = {**(sig or {}), **(fiche.get('sig') or {})}                          # sens faux mais crédibles de chaque sigle (3 par sigle)
    b = {'key': k, 'cc': cc, 'rev': render.fiche_html(fiche), 'quiz': quiz, 'one': fiche.get('one', ''), 'cards': cards, 'glo': [[s, x, W[s]] if W.get(s) else [s, x] for s, x in glossary(md, fiche)]}
    if chg: b['chg'] = chg
    return b, title, lw, lt, cut


def bare(fiche):
    """notions sans aucune question et sans exercice possible"""
    used = {q.get('no') for q in fiche.get('quiz') or []}
    return [c['title'] for c in fiche['cards'] if c['id'] not in used and not c.get('schema') and not c.get('def')]
