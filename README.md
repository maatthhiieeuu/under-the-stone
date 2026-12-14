# Sentinelles · poche

Appli web installable (PWA) qui garde les cours du Master de Matt lisibles sans réseau, avec la mission du jour, la recherche dans tous les cours et un code de synchronisation avec l'appli Sentinelles.

Le dépôt est public parce que GitHub Pages l'exige sur un compte gratuit : tout ce qui touche aux cours est chiffré (AES-GCM 256 bits, clé dérivée du mot de passe par PBKDF2-SHA256, 210 000 itérations). Sans le mot de passe, on ne voit que l'interface vide.

- `docs/` : le site servi par GitHub Pages (branche `main`, dossier `/docs`).
- `docs/data/` : `meta.json` (sel, date), `index.enc` (liste des cours, planning de base), `c/*.enc` (un fichier par cours : cours complet et fiche).
- `src/sources.enc` : les sources chiffrées (Markdown des cours, fiches, état de Sentinelles).
- `tools/` : `build.py` (construction), `render.py` (mise en page).

Mettre à jour les cours (mot de passe dans `SP_PASS`, paquets `cryptography` et `markdown`) :

```
SP_PASS='…' python3 tools/build.py export /tmp/src   # déchiffre les sources
# modifier /tmp/src/cours/*.md, /tmp/src/fiches/*.json ou /tmp/src/state.json
SP_PASS='…' python3 tools/build.py import /tmp/src   # rechiffre et reconstruit docs/data
git add -A && git commit -m "Cours du JJ/MM" && git push
```

Le téléphone télécharge les nouveautés à la prochaine ouverture avec du réseau. Ne jamais changer le sel de `docs/data/meta.json`.
