'use strict';
/* Images du jeu (version 2.2) : illustrations Canva d'aspect 3D réaliste. Chargement, coupe du nid peinte,
   sprites (fourmis, reine, couvain, nourriture, Zodarion) et leur dessin animé sur canvas. */
const GSRC = {
  nest: 'img/game/nest-base.webp', battle: 'img/game/battle.webp',
  minor: 'img/game/minor.webp', major: 'img/game/major.webp', queen: 'img/game/queen.webp', spider: 'img/game/spider.webp',
  eggs: 'img/game/eggs.webp', larva: 'img/game/larva.webp', cocoon: 'img/game/cocoon.webp',
  seed: 'img/game/seed.webp', drop: 'img/game/drop.webp', fly: 'img/game/fly.webp'
};
/* coupe du nid : 1 unité de monde = 4 pixels de l'image (1440 × 2560) ; calques « creusés » à révéler [x, y, l, h] */
const NEST = {
  w: 360, h: 640, entrance: [280, 98],
  layers: {royal: [155, 160, 96, 78], nursery: [0, 154, 150, 102], gate: [253, 160, 77, 68], guard: [226, 245, 117, 89],
    store: [13, 328, 187, 119], midden: [221, 374, 132, 97], deep: [62, 473, 248, 146], S1: [234, 85, 63, 141], LNS: [228, 180, 29, 37],
    LRN: [125, 176, 52, 41], LG: [245, 174, 31, 41], S2: [210, 210, 50, 74], GB: [224, 248, 33, 54], S3: [153, 269, 78, 152],
    MB: [189, 389, 57, 52], S4: [163, 399, 64, 100]},
  /* chambres : centre et demi-axes ; la chambre royale est la petite du milieu, reliée au puits ; la pouponnière, la grande à sa gauche */
  rooms: {royal: [202.5, 198.8, 36, 27.8], nursery: [74.2, 205, 60.8, 38.8], gate: [291.2, 194.2, 27.5, 23.2], guard: [284.2, 289.5, 45.8, 33],
    store: [106, 387.5, 77.5, 46.2], midden: [286.5, 422.5, 52.5, 36.2], deep: [186, 546, 105, 58.5]},
  /* galeries peintes (lignes médianes) */
  paths: {out: [[372, 98], [325, 96.5], [287.5, 95.2], [280, 98]],
    S1: [[280, 98], [275, 117.5], [267, 140], [258.8, 162.5], [253, 182.5], [250, 197.5]],
    S2: [[250, 197.5], [247.5, 217.5], [241.2, 237.5], [233.8, 258.8]],
    S3a: [[233.8, 258.8], [220, 273.8], [200, 292.5], [182.5, 312.5], [170, 332.5], [175, 355], [186.2, 375]],
    S3b: [[186.2, 375], [197.5, 397.5]],
    S4: [[197.5, 397.5], [203.8, 420], [203.8, 445], [197.5, 470], [187.5, 490]],
    royal: [[250, 197.5], [238.8, 198.8], [225, 210], [202.5, 218]],
    nursery: [[202.5, 218], [180, 210.5], [167, 197.5], [150, 196.5], [135, 196.5], [120, 212.5], [75, 232.5]],
    gate: [[250, 197.5], [260, 196.2], [265.5, 195.5], [280, 205], [291.2, 210.5]],
    guard: [[233.8, 258.8], [238.8, 272.5], [243.8, 287.5], [260, 305], [284.2, 312.5]],
    store: [[186.2, 375], [180, 390], [150, 412.5], [106, 420.5]],
    midden: [[197.5, 397.5], [220, 410], [235, 422.5], [255, 440], [286.5, 447.5]],
    deep: [[187.5, 490], [185, 512.5], [186, 586.2]]}
};
for (const k in NEST.layers) GSRC['n_' + k] = 'img/game/nest-' + k + '.webp';
/* sprites : sens naturel (1 vers la droite), corps de b0 à b1 (fractions de largeur), bouche, ligne des pattes */
const GMETA = {
  minor: {face: 1, b0: 0.03, b1: 0.8, mouth: [0.8, 0.38], feet: 0.95, belly: 0.58, cy: 0.36, w: 360, h: 171},
  major: {face: 1, b0: 0, b1: 0.89, mouth: [0.88, 0.47], feet: 0.97, belly: 0.6, cy: 0.4, w: 420, h: 240},
  queen: {face: -1, b0: 0.1, b1: 0.99, mouth: [0.11, 0.43], feet: 0.97, belly: 0.62, cy: 0.4, w: 480, h: 252},
  spider: {face: -1, b0: 0.22, b1: 0.92, mouth: [0.24, 0.45], feet: 0.97, belly: 0.62, cy: 0.45, w: 560, h: 442},
  eggs: {w: 120, h: 146}, larva: {w: 140, h: 175}, cocoon: {w: 110, h: 227}, seed: {w: 90, h: 130}, drop: {w: 90, h: 90}, fly: {w: 120, h: 90}
};
const GIMG = {};
let gPending = 0;
const gWait = [];
function gfxLoad(k) {
  if (GIMG[k]) return GIMG[k];
  const im = new Image(); im.decoding = 'async'; GIMG[k] = im; gPending++;
  im.onload = im.onerror = () => { gPending--; if (!gPending) gWait.splice(0).forEach(f => f()); };
  im.src = GSRC[k];
  return im;
}
const gImg = k => { const im = gfxLoad(k); return im.complete && im.naturalWidth ? im : null; };
/* version réduite en douceur (moitiés successives), pour les sprites dessinés tout petits : plus nets qu'une réduction directe */
const GMINI = {};
function gMini(k, im) {
  if (GMINI[k]) return GMINI[k];
  let src = im, w = im.naturalWidth, h = im.naturalHeight;
  while (w > 200) { const cv = document.createElement('canvas'); cv.width = Math.round(w / 2); cv.height = Math.round(h / 2); const cx = cv.getContext('2d'); cx.imageSmoothingQuality = 'high'; cx.drawImage(src, 0, 0, cv.width, cv.height); src = cv; w = cv.width; h = cv.height; }
  return (GMINI[k] = src);
}
function gReady(keys, f) { keys.forEach(gfxLoad); if (keys.every(k => gImg(k))) f(); else gWait.push(() => gReady(keys, f)); }
function gPreload() { Object.keys(GSRC).forEach(gfxLoad); }

