'use strict';
/* Under the Stone — schémas des notions, dessinés par l'appli (version 3.4, demande de Matt du 30/12/2026 : « cercle, roue, pyramide… »).
   Un schéma est une donnée ({type, items: [[nom, sens, valeur]]}), pas une image : l'appli peut donc cacher un élément, vider le
   schéma pour le faire remplir, ou le montrer entier. Aucun dessin à refaire quand le cours change.
   wheel : roue · pyramid : du sommet à la base (inv : la plus large en haut) · stairs : première marche en bas · rings : du centre vers
   l'extérieur · venn : trois cercles puis leurs quatre croisements · matrix : quatre cases (haut gauche, haut droite, bas gauche, bas
   droite) · tri : triangle · fish : arêtes de poisson · cheese : plaques percées. */
const FIGT = {wheel: '◎', pyramid: '△', stairs: '▟', rings: '◉', venn: '⚭', matrix: '⊞', tri: '▽', fish: '⋙', cheese: '▥'};
const isFig = S => !!S && !!FIGT[S.type];
const plainT = s => String(s == null ? '' : s).replace(/\*\*|==/g, '');
/* espaces insécables : jamais un « : » ou un « » » seul en début de ligne */
const nb = s => String(s == null ? '' : s).replace(/ ([:;?!»%])/g, '\u00a0$1').replace(/« /g, '«\u00a0').replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00a0');
const richT = s => esc(nb(s)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/==(.+?)==/g, '<mark>$1</mark>');
function figLines(s, n) {
  const out = []; let l = '';
  for (const w of plainT(s).split(/\s+/).filter(Boolean)) { if (l && (l + ' ' + w).length > n) { out.push(l); l = w; } else l = l ? l + ' ' + w : w; }
  if (l) out.push(l); return out;
}
/* bloc de texte centré (ou calé à gauche) : nom en gras, puis sens en plus petit */
function figText(x, y, a, b, o = {}) {
  const f = o.f || 16, g = o.g || 13.5, A = figLines(a, o.n || 16), B = b ? figLines(b, o.m || 22) : [], h = A.length * f * 1.12 + B.length * g * 1.18;
  let cy = y - h / 2 + f * 0.86; const an = o.left ? 'start' : 'middle', out = [];
  for (const l of A) { out.push(`<text x="${x}" y="${cy.toFixed(1)}" text-anchor="${an}" font-size="${f}" class="fb${o.c ? ' ' + o.c : ''}">${esc(l)}</text>`); cy += f * 1.12; }
  if (B.length) cy += (g - f) * 0.5 + 1;
  for (const l of B) { out.push(`<text x="${x}" y="${cy.toFixed(1)}" text-anchor="${an}" font-size="${g}" class="fd">${esc(l)}</text>`); cy += g * 1.18; }
  return out.join('');
}
const figH = (a, b, o) => figLines(a, o.n).length * o.f * 1.12 + (b ? figLines(b, o.m).length * o.g * 1.18 : 0);
/* L(i) : ce qu'il faut écrire dans la case i ({a, b, c}) ; c : '' normal, 'h' caché, 'v' vide, 'ok' juste, 'ko' faux */
function figSvg(S, L) {
  const I = S.items, n = I.length, P = [], lab = L || (i => ({a: I[i][0], b: I[i][1], c: ''})), sh = (d, c) => `<path d="${d}" class="fs ${c || ''}"/>`;
  let W = 340, H = 0;
  if (S.type === 'wheel') {
    const cx = 170, cy = 156, R = 150, r = 48, rm = 101, ch = 2 * rm * Math.sin(Math.PI / n) * 0.95, long = Math.max(...I.map((_, i) => Math.max(...plainT(lab(i).a).split(/\s+/).map(w => w.length)))); H = 312;
    const f = Math.max(12, Math.min(17.5, ch / (long * 0.55))), pt = (a, q) => `${(cx + q * Math.cos(a)).toFixed(1)} ${(cy + q * Math.sin(a)).toFixed(1)}`;
    for (let i = 0; i < n; i++) {
      const a0 = -Math.PI / 2 - Math.PI / n + i * 2 * Math.PI / n + 0.02, a1 = a0 + 2 * Math.PI / n - 0.04, x = lab(i), big = 2 * Math.PI / n > Math.PI ? 1 : 0, m = (a0 + a1) / 2;
      P.push(sh(`M${pt(a0, R)}A${R} ${R} 0 ${big} 1 ${pt(a1, R)}L${pt(a1, r)}A${r} ${r} 0 ${big} 0 ${pt(a0, r)}Z`, x.c));
      P.push(figText(cx + rm * Math.cos(m), cy + rm * Math.sin(m), x.a, S.d ? x.b : '', {f, g: 13, n: Math.floor(ch / (f * 0.52)), m: Math.floor(ch / 6), c: x.c}));
    }
    if (!S.noord) for (let i = 0; i < n; i++) { const a = -Math.PI / 2 - Math.PI / n + (i + 1) * 2 * Math.PI / n, q = R - 9, d = 0.075; P.push(`<path d="M${pt(a - d, q - 8)}L${pt(a + d, q)}L${pt(a - d, q + 8)}Z" class="fa"/>`); }
    if (S.c) P.push(figText(cx, cy, S.c, '', {f: S.c.length > 9 ? 12.5 : 16, n: 11}));
  } else if (S.type === 'pyramid') {
    const o = {f: 16.5, g: 14, n: 20, m: 26, left: 1}, hs = I.map((_, i) => Math.max(40, figH(lab(i).a, lab(i).b, o) + 12)), T = hs.reduce((a, b) => a + b, 0), w = y => 10 + 66 * (S.inv ? 1 - y / T : y / T); H = T + 8; let y = 0;
    for (let i = 0; i < n; i++) {
      const x = lab(i), a = w(y), b = w(y + hs[i]), Y = y + 4;
      P.push(sh(`M${80 - a} ${Y}L${80 + a} ${Y}L${80 + b} ${Y + hs[i] - 3}L${80 - b} ${Y + hs[i] - 3}Z`, x.c));
      P.push(figText(80, Y + hs[i] / 2 - 1, I[i][2] || String(i + 1), '', {f: 14.5, n: 8})); P.push(`<line x1="${80 + (a + b) / 2 + 3}" y1="${Y + hs[i] / 2 - 1}" x2="165" y2="${Y + hs[i] / 2 - 1}" class="fl"/>`);
      P.push(figText(170, Y + hs[i] / 2 - 1, x.a, x.b, {...o, c: x.c})); y += hs[i];
    }
  } else if (S.type === 'stairs') {
    const st = Math.min(24, 84 / Math.max(1, n - 1)), ys = []; let y = 4;
    for (let i = n - 1; i >= 0; i--) { const wd = 336 - i * st, o = {f: 16.5, g: 14, n: Math.floor((wd - 40) / 8.6), m: Math.floor((wd - 40) / 6.6)}, h = Math.max(36, figH(lab(i).a, lab(i).b, o) + 12); ys[i] = [y, h, o]; y += h; }
    H = y + 4;
    for (let i = 0; i < n; i++) { const x = lab(i), [Y, h, o] = ys[i], X = 2 + i * st; P.push(sh(`M${X} ${Y}H338V${Y + h - 3}H${X}Z`, x.c)); P.push(figText(X + 17, Y + h / 2 - 1, String(i + 1), '', {f: 13, c: 'fn'})); P.push(figText(X + 34, Y + h / 2 - 1, x.a, x.b, {...o, left: 1, c: x.c})); }
  } else if (S.type === 'rings') {
    const cx = 170, R = 152, r0 = n > 3 ? 40 : 50, k = (R - r0) / Math.max(1, n - 1), rad = i => r0 + k * i, cy = R + 4; H = 2 * R + 8;
    for (let i = n - 1; i >= 0; i--) P.push(`<circle cx="${cx}" cy="${cy}" r="${rad(i)}" class="fs ${lab(i).c || ''}"/>`);
    for (let i = 0; i < n; i++) { const x = lab(i), m = i ? (rad(i) + rad(i - 1)) / 2 : 0, c = i ? 2 * Math.sqrt(Math.max(1, rad(i) ** 2 - (m + 7) ** 2)) : 2 * r0 * 0.9, l = plainT(x.a).length, f = Math.max(12, Math.min(16.5, c / (Math.min(l, i ? l : 9) * 0.55))); P.push(figText(cx, cy - m, x.a, '', {f, n: Math.max(6, Math.floor(c / (f * 0.51))), c: x.c})); }
  } else if (S.type === 'venn') {
    H = 300; const C = [[118, 104], [222, 104], [170, 194]], R = 94, Z = [[78, 74], [262, 74], [170, 252], [170, 74], [104, 168], [236, 168], [170, 134]];
    C.forEach(([x, y], i) => P.push(`<circle cx="${x}" cy="${y}" r="${R}" class="fs ${lab(i).c || ''}"/>`));
    Z.forEach(([x, y], i) => { const v = lab(i); if (v.c === 'h' || v.c === 'v' || v.c === 'ok' || v.c === 'ko') P.push(`<circle cx="${x}" cy="${y}" r="${i > 2 ? 21 : 30}" class="fz ${v.c}"/>`); P.push(figText(x, y, v.a, '', {f: i > 2 ? 14 : 16, n: i > 2 ? 10 : 13, c: v.c})); });
  } else if (S.type === 'matrix') {
    const X0 = 34, w = 151, h = 88; H = 2 * h + 44;
    for (let i = 0; i < 4; i++) { const x = lab(i), X = X0 + (i % 2) * (w + 3), Y = 4 + (i > 1 ? h + 3 : 0); P.push(sh(`M${X} ${Y}h${w}v${h}h${-w}Z`, x.c)); P.push(figText(X + w / 2, Y + h / 2, x.a, x.b, {f: 16.5, g: 13.5, n: 17, m: 23, c: x.c})); }
    P.push(`<text x="${X0 + w}" y="${2 * h + 27}" text-anchor="middle" font-size="13" class="fb">${esc(S.x || '')}</text><text x="${X0}" y="${2 * h + 27}" font-size="11.5" class="fd">${esc(S.lo || t('fg_lo'))}</text><text x="338" y="${2 * h + 27}" text-anchor="end" font-size="11.5" class="fd">${esc(S.hi || t('fg_hi'))} →</text>`);
    P.push(`<text transform="translate(18 ${h + 5}) rotate(-90)" text-anchor="middle" font-size="13" class="fb">${esc(S.y || '')}</text><text transform="translate(18 ${2 * h}) rotate(-90)" font-size="11.5" class="fd">${esc(S.ylo || S.lo || t('fg_lo'))}</text><text transform="translate(18 6) rotate(-90)" text-anchor="end" font-size="11.5" class="fd">${esc(S.yhi || S.hi || t('fg_hi'))} →</text>`);
  } else if (S.type === 'tri') {
    H = 232; const B = [[170, 32], [74, 200], [266, 200]]; P.push('<path d="M170 40L82 190H258Z" class="ft"/>'); if (S.c) P.push(figText(170, 138, S.c, '', {f: 13.5, n: 13}));
    B.forEach(([x, y], i) => { const v = lab(i); P.push(`<rect x="${x - 70}" y="${y - 28}" width="140" height="56" rx="10" class="fs solid ${v.c || ''}"/>`); P.push(figText(x, y, v.a, v.b, {f: 16, g: 13, n: 17, m: 23, c: v.c})); });
  } else if (S.type === 'fish') {
    H = 236; P.push('<path d="M10 118H250" class="fr"/>'); P.push('<path d="M250 82H338V154H250L232 118Z" class="fs solid"/>'); P.push(figText(292, 118, S.c || '', '', {f: 13, n: 11}));
    const up = Math.ceil(n / 2); I.forEach((_, i) => { const v = lab(i), top = i < up, j = top ? i : i - up, m = top ? up : n - up, X = 43 + j * (176 / Math.max(1, m - 1 || 1)), Y = top ? 24 : 212; P.push(`<path d="M${X} ${top ? 38 : 198}L${X + 22} 118" class="fr"/><rect x="${X - 42}" y="${Y - 16}" width="84" height="32" rx="8" class="fs solid ${v.c || ''}"/>`); P.push(figText(X, Y, v.a, '', {f: 13.5, n: 13, c: v.c})); });
  } else if (S.type === 'cheese') {
    H = 168; const m = 4; for (let i = 0; i < m; i++) { const X = 26 + i * 76; P.push(`<rect x="${X}" y="16" width="46" height="136" rx="9" class="fs solid"/>`); [...[[[14, 38, 7], [32, 126, 6]], [[32, 46, 6], [14, 118, 7]], [[15, 52, 7], [31, 134, 6]], [[31, 34, 7], [15, 112, 6]]][i], [23, 84, 9]].forEach(([x, y, r]) => P.push(`<circle cx="${X + x}" cy="${y}" r="${r}" class="fo"/>`)); }
    P.push('<path d="M2 84H330" class="fx"/><path d="M338 84L322 75V93Z" class="fx2"/>');
  }
  return `<svg viewBox="0 0 ${W} ${Math.ceil(H)}" class="figs" role="img" aria-label="${esc(I.map((_, i) => plainT(lab(i).a)).join(', '))}">${P.join('')}</svg>`;
}
/* figure entière : le sens de chaque élément est écrit dessous quand il ne tient pas dans le dessin */
const FIG_IN = {pyramid: 1, stairs: 1, matrix: 1, tri: 1};
function figHtml(S, L) {
  /* plaques : rien n'est écrit dans le dessin, la liste reste donc visible même quand un nom est caché */
  const inside = FIG_IN[S.type] || (S.type === 'wheel' && S.d), leg = inside || (L && S.type !== 'cheese') ? [] : S.items.map((x, i) => L ? L(i) : {a: x[0], b: x[1], c: ''}).filter(v => v.b);
  return `<div class="sch fig">${figSvg(S, L)}</div>${leg.length ? `<ul class="figl">${leg.map(v => `<li class="${v.c || ''}"><b>${v.c === 'h' ? '<em class="hole">?</em>' : richT(v.a)}</b> ${richT(v.b)}</li>`).join('')}</ul>` : ''}`;
}

