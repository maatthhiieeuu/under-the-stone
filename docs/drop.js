'use strict';
/* Nouveaux cours déposés sans le mot de passe (version 2.6) : la tâche du matin chiffre chaque nouveau cours avec la clé
   publique de l'appli (tools/drop.py). Ici, après le déverrouillage, l'appli ouvre la clé privée (chiffrée avec la clé de
   l'appli), lit les dépôts et les ajoute à la liste des cours : un dépôt plus récent remplace le cours du même nom. */
const DROP = {pk: null, ck: {}, list: null};

async function dropPriv() {
  if (DROP.pk) return DROP.pk;
  const r = await fetch('data/drop/key.enc'); if (!r.ok) throw new Error('HTTP ' + r.status);
  if (location.protocol.startsWith('http')) await keepOffline('data/drop/key.enc', r.clone());     // gardée pour le hors-ligne
  const u = new Uint8Array(await r.arrayBuffer());
  const der = await crypto.subtle.decrypt({name: 'AES-GCM', iv: u.slice(0, 12)}, S.key, u.slice(12));
  DROP.pk = await crypto.subtle.importKey('pkcs8', der, {name: 'RSA-OAEP', hash: 'SHA-256'}, false, ['decrypt']);
  return DROP.pk;
}
/* un dépôt : 2 octets de longueur, clé de contenu chiffrée (RSA-OAEP), puis le JSON chiffré (AES-GCM) */
async function dropOpen(id) {
  const r = await fetch(`data/drop/${id}.enc`); if (!r.ok) throw new Error('HTTP ' + r.status);
  if (location.protocol.startsWith('http')) await keepOffline(`data/drop/${id}.enc`, r.clone());
  const u = new Uint8Array(await r.arrayBuffer()), L = (u[0] << 8) | u[1];
  const raw = await crypto.subtle.decrypt({name: 'RSA-OAEP'}, await dropPriv(), u.slice(2, 2 + L));
  const ck = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const rest = u.slice(2 + L), pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: rest.slice(0, 12)}, ck, rest.slice(12));
  DROP.ck[id] = ck;
  return JSON.parse(new TextDecoder().decode(pt));
}
/* liste des dépôts : le réseau d'abord (gardée pour le hors-ligne), sinon la copie gardée ; hors ligne, aucune requête */
async function dropList() {
  const url = 'data/drop/index.json';
  if (navigator.onLine) {
    try { const r = await fetch(url, {cache: 'no-store'}); if (r.ok) { await keepOffline(url, r.clone()); return await r.json(); } } catch (e) {}
  }
  try { const hit = await (await caches.open('sp-data')).match(new URL(url, location.href).pathname); if (hit) return await hit.json(); } catch (e) {}
  return null;
}
/* ajoute les dépôts à l'index (appelé à chaque ouverture et après chaque mise à jour de l'index) */
async function dropMerge() {
  if (!S.idx || !S.key) return 0;
  const L = await dropList(); if (!L) return 0;
  const ds = (L.drops || []).slice().sort((a, b) => a.t.localeCompare(b.t));
  let n = 0;
  for (const d of ds) {
    try {
      const p = await dropOpen(d.id), c = {...p.course, drop: d.id};
      const i = S.idx.courses.findIndex(x => x.key === c.key);
      if (i >= 0) { if ((S.idx.courses[i].t || '') > (c.t || '') && !S.idx.courses[i].drop) continue; S.idx.courses[i] = c; } else S.idx.courses.push(c);
      if (!S.idx.mats.includes(c.mat)) S.idx.mats.push(c.mat);
      S.texts[c.id] = p.body; S.st.have[c.id] = c.v;
      /* audio du dépôt : chiffré avec la même clé de contenu */
      if (p.audio && p.audio.length) {
        const fr = [], en = p.audio.find(a => a.lg === 'en');
        for (const a of p.audio.filter(x => x.lg === 'fr')) fr[a.n] = {f: a.f, s: a.s};
        DROP.au = DROP.au || {}; DROP.au[c.id] = {fr, en: en ? {f: en.f, s: en.s} : null, drop: d.id};
      }
      n++;
    } catch (e) {}
  }
  DROP.list = ds; save();
  return n;
}
