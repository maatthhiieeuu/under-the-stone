"""Construit les données chiffrées de l'appli de poche Sentinelles.

Le dépôt est public : tout ce qui touche aux cours y est chiffré.
- src/sources.enc : les sources (Markdown des cours complets, fiches en JSON, état de Sentinelles), chiffrées.
- docs/data/meta.json : public (sel, itérations, date de construction).
- docs/data/index.enc et docs/data/c/<id>.enc : ce que lit l'appli, chiffré.

Chiffrement : AES-GCM 256 bits ; clé dérivée du mot de passe par PBKDF2-HMAC-SHA256 (210 000 itérations, sel de meta.json).
Chaque fichier chiffré = 12 octets de vecteur d'initialisation + texte chiffré avec son étiquette.
Ne jamais changer le sel : le téléphone garde la clé dérivée, il faudrait ressaisir le mot de passe.

Commandes (mot de passe dans la variable SP_PASS) :
  python3 tools/build.py              reconstruit docs/data à partir de src/sources.enc
  python3 tools/build.py export DIR   déchiffre les sources dans DIR (cours/*.md, fiches/*.json, state.json, devoirs.json) pour les modifier
  python3 tools/build.py import DIR   rechiffre les sources depuis DIR dans src/sources.enc, puis reconstruit
"""
import os, sys, json, base64, hashlib, secrets, datetime
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import render, notions

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'docs', 'data')
SRC = os.path.join(ROOT, 'src', 'sources.enc')
META = os.path.join(DATA, 'meta.json')
ITER = 210000


def get_key():
    pw = os.environ.get('SP_PASS')
    if not pw:
        sys.exit('Variable SP_PASS manquante (mot de passe de l’appli).')
    os.makedirs(DATA, exist_ok=True)
    meta = json.load(open(META, encoding='utf-8')) if os.path.exists(META) else {'salt': base64.b64encode(secrets.token_bytes(16)).decode(), 'iter': ITER}
    key = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=base64.b64decode(meta['salt']), iterations=meta['iter']).derive(pw.strip().encode('utf-8'))
    return key, meta


def seal(key, obj):
    iv = secrets.token_bytes(12)
    return iv + AESGCM(key).encrypt(iv, json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode('utf-8'), None)


def unseal(key, blob):
    return json.loads(AESGCM(key).decrypt(blob[:12], blob[12:], None).decode('utf-8'))


def stamp_shell():
    """Version du service worker = empreinte de l'interface : toute modification de l'appli atteint le téléphone."""
    import re
    docs = os.path.join(ROOT, 'docs')
    h = hashlib.sha256()
    files = []
    for dp, dn, fn in os.walk(docs):
        dn[:] = [d for d in dn if d != 'data']
        files += [os.path.relpath(os.path.join(dp, f), docs) for f in fn if f != 'sw.js']
    for f in sorted(files):
        h.update(f.encode()); h.update(open(os.path.join(docs, f), 'rb').read())
    sw = os.path.join(docs, 'sw.js')
    t = open(sw, encoding='utf-8').read()
    t2 = re.sub(r"const SHELL_V = '[^']*';", "const SHELL_V = 'sp-shell-%s';" % h.hexdigest()[:10], t)
    if t2 != t:
        open(sw, 'w', encoding='utf-8').write(t2)


