"""Audio des cours (version 2.5) : chaque leçon lue en français, et un épisode court en anglais simple par cours.

- Voix Piper (synthèse vocale libre, hors ligne) : fr_FR-siwis-medium pour les leçons, en_US-lessac-medium pour les épisodes.
- Fichiers Ogg Opus mono 24 kb/s, chiffrés comme les cours (AES-GCM, clé de l'appli) :
  docs/data/a/<id>-<n>.enc (leçon n) et docs/data/a/<id>-en.enc (épisode anglais), sommaire chiffré docs/data/a/index.enc.
- Incrémental : une leçon dont le texte (ou la voix) n'a pas changé n'est pas refaite. Un fichier refait change de nom
  (empreinte du texte dans le nom) : le téléphone ne garde jamais une ancienne version en cache.
- Les sources viennent de src/sources.enc (texte des cours) ; le script anglais d'un cours est son champ « en ».

Usage : SP_PASS=… PIPER_VOICES=<dossier des voix> python3 tools/audio.py [--jobs 2] [--only clé,clé]
        SP_PASS=… python3 tools/audio.py --liste      cours dont l'audio ne lit plus le texte actuel (n'écrit rien)
        SP_PASS=… python3 tools/audio.py --retirer    retire ces audios : mieux vaut aucun audio qu'un ancien texte (31/12/2026)
"""
import os, sys, json, re, hashlib, secrets, subprocess, tempfile, html as H
from html.parser import HTMLParser
from concurrent.futures import ThreadPoolExecutor
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import render
from build import get_key, unseal, seal, SRC, DATA

ADIR = os.path.join(DATA, 'a')
VOICE = {'fr': 'fr_FR-siwis-medium', 'en': 'en_US-lessac-medium'}
MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']


class Speech(HTMLParser):
    """HTML d'une leçon → texte à lire : titres et paragraphes séparés, tableaux lus ligne par ligne."""
    BLOCK = {'p', 'li', 'h1', 'h2', 'h3', 'h4', 'blockquote', 'div', 'br', 'dt', 'dd'}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out, self.cur, self.skip = [], [], 0
        self.table, self.row, self.cell, self.head = None, None, None, None

    def flush(self, end='.'):
        t = re.sub(r'\s+', ' ', ''.join(self.cur)).strip()
        self.cur = []
        if t:
            self.out.append(t if t[-1] in '.:;!?…' else t + end)

    def handle_starttag(self, tag, a):
        if tag in ('script', 'style', 'sup', 'svg'):
            self.skip += 1
        elif tag == 'table':
            self.flush(); self.table, self.head = [], None
        elif tag == 'tr' and self.table is not None:
            self.row = []
        elif tag in ('td', 'th') and self.row is not None:
            self.cell = []
        elif tag in self.BLOCK:
            self.flush()

    def handle_endtag(self, tag):
        if tag in ('script', 'style', 'sup', 'svg'):
            self.skip = max(0, self.skip - 1)
        elif tag in ('td', 'th') and self.cell is not None:
            self.row.append(re.sub(r'\s+', ' ', ''.join(self.cell)).strip()); self.cell = None
        elif tag == 'tr' and self.row is not None:
            if self.head is None:
                self.head = self.row
            else:
                r = self.row
                r = [c.rstrip(' .') for c in r]
                if len(r) == 2:
                    self.out.append(f'{r[0]} : {r[1]}.')
                else:
                    self.out.append(' ; '.join(f'{h} : {c}' for h, c in zip(self.head, r) if c) + '.')
            self.row = None
        elif tag == 'table':
            self.table = None
        elif tag in self.BLOCK:
            self.flush()

    def handle_data(self, d):
        if self.skip:
            return
        if self.cell is not None:
            self.cell.append(d)
        else:
            self.cur.append(d)


def speak_fr(t):
    t = t.replace('\u00a0', ' ').replace('==', '').replace('**', '')
    t = re.sub(r'\b(\d{1,2})/(\d{1,2})/(\d{4})\b', lambda m: f'{int(m[1])} {MOIS[int(m[2]) - 1]} {m[3]}' if 1 <= int(m[2]) <= 12 else m[0], t)
    t = re.sub(r'\b1er\b', 'premier', t)
    t = re.sub(r'(ISO|NF|EN|IATF)\s?(\d{3,5})\s?:\s?(\d{4})', r'\1 \2, version \3', t)
    t = re.sub(r'\b[nN]°\s?', 'numéro ', t)
    t = re.sub(r'(\d)\s?°C\b', r'\1 degrés', t)
    t = re.sub(r'(\d)\s?°', r'\1 degrés', t).replace('°', '')
    for a, b in (('→', ', donc, '), ('≥', ' au moins '), ('≤', ' au plus '), ('×', ' fois '), ('≈', ' environ '), ('±', ' plus ou moins '), ('…', '.'), ('·', ',')):
        t = t.replace(a, b)
    t = re.sub(r'[\U0001F300-\U0001FAFF\u2600-\u27BF]', '', t)
    return re.sub(r'[ \t]+', ' ', t).strip()


