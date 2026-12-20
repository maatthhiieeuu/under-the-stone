'use strict';
/* Under the Stone — missions d'anglais payées en nectar et niveau d'entraînement A1–C2 (version 2.4).
   Deux missions par jour : un sprint de vocabulaire (6 mots QHSE et colonie, 5 bonnes réponses pour réussir) et une
   mission de révision faite avec l'appli en anglais (une leçon, ou le dimanche une série de questions flash).
   Chaque mission réussie : 3 nectar (porte fermée : de la force pour la reine).
   Le niveau d'entraînement mesure la régularité en anglais dans l'appli ; ce n'est pas un test officiel. */
const MS_NEC = 3, VOC_N = 6, VOC_OK = 5;
const EN_LV = [['A1', 0], ['A2', 60], ['B1', 300], ['B2', 1000], ['C1', 2500], ['C2', 4500]];
const VOCAB = [
  ['hazard', 'danger'], ['risk', 'risque'], ['near miss', 'presque-accident'], ['nonconformity', 'non-conformité'], ['corrective action', 'action corrective'],
  ['finding', 'constat'], ['evidence', 'preuve'], ['requirement', 'exigence'], ['stakeholder', 'partie prenante'], ['continual improvement', 'amélioration continue'],
  ['management review', 'revue de direction'], ['root cause', 'cause racine'], ['lockout', 'consignation'], ['hearing protection', 'protection auditive'],
  ['safety data sheet', 'fiche de données de sécurité'], ['spill', 'déversement'], ['waste', 'déchet'], ['landfill', 'décharge'], ['energy consumption', 'consommation d’énergie'],
  ['baseline', 'situation de référence'], ['greenhouse gas', 'gaz à effet de serre'], ['supply chain', 'chaîne d’approvisionnement'], ['workshop', 'atelier'],
  ['shift', 'poste (équipe de travail)'], ['assembly point', 'point de rassemblement'], ['fire drill', 'exercice d’évacuation'], ['first aid', 'premiers secours'],
  ['injury', 'blessure'], ['training', 'formation'], ['skill', 'compétence'], ['target', 'cible'], ['trend', 'tendance'], ['peak', 'pic'],
  ['to increase', 'augmenter'], ['to decrease', 'diminuer'], ['to comply with', 'se conformer à'], ['to assess', 'évaluer'], ['to implement', 'mettre en œuvre'],
  ['to monitor', 'surveiller'], ['to report', 'signaler'], ['guard (on a machine)', 'carter de protection'], ['forklift', 'chariot élévateur'], ['ladder', 'échelle'],
  ['queen', 'reine'], ['worker', 'ouvrière'], ['larva', 'larve'], ['pupa', 'nymphe'], ['brood', 'couvain'], ['nest', 'nid'], ['forager', 'fourrageuse'],
  ['honeydew', 'miellat'], ['aphid', 'puceron'], ['mandible', 'mandibule'], ['antenna', 'antenne'], ['wedding flight', 'vol nuptial'], ['scent trail', 'piste odorante'],
  ['stone', 'pierre'], ['nursery', 'pouponnière'], ['spider', 'araignée'], ['mould', 'moisissure'], ['flood', 'inondation'], ['heatwave', 'canicule']
];

/* ---------- missions du jour ---------- */
function msToday() {
  const d = gDay(gNow()), sun = parseD(d).getDay() === 0;
  return [{id: d + '|voc', k: 'voc'}, {id: d + '|' + (sun ? 'fq' : 'read'), k: sun ? 'fq' : 'read'}];
}
function msComplete(m) {
  if (G.ms.done[m.id]) return null;
  G.ms.done[m.id] = gNow(); G.ms.n = (G.ms.n || 0) + 1; engXP(4);
  return gEnglish('ms', m.id, {nec: MS_NEC});
}
/* une leçon lue (ou une série flash faite) aujourd'hui avec l'appli en anglais valide la deuxième mission */
function msCheck() {
  if (!G || !G.ms) return [];
  const d = today(), out = [];
  for (const m of msToday()) {
    if (m.k === 'voc' || G.ms.done[m.id]) continue;
    const ok = S.st.log.some(a => a.d === d && a.en && (m.k === 'read' ? a.t === 'ls' || a.t === 'cc' : a.t === 'fq'));
    if (ok) { const r = msComplete(m); if (r) out.push(m); }
  }
  return out;
}

