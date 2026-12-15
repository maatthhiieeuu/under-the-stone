'use strict';
/* Planches naturalistes dessinées en code : fourmis de profil (anatomie de Camponotus cruentatus),
   couvain, coupe de sol sous la pierre, araignée Zodarion, papier. Encre sépia, lavis, grain. */
const INK = '#20160f', INK2 = '#5b4636';
const SERIF = '"EB Garamond", Georgia, serif', FELL = '"IM Fell English", "EB Garamond", Georgia, serif';

/* ---------- bruit ---------- */
function h2(x, y, s) { let n = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; n = (n ^ (n >>> 13)) * 1274126177 | 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi, s), b = h2(xi + 1, yi, s), c = h2(xi, yi + 1, s), d = h2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s, o = 4) { let t = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { t += a * vnoise(x * f, y * f, s + i); a *= 0.5; f *= 2; } return t; }
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- papier ---------- */
const PAPER = {};
function paperTile(dark) {
  const k = dark ? 'd' : 'l'; if (PAPER[k]) return PAPER[k];
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), im = x.createImageData(256, 256), base = dark ? [38, 30, 24] : [243, 234, 214];
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const n = fbm(i / 38, j / 38, 7, 3) * 14 + h2(i, j, 3) * 10 - 12, f = (h2(i >> 1, j * 3, 9) > 0.985 ? -10 : 0);
    const o = (j * 256 + i) * 4;
    im.data[o] = base[0] + n + f; im.data[o + 1] = base[1] + n * 0.95 + f; im.data[o + 2] = base[2] + n * 0.8 + f; im.data[o + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  return (PAPER[k] = c);
}