def save_meta(meta):
    json.dump(meta, open(META, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


def reecrit(body):
    """leçons réécrites depuis moins d'une semaine d'après un avis : [[quand (ms), leçon]] ; l'appli propose de les relire (docs/adapt.js)"""
    L, old = {}, (datetime.datetime.now().timestamp() - 7 * 86400) * 1000
    for x in body.get('chg') or []:
        if 'avis' in x.get('w', '') and x.get('t', 0) > old and x['ls'] >= 0: L[x['ls']] = max(L.get(x['ls'], 0), x['t'])
    return [[t, i] for i, t in sorted(L.items())]


def build(key, meta):
    src = unseal(key, open(SRC, 'rb').read())
    st = src['state']
    order = lambda c: (render.MAT_ORDER.index(render.mat(c['key'])) if render.mat(c['key']) in render.MAT_ORDER else 99, c['key'])
    os.makedirs(os.path.join(DATA, 'c'), exist_ok=True)
    courses, seen, dirty = [], set(), False
    try: old = {c['id']: c['v'] for c in unseal(key, open(os.path.join(DATA, 'index.enc'), 'rb').read())['courses']}
    except Exception: old = {}
    for c in sorted(src['courses'], key=order):
        k = c['key']; before = json.dumps([c['fiche'], c.get('cut')], ensure_ascii=False)
        body, title, lw, lt, cut = notions.body(k, c['md'], c['fiche'], c.get('cut'), c.get('chg'), src.get('sig'))
        c['cut'] = cut; dirty |= json.dumps([c['fiche'], cut], ensure_ascii=False) != before      # liens et coupe trouvés : gardés dans les sources
        v = hashlib.sha256(json.dumps(body, ensure_ascii=False).encode()).hexdigest()[:12]
        cid = render.slug(k)
        assert cid not in seen, cid
        seen.add(cid)
        f = os.path.join(DATA, 'c', cid + '.enc')
        if old.get(cid) != v or not os.path.exists(f): open(f, 'wb').write(seal(key, body))      # cours inchangé : fichier laissé tel quel
        m = render.mat(k)
        courses.append({'id': cid, 'key': k, 'mat': m, 'title': title.split(' · ', 1)[-1], 'color': render.COL.get(m, '#3b2a8f'), 'v': v, 't': c.get('t', ''), 'nq': len(c['fiche'].get('quiz') or []), 'lw': lw, 'lt': [x[:70] for x in lt], 'no': [[x['id'], x['title']] for x in c['fiche']['cards']],
                        **({'rw': rw} if (rw := reecrit(body)) else {})})
    for f in os.listdir(os.path.join(DATA, 'c')):
        if f.endswith('.enc') and f[:-4] not in seen:
            os.remove(os.path.join(DATA, 'c', f))
    built = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    found = [c['mat'] for c in courses]
    mats = [m for m in render.MAT_ORDER if m in found] + [m for m in dict.fromkeys(found) if m not in render.MAT_ORDER]
    index = {'built': built, 'courses': courses, 'mats': mats,
             'state': {k: st.get(k, {}) for k in ('read', 'rem', 'fiche')}, 'state_ts': st['ts'],
             'deadlines': st['deadlines'], 'conj': st['conj'], 'conj_end': st['conj_end'], 'restSunday': st['restSunday'],
             'sentinelles': st['sentinelles_url'], 'hw': src.get('devoirs', []), 'reset': st.get('reset')}
    open(os.path.join(DATA, 'index.enc'), 'wb').write(seal(key, index))
    meta.update({'built': built})
    save_meta(meta)
    if dirty: open(SRC, 'wb').write(seal(key, src))
    stamp_shell()
    print(f'{len(courses)} cours chiffrés · construit le {built}')


def export(key, d):
    src = unseal(key, open(SRC, 'rb').read())
    os.makedirs(os.path.join(d, 'cours'), exist_ok=True)
    os.makedirs(os.path.join(d, 'fiches'), exist_ok=True)
    for c in src['courses']:
        s = render.slug(c['key'])
        open(os.path.join(d, 'cours', s + '.md'), 'w', encoding='utf-8').write(c['md'])
        json.dump({'key': c['key'], 't': c.get('t', ''), **{x: c[x] for x in ('cut', 'chg') if c.get(x)}, 'fiche': c['fiche']}, open(os.path.join(d, 'fiches', s + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    json.dump(src['state'], open(os.path.join(d, 'state.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    json.dump(src.get('devoirs', []), open(os.path.join(d, 'devoirs.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('sources déchiffrées dans', d)


def import_(key, d):
    courses = []
    for f in sorted(os.listdir(os.path.join(d, 'fiches'))):
        if not f.endswith('.json'):
            continue
        j = json.load(open(os.path.join(d, 'fiches', f), encoding='utf-8'))
        md = open(os.path.join(d, 'cours', f[:-5] + '.md'), encoding='utf-8').read()
        courses.append({'key': j['key'], 't': j.get('t', ''), 'md': md, 'fiche': j['fiche'], **{x: j[x] for x in ('cut', 'chg') if j.get(x)}})
    state = json.load(open(os.path.join(d, 'state.json'), encoding='utf-8'))
    hw = os.path.join(d, 'devoirs.json')
    devoirs = json.load(open(hw, encoding='utf-8')) if os.path.exists(hw) else []
    os.makedirs(os.path.dirname(SRC), exist_ok=True)
    open(SRC, 'wb').write(seal(key, {'courses': courses, 'state': state, 'devoirs': devoirs}))
    print(len(courses), 'cours rechiffrés dans src/sources.enc')


if __name__ == '__main__':
    key, meta = get_key()
    save_meta(meta)
    a = sys.argv[1:]
    if a[:1] == ['export']:
        export(key, a[1])
    elif a[:1] == ['import']:
        import_(key, a[1])
        build(key, meta)
    else:
        build(key, meta)