/* ---------- niveau d'entraînement ---------- */
function engXP(n) { S.st.enx = (S.st.enx || 0) + n; }
function engLevelNote(l, score) { const pass = score >= 2, noFr = !(S.over && S.over.usedFr); engXP(pass ? 3 + (noFr ? 1 : 0) + (score === 3 ? 1 : 0) : 1); }
function enLevel() {
  const xp = (S.st.enx || 0) + S.st.log.filter(a => a.en && ['ls', 'cc', 'ccr', 'fq', 'rev', 'hw'].includes(a.t)).length;
  let i = 0; while (i + 1 < EN_LV.length && xp >= EN_LV[i + 1][1]) i++;
  const next = EN_LV[i + 1];
  return {xp, lv: EN_LV[i][0], next: next ? next[0] : null, need: next ? next[1] : null, from: EN_LV[i][1]};
}

/* ---------- sprint de vocabulaire ---------- */
function vocOpen() {
  const d = gDay(gNow());
  if (G.ms.vocD !== d) { G.ms.vocD = d; G.ms.vocN = 0; }
  const n = ++G.ms.vocN, seed = d + '|v' + n;
  const pick = shuffled(VOCAB, seed).slice(0, VOC_N).map(o => o.a);
  const qs = pick.map((w, i) => {
    const others = shuffled(VOCAB.filter(x => x !== w), seed + 'o' + i).slice(0, 2).map(o => o.a[1]);
    const opts = shuffled([w[1], ...others], seed + 'p' + i).map(o => o.a);
    return {en: w[0], opts, good: opts.indexOf(w[1])};
  });
  gSave(); openOver('voc', {qs, ans: {}, res: null});
}
function vocCheck() {
  const P = S.over; if (!P || P.kind !== 'voc' || P.res) return;
  if (Object.keys(P.ans).length < P.qs.length) { toast(t('fn_answer_all')); return; }
  const score = P.qs.reduce((s, q, i) => s + (P.ans[i] === q.good ? 1 : 0), 0), ok = score >= VOC_OK;
  const m = msToday()[0]; let r = null;
  if (ok) r = msComplete(m); else engXP(1);
  P.res = {score, ok, nec: r ? r.nec : 0, q: r && r.q ? r.q : 0, again: !ok}; gSave(); gameUpdate(); renderOver();
}
function pageVoc() {
  const P = S.over, done = P.res;
  const qs = P.qs.map((q, qi) => `<div class="q"><p><b>${qi + 1}.</b> ${esc(q.en)}</p><div class="opts">${q.opts.map((o, i) => {
    const sel = P.ans[qi] === i, cls = done ? (i === q.good ? 'ok' : sel ? 'ko' : '') : sel ? 'sel' : '';
    return `<button class="opt ${cls}" data-act="vocans" data-q="${qi}" data-i="${i}" ${done ? 'disabled' : ''}>${esc(o)}</button>`; }).join('')}</div></div>`).join('');
  return `<div class="pl">${t('ms_t')}</div><h1>${t('voc_t')}</h1><p class="muted">${t('voc_d', VOC_N, VOC_OK)}</p>${qs}
    ${done ? `<p class="result ${done.ok ? 'ok' : 'ko'}">${t('voc_score', done.score, VOC_N)}${done.ok ? '<br><b>' + (done.q ? t('fn_found', esc(G.name), Math.round(done.q)) : t('ms_paid', MS_NEC)) + '</b>' : '<br>' + t('voc_again')}</p>
      ${done.ok ? '' : `<button class="btn primary wide" data-act="msvoc">${t('voc_retry')}</button>`}<button class="btn wide" data-act="closeover">${t('continue')}</button>`
      : `<button class="btn primary wide" data-act="voccheck">${t('fn_check')}</button>`}`;
}

/* ---------- carte des missions ---------- */
function msCard() {
  const ms = msToday(), L = enLevel();
  const row = m => {
    const ok = !!G.ms.done[m.id];
    const lab = m.k === 'voc' ? t('ms_voc', VOC_N) : m.k === 'read' ? t('ms_read') : t('ms_fq');
    const act = !ok && m.k === 'voc' ? `<button class="btn small" data-act="msvoc">${t('ms_go')}</button>` : '';
    return `<li class="${ok ? 'ok' : ''}"><span>${ok ? '✓' : '○'} ${lab}</span>${act}</li>`;
  };
  const pct = L.need ? Math.round(100 * (L.xp - L.from) / (L.need - L.from)) : 100;
  return `<section class="card ms"><h3>${t('ms_t')}</h3><p class="muted small">${t('ms_d', MS_NEC)}</p><ul class="mslist">${ms.map(row).join('')}</ul>
    <div class="lvl"><b>${t('lv_t', L.lv)}</b><span class="muted small">${L.next ? t('lv_next', L.xp, L.need, L.next) : t('lv_max', L.xp)}</span></div>
    <div class="prog thin"><i style="width:${pct}%"></i></div><p class="muted small">${t('lv_note')}</p></section>`;
}