/* ---------- fourmi de profil ---------- */
const CASTE = {
  minor: {hrx: 0.092, hry: 0.074, mh: 0.075, grx: 0.185, gry: 0.125, leg: 1.0, md: 0.04, sc: 0.24},
  major: {hrx: 0.145, hry: 0.12, mh: 0.085, grx: 0.2, gry: 0.14, leg: 0.95, md: 0.07, sc: 0.25},
  queen: {hrx: 0.1, hry: 0.084, mh: 0.11, grx: 0.29, gry: 0.185, leg: 0.86, md: 0.045, sc: 0.22}
};
const BLACK = '#17110c', BLACK2 = '#342820', RED = '#76261a', RED2 = '#93391f';
/* jambe à deux segments : le genou est toujours au-dessus (cinématique inverse) */
function ik(H, F, a, b) {
  let dx = F[0] - H[0], dy = F[1] - H[1], d = Math.hypot(dx, dy);
  if (d > a + b - 1e-4) { const k = (a + b - 1e-4) / d; dx *= k; dy *= k; d = a + b - 1e-4; }
  const A = Math.acos(Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)))), th = Math.atan2(dy, dx);
  const k1 = [H[0] + a * Math.cos(th - A), H[1] + a * Math.sin(th - A)], k2 = [H[0] + a * Math.cos(th + A), H[1] + a * Math.sin(th + A)];
  return [k1[1] < k2[1] ? k1 : k2, [H[0] + dx, H[1] + dy]];
}
const LEG = [
  {hip: [0.27, 0.03], knee: [0.38, -0.035], foot: [0.46, 0.205], tar: 0.1},
  {hip: [0.2, 0.042], knee: [0.235, -0.05], foot: [0.25, 0.21], tar: 0.095},
  {hip: [0.12, 0.042], knee: [0.03, -0.045], foot: [-0.1, 0.205], tar: -0.11}
];
/* x, y = pétiole ; L = longueur du corps en px ; o.dir = 1 vers la droite */
function drawAnt(c, x, y, L, o = {}) {
  const K = CASTE[o.caste || 'minor'], ph = o.ph || 0, P = o.px || L, det = P >= 26, q = o.caste === 'queen';
  const lw = Math.max(0.6, P * 0.011) / P;
  c.save(); c.translate(x, y); c.scale((o.dir || 1) * L, L); if (o.rot) c.rotate(o.rot);
  if (o.alpha != null) c.globalAlpha = o.alpha;
  const dead = o.pose === 'dead', idle = o.pose === 'idle';
  if (dead) { c.translate(0, -0.06); c.rotate(Math.PI); }
  c.lineJoin = 'round'; c.lineCap = 'round';
  const hx = 0.315 + K.hrx * 0.85, hy = -0.03 - (o.caste === 'major' ? 0.025 : 0);
  /* pattes : trépied alterné (avant et arrière d'un côté avec le milieu de l'autre) */
  const drawLeg = (i, phase, far) => {
    const D = LEG[i], amp = idle ? 0.01 : dead ? 0 : 0.065, lift = idle || dead ? 0 : 0.045;
    const sw = Math.sin(phase) * amp, up = lift * Math.max(0, Math.cos(phase)), fy = far ? 0.014 : 0;
    const H = [D.hip[0], D.hip[1] - fy];
    let Kn = [D.hip[0] + (D.knee[0] - D.hip[0]) * K.leg + sw * 0.45, D.knee[1] * K.leg - fy - up * 0.5];
    let Ft = [D.hip[0] + (D.foot[0] - D.hip[0]) * K.leg + sw, D.foot[1] - fy - up];
    if (dead) { Kn = [D.hip[0] + (i - 1) * 0.05, -0.03]; Ft = [D.hip[0] + (i - 1) * 0.09, 0.06]; }
    const col = far ? '#6b5646' : BLACK;
    c.strokeStyle = col; c.lineWidth = far ? 0.016 : 0.02;
    c.beginPath(); c.moveTo(H[0], H[1]); c.lineTo(Kn[0], Kn[1]); c.stroke();
    c.lineWidth = far ? 0.011 : 0.014; c.beginPath(); c.moveTo(Kn[0], Kn[1]); c.lineTo(Ft[0], Ft[1]); c.stroke();
    const tx = dead ? 0.02 : D.tar * K.leg;
    c.lineWidth = far ? 0.008 : 0.01; c.beginPath(); c.moveTo(Ft[0], Ft[1]);
    c.quadraticCurveTo(Ft[0] + tx * 0.5, Ft[1] + 0.012, Ft[0] + tx, Ft[1] + (dead ? -0.02 : 0.004)); c.stroke();
    if (det && !far) { c.fillStyle = col; c.beginPath(); c.arc(Kn[0], Kn[1], 0.009, 0, 7); c.fill(); }
  };
  const antenna = far => {
    const bx = hx + K.hrx * 0.5, by = hy - K.hry * 0.35, w = Math.sin((o.t || 0) * 2.6 + (o.seed || 0) + (far ? 1.4 : 0)) * 0.025;
    const ex = bx - K.sc * 0.62 - (far ? 0.012 : 0), ey = by - K.sc * 0.7;
    c.strokeStyle = far ? '#6b5646' : BLACK;
    c.lineWidth = far ? 0.009 : 0.012; c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(bx - K.sc * 0.2, ey + 0.02, ex, ey); c.stroke();
    c.lineWidth = far ? 0.007 : 0.009; c.beginPath(); c.moveTo(ex, ey);
    const fx = ex + 0.36, fy = ey + 0.02 + w; c.bezierCurveTo(ex + 0.06, ey - 0.07, ex + 0.22, ey - 0.06 + w * 0.5, fx, fy); c.stroke();
    if (det) { c.fillStyle = far ? '#6b5646' : BLACK; c.beginPath(); c.ellipse(fx, fy, 0.014, 0.01, 0.6, 0, 7); c.fill(); }
  };
  for (let i = 0; i < 3; i++) drawLeg(i, ph + (i === 1 ? 0 : Math.PI), true);
  antenna(true);
  /* gastre : premier segment rougeâtre, le reste noir mat */
  c.save(); c.translate(-(K.grx + 0.022), 0.012); c.rotate(0.14);
  const gg = c.createLinearGradient(K.grx, 0, -K.grx, 0);
  gg.addColorStop(0, RED2); gg.addColorStop(0.24, RED); gg.addColorStop(0.4, BLACK2); gg.addColorStop(1, BLACK);
  c.fillStyle = gg; c.beginPath(); c.ellipse(0, 0, K.grx, K.gry, 0, 0, Math.PI * 2); c.fill();
  if (q) { c.strokeStyle = 'rgba(214,190,150,.28)'; c.lineWidth = 0.012; for (const f of [0.38, 0.02, -0.38]) { c.beginPath(); c.ellipse(f * K.grx, 0, K.grx * 0.08, K.gry * 0.97, 0, -1.5, 1.5); c.stroke(); } }
  else if (det) { c.strokeStyle = 'rgba(12,8,5,.55)'; c.lineWidth = 0.007; for (const f of [0.42, 0.06, -0.32]) { c.beginPath(); c.ellipse(f * K.grx, 0, K.grx * 0.07, K.gry * 0.97, 0, -1.45, 1.45); c.stroke(); } }
  if (det) {
    c.strokeStyle = 'rgba(255,238,215,.13)'; c.lineWidth = 0.022; c.beginPath(); c.ellipse(-K.grx * 0.05, -K.gry * 0.42, K.grx * 0.6, K.gry * 0.28, 0, 3.5, 5.9); c.stroke();
    c.strokeStyle = 'rgba(60,45,35,.8)'; c.lineWidth = 0.005;
    for (let i = 0; i < 9; i++) { const a = 2.2 + i * 0.28, ex = Math.cos(a) * K.grx, ey = Math.sin(a) * K.gry; c.beginPath(); c.moveTo(ex, ey); c.lineTo(ex * 1.1 - 0.005, ey * 1.1 - 0.012); c.stroke(); }
  }
  c.strokeStyle = INK; c.lineWidth = lw; c.beginPath(); c.ellipse(0, 0, K.grx, K.gry, 0, 0, Math.PI * 2); c.stroke();
  c.restore();
  /* pétiole : une écaille dressée */
  c.fillStyle = RED; c.beginPath(); c.moveTo(-0.012, 0.035); c.quadraticCurveTo(-0.022, -0.03, 0.002, -0.05); c.quadraticCurveTo(0.022, -0.03, 0.02, 0.035); c.closePath(); c.fill();
  c.strokeStyle = INK; c.lineWidth = lw; c.stroke();
  /* mésosome : profil régulièrement bombé, sans cassure, arrière rougeâtre */
  const top = -0.06 - K.mh * 0.4;
  c.beginPath();
  c.moveTo(0.04, 0.034);
  c.quadraticCurveTo(0.17, 0.058, 0.3, 0.036);
  c.quadraticCurveTo(0.33, 0.02, 0.322, -0.012);
  c.bezierCurveTo(0.31, top - 0.012, 0.19, top - 0.008, 0.11, top + 0.022);
  c.quadraticCurveTo(0.05, -0.03, 0.04, 0.034);
  const mg = c.createLinearGradient(0.31, 0, 0.04, 0);
  mg.addColorStop(0, BLACK); mg.addColorStop(0.5, BLACK2); mg.addColorStop(0.75, RED); mg.addColorStop(1, RED2);
  c.fillStyle = mg; c.fill(); c.strokeStyle = INK; c.lineWidth = lw; c.stroke();
  if (q) { c.strokeStyle = 'rgba(20,12,8,.9)'; c.lineWidth = 0.012; c.beginPath(); c.moveTo(0.21, top + 0.01); c.lineTo(0.17, top + 0.04); c.moveTo(0.14, top + 0.02); c.lineTo(0.11, top + 0.045); c.stroke(); }
  if (det) {
    c.strokeStyle = 'rgba(255,235,210,.14)'; c.lineWidth = 0.02; c.beginPath(); c.moveTo(0.29, -0.03); c.bezierCurveTo(0.27, top + 0.012, 0.17, top + 0.016, 0.12, top + 0.04); c.stroke();
    c.strokeStyle = 'rgba(60,45,35,.8)'; c.lineWidth = 0.005; for (let i = 0; i < 4; i++) { const xx = 0.14 + i * 0.045; c.beginPath(); c.moveTo(xx, top + 0.004 + Math.abs(i - 1.5) * 0.006); c.lineTo(xx - 0.006, top - 0.018); c.stroke(); }
  }
  /* tête */
  c.save(); c.translate(hx, hy); c.rotate(0.14);
  const hg = c.createRadialGradient(-K.hrx * 0.25, -K.hry * 0.45, 0, 0, 0, K.hrx * 1.15);
  hg.addColorStop(0, BLACK2); hg.addColorStop(1, BLACK);
  c.fillStyle = hg; c.beginPath();
  c.moveTo(-K.hrx, 0); c.bezierCurveTo(-K.hrx, -K.hry * 1.15, K.hrx * 0.75, -K.hry * 1.2, K.hrx, -K.hry * 0.1);
  c.bezierCurveTo(K.hrx * 1.08, K.hry * 0.45, K.hrx * 0.5, K.hry * 1.05, -K.hrx * 0.2, K.hry * 0.95);
  c.bezierCurveTo(-K.hrx * 0.75, K.hry * 0.9, -K.hrx, K.hry * 0.5, -K.hrx, 0); c.fill();
  c.strokeStyle = INK; c.lineWidth = lw; c.stroke();
  /* mandibules fermées, dentées chez la major */
  const md = K.md, mx0 = K.hrx * 0.82, my0 = K.hry * 0.42;
  c.fillStyle = '#251810'; c.beginPath(); c.moveTo(mx0, my0 - md * 0.4);
  c.quadraticCurveTo(mx0 + md * 1.5, my0, mx0 + md * 1.15, my0 + md * 0.9);
  if (o.caste === 'major') for (let i = 0; i < 4; i++) c.lineTo(mx0 + md * (0.95 - i * 0.22), my0 + md * (0.55 + (i % 2) * 0.18));
  c.quadraticCurveTo(mx0 + md * 0.1, my0 + md * 0.7, mx0 - md * 0.3, my0 + md * 0.25); c.closePath(); c.fill(); c.stroke();
  /* œil */
  c.fillStyle = '#0a0604'; c.beginPath(); c.ellipse(K.hrx * 0.22, -K.hry * 0.22, K.hrx * 0.19, K.hry * 0.24, 0.25, 0, 7); c.fill();
  if (det) { c.fillStyle = 'rgba(255,250,240,.6)'; c.beginPath(); c.arc(K.hrx * 0.16, -K.hry * 0.33, K.hrx * 0.05, 0, 7); c.fill(); }
  if (det && o.caste === 'major') { c.strokeStyle = 'rgba(70,52,40,.7)'; c.lineWidth = 0.006; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(-K.hrx * 0.6 + i * K.hrx * 0.28, -K.hry * 0.85); c.lineTo(-K.hrx * 0.62 + i * K.hrx * 0.28, -K.hry * 1.02); c.stroke(); } }
  c.restore();
  antenna(false);
  for (let i = 0; i < 3; i++) drawLeg(i, ph + (i === 1 ? Math.PI : 0), false);
  /* charge entre les mandibules */
  if (o.carry) {
    const cx = hx + K.hrx + 0.055, cy = hy + K.hry * 0.75;
    if (o.carry === 'drop') { const g = c.createRadialGradient(cx - 0.015, cy - 0.015, 0, cx, cy, 0.06); g.addColorStop(0, '#fde7aa'); g.addColorStop(1, '#c98a2b'); c.fillStyle = g; c.beginPath(); c.arc(cx, cy, 0.05, 0, 7); c.fill(); c.strokeStyle = '#7a4f17'; c.lineWidth = 0.008; c.stroke(); }
    else if (o.carry === 'seed') { c.fillStyle = '#6e4a2a'; c.beginPath(); c.ellipse(cx + 0.02, cy, 0.065, 0.038, 0.2, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = 0.007; c.stroke(); c.fillStyle = '#f1e2b4'; c.beginPath(); c.ellipse(cx - 0.04, cy - 0.008, 0.024, 0.022, 0, 0, 7); c.fill(); c.stroke(); }
    else { c.strokeStyle = '#2b1e14'; c.lineWidth = 0.014; c.beginPath(); c.moveTo(cx - 0.02, cy); c.lineTo(cx + 0.09, cy - 0.05); c.moveTo(cx + 0.01, cy); c.lineTo(cx + 0.07, cy + 0.06); c.stroke(); c.fillStyle = '#5a4030'; c.beginPath(); c.ellipse(cx + 0.03, cy, 0.04, 0.024, 0.3, 0, 7); c.fill(); }
  }
  c.restore();
}

