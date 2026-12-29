'use strict';
/* Sauvegarde de la progression (version 2.6) : tout ce qui est dans le téléphone (révisions, réglages, colonie), chiffré
   avec la clé de l'appli. Trois usages : télécharger un fichier, restaurer depuis ce fichier, et, si Matt le veut, une
   sauvegarde automatique quotidienne dans un gist secret GitHub, avec un jeton qu'il crée lui-même (il reste dans le
   téléphone). Le mot de passe n'est jamais sauvegardé : la sauvegarde ne s'ouvre qu'avec lui. */
const BK_FILE = 'under-the-stone.enc', BK_DAY = 24 * 36e5;
async function bkKey() { return crypto.subtle.importKey('raw', unb64(S.st.k), 'AES-GCM', false, ['encrypt', 'decrypt']); }
function bkData() { const st = {...S.st}; delete st.k; delete st.gh; delete st.gj; return {v: 1, at: new Date().toISOString(), app: APP_V, st, g: G}; }
async function bkSeal() {
  const iv = crypto.getRandomValues(new Uint8Array(12)), pt = new TextEncoder().encode(JSON.stringify(bkData()));
  const ct = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await bkKey(), pt));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out;
}
async function bkOpen(u8) {
  const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: u8.slice(0, 12)}, await bkKey(), u8.slice(12));
  const d = JSON.parse(new TextDecoder().decode(pt));
  if (!d || d.v !== 1 || !d.st) throw new Error('format');
  return d;
}
async function bkDownload() {
  const b = await bkSeal(), a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([b], {type: 'application/octet-stream'})); a.download = `under-the-stone-sauvegarde-${today()}.enc`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  S.st.bkLast = Date.now(); save(); render();
}
/* restauration en deux temps : le fichier est lu et vérifié, puis Matt confirme */
async function bkPick(file) {
  try { S.bkPending = await bkOpen(new Uint8Array(await file.arrayBuffer())); }
  catch (e) { S.bkPending = null; toast(t('bk_bad')); }
  render();
}
function bkApply(d) {
  const k = S.st.k, gh = S.st.gh, gj = S.st.gj;
  S.st = {...d.st, k, gh, gj}; if (gj) gj.sent = 0; save();                                       // les jetons ne sont jamais dans la sauvegarde
  try { if (d.g) localStorage.setItem(GK, JSON.stringify(d.g)); else localStorage.removeItem(GK); } catch (e) {}
  location.reload();
}

/* ---------- gist secret GitHub (facultatif) ---------- */
async function ghSave(force) {
  const g = S.st.gh; if (!g || !g.tok || !S.st.k) return null;
  if (!force && g.last && Date.now() - g.last < BK_DAY) return null;
  try {
    const content = b64(await bkSeal()), files = {[BK_FILE]: {content}};
    const r = await fetch(g.id ? `https://api.github.com/gists/${g.id}` : 'https://api.github.com/gists', {
      method: g.id ? 'PATCH' : 'POST', headers: {Authorization: `Bearer ${g.tok}`, Accept: 'application/vnd.github+json'},
      body: JSON.stringify(g.id ? {files} : {description: 'Under the Stone · sauvegarde chiffrée', public: false, files})});
    if (!r.ok) { g.err = r.status; save(); return false; }
    const j = await r.json(); g.id = j.id; g.last = Date.now(); delete g.err; save(); return true;
  } catch (e) { g.err = 'net'; save(); return false; }
}
async function ghLoad() {
  const g = S.st.gh, r = await fetch(`https://api.github.com/gists/${g.id}`, {headers: {Authorization: `Bearer ${g.tok}`, Accept: 'application/vnd.github+json'}});
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const f = (await r.json()).files[BK_FILE]; if (!f) throw new Error('file');
  const content = f.truncated ? await (await fetch(f.raw_url)).text() : f.content;
  return bkOpen(unb64(content.trim()));
}
async function bkAct(a, el) {
  if (a === 'bkdl') await bkDownload();
  else if (a === 'bkok') { if (S.bkPending) bkApply(S.bkPending); }
  else if (a === 'bkno') { S.bkPending = null; render(); }
  else if (a === 'ghon') {
    const v = (document.querySelector('#ghtok') || {}).value || '';
    if (!/^(ghp_|github_pat_)[A-Za-z0-9_]{20,}$/.test(v.trim())) { toast(t('gh_badtok')); return true; }
    S.st.gh = {tok: v.trim()}; save(); toast(t('gh_wait'));
    const ok = await ghSave(true); toast(ok ? t('gh_ok') : t('gh_err', S.st.gh.err)); if (!ok) { S.st.gh = null; save(); } render();
  }
  else if (a === 'ghnow') { const ok = await ghSave(true); toast(ok ? t('gh_ok') : t('gh_err', (S.st.gh || {}).err)); render(); }
  else if (a === 'ghget') { try { S.bkPending = await ghLoad(); } catch (e) { toast(t('bk_bad')); } render(); }
  else if (a === 'ghoff') { if (S.conf !== 'ghoff') { S.conf = 'ghoff'; render(); return true; } S.conf = ''; S.st.gh = null; save(); render(); }
  else return false;
  return true;
}
function bkCard() {
  const P = S.bkPending, g = S.st.gh;
  const when = ts => ts ? new Date(ts).toLocaleString(lang() === 'fr' ? 'fr-FR' : 'en-GB', {day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'}) : t('bk_never');
  if (P) return `<section class="card" id="bkcard"><h2>${t('bk_t')}</h2><p class="warnbox">${t('bk_confirm', when(Date.parse(P.at)))}</p>
    <div class="row2"><button class="btn primary" data-act="bkok">${t('bk_yes')}</button><button class="btn" data-act="bkno">${t('cancel')}</button></div></section>`;
  return `<section class="card" id="bkcard"><h2>${t('bk_t')}</h2><p class="small">${t('bk_d')}</p>
    <div class="row2"><button class="btn" data-act="bkdl">${t('bk_dl')}</button><label class="btn filebtn">${t('bk_up')}<input type="file" accept=".enc,application/octet-stream" data-in="bkfile" hidden></label></div>
    <p class="muted small">${t('bk_last', when(S.st.bkLast))}</p>
    <h3>${t('gh_t')}</h3>${g && g.tok ? `<p class="small">${t('gh_on', when(g.last))}${g.err ? ' · ' + t('gh_err', g.err) : ''}</p>
      <div class="row2"><button class="btn" data-act="ghnow">${t('gh_now')}</button><button class="btn" data-act="ghget">${t('gh_get')}</button></div>
      <p class="center"><button class="link" data-act="ghoff">${S.conf === 'ghoff' ? t('gh_off_c') : t('gh_off')}</button></p>`
    : `<p class="small">${t('gh_d')}</p><ol class="small">${t('gh_steps')}</ol>
      <input id="ghtok" type="password" autocomplete="off" placeholder="ghp_…" aria-label="${esc(t('gh_tok'))}"><button class="btn primary wide" data-act="ghon">${t('gh_go')}</button>`}</section>`;
}
