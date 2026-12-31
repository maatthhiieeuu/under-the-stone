"""Mise en page des cours (Markdown) et des fiches (dictionnaires) en HTML pour l'appli de poche."""
import re, html, unicodedata
import markdown

e = html.escape
MAT_ORDER = ['Qualité', 'Normes', 'Environnement', 'Développement durable RSE', 'Biodiversité', 'BREEAM', 'Santé sécurité', 'Management', 'Communication']
COL = {'Qualité': '#2563eb', 'Normes': '#7c3aed', 'Environnement': '#16a34a', 'Développement durable RSE': '#0d9488', 'Biodiversité': '#65a30d',
       'BREEAM': '#0891b2', 'Santé sécurité': '#dc2626', 'Management': '#ea580c', 'Communication': '#db2777'}


def slug(k):
    s = unicodedata.normalize('NFKD', k.lower()).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def mat(k):
    return k.rsplit('-', 1)[0]


def cc_html(md):
    """Cours complet : la première ligne est le titre, les ## deviennent des ### dans le lecteur."""
    lines = md.split('\n')
    title = lines[0].lstrip('# ').strip()
    body = re.sub(r'^## ', '### ', '\n'.join(lines[1:]), flags=re.M)
    return title, markdown.markdown(body, extensions=['tables', 'sane_lists'])


LESSON_W = 1400   # mots visés par leçon : environ 10 minutes de lecture attentive (demande de Matt du 19/12 : cours trop longs)
TAIL = ('liens avec les autres cours', 'ce qu’il faut retenir', "ce qu'il faut retenir", 'glossaire', 'à retenir', 'pour aller plus loin')


def _words(t):
    return len(re.findall(r'\w+', re.sub(r'[|*#>`_-]+', ' ', t)))


# ---------- lecture utile (version 3.1, demande de Matt du 27/12/2026 : « optimiser mon temps de lecture ») ----------
# Ce qui n'apprend rien sort de la lecture, pour tous les cours, sans toucher au texte source :
# - les phrases de présentation (quelle séance, quel support, quel intervenant, « ce n'est qu'un exemple ») sont retirées de l'introduction ;
# - les sources, le glossaire, les liens et les parties qui ne concernent qu'un devoir passent dans des volets repliés, à la fin.
# Un cours qui parle de barème ou de notation est refusé au dépôt (superflu).
META = re.compile(r'^(Ce cours (reprend|rassemble|s’appuie|suit|prépare|prolonge)\b|Il (reprend|s’appuie sur le support|transpose)\b|La fiche associée\b|Cette nouvelle version\b|C’est un exemple\b|Ce n’est qu’un exemple\b|Le cours suit l’ordre\b|Les sources sont regroupées\b|Deux usines reviennent\b)')
HWK = re.compile(r'C’est (ton devoir|le contrôle continu)')
NOISE = [(r'bar[èe]me', 'barème'), (r'notée? sur 20', 'note de l’exercice'), (r'vaut \d+ points?', 'points de l’exercice'), (r'(perd|perdre) des points|rapporte(nt)? des points|récompensent l’ensemble', 'points de l’exercice'),
         (r'[Ll]a consigne (est la suivante|de la séance)', 'consigne d’exercice'), (r'à rendre (le|à|avant|pour)\b', 'date de remise'), (r'diapositives? \d', 'numéro de diapositive')]


def lean_intro(t):
    """introduction sans les phrases de présentation"""
    out = []
    for para in t.split('\n\n'):
        if para.lstrip().startswith(('|', '-', '#', '>')):
            out.append(para); continue
        ss = re.split(r'(?<=[.?!]) (?=[A-ZÀÂÉÈÊÎÔ«])', para.strip())
        keep = [x for x in ss if not META.match(x)]
        if keep and len(keep) < len(ss):
            keep[0] = re.sub(r'^(Il|Celui-ci) (?=[a-zé])', 'Ce cours ', keep[0])
        if keep and keep != ['']: out.append(' '.join(keep))
    return '\n\n'.join(out) + '\n\n' if out else ''