/* ---------- couvain ---------- */
function drawEgg(c, x, y, s, r = 0) {
  c.save(); c.translate(x, y); c.rotate(r);
  const g = c.createRadialGradient(-s * 0.3, -s * 0.3, 0, 0, 0, s * 1.2); g.addColorStop(0, '#fffdf6'); g.addColorStop(1, '#e7dcc4');
  c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, s, s * 0.68, 0, 0, 7); c.fill();
  c.strokeStyle = 'rgba(120,100,75,.55)'; c.lineWidth = Math.max(0.4, s * 0.12); c.stroke(); c.restore();
}
function drawLarva(c, x, y, s, r = 0, t = 0) {
  c.save(); c.translate(x, y); c.rotate(r + Math.sin(t * 1.4 + x * 0.7) * 0.06);
  const n = 12, R = s * 0.3, pts = [];
  for (let i = 0; i <= n; i++) { const u = i / n, a = 0.6 + u * 4.2; pts.push([Math.cos(a) * R, Math.sin(a) * R, s * (0.36 - 0.2 * u)]); }
  c.fillStyle = 'rgba(105,82,58,.85)'; const ow = Math.max(0.5, s * 0.045);
  for (const p of pts) { c.beginPath(); c.arc(p[0], p[1], p[2] + ow, 0, 7); c.fill(); }
  const g = c.createRadialGradient(-s * 0.15, -s * 0.2, 0, 0, 0, s * 0.7); g.addColorStop(0, '#fffbf2'); g.addColorStop(1, '#e2d1ae');
  c.fillStyle = g; for (const p of pts) { c.beginPath(); c.arc(p[0], p[1], p[2], 0, 7); c.fill(); }
  if (s > 5) { c.strokeStyle = 'rgba(150,120,86,.5)'; c.lineWidth = s * 0.03; for (let i = 1; i < n; i += 2) { const p = pts[i], q2 = pts[i + 1], dx = q2[0] - p[0], dy = q2[1] - p[1], l = Math.hypot(dx, dy) || 1; c.beginPath(); c.moveTo(p[0] - dy / l * p[2] * 0.9, p[1] + dx / l * p[2] * 0.9); c.lineTo(p[0] + dy / l * p[2] * 0.9, p[1] - dx / l * p[2] * 0.9); c.stroke(); } }
  const hp = pts[n]; c.fillStyle = '#c29a62'; c.beginPath(); c.arc(hp[0], hp[1], s * 0.09, 0, 7); c.fill();
  c.restore();
}
function drawCocoon(c, x, y, s, r = 0) {
  c.save(); c.translate(x, y); c.rotate(r);
  const g = c.createLinearGradient(0, -s * 0.5, 0, s * 0.5); g.addColorStop(0, '#efdcb5'); g.addColorStop(1, '#c4a679');
  c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, s, s * 0.44, 0, 0, 7); c.fill();
  c.strokeStyle = 'rgba(95,72,48,.8)'; c.lineWidth = Math.max(0.4, s * 0.06); c.stroke();
  if (s > 5) { c.strokeStyle = 'rgba(255,248,230,.45)'; c.lineWidth = s * 0.04; for (let i = -2; i <= 2; i++) { c.beginPath(); c.ellipse(0, 0, s * 0.85, s * 0.3, 0, 0.3 + i * 0.1, 2.6 + i * 0.1); c.stroke(); } }
  c.fillStyle = '#5c4129'; c.beginPath(); c.ellipse(-s * 0.86, 0, s * 0.1, s * 0.13, 0, 0, 7); c.fill();
  c.restore();
}

