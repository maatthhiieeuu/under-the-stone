'use strict';
/* Under the Stone — journal des réponses (version 3.3, demande de Matt du 29/12/2026 : « l'application enregistre les
   questions et les réponses, et une fois par jour tu les remanies »).
   Chaque réponse est notée dans le téléphone. Si Matt l'active, le journal part après chaque série : compressé, chiffré avec
   la clé de l'appli (comme les cours), dans un billet « Journal » de son dépôt GitHub. Le jeton est créé par lui, limité aux
   billets de ce seul dépôt : il ne peut toucher ni au code, ni aux cours. Il reste dans le téléphone et n'est jamais
   sauvegardé ailleurs. Sans jeton, rien ne part : le bilan se copie à la main. */
const JR = {max: 900, days: 21, api: 'https://api.github.com', repo: 'maatthhiieeuu/under-the-stone', title: 'Journal', busy: false};
const jrNow = () => typeof gNow === 'function' ? gNow() : Date.now();
/* une ligne : [minute, notion, formulation, réponse choisie (0 : la bonne), secondes, contexte, niveau]
   contextes : a fin de leçon, k « je connais déjà », r rappel, f éclair, d défense, s mort subite, c reprise après une erreur.
   exercices de schéma et de définition : « notion » vaut Cours|d:… (reconnaître), |o:… (produire) ou |s:… (sigle) ; réponse 0 juste, 1 faux,
   et la ligne se termine par ce qu'il a répondu */
function jrAdd(q, j, ctx) {
  const J = S.st.jr || (S.st.jr = []);
  J.push([Math.round(jrNow() / 6e4), q.id, q.f || 'o', q.dr ? +(j !== q.good) : q.ord ? q.ord[j] : j, Math.max(0, Math.min(999, Math.round((Date.now() - (S.qAt || Date.now())) / 1000))), ctx, q.lv].concat(q.dr && j !== q.good && q.mine ? [String(q.mine).slice(0, 120)] : []));
  if (J.length > JR.max) J.splice(0, J.length - JR.max);
  S.st.jn = (S.st.jn || 0) + 1;                                       // nombre total de réponses : ce qui reste à envoyer s'en déduit
}
const jrNew = () => (S.st.jn || 0) - ((S.st.gj || {}).sent || 0);