def superflu(md):
    """passages qui n'apprennent rien, dans la partie à lire : liste vide si le cours est propre"""
    body = '\n'.join(md.split('\n')[1:]); parts = re.split(r'(?m)^(?=## )', body); bad = []
    for x in [lean_intro(parts[0])] + parts[1:]:
        if folded(x): continue
        for rx, nom in NOISE:
            for m in re.finditer(rx, x):
                bad.append(f'{nom} : « …{x[max(0, m.start() - 50):m.end() + 30]}… »'.replace('\n', ' '))
    return bad


# ---------- lecture claire (version 3.4, retour de Matt du 30/12/2026 : « cette phrase est incompréhensible, évite ce type de phrase ») ----------
# Une phrase se comprend à la première lecture : 35 mots au plus, et jamais de discussion sur les sources dans le texte à lire
# (« le support dit… », « l'enseignant a précisé… », « tel auteur retient une autre date… ») : elle va dans le volet des sources.
MOTS_MAX = 35
DEDANS = re.compile(r"\b([Ll]e|[Dd]u|[Aa]u|[Cc]e) support(?! papier| écrit| de communication| de formation)\b|\b[Ll]’(enseignant|intervenant|animateur du cours)e?\b|\b([Ll]e|[Dd]u) formateur\b|\b[Ll]a formatrice\b|\b([Ll]a|[Cc]ette|[Dd]e la) séance\b|\b[Ee]n séance\b|\b([Cc]it|[Vv]|[Pp]résent|[Dd]iscut|[Mm]ontr)(é|u|és|us|ée|ue|ées|ues) en cours\b|\bnotes de cours\b|\b[Tt]es notes\b|\b[Ll]es notes (classent|donnent|distinguent|citent|disent|parlent|rangent)\b|\b[Ll]e diaporama (parle|montre|range|donne|insiste|conseille|cite|dit)\b|\b[Ll]a diapositive (du|montre|range|dit)\b")

# questions : on interroge sur le métier, jamais sur « ce que dit la fiche »
BAVARD = re.compile(r"\b(selon|d’après|dans|de|par|que) (la fiche|cette fiche|le cours|ce cours|le support)\b(?! (de|processus))|\b(la fiche|le cours|le support) (te |le |la |l’)?(dit|distingue|précise|demande|insiste|prévoit|recommande|propose|définit|cite|conseille|oppose|oppose)|\brepères? du cours\b|\bcarte du cours\b|\bla fiche (dit|distingue|précise)-t-elle|citée? dans la fiche", re.I)


def phrases(t):
    t = re.sub(r'\n(?=[ \t]*(?:[-*]|\d+\.) )', '\n\n', t)                      # un élément de liste = une phrase à part
    return [s.strip() for p in (re.sub(r'\s*\n\s*', ' ', p) for p in re.split(r'\n\s*\n', t) if not p.lstrip().startswith(('|', '#'))) for s in re.split(r'(?:(?<=[.!?])|(?<=[.!?] »))\s+(?=[A-ZÀÂÉÈÊÎÔ«*—])', p) if s.strip()]


def mots(s):
    return len(re.findall(r"[\wÀ-ÿ]+(?:[’'-][\wÀ-ÿ]+)*", s))


def lourd(md):
    """phrases à reprendre, dans la partie à lire : (raison, phrase)"""
    parts = re.split(r'(?m)^(?=## )', '\n'.join(md.split('\n')[1:])); out = []
    for x in [lean_intro(parts[0])] + [x for x in parts[1:] if not folded(x)]:
        for s in phrases(re.sub(r'(?m)^## .*$', '', x)):
            why = ([f'{mots(s)} mots'] if mots(s) > MOTS_MAX else []) + (['parle des sources'] if DEDANS.search(s) else []) + (['trois idées en une phrase'] if s.count(' ; ') > 1 else [])
            if why: out.append((', '.join(why), s))
    return out


