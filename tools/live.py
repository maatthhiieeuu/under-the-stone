"""Questions refaites d'après les réponses de Matt (version 3.3 de l'appli) : formulations, questions plus dures, mots
personnels et petites fiches. Tout est chiffré avec la clé de l'appli, comme les cours ; le dépôt est public.

- docs/data/live/base.enc : au moins une autre formulation pour chaque question de la banque ;
- docs/data/live/day.enc  : ce qui est ajouté chaque matin d'après le journal des réponses ;
- docs/data/meta.json, clé « q » : version de chaque fichier (l'appli télécharge seulement ce qui a changé).

Commandes (mot de passe dans la variable SP_PASS) :
  live.py base DOSSIER          reconstruit base.enc à partir des fichiers .txt du dossier
  live.py add FICHIER.txt       ajoute des formulations, des questions et des mots personnels à day.enc
  live.py card FICHIER.json     ajoute une petite fiche personnelle : {"k": cours, "t": titre, "one": phrase, "cards": [...]}
  live.py msg "français" ["anglais"]   mot du jour, affiché en tête d'Aujourd'hui (ce jour seulement)
  live.py first COURS...        place ces cours en tête des premières lectures (sans argument : aucun)
  live.py drop ID FORME         retire une formulation ou une question ajoutée
  live.py show COURS [n...]     questions d'un cours, avec toutes leurs formulations
  live.py journal [ÉTAT.json]   lit le journal envoyé par l'appli : niveaux, écarts, réponses nouvelles, travail à faire
  live.py check                 contrôle les deux fichiers contre les cours publiés

Format des fichiers .txt :
  ## Clé du cours
  @3                nouvelle formulation de la question 3 (@3 ! : l'originale ne sera plus posée)
  @+ n4 L2 #les-3m  question nouvelle, niveau 4, leçon 2, notion « les-3m » (ids : edit.py get)
  @=                deuxième texte de la question nouvelle écrite juste au-dessus : obligatoire, une question ratée revient avec d'autres mots
  ? question        + bonne réponse        - mauvaise réponse (trois)        = explication
  > mot personnel, affiché après la réponse        =o nouvelle explication de la question d'origine
"""
import os, sys, re, json, gzip, glob, base64, hashlib, datetime, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build, render

LIVE = os.path.join(build.DATA, 'live')
REPO = 'maatthhiieeuu/under-the-stone'
PARTS = ('o', 'alt', 'ex', 'off', 'note', 'add')
LMAX = {'q': 215, 'a': 92, 'ex': 215, 'note': 260}
PAL = ['fragile', 'moyen', 'bon', 'exceptionnel']
KIND = {'hole': 'élément caché', 'pair': 'sens → nom', 'rpair': 'nom → sens', 'def': 'définition', 'term': 'mot défini', 'ord': 'remettre dans l’ordre', 'next': 'élément suivant', 'cls': 'classer', 'clz': 'définition à compléter', 'sig': 'sigle → sens', 'gis': 'sens → sigle'}
CTX = {'c': 'reprise', 'a': 'fin de leçon', 'k': 'je connais déjà', 'r': 'rappel', 'f': 'éclair', 'd': 'défense', 's': 'mort subite'}
day = lambda: datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=1))).strftime('%Y-%m-%d')
typo = lambda t: re.sub(r"(?<=\w)'(?=\w|«)", '’', t).replace("'", '’').strip()


# ---------- lecture et écriture ----------
def load(key, f):
    p = os.path.join(LIVE, f + '.enc')
    d = build.unseal(key, open(p, 'rb').read()) if os.path.exists(p) else {}
    for k in PARTS: d.setdefault(k, {})
    d.setdefault('cards', []); return d