/* ---------- envoi ---------- */
function jrData(max) {
  const from = Math.round(jrNow() / 6e4) - JR.days * 1440, lv = {}, gaps = {};
  for (const c of S.idx.courses) { const a = adStat(c.key); if (a.gaps.length || a.R.some(Boolean)) lv[c.key] = [a.pal, a.W, a.R.slice(1)]; }
  for (const id in S.st.box || {}) { const h = famOf(id) || {}, b = S.st.box[id]; gaps[id] = [b.due, b.n, h.x || 0, h.p == null ? null : h.p, h.pf || '', h.xd || '', Object.keys(h.u || {})]; }
  const no = {}; for (const id in S.st.no || {}) { const r = S.st.no[id]; no[id] = [r.s, r.e, r.d, (r.D || []).length, noState(id)]; }
  return {v: 1, no, sf: S.st.sf || {}, pf: S.st.pf || null, mo: S.st.mo || {}, at: new Date(jrNow()).toISOString(), app: APP_V, q: S.st.qv || null, jr: (S.st.jr || []).filter(e => e[0] >= from).slice(-max), lv, gaps,
    read: S.ctx ? S.ctx.st.read : {}, avis: (S.st.avis || []).filter(a => !a.sent || a.d >= new Date(jrNow() - JR.days * 864e5).toISOString().slice(0, 10)).slice(0, 40), ideas: (S.st.ideas || []).filter(x => !x.done), cards: S.st.cseen || {}, bil: bilanText()};
}
async function jrSeal(o) {
  let u = new TextEncoder().encode(JSON.stringify(o)), z = 0;
  if (typeof CompressionStream === 'function') { u = new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); z = 1; }
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await bkKey(), u)), out = new Uint8Array(13 + ct.length);
  out[0] = z; out.set(iv, 1); out.set(ct, 13); return 'J1.' + b64(out);
}
const jrCall = (path, method, body) => fetch(`${JR.api}/repos/${JR.repo}/issues${path}`, {method, keepalive: !!body && body.length < 6e4, headers: {Authorization: `Bearer ${S.st.gj.tok}`, Accept: 'application/vnd.github+json'}, ...(body ? {body} : {})});
async function jrSend(force) {
  const g = S.st.gj; if (!g || !g.tok || !S.st.k || !S.idx || JR.busy || navigator.onLine === false) return null;
  const last = S.st.jn || 0; if (!force && !jrNew() && !(S.st.avis || []).some(a => !a.sent)) return null;
  JR.busy = true;
  try {
    const sent = (S.st.avis || []).filter(a => !a.sent); let body = await jrSeal(jrData(JR.max));
    if (body.length > 6e4) body = await jrSeal(jrData(250));
    if (!g.n) {                                                      // le billet existe déjà ? (nouveau téléphone, jeton refait)
      const r = await jrCall('?state=all&per_page=50&creator=' + JR.repo.split('/')[0], 'GET'); if (!r.ok) throw r.status;
      const it = (await r.json()).find(x => x.title === JR.title && !x.pull_request); if (it) g.n = it.number;
    }
    let r = g.n ? await jrCall('/' + g.n, 'PATCH', JSON.stringify({body})) : null;
    if (r && (r.status === 404 || r.status === 410)) { delete g.n; r = null; }
    if (!r) r = await jrCall('', 'POST', JSON.stringify({title: JR.title, body}));
    if (!r.ok) throw r.status;
    g.n = (await r.json()).number || g.n; g.last = Date.now(); g.sent = last; delete g.err; for (const a of sent) a.sent = 1; S.st.bilan = today(); save(); return true;
  } catch (e) { g.err = typeof e === 'number' ? e : 'net'; save(); return false; } finally { JR.busy = false; }
}
/* appli quittée au milieu d'une série : on envoie ce qui est déjà répondu */
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible' && S.st.gj) jrSend(); });