/* ---------- araignée Zodarion (profil) ---------- */
function drawSpider(c, x, y, s, o = {}) {
  const ph = o.ph || 0;
  c.save(); c.translate(x, y); c.scale((o.dir || -1) * s, s);
  if (o.alpha != null) c.globalAlpha = o.alpha;
  c.lineJoin = 'round'; c.lineCap = 'round';
  const legs = far => {
    const hips = [[0.2, 0.02], [0.16, 0.035], [0.11, 0.035], [0.07, 0.025]], feet = [[0.74, 0.36], [0.44, 0.38], [0.0, 0.38], [-0.42, 0.36]], knees = [[0.42, -0.3], [0.26, -0.36], [0.0, -0.34], [-0.2, -0.28]];
    for (let i = 0; i < 4; i++) {
      const p = ph + i * 1.6 + (far ? Math.PI : 0), sw = Math.sin(p) * 0.05, up = Math.max(0, Math.cos(p)) * 0.05, fy = far ? 0.03 : 0;
      const H = [hips[i][0], hips[i][1] - fy];
      const Ft = [feet[i][0] + sw + (o.lunge && i === 0 ? 0.1 * o.lunge : 0), feet[i][1] - up - fy];
      const Kn = [knees[i][0] + sw * 0.5 + (far ? -0.02 : 0), knees[i][1] - up * 0.5 - fy];
      c.strokeStyle = far ? '#6a5242' : '#22160e'; c.lineWidth = far ? 0.022 : 0.03;
      c.beginPath(); c.moveTo(H[0], H[1]); c.lineTo(Kn[0], Kn[1]); c.stroke();
      c.lineWidth = far ? 0.016 : 0.022; c.beginPath(); c.moveTo(Kn[0], Kn[1]); c.lineTo(Ft[0], Ft[1]); c.stroke();
      if (!far) { c.fillStyle = '#c4a57a'; c.beginPath(); c.arc(Kn[0], Kn[1], 0.012, 0, 7); c.fill(); c.strokeStyle = 'rgba(30,20,12,.7)'; c.lineWidth = 0.004; for (let j = 1; j < 4; j++) { const tx = Kn[0] + (Ft[0] - Kn[0]) * j / 4, ty = Kn[1] + (Ft[1] - Kn[1]) * j / 4; c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx + 0.02, ty - 0.012); c.stroke(); } }
    }
  };
  legs(true);
  c.save(); c.translate(-0.25, -0.02); c.rotate(-0.12);
  const g = c.createRadialGradient(-0.05, -0.08, 0, 0, 0, 0.3); g.addColorStop(0, '#4c3425'); g.addColorStop(1, '#1d130c');
  c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, 0.25, 0.18, 0, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = 0.012; c.stroke();
  c.fillStyle = 'rgba(224,206,166,.85)';
  for (const [px, py, r] of [[0.1, -0.09, 0.03], [0.0, -0.12, 0.028], [-0.1, -0.1, 0.025], [0.05, 0.03, 0.027], [-0.08, 0.05, 0.022]]) { c.beginPath(); c.ellipse(px, py, r, r * 0.72, 0.3, 0, 7); c.fill(); }
  c.restore();
  c.fillStyle = '#2b1c13'; c.beginPath(); c.ellipse(0.0, -0.005, 0.04, 0.025, 0, 0, 7); c.fill();
  c.save(); c.translate(0.15, -0.025);
  const g2 = c.createLinearGradient(-0.16, -0.12, 0.16, 0.1); g2.addColorStop(0, '#5a3c2a'); g2.addColorStop(1, '#21150d');
  c.fillStyle = g2; c.beginPath(); c.ellipse(0, 0, 0.165, 0.115, -0.06, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = 0.012; c.stroke();
  c.strokeStyle = 'rgba(214,186,146,.3)'; c.lineWidth = 0.008; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(-0.02, -0.07); c.lineTo(-0.14 + i * 0.06, 0.04); c.stroke(); }
  c.fillStyle = '#ecdbb6'; for (const [ex, ey] of [[0.11, -0.085], [0.135, -0.07], [0.09, -0.095], [0.125, -0.095]]) { c.beginPath(); c.arc(ex, ey, 0.011, 0, 7); c.fill(); }
  const bite = o.lunge || 0;
  c.fillStyle = '#1a100a'; c.beginPath(); c.moveTo(0.14, 0.03); c.quadraticCurveTo(0.24 + bite * 0.05, 0.06, 0.21, 0.13 + bite * 0.04); c.quadraticCurveTo(0.16, 0.1, 0.11, 0.07); c.fill();
  c.strokeStyle = '#2e1f15'; c.lineWidth = 0.02; c.beginPath(); c.moveTo(0.15, -0.01); c.quadraticCurveTo(0.25, -0.06, 0.3, 0.03); c.stroke();
  c.restore();
  legs(false);
  if (o.hurt) { c.globalAlpha = o.hurt * 0.8; c.fillStyle = '#fff6e0'; c.beginPath(); c.ellipse(-0.05, -0.02, 0.45, 0.25, 0, 0, 7); c.fill(); }
  c.restore();
}

