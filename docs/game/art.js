'use strict';
/* Planches du guide (version 2.2) : composées à partir des illustrations Canva (gfx.js), sur fond de vitrine sombre,
   légendes dorées. Les anciens dessins faits en code ont été retirés. */
const INK = '#20160f', INK2 = '#5b4636';
const SERIF = '"EB Garamond", Georgia, serif', FELL = '"IM Fell English", "EB Garamond", Georgia, serif';

/* ---------- bruit (effets du combat et de la colonie) ---------- */
function h2(x, y, s) { let n = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; n = (n ^ (n >>> 13)) * 1274126177 | 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi, s), b = h2(xi + 1, yi, s), c = h2(xi, yi + 1, s), d = h2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s, o = 4) { let t = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { t += a * vnoise(x * f, y * f, s + i); a *= 0.5; f *= 2; } return t; }
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- planche du guide ---------- */
const PLATE_IMGS = {cruentatus: ['major', 'minor', 'queen'], brood: ['eggs', 'larva', 'cocoon', 'minor'], trail: ['minor', 'drop', 'seed', 'nest'], zodarion: ['spider']};
function drawPlate(cv, which) {
  const keys = PLATE_IMGS[which] || PLATE_IMGS.cruentatus;
  if (!keys.every(k => gImg(k))) { gReady(keys, () => { if (cv.isConnected) drawPlate(cv, which); }); }
  const w = cv.width, h = cv.height, c = cv.getContext('2d'), fr = lang() === 'fr';
  c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingQuality = 'high';
  /* vitrine : fond sombre, halo chaud, filet doré */
  const g = c.createRadialGradient(w * 0.5, h * 0.42, w * 0.05, w * 0.5, h * 0.5, w * 0.75);
  g.addColorStop(0, '#3a2a1c'); g.addColorStop(0.6, '#1f160f'); g.addColorStop(1, '#0f0a06');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(236,198,120,.45)'; c.lineWidth = Math.max(1, w * 0.003); c.strokeRect(w * 0.025, h * 0.04, w * 0.95, h * 0.92);
  const label = (s, x, y, size = 0.03) => { c.font = `italic ${w * size}px ${SERIF}`; c.fillStyle = '#e2d3b8'; c.textAlign = 'center'; c.fillText(s, x, y); };
  const lead = (x0, y0, x1, y1) => { c.strokeStyle = 'rgba(236,198,120,.7)'; c.lineWidth = Math.max(1, w * 0.0022); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.fillStyle = '#ecc678'; c.beginPath(); c.arc(x0, y0, w * 0.004, 0, 7); c.fill(); };
  const shadow = (x, y, rx) => { const s = c.createRadialGradient(x, y, 0, x, y, rx); s.addColorStop(0, 'rgba(0,0,0,.5)'); s.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = s; c.beginPath(); c.ellipse(x, y, rx, rx * 0.18, 0, 0, 7); c.fill(); };
  if (which === 'zodarion') {
    shadow(w * 0.5, h * 0.8, w * 0.32);
    gCritter(c, 'spider', w * 0.5, h * 0.8, w * 0.46, {dir: -1, pose: 'idle'});
    label('Zodarion', w * 0.5, h * 0.92, 0.032);
  } else if (which === 'brood') {
    const y = h * 0.66, row = [['eggs', 0.15, 0.1], ['larva', 0.36, 0.13], ['cocoon', 0.57, 0.085]];
    for (const [k, x, s] of row) { shadow(w * x, y, w * s * 0.7); gItem(c, k, w * x, y, w * s, k === 'cocoon' ? 1.45 : 0); }
    shadow(w * 0.81, y, w * 0.13); gAnt(c, w * 0.81, y, w * 0.2, {caste: 'minor', dir: -1, pose: 'idle'});
    const lab = fr ? ['œufs', 'larve', 'nymphe en cocon', 'ouvrière'] : ['eggs', 'larva', 'pupa in its cocoon', 'worker'];
    [[0.15, lab[0]], [0.36, lab[1]], [0.57, lab[2]], [0.81, lab[3]]].forEach(([x, s]) => label(s, w * x, h * 0.82));
  } else if (which === 'trail') {
    const nest = gImg('nest');
    if (nest) { c.save(); c.globalAlpha = 0.55; c.drawImage(nest, 0, nest.height * 0.62, nest.width, nest.width * h / w, 0, 0, w, h); c.restore(); c.fillStyle = 'rgba(15,10,6,.35)'; c.fillRect(0, 0, w, h); }
    const P = t => { const u = 1 - t; return [w * (u * u * u * 0.05 + 3 * u * u * t * 0.32 + 3 * u * t * t * 0.62 + t * t * t * 0.95), h * (u * u * u * 0.72 + 3 * u * u * t * 0.28 + 3 * u * t * t * 0.95 + t * t * t * 0.42)]; };
    c.save(); c.shadowColor = 'rgba(255,190,90,.9)'; c.shadowBlur = w * 0.02; c.strokeStyle = 'rgba(255,205,120,.55)'; c.lineWidth = w * 0.012; c.setLineDash([w * 0.006, w * 0.014]);
    c.beginPath(); for (let i = 0; i <= 60; i++) { const [x, y] = P(i / 60); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); c.restore();
    for (let i = 0; i < 4; i++) { const t = 0.16 + i * 0.22, [x, y] = P(t), [x2, y2] = P(t + 0.01); gAnt(c, x, y + w * 0.012, w * 0.1, {caste: 'minor', ang: Math.atan2(y2 - y, x2 - x), pose: 'walk', ph: i * 1.7, carry: i % 2 ? 'drop' : null}); }
  } else {
    /* anatomie : soldate major légendée, ouvrière minor et reine à la même échelle */
    const X0 = w * 0.17, Y0 = h * 0.12, sw = w * 0.6, sh = sw * GMETA.major.h / GMETA.major.w;
    const ix = f => X0 + f * sw, iy = f => Y0 + f * sh;
    shadow(ix(0.45), iy(0.97), sw * 0.42);
    const im = gImg('major'); if (im) c.drawImage(im, X0, Y0, sw, sh);
    const lab = fr ? ['antenne', 'tête', 'mésosome', 'pétiole', 'gastre', 'acidopore'] : ['antenna', 'head', 'mesosoma', 'petiole', 'gaster', 'acidopore'];
    const pts = [[0.92, 0.1, 0.96, 0.02], [0.79, 0.3, 0.86, 0.72], [0.5, 0.3, 0.55, 0.02], [0.35, 0.4, 0.36, 0.78], [0.18, 0.38, 0.2, 0.02], [0.01, 0.5, -0.06, 0.78]];
    pts.forEach(([px, py, lx, ly], i) => { lead(ix(px), iy(py), ix(lx), iy(ly) - h * 0.012); label(lab[i], ix(lx), iy(ly) + (ly > 0.5 ? h * 0.035 : -h * 0.02), 0.028); });
    label(fr ? 'ouvrière major (soldate)' : 'major worker (soldier)', w * 0.47, h * 0.71, 0.03);
    shadow(w * 0.2, h * 0.855, w * 0.08); gAnt(c, w * 0.2, h * 0.855, w * 0.12, {caste: 'minor', dir: 1, pose: 'idle'});
    shadow(w * 0.78, h * 0.855, w * 0.13); gAnt(c, w * 0.78, h * 0.855, w * 0.22, {caste: 'queen', dir: -1, pose: 'idle'});
    label(fr ? 'ouvrière minor' : 'minor worker', w * 0.2, h * 0.925, 0.026); label(fr ? 'reine' : 'queen', w * 0.78, h * 0.925, 0.026);
  }
}
