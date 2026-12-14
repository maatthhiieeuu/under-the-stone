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
    return f'<p class="tt">{e(title)}</p><table><thead><tr>{th}</tr></thead><tbody>{tr}</tbody></table>'


def fiche_html(F):
    o = [f'<div class="one"><b>Le cours en une phrase.</b> {e(F["one"])}</div>']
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