/* ---------- coupe du nid ---------- */
const VW = 360, VH = 560;
const CH = {
  gate: {x: 292, y: 116, rx: 26, ry: 11}, nursery: {x: 208, y: 134, rx: 50, ry: 19},
  royal: {x: 112, y: 160, rx: 54, ry: 22}, guard: {x: 300, y: 178, rx: 30, ry: 13},
  store: {x: 118, y: 258, rx: 50, ry: 20}, midden: {x: 290, y: 270, rx: 34, ry: 14}
};
const ENTRANCE = {x: 300, y: 84};
function nestEdges(b) {
  const has = id => id === 'royal' || b[id] > 0, E = [];
  const add = (a, c) => { if ((a === 'entrance' || has(a)) && has(c)) E.push([a, c]); };
  if (has('gate')) { add('entrance', 'gate'); has('nursery') ? add('gate', 'nursery') : add('gate', 'royal'); add('gate', 'guard'); }
  else { E.push(['entrance', has('nursery') ? 'nursery' : 'royal']); if (!has('nursery')) add('royal', 'guard'); else add('nursery', 'guard'); }
  add('nursery', 'royal'); add('royal', 'store');
  has('guard') ? add('guard', 'midden') : has('nursery') ? add('nursery', 'midden') : add('royal', 'midden');
  return E;
}
const node = id => id === 'entrance' ? ENTRANCE : CH[id];
function edgePath(a, b) {
  const A = node(a), B = node(b), n = 18, pts = [];
  const ay = a === 'entrance' ? A.y : A.y + A.ry * 0.55, by = b === 'entrance' ? B.y : B.y + B.ry * 0.55;
  const ax = A.x + (a === 'entrance' ? 0 : Math.sign(B.x - A.x) * A.rx * 0.7), bx = B.x - (b === 'entrance' ? 0 : Math.sign(B.x - A.x) * B.rx * 0.7);
  const mx = (ax + bx) / 2 + (h2(ax | 0, bx | 0, 5) - 0.5) * 40, my = (ay + by) / 2 + (h2(ay | 0, by | 0, 6) - 0.5) * 20;
  for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; pts.push([u * u * ax + 2 * u * t * mx + t * t * bx, u * u * ay + 2 * u * t * my + t * t * by]); }
  return pts;
}
function blobPath(c, x, y, rx, ry, seed, j = 0.12) {
  c.beginPath();
  for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, r = 1 + (fbm(Math.cos(a) * 1.5 + seed, Math.sin(a) * 1.5, seed, 3) - 0.5) * j * 2; const X = x + Math.cos(a) * rx * r, Y = y + Math.sin(a) * ry * r * (a > Math.PI ? 1 : 0.92); i ? c.lineTo(X, Y) : c.moveTo(X, Y); }
  c.closePath();
}
/* fond statique : ciel, garrigue, pierre, strates, racines, galeries et chambres creusées */
function nestBackground(w, h, opt) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d'), k = w / VW;
  c.scale(k, k);
  const night = opt.night, dark = opt.dark;
  /* ciel */
  const sky = c.createLinearGradient(0, 0, 0, 70);
  if (night) { sky.addColorStop(0, '#1d2433'); sky.addColorStop(1, '#3b3f4a'); } else { sky.addColorStop(0, opt.winter ? '#dfe3e2' : '#e9e6d6'); sky.addColorStop(1, '#f2ead5'); }
  c.fillStyle = sky; c.fillRect(0, 0, VW, 74);
  if (night) { c.fillStyle = '#f4efd9'; for (let i = 0; i < 18; i++) { c.globalAlpha = 0.3 + h2(i, 1, 2) * 0.6; c.beginPath(); c.arc(h2(i, 2, 3) * VW, h2(i, 3, 4) * 50, 0.6 + h2(i, 4, 5), 0, 7); c.fill(); } c.globalAlpha = 1; c.beginPath(); c.arc(318, 22, 9, 0, 7); c.fill(); c.fillStyle = '#1d2433'; c.beginPath(); c.arc(322, 19, 8, 0, 7); c.fill(); }
  /* strates */
  const layers = [[74, '#7a5638', '#6a4a30'], [150, '#8f6a43', '#7c5a38'], [270, '#a27a4c', '#906b42'], [400, '#8b5f3c', '#7a5234'], [VH, '#7b5234', '#6c482e']];
  let prev = 74;
  for (let i = 0; i < layers.length; i++) {
    const [y1, col, col2] = layers[i], y0 = prev; prev = y1;
    c.beginPath(); c.moveTo(0, y0 - (i ? 6 : 0));
    for (let x = 0; x <= VW; x += 8) c.lineTo(x, (i ? y0 + (fbm(x / 60, i, 11) - 0.5) * 26 : 74 + (fbm(x / 30, 0, 12) - 0.5) * 4));
    c.lineTo(VW, VH); c.lineTo(0, VH); c.closePath();
    const g = c.createLinearGradient(0, y0, 0, Math.min(VH, y0 + 160)); g.addColorStop(0, col); g.addColorStop(1, col2);
    c.fillStyle = g; c.fill();
    c.strokeStyle = 'rgba(40,25,15,.22)'; c.lineWidth = 2.2; c.stroke();
  }
  /* lavis et grain */
  for (let i = 0; i < 70; i++) { const x = h2(i, 7, 1) * VW, y = 80 + h2(i, 8, 1) * (VH - 80), r = 14 + h2(i, 9, 1) * 40; c.fillStyle = `rgba(${h2(i, 1, 9) > 0.5 ? '255,240,210' : '45,28,16'},${0.04 + h2(i, 2, 9) * 0.05})`; blobPath(c, x, y, r, r * 0.6, i, 0.3); c.fill(); }
  for (let i = 0; i < 900; i++) { const x = h2(i, 1, 21) * VW, y = 78 + h2(i, 2, 21) * (VH - 78); c.fillStyle = h2(i, 3, 21) > 0.5 ? 'rgba(30,18,10,.35)' : 'rgba(255,245,225,.25)'; c.fillRect(x, y, 0.8, 0.8); }
  /* cailloux */
  for (let i = 0; i < 34; i++) { const x = h2(i, 4, 31) * VW, y = 160 + h2(i, 5, 31) * (VH - 170), r = 2 + h2(i, 6, 31) * 6; if (Object.values(CH).some(C => Math.abs(x - C.x) < C.rx + 10 && Math.abs(y - C.y) < C.ry + 10)) continue; const g = c.createLinearGradient(x, y - r, x, y + r); g.addColorStop(0, '#cdbfa6'); g.addColorStop(1, '#8c7a62'); c.fillStyle = g; blobPath(c, x, y, r, r * 0.7, i + 50, 0.25); c.fill(); c.strokeStyle = 'rgba(40,28,18,.6)'; c.lineWidth = 0.6; c.stroke(); }
  /* racines */
  c.strokeStyle = 'rgba(52,34,20,.55)';
  for (let i = 0; i < 7; i++) { let x = 20 + i * 52 + h2(i, 1, 41) * 20, y = 74; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 10; j++) { x += (h2(i, j, 42) - 0.5) * 14; y += 9 + h2(i, j, 43) * 8; c.lineTo(x, y); c.lineWidth *= 0.9; } c.stroke(); }
  /* garrigue : thym et romarin */
  const tuft = (x, sc, rose) => { c.strokeStyle = night ? '#2a3329' : '#4d5a3a'; c.lineWidth = 0.9; for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (h2(x | 0, i, 51) - 0.5) * 1.4, l = (10 + h2(x | 0, i, 52) * 12) * sc; c.beginPath(); c.moveTo(x, 75); c.quadraticCurveTo(x + Math.cos(a) * l * 0.5, 75 + Math.sin(a) * l * 0.6, x + Math.cos(a) * l, 75 + Math.sin(a) * l); c.stroke(); if (rose) { c.fillStyle = night ? '#4a4660' : '#9c8fc4'; c.beginPath(); c.arc(x + Math.cos(a) * l, 75 + Math.sin(a) * l, 1.1, 0, 7); c.fill(); } } };
  tuft(18, 1.1, true); tuft(42, 0.7, false); tuft(338, 1.2, true); tuft(355, 0.8, false);
  /* la pierre */
  c.save();
  blobPath(c, 178, 68, 130, 18, 3, 0.07);
  const sg = c.createLinearGradient(0, 46, 0, 82); sg.addColorStop(0, night ? '#8a8a86' : '#d9d3c4'); sg.addColorStop(1, night ? '#55534f' : '#a29b8a');
  c.fillStyle = sg; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.2; c.stroke();
  c.clip(); c.strokeStyle = 'rgba(60,50,40,.35)'; c.lineWidth = 0.7;
  for (let i = 0; i < 6; i++) { c.beginPath(); let x = 70 + i * 40, y = 50; c.moveTo(x, y); for (let j = 0; j < 4; j++) { x += (h2(i, j, 61) - 0.3) * 18; y += 7; c.lineTo(x, y); } c.stroke(); }
  for (let i = 0; i < 40; i++) { c.fillStyle = h2(i, 1, 71) > 0.5 ? 'rgba(170,160,90,.5)' : 'rgba(120,130,110,.45)'; c.beginPath(); c.arc(60 + h2(i, 2, 71) * 230, 50 + h2(i, 3, 71) * 14, 0.8 + h2(i, 4, 71) * 2.2, 0, 7); c.fill(); }
  c.restore();
  /* galeries */
  const E = nestEdges(opt.b);
  for (const pass of [0, 1, 2]) for (const [a, b] of E) {
    const p = edgePath(a, b);
    c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]));
    c.strokeStyle = pass === 0 ? 'rgba(235,215,180,.35)' : pass === 1 ? '#3a2617' : 'rgba(95,66,42,.9)';
    c.lineWidth = pass === 0 ? 10 : pass === 1 ? 7.5 : 2; if (pass === 2) c.translate(0, 2);
    c.stroke(); if (pass === 2) c.translate(0, -2);
  }
  /* entrée */
  c.fillStyle = '#2b1b10'; c.beginPath(); c.ellipse(ENTRANCE.x, ENTRANCE.y - 2, 7, 4, 0, 0, 7); c.fill();
  /* chambres */
  for (const id in CH) {
    const C = CH[id], built = id === 'royal' || opt.b[id] > 0;
    if (!built) {
      if (!opt.unlocked[id]) continue;
      c.save(); c.setLineDash([3, 4]); c.strokeStyle = 'rgba(40,25,15,.55)'; c.lineWidth = 1.1; blobPath(c, C.x, C.y, C.rx, C.ry, id.length * 7, 0.08); c.stroke(); c.restore();
      c.strokeStyle = 'rgba(40,25,15,.6)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(C.x - 5, C.y); c.lineTo(C.x + 5, C.y); c.moveTo(C.x, C.y - 5); c.lineTo(C.x, C.y + 5); c.stroke();
      continue;
    }
    const lv = id === 'royal' ? opt.b.royal : opt.b[id], sc = 1 + (lv - 1) * 0.08;
    const rx = C.rx * sc, ry = C.ry * sc;
    blobPath(c, C.x, C.y + 1.5, rx + 3, ry + 2.5, id.length * 7, 0.08); c.fillStyle = 'rgba(240,222,190,.35)'; c.fill();
    blobPath(c, C.x, C.y, rx, ry, id.length * 7, 0.08);
    const g = c.createLinearGradient(0, C.y - ry, 0, C.y + ry); g.addColorStop(0, '#24170e'); g.addColorStop(0.55, '#3d2818'); g.addColorStop(1, '#5d4128');
    c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(25,15,8,.85)'; c.lineWidth = 1.3; c.stroke();
    c.save(); blobPath(c, C.x, C.y, rx, ry, id.length * 7, 0.08); c.clip();
    c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(C.x, C.y - ry * 0.9, rx * 1.1, ry * 0.55, 0, 0, 7); c.fill();
    for (let i = 0; i < 10; i++) { c.fillStyle = 'rgba(160,130,95,.5)'; c.beginPath(); c.arc(C.x - rx * 0.8 + h2(i, id.length, 81) * rx * 1.6, C.y + ry * 0.55 + h2(i, 2, 81) * ry * 0.35, 0.6 + h2(i, 3, 81) * 1.2, 0, 7); c.fill(); }
    c.restore();
  }
  /* voile de nuit dans le sol */
  if (dark) { c.fillStyle = 'rgba(15,10,6,.18)'; c.fillRect(0, 74, VW, VH); }
  /* légende de planche */
  c.fillStyle = 'rgba(40,28,18,.7)'; c.font = `italic 10px ${SERIF}`; c.textAlign = 'left';
  c.fillText('Camponotus cruentatus (Latr.) — nidus sub lapide', 10, VH - 10);
  c.textAlign = 'right'; c.font = `10px ${FELL}`; c.fillText('Pl. I', VW - 10, VH - 10);
  return cv;
}