# gabarit d'une leçon, d'après les avis de Matt (31/12/2026) : celle qu'il a trouvée « très bien » faisait 685 mots, 39 mots par paragraphe,
# 12 mots par phrase et 3 faits pour 100 mots ; celle qu'il n'arrivait pas à lire, 1 079 mots, 96, 15 et 8. Il lit environ 77 mots par minute.
GABARIT = {'mots': 850, 'paragraphe': 60, 'phrase': 15, 'faits': 5}


def gabarit(md, cut=None):
    """leçon par leçon, ce qui sort du gabarit : [(n°, mots, [écarts])] ; les tableaux comptent dans la longueur, pas dans la densité"""
    _, htm, words, _, _ = cc_lessons(md, cut); out = []
    for i, x in enumerate(htm.split('<!--lesson-->')):
        x = re.sub(r'<details class="extra">.*?</details>', ' ', x, flags=re.S); t = lambda h: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', h))).strip()
        P = [t(p) for p in re.findall(r'<(?:p|li)[^>]*>(.*?)</(?:p|li)>', x, flags=re.S)]; T = ' '.join(P); n = max(1, mots(T)); S = [mots(s) for p in P for s in re.split(r'(?<=[.!?])\s+', p) if mots(s) > 2]
        faits = len(re.findall(r'\b\d[\d\u202f\u00a0,.]*', T)) + len(set(re.findall(r'\b[A-Z]{2,}[A-Z0-9]*\b', T))) + len(re.findall(r'\b(?:articles?|lois?|décrets?|directives?|règlements?|ordonnances?|conventions?|arrêtés?)\b', T, re.I))
        E = ([f'{words[i]} mots'] if words[i] > GABARIT['mots'] else []) + ([f"{sum(mots(p) > GABARIT['paragraphe'] for p in P)} paragraphe(s) de plus de {GABARIT['paragraphe']} mots"] if any(mots(p) > GABARIT['paragraphe'] for p in P) else [])
        if S and sum(S) / len(S) > GABARIT['phrase']: E.append(f'phrases de {sum(S) / len(S):.0f} mots')
        if faits / n * 100 > GABARIT['faits'] and n > 150: E.append(f'{faits / n * 100:.0f} faits pour 100 mots')
        out.append((i + 1, words[i], E))
    return out


def folded(x):
    """volet où ranger une partie, ou None si elle se lit"""
    h = x.split('\n', 1)[0][3:].strip().lower().replace("'", '’') if x.startswith('## ') else ''
    if h.startswith(('sources', 'références', 'réserves et sources')): return 'Sources et réserves'
    if h.startswith('glossaire'): return 'Glossaire'
    if h.startswith('pour aller plus loin'): return 'Pour aller plus loin (facultatif)'
    if h.startswith('liens avec les autres cours'): return 'Liens avec les autres cours'
    if h and HWK.search(x[:500]): return 'Pour ton devoir'
    return None


def quiz_lessons(quiz, cc):
    """rattache chaque question à la leçon qui en parle le plus (mots rares en commun) : champ « ls », pour le test de fin de leçon"""
    plain = [re.sub(r'<[^>]+>', ' ', p.split('<details class="extra">')[0]).lower() for p in cc.split('<!--lesson-->')]
    toks = lambda t: set(w for w in re.findall(r'[a-zà-ÿœ0-9]{4,}', t.lower()))
    L = [toks(p) for p in plain]; n = len(L)
    for q in quiz:
        w = toks(q['q'] + ' ' + q['a'][0] + ' ' + (q.get('ex') or ''))
        sc = [sum(1 / sum(x in M for M in L) for x in w if x in l) for l in L]
        q['ls'] = max(range(n), key=lambda i: sc[i])
    return quiz