def lesson_texts(md, cut=None):
    """Texte à lire pour chaque leçon (mêmes coupures que l'appli), sans les sources."""
    title, cc, lw, lt, _ = render.cc_lessons(md, cut)
    out = []
    for i, part in enumerate(cc.split('<!--lesson-->')):
        part = part.split('<details class="extra">')[0]           # volets repliés : ni lus, ni écoutés
        m = re.search(r'<h[2-4][^>]*>\s*(Sources|Références|Réserves et sources)', part)
        if m:
            part = part[:m.start()]
        # les renvois vers les autres cours ne s'écoutent pas : la partie « Liens avec les autres cours » est sautée
        part = re.sub(r'<h([2-4])[^>]*>\s*Liens avec les autres cours.*?(?=<h[2-4][^>]*>|$)', '', part, flags=re.S)
        p = Speech(); p.feed(part); p.flush()
        head = f'{title.split(" · ", 1)[-1]}. Leçon {i + 1}.' if i == 0 else f'Leçon {i + 1}.'
        out.append(speak_fr(head + '\n' + '\n'.join(p.out)))
    return title, out


def synth(text, voice, vdir, tmp):
    wav, ogg = os.path.join(tmp, 'a.wav'), os.path.join(tmp, 'a.ogg')
    subprocess.run(['piper', '-m', os.path.join(vdir, voice + '.onnx'), '-f', wav, '--sentence-silence', '0.35'], input=text.encode('utf-8'),
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-ac', '1', '-c:a', 'libopus', '-b:a', '24k', '-application', 'voip', ogg], check=True)
    dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', ogg], capture_output=True, text=True).stdout.strip() or 0)
    return open(ogg, 'rb').read(), dur


def main():
    args = sys.argv[1:]
    jobs = int(args[args.index('--jobs') + 1]) if '--jobs' in args else 2
    only = set(args[args.index('--only') + 1].split(',')) if '--only' in args else None
    vdir = os.environ.get('PIPER_VOICES') or '--liste' in args or '--retirer' in args or sys.exit('Variable PIPER_VOICES manquante (dossier des voix Piper).')
    key, meta = get_key()
    src = unseal(key, open(SRC, 'rb').read())
    enp = os.path.join(os.path.dirname(SRC), 'en.enc')         # épisodes en anglais simple, chiffrés : {clé du cours: texte}
    en = unseal(key, open(enp, 'rb').read()) if os.path.exists(enp) else {}
    os.makedirs(ADIR, exist_ok=True)
    ipath = os.path.join(ADIR, 'index.enc')
    idx = unseal(key, open(ipath, 'rb').read()) if os.path.exists(ipath) else {}
    work = []
    for c in src['courses']:
        cid = render.slug(c['key'])
        if only and c['key'] not in only and cid not in only:
            continue
        title, texts = lesson_texts(c['md'], c.get('cut'))
        ent = idx.setdefault(cid, {'fr': [], 'en': None})
        ent['fr'] = (ent.get('fr') or [])[:len(texts)]
        for n, tx in enumerate(texts):
            h = hashlib.sha256((VOICE['fr'] + '\n' + tx).encode()).hexdigest()[:10]
            have = ent['fr'][n] if n < len(ent['fr']) else None
            if not (have and have.get('h') == h and os.path.exists(os.path.join(ADIR, have['f']))):
                work.append((cid, 'fr', n, tx, h))
        if c.get('en') or en.get(c['key']):
            tx = (c.get('en') or en[c['key']]).strip(); h = hashlib.sha256((VOICE['en'] + '\n' + tx).encode()).hexdigest()[:10]
            have = ent.get('en')
            if not (have and have.get('h') == h and os.path.exists(os.path.join(ADIR, have['f']))):
                work.append((cid, 'en', 0, tx, h))
    print(f'{len(work)} fichier(s) audio à produire')
    if '--liste' in args:
        for cid in dict.fromkeys(w[0] for w in work):
            L = [w for w in work if w[0] == cid]; print(f"  {cid} : {', '.join('anglais' if w[1] == 'en' else f'leçon {w[2] + 1}' for w in L)} (environ {sum(len(w[3].split()) for w in L) // 150} min)")
        return
    if '--retirer' in args:
        for cid, lg, n, _, _ in work:
            if lg == 'fr' and n < len(idx[cid]['fr']): idx[cid]['fr'][n] = None
        work = []

    def one(w):
        cid, lg, n, tx, h = w
        with tempfile.TemporaryDirectory() as tmp:
            data, dur = synth(tx, VOICE[lg], vdir, tmp)
        f = f'{cid}-{n + 1 if lg == "fr" else "en"}-{h}.enc'
        iv = secrets.token_bytes(12)
        open(os.path.join(ADIR, f), 'wb').write(iv + AESGCM(key).encrypt(iv, data, None))
        print(f'  {cid} {lg} {n + 1 if lg == "fr" else ""} : {round(dur)} s, {len(data) // 1024} Ko', flush=True)
        return w, {'f': f, 'h': h, 's': round(dur), 'b': len(data)}

    with ThreadPoolExecutor(max_workers=jobs) as ex:
        for (cid, lg, n, tx, h), rec in ex.map(one, work):
            ent = idx[cid]
            if lg == 'fr':
                while len(ent['fr']) <= n:
                    ent['fr'].append(None)
                ent['fr'][n] = rec
            else:
                ent['en'] = rec
            open(ipath, 'wb').write(seal(key, idx))      # sommaire tenu à jour au fil de l'eau
    # fichiers orphelins (texte changé ou cours retiré)
    keep = {r['f'] for e in idx.values() for r in (e.get('fr') or []) + [e.get('en')] if r}
    for f in os.listdir(ADIR):
        if f.endswith('.enc') and f != 'index.enc' and f not in keep:
            os.remove(os.path.join(ADIR, f))
    open(ipath, 'wb').write(seal(key, idx))
    tot = sum(r['s'] for e in idx.values() for r in (e.get('fr') or []) + [e.get('en')] if r)
    print(f'audio : {tot // 3600} h {tot % 3600 // 60} min au total')


if __name__ == '__main__':
    main()