/* ---------- planche du guide : grande fourmi légendée ---------- */
function drawPlate(cv, which) {
  const w = cv.width, h = cv.height, c = cv.getContext('2d');
  c.fillStyle = c.createPattern(paperTile(false), 'repeat'); c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(60,40,25,.6)'; c.lineWidth = w * 0.004; c.strokeRect(w * 0.03, h * 0.04, w * 0.94, h * 0.92);
  const fr = lang() === 'fr';
  if (which === 'zodarion') {
    drawSpider(c, w * 0.52, h * 0.5, w * 0.62, {ph: 0.6, dir: -1});
  } else if (which === 'brood') {
    drawEgg(c, w * 0.16, h * 0.5, w * 0.03); drawEgg(c, w * 0.21, h * 0.53, w * 0.028, 0.6);
    drawLarva(c, w * 0.38, h * 0.5, w * 0.08, 0.2); drawCocoon(c, w * 0.62, h * 0.5, w * 0.1, -0.15);
    drawAnt(c, w * 0.83, h * 0.56, w * 0.18, {caste: 'minor', ph: 1});
    c.fillStyle = INK; c.font = `italic ${w * 0.032}px ${SERIF}`; c.textAlign = 'center';
    const lab = fr ? ['œufs', 'larve', 'nymphe en cocon', 'ouvrière'] : ['eggs', 'larva', 'pupa in its cocoon', 'worker'];
    [[0.185, lab[0]], [0.38, lab[1]], [0.62, lab[2]], [0.83, lab[3]]].forEach(([x, s]) => c.fillText(s, w * x, h * 0.78));
  } else if (which === 'trail') {
    c.strokeStyle = 'rgba(155,110,40,.35)'; c.lineWidth = w * 0.05; c.beginPath(); c.moveTo(w * 0.06, h * 0.7); c.bezierCurveTo(w * 0.3, h * 0.3, w * 0.6, h * 0.9, w * 0.94, h * 0.45); c.stroke();
    for (let i = 0; i < 4; i++) drawAnt(c, w * (0.18 + i * 0.2), h * (0.58 - Math.sin(i * 1.3) * 0.12), w * 0.11, {caste: 'minor', ph: i * 1.7, carry: i % 2 ? 'drop' : null});
  } else {
    drawAnt(c, w * 0.47, h * 0.5, w * 0.52, {caste: 'major', ph: 0.9, t: 0.4});
    drawAnt(c, w * 0.2, h * 0.86, w * 0.17, {caste: 'minor', ph: 2});
    drawAnt(c, w * 0.75, h * 0.86, w * 0.26, {caste: 'queen', ph: 0.4, pose: 'idle'});
    const lab = fr ? [['tête', 0.71, 0.4], ['mésosome', 0.58, 0.39], ['pétiole', 0.47, 0.35], ['gastre', 0.3, 0.34], ['acidopore', 0.13, 0.55], ['antenne', 0.78, 0.2]]
      : [['head', 0.71, 0.4], ['mesosoma', 0.58, 0.39], ['petiole', 0.47, 0.35], ['gaster', 0.3, 0.34], ['acidopore', 0.13, 0.55], ['antenna', 0.78, 0.2]];
    const pts = {0: [0.66, 0.47], 1: [0.56, 0.46], 2: [0.47, 0.49], 3: [0.33, 0.47], 4: [0.2, 0.52], 5: [0.73, 0.28]};
    c.font = `italic ${w * 0.03}px ${SERIF}`; c.fillStyle = INK; c.strokeStyle = 'rgba(40,28,18,.7)'; c.lineWidth = w * 0.0025;
    lab.forEach(([s, lx, ly], i) => { const p = pts[i]; c.beginPath(); c.moveTo(w * p[0], h * p[1]); c.lineTo(w * lx, h * ly + h * 0.01); c.stroke(); c.textAlign = 'center'; c.fillText(s, w * lx, h * ly); });
    c.font = `italic ${w * 0.028}px ${SERIF}`; c.textAlign = 'center';
    c.fillText(fr ? 'ouvrière major' : 'major worker', w * 0.47, h * 0.68);
    c.fillText(fr ? 'minor' : 'minor', w * 0.2, h * 0.95); c.fillText(fr ? 'reine' : 'queen', w * 0.75, h * 0.95);
  }
}