def insec(h):
    """espaces insécables devant : ; ? ! » % et après « , hors des balises"""
    f = lambda t: re.sub(r'(?<=\d) (?=\d{3}(?!\d))', '\u00a0', re.sub(r'« ', '«\u00a0', re.sub(r' (?=[:;?!»%])', '\u00a0', t)))
    return ''.join(x if x.startswith('<') else f(x) for x in re.split(r'(<[^>]+>)', h))


def cc_lessons(md, cut=None):
    """Cours complet coupé en leçons d'environ 10 minutes (version 2.3).
    Les parties « ## » sont regroupées sans jamais être coupées ; l'introduction va avec la première leçon,
    « Liens », « Ce qu'il faut retenir » et le glossaire avec la dernière, les sources à la fin sans compter dans le temps de lecture.
    « cut » : nombre de parties par leçon, figé à la première publication ; un cours réécrit garde ainsi ses leçons.
    Rend (titre, html complet avec un repère <!--lesson--> entre les leçons, mots par leçon, titres des leçons, coupe)."""
    lines = md.split('\n')
    title = lines[0].lstrip('# ').strip()
    body = '\n'.join(lines[1:])
    parts = re.split(r'(?m)^(?=## )', body)
    intro, secs = parts[0], parts[1:]
    head = lambda x: x.split('\n', 1)[0][3:].strip()
    low = lambda x: head(x).lower().replace("'", '’')
    srcs = [x for x in secs if low(x).startswith('sources') or low(x).startswith('références')]
    tail = [x for x in secs if x not in srcs and any(low(x).startswith(k.replace("'", '’')) for k in TAIL)]
    core = [x for x in secs if x not in srcs and x not in tail]
    if not core:
        core, tail = tail, []
    units = [(intro + core[0]) if core else intro] + core[1:] + tail
    ws = [_words(u) for u in units]
    total = sum(ws)
    def split(n):
        """n groupes contigus, au plus près de la même longueur (programmation dynamique)"""
        T, INF = total / n, float('inf')
        best = [[INF] * (n + 1) for _ in range(len(units) + 1)]
        cut = [[0] * (n + 1) for _ in range(len(units) + 1)]
        best[0][0] = 0
        for i in range(1, len(units) + 1):
            for k in range(1, min(n, i) + 1):
                for j in range(k - 1, i):
                    if best[j][k - 1] < INF:
                        v = best[j][k - 1] + (sum(ws[j:i]) - T) ** 2
                        if v < best[i][k]:
                            best[i][k], cut[i][k] = v, j
        gs, i = [], len(units)
        for k in range(n, 0, -1):
            j = cut[i][k]; gs.insert(0, units[j:i]); i = j
        return gs
    # le moins de leçons possible, chacune d'au plus environ 11 minutes (1 650 mots) quand les parties le permettent
    n = max(1, min(len(units), int(total / LESSON_W + 0.5)))
    fixed = bool(cut) and sum(cut) == len(units) and all(x > 0 for x in cut)
    if fixed:
        groups, i = [], 0
        for x in cut: groups.append(units[i:i + x]); i += x
    else: groups = split(n)
    # une partie seule de plus de 1 650 mots ne se coupe pas : elle ne doit pas forcer à couper tout le reste
    too_long = lambda gs: any(len(g) > 1 and sum(_words(x) for x in g) > 1650 for g in gs)
    while not fixed and n < len(units) and too_long(groups) and total / (n + 1) >= 700:
        n += 1; groups = split(n)
    cut = [len(g) for g in groups]
    titles = []
    for g in groups:
        m = re.search(r'(?m)^## (.+)$', ''.join(g))
        titles.append(m.group(1).strip() if m else title)
    # les coupures restent celles du texte entier (les leçons déjà lues gardent leur numéro) ; on allège ensuite chaque leçon
    if core and intro.strip():
        groups[0] = [lean_intro(intro) + groups[0][0][len(intro):]] + groups[0][1:]
    folds, light = [], []
    for g in groups:
        if any(not folded(x) for x in g):
            folds += [x for x in g if folded(x)]; g = [x for x in g if not folded(x)]
        light.append(g)
    groups = light
    words = [sum(_words(x) for x in g) for g in groups]
    conv = lambda t: insec(markdown.markdown(re.sub(r'^## ', '### ', t, flags=re.M), extensions=['tables', 'sane_lists']))
    html = '<!--lesson-->'.join(conv(''.join(g)) for g in groups)
    for x in folds + srcs:
        html += f'\n<details class="extra"><summary>{e(folded(x) or "Sources et réserves")}</summary>{conv(x)}</details>'
    return title, html, words, titles, cut