/* ---------- réglage, dans Plus ---------- */
const JR_URL = 'https://github.com/settings/personal-access-tokens/new?name=Under+the+Stone&description=' + encodeURIComponent('Envoi chiffré de mes réponses') + '&expires_in=none&issues=write';
const jrErr = e => e === 401 ? t('jr_e401') : e === 403 || e === 404 || e === 410 ? t('jr_e403') : e === 'net' ? t('jr_enet') : t('jr_eoth', e);
const jrWhen = ts => ts ? new Date(ts).toLocaleString(lang() === 'fr' ? 'fr-FR' : 'en-GB', {day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'}) : t('bk_never');
function jrCard() {
  const g = S.st.gj, on = g && g.tok, n = (S.st.jr || []).length;
  return `<section class="card" id="jrcard"><h2>${t('jr_t')}</h2>${on ? `<p class="small">${t('jr_on', jrWhen(g.last))}</p>${g.err ? `<p class="result ko">${jrErr(g.err)}</p>` : ''}
      <div class="row2"><button class="btn" data-act="jrnow">${t('jr_now')}</button><button class="btn" data-act="levels">${t('nv_open')}</button></div>
      <p class="center"><button class="link" data-act="jroff">${S.conf === 'jroff' ? t('gh_off_c') : t('gh_off')}</button></p>`
    : `<p class="small">${t('jr_d')}</p><ol class="small jrst">${t('jr_steps')}</ol><p class="muted small">${t('jr_priv')}</p>
      <a class="btn wide" href="${JR_URL}" target="_blank" rel="noopener">${t('jr_link')}</a>
      <input id="jrtok" type="password" autocomplete="off" placeholder="github_pat_…" aria-label="${esc(t('gh_tok'))}"><button class="btn primary wide" data-act="jron">${t('jr_go')}</button>`}
    <p class="muted small">${t('jr_hand', n)}</p><button class="btn wide" data-act="bilan">${t('bl_copy')}</button></section>`;
}
async function jrAct(a) {
  if (a === 'jron') {
    const v = ((document.querySelector('#jrtok') || {}).value || '').trim();
    if (!/^github_pat_[A-Za-z0-9_]{20,}$/.test(v)) { toast(t(/^ghp_/.test(v) ? 'jr_classic' : 'jr_badtok')); return true; }
    S.st.gj = {tok: v}; save(); toast(t('jr_wait'));
    const ok = await jrSend(true), e = S.st.gj.err; if (!ok) { S.st.gj = null; save(); toast(e === undefined ? t('jr_enet') : jrErr(e)); } else toast(t('jr_ok')); render();
  }
  else if (a === 'jrnow') { const ok = await jrSend(true); toast(ok ? t('jr_ok') : jrErr((S.st.gj || {}).err || 'net')); render(); }
  else if (a === 'jroff') { if (S.conf !== 'jroff') { S.conf = 'jroff'; render(); return true; } S.conf = ''; S.st.gj = null; save(); render(); }
  else if (a === 'jrgo') { S.view = 'more'; render(); const c = $('#jrcard'); if (c) c.scrollIntoView({block: 'start'}); }
  else if (a === 'jrlater') { S.st.jrLater = today(); save(); render(); }
  else return false;
  return true;
}
/* proposé en tête d'Aujourd'hui dès qu'il a révisé ici ; « plus tard » : pas avant une semaine. Un envoi en panne se signale */
function jrInvite() {
  const g = S.st.gj;
  if (g && g.tok) return [401, 403, 404, 410].includes(g.err) ? `<section class="card live"><p class="small">${jrErr(g.err)}</p><button class="btn wide" data-act="jrgo">${t('jr_fix')}</button></section>` : '';
  if (!S.st.log.some(x => x.t !== 'hw') && !(S.st.jr || []).length) return '';                       // rien appris ici : rien à envoyer
  if (S.st.jrLater && diffDays(S.st.jrLater, today()) < 7) return '';
  return `<section class="card live"><h3>${t('jr_inv')}</h3><p class="small">${t('jr_inv_d')}</p><div class="row2"><button class="btn primary" data-act="jrgo">${t('jr_inv_go')}</button><button class="btn" data-act="jrlater">${t('jr_inv_no')}</button></div></section>`;
}

/* ---------- la partie « réponses » du bilan copié à la main : lisible, et complète pour réécrire les questions ---------- */
function jrText() {
  const o = [], p2 = m => { const d = new Date(m * 6e4); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  o.push('', '## Niveaux'); for (const c of adRead()) { const a = adStat(c.key); o.push(`- ${c.key} : ${t('ad_p' + a.pal)}, questions de niveau ${a.W} ; réussies par niveau : ${a.R.slice(1).join(', ')}${a.gaps.length ? ` ; ${a.gaps.length} écart(s)` : ''}`); }
  const B = Object.keys(S.st.box || {}); if (B.length) { o.push('', '## Écarts ouverts'); for (const id of B) { const h = famOf(id) || {}; o.push(`- ${id} (${h.pf || '?'}) : réponse ${h.p == null ? '?' : h.p}, ratée le ${h.xd || '?'}, ${h.x || 1} erreur(s), revient le ${S.st.box[id].due}`); } }
  const nw = Math.min(150, (S.st.jn || 0) - (S.st.jrc || 0)), J = nw > 0 ? (S.st.jr || []).slice(-nw) : [];
  if (J.length) { o.push('', '## Réponses depuis le dernier bilan (notion, formulation, réponse choisie : 0 = juste, secondes, contexte)'); for (const e of J) o.push(`${p2(e[0])} ${e[1]} ${e[2]} ${e[3]} ${e[4]}s ${e[5]}`); }
  return o;
}