/* fourmi ou araignée en sprite. (x, y) : sous le milieu du corps, au niveau des pattes ; L : longueur du corps.
   o : caste, dir (1 droite, -1 gauche) ou ang (cap en radians), pose (walk, idle, dead), ph (phase de marche),
   t (temps), seed, alpha, flash (coup reçu, 0 à 1), carry (seed, drop, fly), tilt */
function gCritter(c, k, x, y, L, o = {}) {
  let im = gImg(k); if (!im) return false;
  const M = GMETA[k], w = L / (M.b1 - M.b0), h = w * M.h / M.w, bcx = (M.b0 + M.b1) / 2 * w, fy = M.feet * h;
  const walk = o.pose === 'walk', dead = o.pose === 'dead', ph = o.ph || 0, t = o.t || 0;
  const ang = o.ang != null ? o.ang : (o.dir || 1) > 0 ? 0 : Math.PI;
  const bob = walk ? Math.abs(Math.sin(ph)) * L * 0.03 : dead ? 0 : Math.sin(t * 1.7 + (o.seed || 0)) * L * 0.008;
  const yb = M.belly * h - fy - bob, top = -fy - bob;
  const tf = c.getTransform ? c.getTransform() : null;
  if (tf && Math.hypot(tf.a, tf.b) * w < 160) im = gMini(k, im);
  c.save(); c.translate(x, y); c.rotate(ang + (o.tilt || 0));
  if (Math.cos(ang) < 0) c.scale(1, -1);           // cap vers la gauche : le dos reste en haut
  if (M.face < 0) c.scale(-1, 1);                   // image dessinée tête à gauche
  if (dead) { const yc = M.cy * h - fy; c.translate(0, 2 * yc); c.scale(1, -1); }   // sur le dos, pattes en l'air
  c.globalAlpha = o.alpha == null ? 1 : o.alpha;
  if (o.flash) c.filter = `brightness(${1 + o.flash * 1.6})`;
  /* corps fixe, pattes qui balancent : la partie basse de l'image est cisaillée au rythme du pas */
  c.save(); c.beginPath(); c.rect(-bcx - 4, top - 4, w + 8, yb - top + 4); c.clip();
  c.drawImage(im, -bcx, top, w, h); c.restore();
  const k2 = walk ? Math.sin(ph) * 0.22 : dead ? Math.sin(t * 9) * 0.12 : 0;
  c.save(); c.beginPath(); c.rect(-bcx - w * 0.3, yb, w * 1.6, h); c.clip();
  if (k2) { c.translate(0, yb); c.transform(1, 0, k2, 1, 0, 0); c.translate(0, -yb); }
  c.drawImage(im, -bcx, top, w, h); c.restore();
  if (o.carry) {
    const it = o.carry === 'prey' ? 'fly' : o.carry === 'drop' ? 'drop' : 'seed', ii = gImg(it);
    if (ii) {
      const s = L * (it === 'fly' ? 0.42 : it === 'drop' ? 0.26 : 0.3), sh = s * GMETA[it].h / GMETA[it].w;
      const mx = M.mouth[0] * w - bcx, my = M.mouth[1] * h + top;
      c.drawImage(ii, mx - s * 0.25, my - sh * 0.35, s, sh);
    }
  }
  c.restore();
  return true;
}
const gAnt = (c, x, y, L, o = {}) => gCritter(c, o.caste === 'major' ? 'major' : o.caste === 'queen' ? 'queen' : 'minor', x, y, L, o);
/* objet posé (couvain, nourriture) : (x, y) = point d'appui, s = largeur */
function gItem(c, k, x, y, s, rot = 0, alpha = 1) {
  const im = gImg(k); if (!im) return;
  const h = s * GMETA[k].h / GMETA[k].w;
  c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.globalAlpha = alpha; c.drawImage(im, -s / 2, -h, s, h); c.restore();
}
/* pilule de légende, à la manière des jeux de gestion soignés */
function gPill(c, x, y, txt, fz, o = {}) {
  c.font = `600 ${fz}px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const w = c.measureText(txt).width + fz * 1.3, h = fz * 1.65, r = h / 2;
  c.save(); c.beginPath(); c.roundRect ? c.roundRect(x - w / 2, y - h / 2, w, h, r) : c.rect(x - w / 2, y - h / 2, w, h);
  c.fillStyle = o.ghost ? 'rgba(20,14,9,.55)' : 'rgba(20,14,9,.78)'; c.fill();
  c.lineWidth = Math.max(0.5, fz * 0.09); c.strokeStyle = o.ghost ? 'rgba(236,198,120,.85)' : 'rgba(236,198,120,.5)';
  if (o.ghost) c.setLineDash([fz * 0.35, fz * 0.3]); c.stroke(); c.setLineDash([]);
  c.fillStyle = o.ghost ? '#ecc678' : '#f5ecd9'; c.fillText(txt, x, y + fz * 0.04); c.restore();
  c.textBaseline = 'alphabetic';
}