def table_html(t):
    title, heads, rows = t[0], t[1], t[2]
    th = ''.join(f'<th>{e(h)}</th>' for h in heads)
    tr = ''.join('<tr>' + ''.join(f'<td>{e(str(c))}</td>' for c in r) + '</tr>' for r in rows)
    return (f'<p class="tt">{e(title)}</p>' if title else '') + f'<table><thead><tr>{th}</tr></thead><tbody>{tr}</tbody></table>'


def steps_html(title, steps, note=None):
    o = f'<p class="tt">{e(title or "Les étapes")}</p><ol class="steps">' + ''.join(f'<li><b>{e(a)}</b> : {e(b)}</li>' for a, b in steps) + '</ol>'
    return o + (f'<p class="note">{e(note)}</p>' if note else '')


def rich(x):
    """texte court des fiches : **gras** et ==surligné== (le reste échappé)"""
    x = e(x)
    x = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', x)
    return re.sub(r'==(.+?)==', r'<mark>\1</mark>', x)
def schema_html(S):
    """schémas des fiches courtes : chaîne de boîtes (+, →), deux colonnes à comparer, étapes numérotées"""
    k = S['type']
    if k == 'chain':
        out = []
        for it in S['items']:
            if isinstance(it, str): out.append(f'<span class="op">{e(it)}</span>')
            else: out.append(f'<div class="bx"><b>{rich(it[0])}</b>' + (f'<span>{rich(it[1])}</span>' if len(it) > 1 and it[1] else '') + '</div>')
        return '<div class="sch chain">' + ''.join(out) + '</div>'
    if k == 'vs':
        cols = ''.join(f'<div class="col"><b>{rich(c[0])}</b>' + ''.join(f'<p>{rich(r)}</p>' for r in c[1:]) + '</div>' for c in S['cols'])
        return f'<div class="sch vs">{cols}</div>' + (f'<p class="sch-q">{rich(S["q"])}</p>' if S.get('q') else '')
    if k == 'steps':
        return '<ol class="sch steps2">' + ''.join(f'<li><b>{rich(a)}</b>' + (f' {rich(b)}' if b else '') + '</li>' for a, b in S['items']) + '</ol>'
    if k == 'grid':
        return '<div class="sch grid">' + ''.join(f'<div class="cell"><b>{rich(a)}</b><span>{rich(b)}</span></div>' for a, b in S['items']) + '</div>'
    if k in ('wheel', 'pyramid', 'stairs', 'rings', 'venn', 'matrix', 'tri', 'fish', 'cheese'):
        return '<ul class="figl">' + ''.join(f'<li><b>{rich(x[0])}</b>' + (f' {rich(x[1])}' if len(x) > 1 and x[1] else '') + '</li>' for x in S['items']) + '</ul>'
    raise ValueError('schéma inconnu : ' + k)