def store(key, meta, f, d):
    os.makedirs(LIVE, exist_ok=True)
    d = {k: v for k, v in d.items() if v}
    open(os.path.join(LIVE, f + '.enc'), 'wb').write(build.seal(key, d))
    h = hashlib.sha256(json.dumps(d, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:10]
    meta.setdefault('q', {})[f] = h; build.save_meta(meta)
    print(f'{f}.enc : version {h}, {os.path.getsize(os.path.join(LIVE, f + ".enc")) // 1024} Ko')


def bank(key):
    """les questions de tous les cours publiés, dépôts du matin compris (comme dropMerge, docs/drop.js)"""
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding
    rd = lambda *p: open(os.path.join(build.DATA, *p), 'rb').read()
    idx, out, when = build.unseal(key, rd('index.enc')), {}, {}
    for c in idx['courses']:
        b = build.unseal(key, rd('c', c['id'] + '.enc')); out[c['key']] = b['quiz']; when[c['key']] = c.get('t', ''); NO[c['key']] = [x['id'] for x in b.get('cards', [])]
    if os.path.exists(os.path.join(build.DATA, 'drop', 'index.json')):
        k = rd('drop', 'key.enc'); pk = serialization.load_der_private_key(build.AESGCM(key).decrypt(k[:12], k[12:], None), None)
        for d in sorted(json.loads(rd('drop', 'index.json'))['drops'], key=lambda d: d['t']):
            u = rd('drop', d['id'] + '.enc'); n = u[0] << 8 | u[1]
            ck = pk.decrypt(u[2:2 + n], padding.OAEP(padding.MGF1(hashes.SHA256()), hashes.SHA256(), None))
            p = build.unseal(ck, u[2 + n:]); c = p['course']
            if when.get(c['key'], '') <= c.get('t', ''): out[c['key']] = p['body']['quiz']; when[c['key']] = c.get('t', ''); NO[c['key']] = [x['id'] for x in p['body'].get('cards', [])]
    return out


def parse(path):
    k, out, cur = None, [], None
    for n, raw in enumerate(open(path, encoding='utf-8'), 1):
        s = raw.rstrip('\n')
        if not s.strip(): continue
        if s.startswith('## '): k = s[3:].strip(); continue
        if s.startswith('@'):
            m = re.match(r'@\+\s+n([1-4])\s+L(\d+)(?:\s+#([\w-]+))?\s*$', s)
            if m: cur = {'key': k, 'new': 1, 'lv': int(m[1]), 'ls': int(m[2]) - 1, 'no': m[3] or '', 'a': [], 'ln': n}
            elif s.strip() == '@=':
                new = next((x for x in reversed(out) if x.get('new')), None) or sys.exit(f'{path}:{n} : « @= » sans question nouvelle au-dessus')
                cur = {'key': k, 'of': new, 'n': '', 'off': False, 'a': [], 'ln': n}
            else:
                m = re.match(r'@(\d+|n\w+)\s*(!?)\s*$', s)
                if not m: sys.exit(f'{path}:{n} : en-tête inconnu : {s}')
                cur = {'key': k, 'n': m[1], 'off': bool(m[2]), 'a': [], 'ln': n}
            out.append(cur); continue
        if s.startswith('=o '): cur['exo'] = typo(s[3:]); continue
        c, v = s[0], typo(s[1:])
        if c == '?': cur['q'] = v
        elif c == '+': cur['a'].insert(0, v)
        elif c == '-': cur['a'].append(v)
        elif c == '=': cur['ex'] = v
        elif c == '>': cur['note'] = v
        else: sys.exit(f'{path}:{n} : ligne inconnue : {s}')
    return out


def bad(x):
    """défauts d'une formulation"""
    o = []
    if not x.get('q') or not x.get('ex') or len(x['a']) != 4: o.append('incomplète')
    elif len({a.lower() for a in x['a']}) != 4: o.append('deux réponses identiques')
    if len(x.get('q', '')) > LMAX['q']: o.append(f'question trop longue ({len(x["q"])})')
    if x['a'] and max(map(len, x['a'])) > LMAX['a']: o.append(f'réponse trop longue ({max(map(len, x["a"]))})')
    if len(x.get('ex', '')) > LMAX['ex']: o.append(f'explication trop longue ({len(x["ex"])})')
    if any(render.BAVARD.search(t) for t in [x.get('q', ''), x.get('ex', ''), *x['a']]): o.append('parle de la fiche ou du cours, au lieu du métier')
    if len(x.get('note', '')) > LMAX['note']: o.append(f'mot personnel trop long ({len(x["note"])})')
    return o


NO = {}                     # ids des notions par cours, remplis par bank()


def put(d, B, X, name, other=None):
    """range des blocs lus dans d ; name(id, liste) donne la clé de la formulation"""
    err = []; seen = {q['q'] for Q in B.values() for q in Q}
    for src in (d, other or {}):
        for L in list(src.get('alt', {}).values()) + list(src.get('add', {}).values()): seen |= {v['q'] for v in L}
    for x in X:
        k, w = x['key'], f"{x['key']} l.{x['ln']}"
        if k not in B: err.append(f'{w} : cours inconnu'); continue
        only_note = not x.get('q') and not x['a'] and (x.get('note') or x.get('exo'))
        e = [] if only_note else bad(x)
        if x.get('q') in seen: e.append('question déjà posée ailleurs')
        if x.get('new') and x['no'] not in NO.get(k, ()): e.append('notion à indiquer après la leçon : ' + ' '.join('#' + i for i in NO.get(k, ())))
        if x.get('new'):
            L = d['add'].setdefault(k, []); i = name(k, [v['i'] for v in L], 'n'); id_ = x['id'] = f'{k}|{i}'
            if not e: L.append({'i': i, 'lv': x['lv'], 'ls': x['ls'], 'no': x['no'], 'q': x['q'], 'a': x['a'], 'ex': x['ex'], 't': day()})
        else:
            if x.get('of'): x['n'] = x['of'].get('id', k + '|').split('|')[1] or 'refusée'
            id_ = f"{k}|{x['n']}"
            if not x['n'].isdigit() and not any(v['i'] == x['n'] for src in (d, other or {}) for v in src.get('add', {}).get(k, [])): err.append(f'{w} : question ajoutée {x["n"]} inconnue'); continue
            if x['n'].isdigit():
                if int(x['n']) >= len(B[k]): err.append(f'{w} : question {x["n"]} absente'); continue
                d['o'][id_] = B[k][int(x['n'])]['q'][:40]
            if not only_note and not e:
                L = d['alt'].setdefault(id_, []); L.append({'k': name(id_, [v['k'] for v in L], 'd'), 'q': x['q'], 'a': x['a'], 'ex': x['ex'], 't': day()})
            if x.get('off'): d['off'][id_] = 1
            if x.get('exo'): d['ex'][id_] = x['exo']
        if x.get('note'): d['note'][id_] = x['note']
        if x.get('q'): seen.add(x['q'])
        err += [f'{w} : {m}' for m in e]
    if err: print('\n'.join(err)); sys.exit(f'{len(err)} défaut(s) : rien n’est enregistré')
    return d


def longest(L): n = sum(len(v['a'][0]) >= max(map(len, v['a'][1:])) for v in L); return f'{n} sur {len(L)} ont la bonne réponse comme plus longue'


# ---------- commandes ----------
def cmd_base(key, meta, a):
    B, X = bank(key), []
    for f in sorted(glob.glob(os.path.join(a[0], '*.txt'))): X += parse(f)
    d = put({k: {} for k in PARTS}, B, X, lambda i, L, p: f'b{len(L) + 1}'); d.pop('add')
    for L in d['alt'].values():
        for v in L: v.pop('t')
    miss = [f'{k}|{n}' for k in B for n in range(len(B[k])) if f'{k}|{n}' not in d['alt']]
    print(f"{sum(map(len, d['alt'].values()))} formulations, {len(d['off'])} questions d’origine mises de côté ; {longest([v for L in d['alt'].values() for v in L])}")
    if miss: print('sans autre formulation :', ', '.join(miss))
    store(key, meta, 'base', d)


def cmd_add(key, meta, a):
    d, X, t = load(key, 'day'), parse(a[0]), day()[5:].replace('-', '')
    def name(_, L, p):
        for c in 'abcdefghijklmnopqrstuvwxyz':
            if f'{p}{t}{c}' not in L: return f'{p}{t}{c}'
        sys.exit('trop d’ajouts le même jour')
    put(d, bank(key), X, name, load(key, 'base')); print(f"{len(X)} ajout(s) ; {longest([x for x in X if x['a']])}"); store(key, meta, 'day', d)


def cmd_card(key, meta, a):
    F, d = json.load(open(a[0], encoding='utf-8')), load(key, 'day')
    if F['k'] not in bank(key): sys.exit('cours inconnu : ' + F['k'])
    n = sum(c['d'] == day() for c in d['cards']) + 1
    d['cards'].append({'i': f"c{day()[5:].replace('-', '')}{n}", 'k': F['k'], 't': typo(F['t']), 'd': day(), 'c': F['cards'], 'h': ''})
    store(key, meta, 'day', d)


def cmd_msg(key, meta, a):
    d = load(key, 'day'); d['msg'] = {'d': day(), 'fr': typo(a[0]), **({'en': typo(a[1])} if len(a) > 1 else {})}; store(key, meta, 'day', d)


def cmd_first(key, meta, a):
    """cours à lire avant les autres (sans argument : plus aucun)"""
    B, d = bank(key), load(key, 'day')
    for k in a:
        if k not in B: sys.exit('cours inconnu : ' + k)
    d['first'] = a; store(key, meta, 'day', d)


def cmd_drop(key, meta, a):
    for f in ('day', 'base'):
        d = load(key, f); n = 0
        L = d['alt'].get(a[0], []); k = [v for v in L if v['k'] != a[1]]
        if len(k) < len(L): d['alt'][a[0]] = k; n = 1
        c = a[0].split('|')[0]; L = d['add'].get(c, []); k = [v for v in L if v['i'] != a[1]]
        if len(k) < len(L): d['add'][c] = k; n = 1
        if n: store(key, meta, f, d); return
    sys.exit('introuvable')


def forms(key):
    """toutes les formulations, par question"""
    b, d, out = load(key, 'base'), load(key, 'day'), {}
    for x in (b, d):
        for i, L in x['alt'].items(): out.setdefault(i, []).extend(L)
    return out, b, d


def cmd_show(key, meta, a):
    B, (A, b, d) = bank(key), forms(key); k, only = a[0], a[1:]
    Q = [(str(n), q) for n, q in enumerate(B[k])] + [(q['i'], q) for q in d['add'].get(k, [])]
    for n, q in Q:
        if only and n not in only: continue
        i = f'{k}|{n}'; off = i in b['off'] or i in d['off']
        print(f"\n[{n}] niveau {q['lv']}, leçon {q.get('ls', -1) + 1}{' (mise de côté)' if off else ''}\n  ? {q['q']}\n  + {q['a'][0]}\n" + '\n'.join('  - ' + x for x in q['a'][1:]) + f"\n  = {d['ex'].get(i) or b['ex'].get(i) or q.get('ex', '')}")
        for v in A.get(i, []): print(f"  ({v['k']}) ? {v['q']}\n       + {v['a'][0]}\n" + '\n'.join('       - ' + x for x in v['a'][1:]) + f"\n       = {v['ex']}")
        if i in d['note']: print('  > ' + d['note'][i])


def fetch():
    """le journal : un billet du dépôt, écrit par l'appli de Matt et par elle seule (il ne s'ouvre qu'avec sa clé)"""
    u = f'https://api.github.com/repos/{REPO}/issues?state=all&per_page=100&creator={REPO.split("/")[0]}'
    r = urllib.request.Request(u, headers={'Accept': 'application/vnd.github+json', 'User-Agent': 'live.py', 'Cache-Control': 'no-cache'})
    L = [x for x in json.load(urllib.request.urlopen(r, timeout=30)) if x['title'] == 'Journal' and (x.get('body') or '').startswith('J1.')]
    return max(L, key=lambda x: x['updated_at']) if L else None


def openj(key, body):
    u = base64.b64decode(body.strip()[3:]); pt = build.AESGCM(key).decrypt(u[1:13], u[13:], None)
    return json.loads(gzip.decompress(pt) if u[0] else pt)


EXO = ('d:', 'o:', 's:')


def juste(e):
    """ligne du journal juste ou non ; exercice : un texte (ce qu'il a répondu) termine la ligne seulement quand c'est faux.
    Jusqu'à la 3.4.2, le 4e champ d'un exercice donnait la place du bouton touché, pas 0 ou 1 : ne jamais s'y fier."""
    return len(e) < 8 if e[1].split('|', 1)[1][:2] in EXO else e[3] == 0


def cmd_journal(key, meta, a):
    it = fetch()
    if not it: print('Aucun journal reçu : la clé d’envoi n’est pas encore créée dans l’appli.'); return
    J, st = openj(key, it['body']), {}
    if a and os.path.exists(a[0]): st = json.load(open(a[0]))
    B, (A, b, d) = bank(key), forms(key); since = st.get('last', 0)
    def q_of(i):
        k, n = i.split('|', 1); Q = B.get(k) or []
        return Q[int(n)] if n.isdigit() and int(n) < len(Q) else next((x for x in d['add'].get(k, []) if x['i'] == n), None)
    def f_of(i, f): q = q_of(i); return q if f in ('o', '') else next((v for v in A.get(i, []) if v['k'] == f), q)
    hm = lambda m: datetime.datetime.fromtimestamp(m * 60, datetime.timezone(datetime.timedelta(hours=1))).strftime('%d/%m %H:%M')
    print(f"Journal envoyé le {J['at'][:16].replace('T', ' ')} (UTC), appli {J['app']}, questions connues du téléphone : {J.get('q')} ; publiées : {meta.get('q')}")
    new = [e for e in J['jr'] if e[0] > since]
    ok = sum(map(juste, new)); print(f"\n{len(new)} réponse(s) nouvelle(s), {ok} juste(s)")
    by = {}
    for e in new: by.setdefault(e[1].split('|')[0], []).append(e)
    for k, L in sorted(by.items()): print(f"- {k} : {sum(map(juste, L))} sur {len(L)}, {sum(e[4] for e in L) // len(L)} s en moyenne")
    wrong = [e for e in new if not juste(e)]
    if wrong: print('\n# Erreurs nouvelles')
    for e in wrong:
        if e[1].split('|', 1)[1][:2] in EXO: print(f"- {hm(e[0])}, {CTX.get(e[5], e[5])}, exercice {e[1]} ({KIND.get(e[2], e[2])}), {e[4]} s\n    réponse de Matt : {e[7] if len(e) > 7 else '?'}"); continue
        v, q = f_of(e[1], e[2]), q_of(e[1])
        if not q: print(f'- {e[1]} : question inconnue'); continue
        print(f"- {hm(e[0])}, {CTX.get(e[5], e[5])}, {e[1]} ({e[2]}), niveau {e[6]}, {e[4]} s\n    ? {v['q']}\n    réponse de Matt : {v['a'][e[3]] if e[3] is not None and e[3] < len(v['a']) else '?'}\n    juste : {v['a'][0]}")
    print('\n# Niveaux (palier, niveau des questions, notions réussies par niveau 1 à 4)')
    for k, (p, w, r) in sorted(J['lv'].items(), key=lambda x: (x[1][0], x[0])): print(f"- {k} : {PAL[p]}, questions de niveau {w}, {r}")
    if J['gaps']: print('\n# Écarts ouverts')
    todo, les = [], {}
    for i, (due, n, x, p, pf, xd, seen) in sorted(J['gaps'].items(), key=lambda g: g[1][0]):
        q = q_of(i)
        if not q: continue
        F = [v['k'] for v in A.get(i, [])] + ([] if i in b['off'] or i in d['off'] else ['o']); left = [f for f in F if f not in seen]
        print(f"- {i} : ratée {x} fois, la dernière le {xd}, revient le {due}, {n} réussite(s) sur 3 ; formulations jamais vues : {len(left)}")
        if len(left) < 2: todo.append(f'{i} : {2 - len(left)} nouvelle(s) formulation(s)')
        les.setdefault((i.split('|')[0], q.get('ls', -1)), []).append(i)
    for (k, l), L in les.items():
        if len(L) > 1 and not any(c['k'] == k and c.get('d', '') >= day()[:8] + '01' for c in d['cards']): todo.append(f'{k}, leçon {l + 1} : {len(L)} écarts, petite fiche personnelle')
    for k, (p, w, r) in J['lv'].items():
        n4 = sum(q['lv'] == 4 for q in B.get(k, [])) + sum(q['lv'] == 4 for q in d['add'].get(k, []))
        if w == 4 and r[3] >= n4 - 1: todo.append(f'{k} : questions de niveau 4 presque toutes réussies, en ajouter')
    print('\n# À faire'); print('\n'.join('- ' + x for x in todo) or 'Rien d’indispensable.')
    vus = set(st.get('avis', []))
    for x in J.get('avis', []):
        if x['id'] in vus: continue
        ou = 'fiche' if x['ls'] == -2 else 'cours entier' if x['ls'] < 0 else f"leçon {x['ls'] + 1}"
        print(f"\nAvis nouveau [{x['d']}] {x['k']}, {ou} : {x.get('tag', '')} {x['t']}")
    for x in J.get('ideas', []): print(f"\nIdée [{x['d'][:10]}] {x['t']}")
    if a: json.dump({'last': max([e[0] for e in J['jr']] + [since]), 'at': J['at'], 'avis': sorted(vus | {x['id'] for x in J.get('avis', [])})}, open(a[0], 'w'))
    if len(a) > 1: json.dump(J, open(a[1], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


def cmd_check(key, meta, a):
    B, err = bank(key), []
    for f in ('base', 'day'):
        d = load(key, f)
        for i, s in d['o'].items():
            k, n = i.split('|')
            if k not in B or int(n) >= len(B[k]) or not B[k][int(n)]['q'].startswith(s): err.append(f'{f} {i} : la question d’origine a changé, ses formulations ne servent plus')
        for i, L in d['alt'].items():
            if len({v['k'] for v in L}) != len(L): err.append(f'{f} {i} : deux formulations de même nom')
            for v in L: err += [f"{f} {i} {v['k']} : {m}" for m in bad(v)]
        for k, L in d['add'].items():
            for v in L:
                err += [f"{f} {k}|{v['i']} : {m}" for m in bad(v)]
                if not any(load(key, g)['alt'].get(f"{k}|{v['i']}") for g in ('base', 'day')): err.append(f"{f} {k}|{v['i']} : un seul texte, en écrire un deuxième (« @= » ou « @{v['i']} »)")
        print(f"{f} : {sum(map(len, d['alt'].values()))} formulations, {sum(map(len, d['add'].values()))} questions ajoutées, {len(d['note'])} mots personnels, {len(d['cards'])} fiches")
    miss = [f'{k}|{n}' for k in B for n in range(len(B[k])) if f'{k}|{n}' not in load(key, 'base')['alt'] and f'{k}|{n}' not in load(key, 'day')['alt']]
    if miss: print('sans autre formulation :', ', '.join(miss))
    print('\n'.join(err) or 'aucun défaut'); sys.exit(1 if err else 0)


if __name__ == '__main__':
    a = sys.argv[1:]; f = globals().get('cmd_' + (a[0] if a else ''))
    if not f: sys.exit(__doc__)
    f(*build.get_key(), a[1:])
