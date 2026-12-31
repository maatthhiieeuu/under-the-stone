"""La boucle du matin (version 3.4) : les réponses de Matt changent le cours, la fiche et les questions, puis on mesure si ça a marché.

  1. Regarder    live.py journal …   puis   edit.py diag JOURNAL.json      ce qui résiste, notion par notion, et ce qui a déjà été essayé
  2. Changer     edit.py sec / card / quiz                                 le passage, la fiche, la question (toujours les trois ensemble)
  3. Vérifier    edit.py diag, les jours suivants                          réussite avant et après chaque changement
  4. Ajuster     si l'effet est nul : changer de moyen (exemple, comparaison, schéma, repère), pas seulement de mots

Tout est écrit dans src/sources.enc (chiffré) : le cours n'existe qu'une fois. Le registre des changements est privé.

Commandes (mot de passe dans SP_PASS, registre privé dans SP_REG) :
  edit.py get COURS DOSSIER                    écrit COURS.md et FICHE.json dans un dossier privé
  edit.py sec COURS "titre ou n°" FICHIER.md "pourquoi"     remplace une partie du cours (le titre « ## » peut changer)
  edit.py md COURS FICHIER.md ["pourquoi"]     remplace le texte entier ; sans « pourquoi », rien n'est signalé dans l'appli
  edit.py fiche COURS FICHE.json ["pourquoi"]  remplace la fiche entière (les questions gardent leur historique si leur texte ne change pas)
  edit.py card COURS id FICHIER.json "pourquoi"             remplace une petite fiche (la notion garde son id)
  edit.py quiz FICHIER.json ["pourquoi"]      réécrit des questions de base : {"Cours|n": {"q", "a", "ex", "no", "neuf": 1}} (champs changés seulement ;
                                               l'historique et les autres formulations restent, sauf avec « neuf » : autre question)
  edit.py modeles FICHIER.json                 publie les modèles du métier (docs/data/live/mod.enc)
  edit.py refaire COURS DOSSIER ["pourquoi"]   cours entier au gabarit : COURS.md, et FICHE.json {"cut": [1, 2, 4], "one", "cards": [... "p": n° de partie],
                                               "quiz": {"3": {"q", "a", "ex", "no", "neuf"}}} ; tout est contrôlé avant d'être enregistré
  edit.py recouper COURS...                    recalcule les leçons (850 mots au plus) ; jamais sur un cours commencé
  edit.py lint [COURS]                         phrases à reprendre (règle « lecture claire »), leçons hors gabarit, schémas absents du texte
  edit.py phrases COURS [FICHIER.txt]          les numérote ; avec un fichier « n| nouvelle phrase » par ligne, les remplace (« n| » : la supprime)
  edit.py diag JOURNAL.json                    notions qui résistent, changements déjà faits et leur effet
Après une modification de cours : python3 tools/audio.py --only COURS (PIPER_VOICES=…), puis prepush et publication.
"""
import os, sys, re, json, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build, render, notions

REG = os.environ.get('SP_REG', '')                       # registre privé des changements, hors du dépôt
day = lambda: datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=1))).strftime('%Y-%m-%d')


def src(key): return build.unseal(key, open(build.SRC, 'rb').read())
def find(s, k): return next((c for c in s['courses'] if c['key'] == k), None) or sys.exit('cours inconnu : ' + k)
def save(key, meta, s): open(build.SRC, 'wb').write(build.seal(key, s)); build.build(key, meta)


