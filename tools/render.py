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
    if F.get('links'): o.append(f'<p class="tt">Liens avec les autres cours</p><p>{e(F["links"])}</p>')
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
        if F.get('links'):
            o.append(f'<p class="tt">Liens avec les autres cours</p><p>{e(F["links"])}</p>')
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
    if F.get('links'):
        o.append(f'<p class="tt">Liens avec les autres cours</p><p>{e(F["links"])}</p>')
    return '\n'.join(o)