/* ---------- petites fiches : même mise en page que tools/render.py ---------- */
function schemaHtml(S, L) {
  if (!S) return ''; if (isFig(S)) return figHtml(S, L);
  let k = -1; const at = x => { k++; return L ? L(k) : {a: x[0], b: x[1], c: ''}; }, nm = v => v.c === 'h' ? '<em class="hole">?</em>' : richT(v.a);
  if (S.type === 'chain') return `<div class="sch chain">${S.items.map(it => { if (typeof it === 'string') return `<span class="op">${esc(it)}</span>`; const v = at(it); return `<div class="bx ${v.c || ''}"><b>${nm(v)}</b>${v.b ? `<span>${richT(v.b)}</span>` : ''}</div>`; }).join('')}</div>`;
  if (S.type === 'vs') return `<div class="sch vs">${S.cols.map(c => `<div class="col"><b>${richT(c[0])}</b>${c.slice(1).map(r => `<p>${richT(r)}</p>`).join('')}</div>`).join('')}</div>${S.q ? `<p class="sch-q">${richT(S.q)}</p>` : ''}`;
  if (S.type === 'steps') return `<ol class="sch steps2">${S.items.map(it => { const v = at(it); return `<li class="${v.c || ''}"><b>${nm(v)}</b>${v.b ? ' ' + richT(v.b) : ''}</li>`; }).join('')}</ol>`;
  if (S.type === 'grid') return `<div class="sch grid${S.items.length === 3 ? ' g3' : ''}">${S.items.map(it => { const v = at(it); return `<div class="cell ${v.c || ''}"><b>${nm(v)}</b><span>${richT(v.b || '')}</span></div>`; }).join('')}</div>`;
  return '';
}
function cardHtml(c, n, extra) {
  return `<section class="fc c-${c.col || 'gold'}" ${n ? `id="fc${n}"` : ''}><div class="fc-h">${n ? `<span class="fc-n">${n}</span>` : ''}<h3><span class="hl">${esc(c.title)}</span></h3></div>${extra || ''}
    ${c.intro ? `<p class="fc-i">${richT(c.intro)}</p>` : ''}${c.def ? `<div class="fc-def"><b>${richT(c.def[0])}</b>\u00a0: ${richT(c.def[1])}</div>` : ''}${schemaHtml(c.schema)}
    ${(c.points || []).length ? `<ul class="fc-p">${c.points.map(x => `<li>${richT(x)}</li>`).join('')}</ul>` : ''}${c.ex ? `<div class="fc-ex"><span>${t('fc_ex')}</span>${richT(c.ex)}</div>` : ''}${c.trap ? `<div class="fc-tr"><span>${t('fc_tr')}</span>${richT(c.trap)}</div>` : ''}${c.mem ? `<div class="fc-mem"><span>${t('fc_mem')}</span>${richT(c.mem)}</div>` : ''}</section>`;
}