def cards_html(F):
    """fiches courtes (version 2.2.2) : une notion par fiche, comme une fiche faite à la main (titre surligné, définition,
    schéma, l'essentiel, exemple, piège)"""
    cards = F['cards']
    o = [f'<div class="one"><b>Le cours en une phrase.</b> {rich(F["one"])}</div>',
         '<nav class="fc-toc">' + ''.join(f'<a href="#fc{i + 1}" class="c-{c.get("col", "gold")}">{i + 1}. {e(c["title"])}</a>' for i, c in enumerate(cards)) + '</nav>']
    for i, c in enumerate(cards):
        h = [f'<section class="fc c-{c.get("col", "gold")}" id="fc{i + 1}"><div class="fc-h"><span class="fc-n">{i + 1}</span><h3><span class="hl">{e(c["title"])}</span></h3></div>']
        if c.get('intro'): h.append(f'<p class="fc-i">{rich(c["intro"])}</p>')
        if c.get('def'): h.append(f'<div class="fc-def"><b>{rich(c["def"][0])}</b> : {rich(c["def"][1])}</div>')
        if c.get('schema'): h.append(schema_html(c['schema']))
        if c.get('points'): h.append('<ul class="fc-p">' + ''.join(f'<li>{rich(x)}</li>' for x in c['points']) + '</ul>')
        if c.get('ex'): h.append(f'<div class="fc-ex"><span>Exemple</span>{rich(c["ex"])}</div>')
        if c.get('trap'): h.append(f'<div class="fc-tr"><span>Piège</span>{rich(c["trap"])}</div>')
        if c.get('mem'): h.append(f'<div class="fc-mem"><span>Pour s’en souvenir</span>{rich(c["mem"])}</div>')
        h.append('</section>')
        o.append(''.join(h))
    if F.get('sources'): o.append(f'<p class="note">{e(F["sources"])}</p>')
    return '\n'.join(o)
def fiche_html(F):
    if F.get('cards'): return cards_html(F)
    o = [f'<div class="one"><b>Le cours en une phrase.</b> {e(F["one"])}</div>']
    if F.get('blocks'):   # fiche dans l'ordre de la page : intertitres, idées, schémas, tableaux, paragraphes
        for b in F['blocks']:
            k = b[0]
            if k == 'h': o.append(f'<p class="tt">{e(b[1])}</p>')
            elif k == 'idea': o.append(f'<p class="idea"><b>{e(b[1])}{"" if b[1][-1:] in "?!." else "."}</b> {e(b[2])}</p>')
            elif k == 'steps': o.append(steps_html(b[1], b[2], b[3] if len(b) > 3 else None))
            elif k == 'table': o.append(table_html(b[1:]))
            elif k == 'p': o.append(f'<p>{e(b[1])}</p>')
            else: raise ValueError('bloc inconnu : ' + k)
        if F.get('traps'):
            o.append('<p class="tt">Les pièges à éviter</p><p>' + ' '.join(e(x) for x in F['traps']) + '</p>')
        if F.get('sources'):
            o.append(f'<p class="note">{e(F["sources"])}</p>')
        return '\n'.join(o)
    o += [f'<p class="idea"><b>{e(t)}.</b> {e(p)}</p>' for t, p in F.get('ideas', [])]
    if F.get('steps'):
        o.append(f'<p class="tt">{e(F.get("steps_title") or "Les étapes")}</p><ol class="steps">' + ''.join(f'<li><b>{e(a)}</b> : {e(b)}</li>' for a, b in F['steps']) + '</ol>')
        if F.get('steps_note'):
            o.append(f'<p class="note">{e(F["steps_note"])}</p>')
    tabs = [table_html(t) for t in F.get('tables', [])]
    verso = [f'<p class="idea"><b>{e(t)}.</b> {e(p)}</p>' for t, p in F.get('ideas_verso', [])]
    o += (tabs + verso) if F.get('ideas_after_tables') else (verso + tabs)
    if F.get('traps'):
        o.append('<p class="tt">Les pièges à éviter</p><p>' + ' '.join(e(x) for x in F['traps']) + '</p>')
    return '\n'.join(o)