def note(k, what, ids, why):
    """registre privé : ce qui a été changé, pour quelle notion, et quand"""
    R = json.load(open(REG, encoding='utf-8')) if os.path.exists(REG) else []
    R.append({'d': day(), 'k': k, 'quoi': what, 'no': ids, 'why': why}); json.dump(R, open(REG, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


def secs(md):
    P = re.split(r'(?m)^(?=## )', md); return P[0], P[1:]
head = lambda x: x.split('\n', 1)[0][3:].strip()


def propre(k, md):
    L = render.lourd(md)
    if L: sys.exit(f'{k} : {len(L)} phrase(s) à reprendre, rien n’est enregistré :\n' + '\n'.join(f'- [{a}] {b}' for a, b in L[:25]))


def put_md(c, md, why, force=False):
    """remplace le texte ; les parties changées sont signalées, les liens suivent un titre modifié"""
    if not force: propre(c['key'], md)
    assert md.split('\n', 1)[0].startswith('# ' + c['key']), 'la 1re ligne doit être « # Cours · Titre »'
    _, A = secs(c['md']); _, B = secs(md); old, new = [head(x) for x in A], [head(x) for x in B]
    if len(A) == len(B): ren = {a: b for a, b in zip(old, new) if a != b}
    else: ren = {a: next((b for b in new if b.split('.')[0] == a.split('.')[0]), a) for a in old if a not in new}; c['cut'] = None
    for x in c['fiche']['cards']: x['p'] = ren.get(x.get('p'), x.get('p'))
    for x in c.get('chg') or []: x['p'] = ren.get(x['p'], x['p'])
    was = {head(x): x for x in A}; ch = [h for h, x in zip(new, B) if x.strip() != was.get(next((a for a, b in ren.items() if b == h), h), '').strip() and not render.folded(x)]
    if why:
        for h in ch: c['chg'] = [x for x in c.get('chg') or [] if x['p'] != h] + [{'p': h, 'd': day(), 'w': why, 't': int(datetime.datetime.now().timestamp() * 1000)}]
        note(c['key'], 'cours', [x['id'] for x in c['fiche']['cards'] if x['p'] in ch], why)
    c['md'] = md; return ch


def cmd_get(key, meta, a):
    c = find(src(key), a[0]); os.makedirs(a[1], exist_ok=True)
    open(os.path.join(a[1], 'COURS.md'), 'w', encoding='utf-8').write(c['md'])
    json.dump({'key': c['key'], 'fiche': c['fiche']}, open(os.path.join(a[1], 'FICHE.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1); print('écrit dans', a[1])


def cmd_sec(key, meta, a):
    k, ref, f, why = a; s = src(key); c = find(s, k); intro, P = secs(c['md'])
    i = int(ref) - 1 if ref.isdigit() else next((n for n, x in enumerate(P) if head(x) == ref), -1)
    if not 0 <= i < len(P): sys.exit('partie introuvable : ' + ref)
    x = open(f, encoding='utf-8').read().strip() + '\n\n'
    if not x.startswith('## '): x = '## ' + head(P[i]) + '\n\n' + x
    L = render.lourd('# x\n' + x)
    if L: sys.exit('phrase(s) à reprendre :\n' + '\n'.join(f'- [{r}] {t}' for r, t in L))
    P[i] = x; print('parties changées :', put_md(c, intro + ''.join(P), why, True)); save(key, meta, s)


def cmd_md(key, meta, a):
    s = src(key); c = find(s, a[0]); print('parties changées :', len(put_md(c, open(a[1], encoding='utf-8').read(), a[2] if len(a) > 2 else ''))); save(key, meta, s)


def cmd_fiche(key, meta, a):
    import drop
    s = src(key); c = find(s, a[0]); F = json.load(open(a[1], encoding='utf-8')); F = F.get('fiche', F); bad = drop.check_fiche(F)
    if bad: sys.exit('fiche hors du format court :\n- ' + '\n- '.join(bad))
    c['fiche'] = F
    if len(a) > 2: note(a[0], 'fiche', [x.get('id') for x in F['cards']], a[2])
    save(key, meta, s)


def cmd_card(key, meta, a):
    import drop
    k, i, f, why = a; s = src(key); c = find(s, k); C = c['fiche']['cards']; n = next((n for n, x in enumerate(C) if x['id'] == i), None)
    if n is None: sys.exit('notion inconnue ; ids : ' + ', '.join(x['id'] for x in C))
    C[n] = {**json.load(open(f, encoding='utf-8')), 'id': i, 'p': C[n]['p']}; bad = drop.check_fiche(c['fiche'])
    if bad: sys.exit('\n'.join(bad))
    note(k, 'fiche', [i], why); save(key, meta, s)


def cmd_refaire(key, meta, a):
    import drop
    k, d = a[:2]; why = a[2] if len(a) > 2 else ''; s = src(key); c = find(s, k); md = open(os.path.join(d, 'COURS.md'), encoding='utf-8').read(); F = json.load(open(os.path.join(d, 'FICHE.json'), encoding='utf-8'))
    ch = put_md(c, md, why); T = [head(x) for x in secs(md)[1]]; c['cut'] = F.get('cut')
    if F.get('one'): c['fiche']['one'] = F['one']
    old = {x['id'] for x in c['fiche']['cards']}
    if F.get('cards'):
        for x in F['cards']: x['p'] = T[int(x['p']) - 1]
        c['fiche']['cards'] = F['cards']; notions.ids(c['fiche'])
    gone = old - {x['id'] for x in c['fiche']['cards']}; fix = {f'{k}|{n}': v for n, v in (F.get('quiz') or {}).items()}
    left = [i for i, q in enumerate(c['fiche']['quiz']) if q.get('no') in gone and not fix.get(f'{k}|{i}', {}).get('no')]
    for i in list(gone): print('notion retirée :', i)
    bad = drop.check_fiche(c['fiche']) + ['passage superflu : ' + x for x in render.superflu(md)] + ['schéma absent du texte : ' + x for x in notions.coherence(md, c['fiche'])] + ['étiquette fausse trop facile : ' + x for x in notions.faciles(k, c['fiche'])]
    bad += [f'question {i} : sa notion « {c["fiche"]["quiz"][i]["no"]} » n’existe plus, lui en donner une' for i in left] + [f'leçon {n} : ' + ', '.join(E) for n, _, E in render.gabarit(md, c['cut']) if E]
    if bad: sys.exit('rien n’est enregistré :\n- ' + '\n- '.join(bad))
    if why: note(k, 'fiche', [x['id'] for x in c['fiche']['cards']], why)
    save(key, meta, s); print(f"{k} : {len(ch)} partie(s) changée(s), leçons de {', '.join(str(w) for _, w, _ in render.gabarit(md, c['cut']))} mots")
    if fix:
        import tempfile
        with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8') as t: json.dump(fix, t, ensure_ascii=False)
        cmd_quiz(key, meta, [t.name] + ([why] if why else [])); os.remove(t.name)


def cmd_recouper(key, meta, a):
    s = src(key)
    for k in a:
        c = find(s, k); w0 = render.cc_lessons(c['md'], c.get('cut'))[2]; c['cut'] = None; _, _, w, _, c['cut'] = render.cc_lessons(c['md'], None); print(k, w0, '→', w)
    save(key, meta, s)


def sig(s):
    h = 2166136261
    for ch in s: h = ((h ^ ord(ch)) * 16777619) & 0xffffffff
    o = ''
    while h: o = '0123456789abcdefghijklmnopqrstuvwxyz'[h % 36] + o; h //= 36
    return o or '0'


def cmd_quiz(key, meta, a):
    import live
    X = json.load(open(a[0], encoding='utf-8')); s = src(key); err = []; B, D = live.load(key, 'base'), live.load(key, 'day'); ids = {}
    for i, v in X.items():
        k, n = i.split('|'); c = find(s, k); q = c['fiche']['quiz'][int(n)]; old = q['q']
        for f in ('q', 'ex'):
            if v.get(f): q[f] = live.typo(v[f])
        if v.get('a'): q['a'] = [live.typo(x) for x in v['a']]
        if v.get('no'): q['no'] = v['no']
        if len(set(q['a'])) != 4: err.append(f'{i} : quatre réponses différentes attendues')
        if any(render.BAVARD.search(t) for t in [q['q'], q['ex'], *q['a']]): err.append(f'{i} : parle de la fiche ou du cours : ' + q['q'])
        if q['no'] not in {x['id'] for x in c['fiche']['cards']}: err.append(f'{i} : notion inconnue')
        ids.setdefault(k, set()).add(q['no'])
        if q['q'] == old: continue
        if v.get('neuf'):
            q.pop('was', None)
            for L in (B, D):
                for f in ('alt', 'o', 'ex', 'off', 'note'): L.get(f, {}).pop(i, None)
        else:
            q['was'] = (q.get('was') or []) + [sig(old)]
            for L in (B, D):
                if i in L.get('o', {}): L['o'][i] = q['q'][:40]
    if err: sys.exit('\n'.join(err))
    if len(a) > 1:
        for k, S1 in ids.items(): note(k, 'question', sorted(S1), a[1])
    live.store(key, meta, 'base', B); live.store(key, meta, 'day', D); save(key, meta, s); print(len(X), 'question(s) reprise(s)')


def cmd_modeles(key, meta, a):
    import drop, live
    L = json.load(open(a[0], encoding='utf-8')); keys = {c['key'] for c in src(key)['courses']}; err = []
    F = {'cards': L}; notions.ids(F)
    for c in L:
        n = drop.card_words(c)
        if not 10 <= n <= 75: err.append(f"{c['title']} : {n} mots")
        if c.get('k') and c['k'] not in keys: err.append(f"{c['title']} : cours inconnu {c['k']}")
        if not c.get('schema'): err.append(f"{c['title']} : sans schéma")
        if not c.get('src'): err.append(f"{c['title']} : sans source")
    if len({c['id'] for c in L}) != len(L): err.append('deux modèles de même identifiant')
    if err: sys.exit('\n'.join(err))
    live.store(key, meta, 'mod', {'cards': L}); build.stamp_shell(); print(len(L), 'modèles')


def cmd_lint(key, meta, a):
    n = hors = 0
    for c in src(key)['courses']:
        if a and c['key'] not in a: continue
        L = render.lourd(c['md']); n += len(L); print(f"{c['key']} : {len(L)} phrase(s) à reprendre")
        F = ['étiquette fausse trop facile : ' + x for x in notions.faciles(c['key'], c['fiche'])] + ['schéma absent du texte : ' + x for x in notions.coherence(c['md'], c['fiche'])]; n += len(F); print('\n'.join('- ' + x for x in F), end='\n' if F else '')
        G = [f"leçon {i} : {', '.join(E)}" for i, _, E in render.gabarit(c['md'], c.get('cut')) if E]; hors += len(G) > 0
        if G: print('  hors gabarit : ' + ' ; '.join(G))
        if a: print('\n'.join(f'- [{r}] {t}' for r, t in L))
    print(f'{hors} cours hors gabarit, à réécrire avant qu’il les lise'); print('total', n)


def cmd_phrases(key, meta, a):
    s = src(key); c = find(s, a[0]); L = [t for _, t in render.lourd(c['md'])]
    if len(a) < 2: print('\n'.join(f'{i}| {t}' for i, t in enumerate(L))); return
    md, bad = c['md'], []
    for ln in open(a[1], encoding='utf-8').read().split('\n'):
        if not ln.strip() or ln.startswith('#'): continue
        n, new = ln.split('|', 1); old = L[int(n)]; new = new.strip().replace("'", '’'); F = lambda t: re.compile(r'\s+'.join(re.escape(w) for w in t.split())).findall(md); m = F(old)
        if not m and old.startswith('Ce cours '):                          # début remis en forme à l'affichage (render.lean_intro) : la phrase de source part avec
            m = F('Il ' + old[9:]); g = re.search(r'Ce cours (?:reprend|rassemble)[^\n]*?\. (?=' + re.escape(m[0][:60]) + ')', md) if m else None
            if g: md = md.replace(g[0], '', 1)
        if len(m) != 1: bad.append(f'{n} : trouvée {len(m)} fois'); continue
        md = md.replace(m[0], new) if new else re.sub(r'\s*' + re.escape(m[0]), '', md)
        bad += [f'{n} : [{r}] {t}' for r, t in render.lourd('# x\n\n## x\n' + new)]
    if bad: sys.exit('rien n’est enregistré :\n' + '\n'.join(bad))
    left = len(render.lourd(md)); put_md(c, md, '', True); save(key, meta, s); print(f"{a[0]} : {len(L)} phrase(s) à reprendre, il en reste {left}")


STEP = ['une autre explication dans le cours et une question qui vise la confusion', 'un autre moyen : schéma, comparaison avec l’usine ou repère à retenir', 'reprendre depuis la base : définition seule, un exemple, un contre-exemple', 'lui demander ce qui bloque : trois changements sans effet']


def cmd_diag(key, meta, a):
    """notion par notion : erreurs, essais, effet mesuré, et le prochain moyen à employer"""
    J = json.load(open(a[0], encoding='utf-8')); S = src(key); R = json.load(open(REG, encoding='utf-8')) if os.path.exists(REG) else []
    N, C = {}, {c['key']: c for c in S['courses']}
    dn = lambda m: datetime.datetime.fromtimestamp(m * 60, datetime.timezone(datetime.timedelta(hours=1))).strftime('%Y-%m-%d')
    import live; D = live.load(key, 'day'); more = {f"{k}|{q['i']}": q.get('no', '') for k, L in D['add'].items() for q in L}
    def no_of(i):
        k, n = i.split('|', 1)
        if n[:2] in ('d:', 'o:'): return k, n[2:]
        if n.isdigit() and k in C and int(n) < len(C[k]['fiche']['quiz']): return k, C[k]['fiche']['quiz'][int(n)].get('no', '')
        return k, more.get(i, '')
    for e in J['jr']:
        k, n = no_of(e[1])
        if n: N.setdefault((k, n), []).append((dn(e[0]), live.juste(e), e))
    st = J.get('no') or {}; print(f"{len(N)} notion(s) travaillée(s) ; états : " + ', '.join(f"{w} {sum(1 for v in st.values() if v[4] == s)}" for s, w in (('bad', 'à éclaircir'), ('mid', 'en cours'), ('ok', 'acquises'), ('top', 'solides'))))
    for (k, n), L in sorted(N.items(), key=lambda x: -sum(not ok for _, ok, _ in x[1])):
        ko = [x for x in L if not x[1] and x[2][5] != 'c']
        if not ko: continue
        card = next((x for x in C[k]['fiche']['cards'] if x['id'] == n), None) if k in C else None; tr = [r for r in R if r['k'] == k and n in (r['no'] or [])]
        print(f"\n## {k} · {card['title'] if card else n} ({n}) : {len(ko)} erreur(s) sur {len([x for x in L if x[2][5] != 'c'])}, état {(st.get(f'{k}|{n}') or ['', '', '', '', '?'])[4]}" + (f" ; cours : « {card['p']} »" if card else ''))
        for d, _, e in ko[-4:]: print(f"   {d} {e[1]} ({e[2]}) : " + (e[7] if len(e) > 7 else f'réponse n° {e[3]}'))
        done = sorted({r['d'] for r in tr})
        for d in done:
            b, f = [x for x in L if x[0] < d or (x[0] == d and not x[1])], [x for x in L if x[0] > d and x[2][5] != 'c']
            print(f"   changé le {d} ({', '.join(sorted({r['quoi'] for r in tr if r['d'] == d}))}) : " + (f"{sum(x[1] for x in f)} juste(s) sur {len(f)} depuis" + (' → ça tient' if len(f) > 1 and all(x[1] for x in f) else ' → pas encore, changer de moyen' if any(not x[1] for x in f) else '') if f else 'pas encore reposée'))
        if not done or any(not x[1] for x in L if x[0] > done[-1]): print('   à faire : ' + STEP[min(len(done), 3)])
    for i, g in J.get('gaps', {}).items():                                    # écarts plus anciens que le journal
        k, n = no_of(i)
        if (k, n) not in N or not any(not ok for _, ok, _ in N[(k, n)]): print(f"\nécart ouvert {i} ({n}) : raté le {g[5]}, à reposer le {g[0]}, {g[1]} réussite(s) sur 3" + (f" ; changé le {', '.join(sorted({r['d'] for r in R if r['k'] == k and n in (r['no'] or [])}))}" if any(r['k'] == k and n in (r['no'] or []) for r in R) else ' ; cours pas encore changé'))


if __name__ == '__main__':
    a = sys.argv[1:]; f = globals().get('cmd_' + (a[0] if a else ''))
    if not f: sys.exit(__doc__)
    if a[0] in ('sec', 'md', 'fiche', 'card', 'quiz', 'diag') and not REG: sys.exit('SP_REG manquant : chemin du registre privé des changements')
    f(*build.get_key(), a[1:])
