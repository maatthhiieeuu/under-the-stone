'use strict';
/* Écoute des cours (version 2.5) : chaque leçon lue en français, et un épisode court en anglais simple par cours.
   Les fichiers sont chiffrés comme les cours ; l'appli les déchiffre en mémoire. Lecture possible écran verrouillé :
   élément audio + Media Session (titre sur l'écran de verrouillage, lecture/pause, ±15 s, leçon suivante).
   Une leçon écoutée jusqu'au bout est cochée « écoutée » ; elle ne remplace pas la lecture (pas de phéromones). */
const AU = {idx: null, el: null, url: null, cur: null, queue: [], rate: 1, busy: false};
const AU_RATES = [1, 1.15, 1.3, 1.5];

async function auIndex() {
  if (AU.idx) return AU.idx;
  try { AU.idx = await getEnc('data/a/index.enc'); } catch (e) { AU.idx = {}; }
  if (typeof DROP !== 'undefined' && DROP.au) Object.assign(AU.idx, DROP.au);      // audio des cours déposés (drop.js)
  return AU.idx;
}
const auOf = c => (AU.idx && AU.idx[c.id]) || null;
async function auFetch(f, drop) {
  const r = await fetch((drop ? 'data/drop/' : 'data/a/') + f); if (!r.ok) throw new Error('HTTP ' + r.status);
  const u = new Uint8Array(await r.arrayBuffer());
  if (drop && !DROP.ck[drop]) await dropOpen(drop);
  return crypto.subtle.decrypt({name: 'AES-GCM', iv: u.slice(0, 12)}, drop ? DROP.ck[drop] : S.key, u.slice(12));
}
function auEl() {
  if (AU.el) return AU.el;
  const el = AU.el = document.createElement('audio'); el.preload = 'auto'; el.setAttribute('playsinline', ''); document.body.appendChild(el);
  el.addEventListener('ended', auEnded); el.addEventListener('play', auBar); el.addEventListener('pause', auBar);
  el.addEventListener('timeupdate', () => { auProg(); auMark(false); });
  return el;
}
const auTitle = it => it.lg === 'en' ? `${it.c.key} · ${t('au_en')}` : `${it.c.key} · ${t('ls_n', it.n + 1)}`;
async function auPlay(it, queue) {
  const idx = await auIndex(), e = idx[it.c.id], rec = it.lg === 'en' ? e && e.en : e && e.fr && e.fr[it.n];
  if (!rec) { toast(t('au_none')); return; }
  if (queue) AU.queue = queue;
  AU.cur = {...it, rec, loading: true}; auBar();
  try {
    const buf = await auFetch(rec.f, e.drop), url = URL.createObjectURL(new Blob([buf], {type: 'audio/ogg'}));
    if (AU.url) URL.revokeObjectURL(AU.url);
    AU.url = url;
    const el = auEl(); el.src = url; el.playbackRate = AU.rate;
    const pos = (S.st.auPos || {})[rec.f]; if (pos && pos < rec.s - 20) el.currentTime = pos;
    await el.play();
    AU.cur.loading = false; auMeta(); auBar();
  } catch (err) { AU.cur = null; auBar(); toast(t('au_err')); }
}
function auMeta() {
  if (!('mediaSession' in navigator) || !AU.cur) return;
  const it = AU.cur, ms = navigator.mediaSession;
  try {
    ms.metadata = new MediaMetadata({title: auTitle(it), artist: it.c.title, album: 'Under the Stone', artwork: [{src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png'}]});
    ms.setActionHandler('play', () => AU.el.play()); ms.setActionHandler('pause', () => AU.el.pause());
    ms.setActionHandler('seekbackward', () => auSeek(-15)); ms.setActionHandler('seekforward', () => auSeek(15));
    ms.setActionHandler('nexttrack', AU.queue.length ? () => auNext() : null);
  } catch (e) {}
}
function auSeek(s) { const el = AU.el; if (el && el.duration) el.currentTime = Math.max(0, Math.min(el.duration - 1, el.currentTime + s)); }
/* écoutée : au moins 90 % ; la position est gardée pour reprendre plus tard */
function auMark(end) {
  const el = AU.el, it = AU.cur; if (!el || !it || it.loading || !el.duration) return;
  const P = S.st.auPos || (S.st.auPos = {}), now = Date.now();
  if (end || el.currentTime / el.duration > 0.9) {
    const A = S.st.au || (S.st.au = {}), k = it.c.key + (it.lg === 'en' ? '|en' : '|' + it.n);
    if (!A[k]) { A[k] = today(); delete P[it.rec.f]; save(); if (S.view === 'read' || S.view === 'more') setTimeout(render, 50); }
  } else if (!AU.lastSave || now - AU.lastSave > 10000) { P[it.rec.f] = Math.floor(el.currentTime); AU.lastSave = now; save(); }
}
function auEnded() { auMark(true); if (AU.queue.length) auNext(); else { AU.cur = null; auBar(); } }
function auNext() { const it = AU.queue.shift(); if (it) auPlay(it); }
function auStop() { if (AU.el) { auMark(false); AU.el.pause(); AU.el.removeAttribute('src'); AU.el.load(); } if (AU.url) URL.revokeObjectURL(AU.url); AU.url = null; AU.cur = null; AU.queue = []; auBar(); }
const auHeard = (c, n, lg) => !!(S.st.au && S.st.au[c.key + (lg === 'en' ? '|en' : '|' + n)]);
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/* ---------- barre de lecture, au-dessus des onglets ---------- */
function auBar() {
  let b = document.getElementById('aubar');
  if (!AU.cur) { if (b) b.remove(); document.body.classList.remove('au'); return; }
  if (!b) { b = document.createElement('div'); b.id = 'aubar'; document.body.appendChild(b); }
  document.body.classList.add('au');
  const playing = AU.el && !AU.el.paused;
  b.innerHTML = `<div class="aut"><b>${esc(auTitle(AU.cur))}</b><span id="aupos">${AU.cur.loading ? t('au_loading') : ''}</span></div>
    <div class="auc"><button data-act="auseek" data-s="-15" aria-label="-15 s">−15</button><button class="aup" data-act="autoggle" aria-label="${playing ? 'Pause' : 'Play'}">${playing ? '❚❚' : '▶'}</button>
    <button data-act="auseek" data-s="15" aria-label="+15 s">+15</button><button data-act="aurate">${String(AU.rate).replace('.', lang() === 'fr' ? ',' : '.')}×</button>
    ${AU.queue.length ? `<button data-act="aunext" aria-label="${esc(t('au_next'))}">⏭</button>` : ''}<button data-act="austop" aria-label="${esc(t('au_stop'))}">✕</button></div>
    <div class="auprog"><i id="aubarp"></i></div>`;
  auProg();
}
function auProg() {
  const el = AU.el, p = document.getElementById('aubarp'), s = document.getElementById('aupos');
  if (!el || !p || !el.duration) return;
  p.style.width = Math.round(100 * el.currentTime / el.duration) + '%';
  if (s) s.textContent = `${mmss(el.currentTime)} / ${mmss(el.duration)}`;
}
function auAct(a, el) {
  if (a === 'autoggle') { if (!AU.el) return; if (AU.el.paused) AU.el.play(); else AU.el.pause(); }
  else if (a === 'auseek') auSeek(Number(el.dataset.s));
  else if (a === 'aurate') { AU.rate = AU_RATES[(AU_RATES.indexOf(AU.rate) + 1) % AU_RATES.length]; if (AU.el) AU.el.playbackRate = AU.rate; auBar(); }
  else if (a === 'aunext') auNext();
  else if (a === 'austop') auStop();
  else if (a === 'auplay') {
    const c = course(el.dataset.id), lg = el.dataset.lg || 'fr', n = Number(el.dataset.n || 0); if (!c) return;
    const e = auOf(c), q = el.dataset.all && lg === 'fr' && e ? e.fr.map((_, i) => i).filter(i => i > n && e.fr[i]).map(i => ({c, lg: 'fr', n: i})) : [];
    auPlay({c, lg, n}, q);
  }
  else return false;
  return true;
}

/* ---------- dans la liseuse : écouter la leçon, ou la suite du cours ---------- */
function auReaderRow(c, R) {
  /* sommaire pas encore chargé : la ligne est ajoutée sans redessiner la page (le surlignage d'une recherche et la position de lecture restent) */
  if (!AU.idx) { auIndex().then(() => { if (S.view === 'read' && S.reader && S.reader.id === c.id && auOf(c) && !document.querySelector('.aurow')) { const a = document.querySelector('article'); if (a) a.insertAdjacentHTML('beforebegin', auReaderRow(c, S.reader)); } }); return ''; }
  const e = auOf(c); if (!e || !e.fr) return '';
  /* une leçon réécrite n'a plus d'audio tant qu'il n'est pas refait : jamais l'ancien texte ; l'épisode en anglais reste */
  const n = R.ls >= 0 ? R.ls : 0, rec = e.fr[n]; if (!rec && !e.en) return '';
  return `<div class="aurow">${rec ? `<button class="btn small" data-act="auplay" data-id="${c.id}" data-n="${n}">🎧 ${t('au_ls', n + 1)} · ${mmss(rec.s)}${auHeard(c, n) ? ' ✓' : ''}</button>` : ''}
    ${rec && e.fr[n + 1] ? `<button class="btn small" data-act="auplay" data-id="${c.id}" data-n="${n}" data-all="1">${t('au_all')}</button>` : ''}
    ${e.en ? `<button class="btn small" data-act="auplay" data-id="${c.id}" data-lg="en">🇬🇧 ${t('au_en')}${auHeard(c, 0, 'en') ? ' ✓' : ''}</button>` : ''}</div>`;
}
/* ---------- page « Écouter » : tous les cours, pour les trajets ---------- */
function pageListen() {
  if (!AU.idx) { auIndex().then(() => { if (S.over && S.over.kind === 'listen') renderOver(); }); return `<h1>${t('au_t')}</h1><p class="muted">${t('opening')}</p>`; }
  const cs = S.idx.courses.filter(c => auOf(c) && (auOf(c).en || (auOf(c).fr || []).some(Boolean)));
  const tot = cs.reduce((s, c) => s + auOf(c).fr.reduce((a, r) => a + (r ? r.s : 0), 0) + (auOf(c).en ? auOf(c).en.s : 0), 0);
  return `<div class="pl">${t('au_t')}</div><h1>${t('au_h')}</h1><p class="muted">${t('au_d', cs.length, Math.round(tot / 3600 * 10) / 10)}</p>
    ${cs.map(c => { const e = auOf(c); return `<div class="aucourse"><p><b>${esc(c.key)}</b> · ${esc(c.title)}</p><div class="aurow">
      ${e.fr.map((r, i) => r ? `<button class="btn small${auHeard(c, i) ? ' ok' : ''}" data-act="auplay" data-id="${c.id}" data-n="${i}" data-all="1">${auHeard(c, i) ? '✓' : '🎧'} ${i + 1} · ${mmss(r.s)}</button>` : '').join('')}
      ${e.en ? `<button class="btn small${auHeard(c, 0, 'en') ? ' ok' : ''}" data-act="auplay" data-id="${c.id}" data-lg="en">🇬🇧 ${t('au_en')} · ${mmss(e.en.s)}</button>` : ''}</div></div>`; }).join('')}
    <p class="muted small">${t('au_note')}</p><button class="btn wide" data-act="closeover">${t('continue')}</button>`;
}
