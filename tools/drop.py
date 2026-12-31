"""Dépôts chiffrés de nouveaux cours, sans le mot de passe de l'appli (version 2.6, « nouveaux cours publiés sans intervention »).

La tâche du matin n'a pas le mot de passe : elle chiffre chaque nouveau cours avec la clé PUBLIQUE de l'appli. Seul le
téléphone, une fois déverrouillé, sait ouvrir la clé privée (elle est chiffrée avec la clé de l'appli) et lit le cours.

- tools/drop_pub.pem : clé publique RSA (3072 bits), publique par nature.
- docs/data/drop/key.enc : clé privée PKCS8, chiffrée AES-GCM avec la clé de l'appli.
- docs/data/drop/<id>.enc : un dépôt = 2 octets (longueur L) + clé de contenu chiffrée RSA-OAEP SHA-256 (L octets)
  + 12 octets de vecteur + JSON chiffré AES-GCM {course, body, en, audio, t}.
- docs/data/drop/<id>-<n>.enc : audio du dépôt (Ogg Opus), chiffré avec la même clé de contenu.
- docs/data/drop/index.json : liste publique des dépôts (identifiants et dates, aucun contenu).

Commandes :
  python3 tools/drop.py add COURS.md FICHE.json [ANGLAIS.txt] [--audio DOSSIER_DES_VOIX]
      COURS.md : le cours complet en Markdown (1re ligne « # Matière-NN · Titre », parties « ## »).
      FICHE.json : {"key": "Matière-NN", "fiche": {...format court...}} (le bloc JSON du document « Fiches courtes à publier »).
      ANGLAIS.txt : l'épisode en anglais simple (environ 250 mots, niveau B1), facultatif.
  python3 tools/drop.py list
  SP_PASS=… python3 tools/drop.py keygen     (une seule fois, session qui a le mot de passe)
  SP_PASS=… python3 tools/drop.py absorb     (session qui a le mot de passe : intègre les dépôts aux sources, puis vide le dossier)
"""
import os, sys, json, re, hashlib, secrets, datetime, tempfile, struct
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.asymmetric import rsa, padding
from cryptography.hazmat.primitives import serialization, hashes

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import render, notions

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DDIR = os.path.join(ROOT, 'docs', 'data', 'drop')
PUB = os.path.join(ROOT, 'tools', 'drop_pub.pem')
OAEP = padding.OAEP(mgf=padding.MGF1(algorithm=hashes.SHA256()), algorithm=hashes.SHA256(), label=None)


def entry(key, md, fiche, t):
    """Mêmes données que build.py : entrée d'index et corps du cours."""
    body, title, lw, lt, _ = notions.body(key, md, fiche)
    v = 'd' + hashlib.sha256(json.dumps(body, ensure_ascii=False).encode()).hexdigest()[:11]
    m = render.mat(key)
    course = {'id': render.slug(key), 'key': key, 'mat': m, 'title': title.split(' · ', 1)[-1], 'color': render.COL.get(m, '#3b2a8f'), 'v': v,
              't': t, 'nq': len(fiche.get('quiz') or []), 'lw': lw, 'lt': [x[:70] for x in lt], 'no': [[x['id'], x['title']] for x in fiche['cards']]}
    return course, body


def load_index():
    p = os.path.join(DDIR, 'index.json')
    return json.load(open(p, encoding='utf-8')) if os.path.exists(p) else {'v': 1, 'drops': []}


