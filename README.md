# Under the Stone · Sous la pierre

Appli web installable (PWA) de Matt : ses cours du Master lisibles sans réseau (mission du jour, recherche, échéances, tableaux) et un jeu d'élevage de fourmilière, une colonie de Camponotus cruentatus que ses révisions font vivre. Le jeu est en anglais (bouton FR) ; l'anglais du jour nourrit la reine.

- `docs/game/` : contenu (chapitres, boss, guide), leçons d'anglais, moteur (temps réel, économie, couvain), dessins naturalistes, scène de la colonie, combats, écrans. `scene.js` fait vivre les fourmis, `gl.js` dessine le nid avec la carte graphique, `sky.js` calcule le soleil, la lune et la météo.
- `docs/vendor/` : PixiJS réduit à ce qui sert ici (licence MIT, fournie à côté) ; `tools/pixi/` dit comment le refaire.
- `docs/i18n.js` : textes de l'interface en anglais et en français.
- `docs/adapt.js` : questions réglées sur les réponses (plusieurs formulations par notion, erreurs reposées, niveau de chaque cours). `docs/journal.js` : journal des réponses, gardé dans le téléphone ; avec une clé créée par l'utilisateur, il part chiffré dans le billet « Journal » de ce dépôt.

Le dépôt est public parce que GitHub Pages l'exige sur un compte gratuit : tout ce qui touche aux cours est chiffré (AES-GCM 256 bits, clé dérivée du mot de passe par PBKDF2-SHA256, 210 000 itérations). Sans le mot de passe, on ne voit que l'interface vide.

- `docs/` : le site servi par GitHub Pages (branche `main`, dossier `/docs`).
- `docs/data/` : `meta.json` (sel, date), `index.enc` (liste des cours, planning de base), `c/*.enc` (un fichier par cours : cours complet et fiche), `live/*.enc` (formulations des questions et ajouts du matin, versions dans `meta.json`).
- `src/sources.enc` : les sources chiffrées (Markdown des cours, fiches, état de Sentinelles).
- `tools/` : `build.py` (construction), `render.py` (mise en page), `drop.py` (dépôt d'un cours), `audio.py` (voix), `live.py` (formulations, lecture du journal).

Mettre à jour les cours (mot de passe dans `SP_PASS`, paquets `cryptography` et `markdown`) :

```
SP_PASS='…' python3 tools/build.py export /tmp/src   # déchiffre les sources
# modifier /tmp/src/cours/*.md, /tmp/src/fiches/*.json ou /tmp/src/state.json
SP_PASS='…' python3 tools/build.py import /tmp/src   # rechiffre et reconstruit docs/data
git add -A && git commit -m "Cours du JJ/MM" && git push
```

Le téléphone télécharge les nouveautés à la prochaine ouverture avec du réseau. Ne jamais changer le sel de `docs/data/meta.json`.

`tools/build.py` recalcule aussi la version du service worker (empreinte de tous les fichiers de `docs/` hors `data/`) : toute modification de l'appli ou du jeu arrive donc sur le téléphone, puis l'appli se recharge seule.