def save_index(ix):
    json.dump(ix, open(os.path.join(DDIR, 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


def card_words(c):
    """mots d'une petite fiche, titre exclu (schéma, points, définition, exemple, piège, moyen de s'en souvenir)"""
    parts = []
    sc = c.get('schema') or {}
    for it in (sc.get('items') or []) + (sc.get('cols') or []):
        parts.append(it if isinstance(it, str) else ' '.join(str(x) for x in it))
    if sc.get('q'): parts.append(sc['q'])
    parts += list(c.get('points') or []) + [c.get('ex') or '', c.get('trap') or '', c.get('mem') or '', ' '.join(c.get('def') or [])]
    t = re.sub(r'[*=→+−×÷]', ' ', ' '.join(x for x in parts if x))
    return len([w for w in t.split() if re.search(r'\w', w)])


def check_fiche(fiche):
    """format court validé par Matt (19/12/2026), condition de son accord du 20/12/2026 : une fiche hors format n'est pas déposée"""
    bad = []
    one, cards, quiz = fiche.get('one') or '', fiche.get('cards') or [], fiche.get('quiz') or []
    if not one.strip(): bad.append('« Le cours en une phrase » (one) manque')
    elif len(one.split()) > 70: bad.append(f'« Le cours en une phrase » trop long ({len(one.split())} mots, 70 au plus)')
    if not 7 <= len(cards) <= 11: bad.append(f'{len(cards)} petites fiches (il en faut 7 à 11)')
    for i, c in enumerate(cards, 1):
        n = card_words(c)
        if not (c.get('title') or '').strip(): bad.append(f'fiche {i} : titre manquant')
        if not 10 <= n <= 60: bad.append(f'fiche {i} « {c.get("title", "")} » : {n} mots (30 à 50 visés, 60 au plus)')
        if not c.get('schema') and len(c.get('points') or []) < 2 and sum(1 for k in ('def', 'points', 'ex', 'trap', 'mem') if c.get(k)) < 2: bad.append(f'fiche {i} : un schéma, ou au moins deux éléments (définition, points-clés, exemple, piège)')
        if 'http' in json.dumps(c, ensure_ascii=False): bad.append(f'fiche {i} : lien interdit dans une fiche')
    lv = [q.get('lv') for q in quiz]
    if len(quiz) != 18 or any(lv.count(k) != 4 for k in (1, 2, 3)) or lv.count(4) != 6:
        bad.append(f'questions : {len(quiz)} (il en faut 18 : 4 de niveau 1, 4 de niveau 2, 4 de niveau 3, et 6 de niveau 4 « partiel » : un cas concret à analyser, un calcul, une erreur à corriger ou un choix à justifier ; jamais une simple définition)')
    longest = sum(1 for q in quiz if len(q.get('a') or []) == 4 and len(q['a'][0]) >= max(map(len, q['a'][1:])))
    if quiz and longest > len(quiz) * 0.5:
        bad.append(f'la bonne réponse est la plus longue dans {longest} questions sur {len(quiz)} : on la devine sans connaître le cours (une sur deux au plus) ; allonger des réponses fausses')
    for i, q in enumerate(quiz, 1):
        if not (q.get('q') and q.get('ex') and len(q.get('a') or []) == 4): bad.append(f'question {i} : énoncé, 4 réponses et explication attendus')
        if any(render.BAVARD.search(t) for t in [q.get('q') or '', q.get('ex') or '', *(q.get('a') or [])]): bad.append(f'question {i} : elle parle de la fiche ou du cours, au lieu du métier')
    for i, c in enumerate(cards, 1):
        s = c.get('schema') or {}; lab = [x[0] for x in s.get('items') or [] if not isinstance(x, str)]
        if c.get('def') and len(c.get('vo') or []) != 3: bad.append(f'fiche {i} : une définition demande 3 notions voisines (« vo » : [mot, sa vraie définition])')
        if s and s.get('type') != 'vs' and len(lab) > 2 and c.get('dr') != 0 and not s.get('noh') and (len(c.get('x') or []) < 3 or set(c['x']) & set(lab)): bad.append(f'fiche {i} : 3 étiquettes fausses mais crédibles (« x »), absentes du schéma')
    return bad


def add(md_path, fiche_path, en_path=None, voices=None):
    pub = serialization.load_pem_public_key(open(PUB, 'rb').read())
    md = open(md_path, encoding='utf-8').read()
    fj = json.load(open(fiche_path, encoding='utf-8'))
    key, fiche = fj['key'], fj['fiche']
    first = md.split('\n', 1)[0]
    assert first.startswith('# ') and key in first, f'la 1re ligne du cours doit être « # {key} · Titre »'
    bad = check_fiche(fiche) + ['passage superflu dans le cours, à retirer (règle « lecture utile ») : ' + x for x in render.superflu(md)] \
        + [f'phrase à reprendre dans le cours ({a}) : {b}' for a, b in render.lourd(md)] + ['fiche sans question ni exercice : ' + x for x in notions.bare(notions.link(md, fiche))] \
        + ['étiquette fausse trop facile à écarter, prendre un mot du même domaine : ' + x for x in notions.faciles(key, fiche)]
    if bad:
        sys.exit('Fiche hors du format court, rien n\'est déposé :\n- ' + '\n- '.join(bad) + '\nCorrige la fiche (règle 6 de la tâche du matin), puis relance.')
    en = open(en_path, encoding='utf-8').read().strip() if en_path else None
    now = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    course, body = entry(key, md, fiche, now)
    did = render.slug(key) + '-' + datetime.datetime.now().strftime('%Y%m%d%H%M')
    ck = AESGCM.generate_key(bit_length=256)
    os.makedirs(DDIR, exist_ok=True)
    audio = []
    if voices:
        # l'audio est un plus : s'il échoue (voix, piper ou ffmpeg absents), le cours est déposé quand même, sans audio
        try:
            import audio as A
            _, texts = A.lesson_texts(md)
            jobs = [('fr', n, tx) for n, tx in enumerate(texts)] + ([('en', 0, en)] if en else [])
            for lg, n, tx in jobs:
                with tempfile.TemporaryDirectory() as tmp:
                    data, dur = A.synth(tx, A.VOICE[lg], voices, tmp)
                f = f'{did}-{n + 1 if lg == "fr" else "en"}.enc'
                iv = secrets.token_bytes(12)
                open(os.path.join(DDIR, f), 'wb').write(iv + AESGCM(ck).encrypt(iv, data, None))
                audio.append({'lg': lg, 'n': n, 'f': f, 's': round(dur)})
                print(f'  audio {lg} {n + 1 if lg == "fr" else ""} : {round(dur)} s')
        except Exception as e:
            for a in audio:
                try: os.remove(os.path.join(DDIR, a['f']))
                except OSError: pass
            audio = []
            print(f'  audio impossible ({type(e).__name__}: {e}) : cours déposé sans audio')
    # le Markdown et la fiche voyagent aussi (chiffrés) : une session qui a le mot de passe pourra les intégrer aux sources
    payload = json.dumps({'course': course, 'body': body, 'en': en, 'audio': audio, 't': now, 'md': md, 'fiche': fiche}, ensure_ascii=False).encode('utf-8')
    wk = pub.encrypt(ck, OAEP)
    iv = secrets.token_bytes(12)
    open(os.path.join(DDIR, did + '.enc'), 'wb').write(struct.pack('>H', len(wk)) + wk + iv + AESGCM(ck).encrypt(iv, payload, None))
    ix = load_index()
    ix['drops'] = [d for d in ix['drops'] if d['id'] != did] + [{'id': did, 't': now, 'a': len(audio)}]
    save_index(ix)
    print(f'dépôt {did} : {key}, {len(course["lw"])} leçon(s), {len(body["quiz"])} question(s), {len(audio)} audio')


def keygen():
    from build import get_key
    key, meta = get_key()
    if os.path.exists(PUB):
        sys.exit('La paire de clés existe déjà : ne pas la refaire (les dépôts existants deviendraient illisibles).')
    priv = rsa.generate_private_key(public_exponent=65537, key_size=3072)
    der = priv.private_bytes(serialization.Encoding.DER, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
    os.makedirs(DDIR, exist_ok=True)
    iv = secrets.token_bytes(12)
    open(os.path.join(DDIR, 'key.enc'), 'wb').write(iv + AESGCM(key).encrypt(iv, der, None))
    open(PUB, 'wb').write(priv.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo))
    if not os.path.exists(os.path.join(DDIR, 'index.json')):
        save_index({'v': 1, 'drops': []})
    print('paire de clés créée : tools/drop_pub.pem (publique), docs/data/drop/key.enc (privée, chiffrée)')


def open_drop(key, did):
    """(session qui a le mot de passe) déchiffre un dépôt"""
    kb = open(os.path.join(DDIR, 'key.enc'), 'rb').read()
    priv = serialization.load_der_private_key(AESGCM(key).decrypt(kb[:12], kb[12:], None), password=None)
    b = open(os.path.join(DDIR, did + '.enc'), 'rb').read()
    L = struct.unpack('>H', b[:2])[0]
    ck = priv.decrypt(b[2:2 + L], OAEP)
    r = b[2 + L:]
    return json.loads(AESGCM(ck).decrypt(r[:12], r[12:], None).decode('utf-8'))


def absorb():
    """Intègre les dépôts aux sources chiffrées (cours, fiche, épisode anglais), reconstruit, puis vide le dossier des dépôts.
    L'audio des cours intégrés est ensuite refait par tools/audio.py (son sommaire ne connaît pas l'audio des dépôts)."""
    from build import get_key, unseal, seal, SRC, build
    key, meta = get_key()
    ix = load_index()
    if not ix['drops']:
        print('aucun dépôt'); return
    src = unseal(key, open(SRC, 'rb').read())
    enp = os.path.join(os.path.dirname(SRC), 'en.enc')
    en = unseal(key, open(enp, 'rb').read()) if os.path.exists(enp) else {}
    for d in sorted(ix['drops'], key=lambda x: x['t']):
        p = open_drop(key, d['id'])
        k = p['course']['key']
        src['courses'] = [c for c in src['courses'] if c['key'] != k] + [{'key': k, 't': p['t'], 'md': p['md'], 'fiche': p['fiche'], 'cut': None}]
        if p.get('en'):
            en[k] = p['en']
        print('intégré :', k, 'depuis', d['id'])
    open(SRC, 'wb').write(seal(key, src))
    open(enp, 'wb').write(seal(key, en))
    for f in os.listdir(DDIR):
        if f.endswith('.enc') and f != 'key.enc':
            os.remove(os.path.join(DDIR, f))
    save_index({'v': 1, 'drops': []})
    build(key, meta)
    print('dépôts intégrés ; lancer ensuite tools/audio.py pour l’audio')


if __name__ == '__main__':
    a = sys.argv[1:]
    if not a:
        sys.exit(__doc__)
    if a[0] == 'add':
        voices = a[a.index('--audio') + 1] if '--audio' in a else None
        rest = [x for i, x in enumerate(a[1:], 1) if x != '--audio' and (i < 2 or a[i - 1] != '--audio')]
        add(rest[0], rest[1], rest[2] if len(rest) > 2 else None, voices)
    elif a[0] == 'list':
        for d in load_index()['drops']:
            print(d['id'], d['t'], f"{d.get('a', 0)} audio")
    elif a[0] == 'keygen':
        keygen()
    elif a[0] == 'absorb':
        absorb()
    else:
        sys.exit(__doc__)
