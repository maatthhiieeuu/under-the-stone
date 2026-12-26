'use strict';
/* Images du jeu (version 2.2) : illustrations Canva d'aspect 3D réaliste. Chargement, coupe du nid peinte,
   sprites (fourmis, reine, couvain, nourriture, Zodarion) et leur dessin animé sur canvas. */
const GSRC = {
  nest: 'img/game/nest-base.webp', battle: 'img/game/battle.webp',
  minor: 'img/game/minor.webp', major: 'img/game/major.webp', queen: 'img/game/queen.webp', spider: 'img/game/spider.webp',
  minor_b: 'img/game/minor-body.webp', major_b: 'img/game/major-body.webp', queen_b: 'img/game/queen-body.webp', top: 'img/game/nest-top.webp',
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
  /* sols des galeries (version 2.2.2) : [x, y, nx, ny], (nx, ny) = direction de la paroi où marchent les fourmis ; portes des chambres */
  tun: {S1: [[286.6,100.3,0.97,0.25],[284.9,101.9,0.97,0.25],[284.2,103.8,0.97,0.25],[283.9,105.7,0.97,0.25],[282.4,107.5,0.97,0.25],[280.1,108.4,0.97,0.25],[279.3,110.3,0.97,0.25],[280.6,112.7,0.97,0.25],[281.1,114.9,0.97,0.25],[281.3,117.2,0.97,0.26],[281.6,119.5,0.96,0.29],[281.2,121.8,0.95,0.32],[280.5,123.8,0.94,0.33],[280.0,125.8,0.94,0.34],[279.3,127.7,0.94,0.34],[278.7,129.6,0.94,0.34],[278.0,131.5,0.94,0.34],[277.3,133.4,0.94,0.34],[276.6,135.3,0.94,0.34],[275.9,137.2,0.94,0.34],[275.3,139.2,0.94,0.34],[274.6,141.1,0.94,0.34],[273.9,143.0,0.94,0.34],[273.2,145.0,0.94,0.34],[272.5,146.9,0.94,0.34],[271.8,148.8,0.94,0.34],[271.1,150.7,0.94,0.34],[270.4,152.6,0.94,0.34],[269.7,154.5,0.94,0.34],[269.0,156.5,0.94,0.34],[268.3,158.4,0.94,0.34],[267.6,160.3,0.94,0.34],[266.9,162.2,0.94,0.34],[266.1,164.4,0.95,0.32],[265.4,166.6,0.96,0.29],[264.7,169.0,0.96,0.28],[264.2,170.9,0.96,0.28],[263.6,172.9,0.96,0.28],[263.0,174.8,0.96,0.28],[262.5,176.8,0.96,0.28],[261.9,178.7,0.96,0.28],[261.3,180.7,0.96,0.28],[260.7,183.0,0.97,0.26],[260.1,185.2,0.98,0.22],[259.7,187.5,0.98,0.2],[259.3,189.5,0.98,0.2],[258.9,191.5,0.98,0.2],[258.5,193.5,0.98,0.2],[258.1,195.5,0.98,0.2],[257.6,197.8,0.98,0.2],[257.5,198.4,0.98,0.2]], S2: [[257.4,199.0,0.99,0.12],[257.1,201.4,0.99,0.12],[256.8,203.4,0.99,0.12],[256.6,205.4,0.99,0.12],[256.3,207.4,0.99,0.12],[256.1,209.4,0.99,0.12],[255.8,211.4,0.99,0.12],[255.6,213.4,0.99,0.12],[255.3,215.5,0.99,0.13],[255.0,217.8,0.98,0.18],[254.4,220.3,0.97,0.25],[253.8,222.6,0.96,0.29],[253.1,224.6,0.95,0.3],[252.5,226.6,0.95,0.3],[251.9,228.5,0.95,0.3],[251.3,230.5,0.95,0.3],[250.7,232.4,0.95,0.3],[250.0,234.4,0.95,0.3],[249.4,236.3,0.95,0.3],[248.8,238.3,0.95,0.31],[248.1,240.3,0.95,0.32],[247.5,242.3,0.95,0.33],[246.8,244.2,0.94,0.33],[246.1,246.1,0.94,0.33],[245.5,248.0,0.94,0.33],[244.8,249.9,0.94,0.33],[244.2,251.8,0.94,0.33],[243.5,253.7,0.94,0.33],[242.9,255.6,0.94,0.33],[242.2,257.5,0.94,0.33],[241.5,259.4,0.94,0.33],[241.1,260.7,0.94,0.33]], S3a: [[238.9,264.3,0.74,0.68],[237.2,266.1,0.74,0.68],[235.9,267.6,0.74,0.68],[234.5,269.1,0.74,0.68],[233.1,270.6,0.74,0.68],[231.7,272.1,0.74,0.68],[230.3,273.6,0.74,0.68],[229.0,275.1,0.74,0.68],[226.7,275.1,0.73,0.68],[223.8,274.6,0.6,0.8],[220.9,274.0,0.35,0.94],[218.9,274.8,0.0,1.0],[217.4,276.2,0.0,1.0],[216.7,278.6,0.0,1.0],[215.9,280.9,0.0,1.0],[214.8,283.6,0.0,1.0],[212.6,283.2,0.0,1.0],[210.7,282.5,0.0,1.0],[209.3,283.8,0.0,1.0],[207.8,285.2,0.0,1.0],[206.3,286.6,0.0,1.0],[204.8,288.0,0.0,1.0],[203.3,289.4,0.0,1.0],[201.9,290.8,0.0,1.0],[200.4,292.2,0.26,0.96],[199.0,293.6,0.62,0.79],[197.7,295.1,0.75,0.66],[196.4,296.7,0.75,0.66],[195.0,298.2,0.75,0.66],[193.7,299.7,0.75,0.66],[192.4,301.2,0.75,0.66],[191.1,302.7,0.75,0.66],[189.8,304.2,0.75,0.66],[188.4,305.7,0.75,0.66],[187.1,307.2,0.75,0.66],[185.8,308.7,0.75,0.66],[184.5,310.2,0.76,0.65],[183.2,311.8,0.78,0.62],[182.0,313.4,0.82,0.57],[180.9,315.1,0.84,0.54],[179.8,316.8,0.85,0.53],[178.8,318.5,0.85,0.53],[177.7,320.2,0.85,0.53],[176.6,321.9,0.85,0.53],[175.6,323.6,0.85,0.53],[174.5,325.3,0.85,0.53],[173.5,327.0,0.85,0.53],[172.4,328.7,0.85,0.53],[171.3,330.4,0.88,0.47],[170.4,332.6,0.99,0.17],[170.5,334.9,0.99,-0.14],[171.0,336.9,0.98,-0.22],[171.4,338.9,0.98,-0.22],[171.8,340.8,0.98,-0.22],[172.3,342.8,0.98,-0.22],[172.7,344.7,0.98,-0.22],[173.2,346.7,0.98,-0.22],[173.6,348.6,0.98,-0.22],[174.0,350.6,0.98,-0.22],[174.5,352.6,0.97,-0.25],[175.2,355.0,0.93,-0.36],[176.0,356.8,0.89,-0.45],[177.0,358.6,0.87,-0.49],[178.0,360.3,0.87,-0.49],[179.0,362.1,0.87,-0.49],[180.0,363.9,0.87,-0.49],[181.0,365.7,0.87,-0.49],[182.0,367.4,0.87,-0.49],[183.0,369.2,0.87,-0.49],[184.0,371.0,0.87,-0.49],[185.0,372.8,0.87,-0.49],[185.9,374.5,0.87,-0.49]], S3b: [[186.5,375.5,-0.89,0.45],[187.6,377.7,-0.89,0.45],[188.5,379.5,-0.89,0.45],[189.4,381.3,-0.89,0.45],[190.3,383.1,-0.89,0.45],[191.2,384.9,-0.89,0.45],[192.1,386.7,-0.89,0.45],[192.2,388.9,-0.89,0.45],[190.7,391.3,-0.89,0.45],[189.1,393.8,-0.89,0.45],[188.3,395.9,-0.89,0.45],[189.2,397.7,-0.89,0.45],[190.3,399.8,-0.89,0.45],[190.5,400.4,-0.89,0.45]], S4: [[199.6,397.5,0.96,-0.27],[201.0,399.2,0.96,-0.27],[202.4,400.9,0.96,-0.27],[204.0,402.5,0.96,-0.27],[205.8,404.1,0.96,-0.27],[206.8,406.0,0.96,-0.27],[207.4,407.9,0.96,-0.27],[208.4,409.7,0.96,-0.27],[209.2,411.6,0.96,-0.27],[209.8,413.6,0.96,-0.27],[210.4,415.7,0.97,-0.24],[210.9,418.3,0.99,-0.17],[211.2,420.4,1.0,-0.08],[211.3,422.9,1.0,-0.02],[211.3,425.0,1.0,0.0],[211.3,427.5,1.0,0.0],[211.3,429.5,1.0,0.0],[211.3,432.0,1.0,0.0],[211.3,434.0,1.0,0.0],[211.3,436.5,1.0,0.0],[211.3,438.5,1.0,0.0],[211.3,441.0,1.0,0.0],[211.3,443.3,1.0,0.04],[210.5,445.8,0.99,0.12],[209.1,447.5,0.98,0.19],[207.7,449.0,0.97,0.23],[207.5,451.2,0.97,0.24],[207.1,453.1,0.97,0.24],[205.5,454.8,0.97,0.24],[205.0,456.8,0.97,0.24],[203.9,458.6,0.97,0.24],[202.0,460.2,0.97,0.24],[200.4,461.9,0.97,0.24],[199.8,463.8,0.97,0.24],[198.8,465.6,0.97,0.24],[198.1,467.5,0.96,0.27],[197.6,469.5,0.95,0.33],[196.8,471.4,0.91,0.4],[195.9,473.2,0.9,0.44],[195.0,475.0,0.89,0.45],[194.7,477.1,0.89,0.45],[196.3,479.6,0.89,0.45],[197.8,482.1,0.89,0.45],[196.3,483.6,0.89,0.45],[193.4,483.8,0.89,0.45],[192.5,485.7,0.89,0.45],[194.0,488.1,0.89,0.45],[195.6,490.6,0.89,0.45],[194.6,492.6,0.89,0.45],[194.5,492.8,0.89,0.45]], royal: [[249.4,205.1,0.0,1.0],[246.9,205.4,0.0,1.0],[244.9,205.6,0.0,1.0],[242.9,205.8,0.0,1.0],[240.8,206.1,0.0,1.0],[238.9,206.4,0.0,1.0]], nursery: [[165.9,204.1,0.0,1.0],[164.9,201.5,0.0,1.0],[163.5,199.0,0.0,1.0],[162.0,197.2,0.0,1.0],[160.0,197.1,0.0,1.0],[158.0,197.0,0.0,1.0],[156.0,196.9,0.0,1.0],[154.0,196.7,0.0,1.0],[152.0,196.6,0.0,1.0],[150.0,196.5,0.0,1.0],[148.0,196.5,0.0,1.0],[146.0,196.5,0.0,1.0],[143.5,196.5,0.0,1.0],[141.0,196.5,0.0,1.0],[139.0,196.5,0.0,1.0],[136.5,196.5,0.0,1.0],[134.8,198.7,0.0,1.0],[134.2,200.7,0.0,1.0],[134.0,201.7,0.0,1.0]], gate: [[250.6,204.9,0.0,1.0],[253.0,204.6,0.0,1.0],[255.0,204.3,0.0,1.0],[257.0,204.1,0.0,1.0],[259.0,203.8,0.0,1.0],[261.0,203.6,0.0,1.0],[263.2,203.3,0.0,1.0],[263.4,203.3,0.0,1.0]], guard: [[226.9,261.9,-0.94,0.34],[227.8,264.2,-0.94,0.34],[228.5,266.1,-0.94,0.34],[229.2,268.0,-0.94,0.34],[229.9,269.9,-0.94,0.34],[230.5,271.8,-0.94,0.34],[231.4,274.1,-0.94,0.33],[232.2,276.4,-0.95,0.32],[233.0,278.7,-0.95,0.32],[233.6,280.6,-0.95,0.32]], store: [[186.0,375.5,0.92,0.38],[185.3,377.9,0.92,0.38],[186.2,379.9,0.92,0.38],[187.0,381.9,0.92,0.38],[187.9,383.7,0.92,0.38],[187.8,384.4,0.92,0.38]], midden: [[198.0,405.3,0.0,1.0],[200.1,406.5,0.0,1.0],[202.4,405.2,0.0,1.0],[203.7,403.4,0.0,1.0],[205.0,401.7,0.0,1.0],[206.8,402.6,0.0,1.0],[208.5,403.6,0.0,1.0],[210.3,404.6,0.0,1.0],[212.1,405.6,0.0,1.0],[213.8,406.6,0.0,1.0],[215.6,407.5,0.0,1.0],[217.4,408.5,0.0,1.0],[219.1,409.5,0.0,1.0],[220.8,410.7,0.0,1.0],[221.5,412.9,0.0,1.0],[222.3,415.3,0.0,1.0],[223.1,417.6,0.0,1.0],[223.8,419.9,0.0,1.0],[225.0,421.7,0.0,1.0],[226.5,422.9,0.0,1.0],[228.1,424.2,0.0,1.0],[229.6,425.5,0.0,1.0],[231.2,426.8,0.0,1.0],[232.7,428.1,0.0,1.0],[233.8,429.0,0.0,1.0]], deep: [[195.0,490.8,0.99,0.11],[194.9,491.3,0.99,0.11]]},
  port: {"royal":{"royal":[238.4,199.1],"nursery":[166.5,197.5]},"nursery":{"nursery":[133.6,198.0]},"gate":{"gate":[264.0,195.7]},"guard":{"guard":[240.9,278.8]},"store":{"store":[182.9,383.0]},"midden":{"midden":[234.2,421.9]},"deep":{"deep":[187.4,490.5]}},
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
  const im = new Image(); im.decoding = 'async'; GIMG[k] = im; gPending++; let tries = 0;
  const end = () => { gPending--; if (!gPending) gWait.splice(0).forEach(f => f()); };
  im.onload = end; im.onerror = () => { if (++tries < 3) setTimeout(() => { im.src = GSRC[k]; }, 700 * tries); else { im.bad = true; end(); } };   // réseau hésitant : deux nouveaux essais
  im.src = GSRC[k];
  return im;
}
const gImg = k => { const im = gfxLoad(k); return im.getContext || (im.complete && im.naturalWidth) ? im : null; };
/* copie teintée d'un sprite (fourmis ennemies), préparée une fois et rangée comme une image */
function gTint(key, from, col) {
  if (GIMG[key]) return true;
  const im = gImg(from); if (!im) return false;
  const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
  const cx = cv.getContext('2d'); cx.drawImage(im, 0, 0); cx.globalCompositeOperation = 'source-atop'; cx.globalAlpha = 0.5; cx.fillStyle = col; cx.fillRect(0, 0, cv.width, cv.height);
  cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = 0.45; cx.drawImage(im, 0, 0);                // reflets rendus après la teinte
  GIMG[key] = cv; GMETA[key] = GMETA[from];
  return true;
}
/* version réduite en douceur (moitiés successives), pour les sprites dessinés tout petits : plus nets qu'une réduction directe */
const GMINI = {};
function gMini(k, im) {
  if (GMINI[k]) return GMINI[k];
  let src = im, w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
  while (w > 200) { const cv = document.createElement('canvas'); cv.width = Math.round(w / 2); cv.height = Math.round(h / 2); const cx = cv.getContext('2d'); cx.imageSmoothingQuality = 'high'; cx.drawImage(src, 0, 0, cv.width, cv.height); src = cv; w = cv.width; h = cv.height; }
  return (GMINI[k] = src);
}
/* appelle f quand toutes les images sont là ; ko si l'une d'elles manque pour de bon */
function gReady(keys, f, ko) { keys.forEach(gfxLoad); if (keys.every(k => gImg(k))) f(); else if (keys.some(k => GIMG[k].bad)) { if (ko) ko(); } else gWait.push(() => gReady(keys, f, ko)); }
function gPreload() { Object.keys(GSRC).forEach(gfxLoad); }

/* fourmi ou araignée en sprite. (x, y) : sous le milieu du corps, au niveau des pattes ; L : longueur du corps.
   o : caste, dir (1 droite, -1 gauche) ou ang (cap en radians), pose (walk, idle, dead), ph (phase de marche),
   t (temps), seed, alpha, flash (coup reçu, 0 à 1), carry (seed, drop, fly), tilt */
function gCritter(c, k, x, y, L, o = {}) {
  let im = GIMG[k] || GSRC[k] ? gImg(k) : null; if (!im) return false;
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
/* ---------- fourmi articulée (version 2.2.2) ----------
   Corps peint sans les pattes (minor-body, major-body : pattes coupées sous la ligne du ventre) et six pattes dessinées :
   hanche, fémur, tibia, tarse, genou calculé (cinématique inverse à deux segments, genou vers le haut), marche en trépied
   alterné (avant et arrière d'un côté avec le milieu de l'autre). Antennes coudées qui palpent. Mêmes coordonnées que gCritter. */
const RIG = {
  /* hanches côté visible [x, y] (fractions de l'image), pieds au repos (x), longueurs en fractions de la longueur du corps */
  /* clear : hauteur du sol sous le ventre (fraction de l'image) ; corps plus bas et pattes plus courtes depuis la 2.2.3 (plus d'échasses) */
  minor: {body: 'minor_b', clear: 0.19, cox: [[0.444, 0.374], [0.508, 0.398], [0.575, 0.386]], foot: [0.22, 0.49, 0.7],
    fem: [0.23, 0.15, 0.17], tib: [0.26, 0.165, 0.19], tar: [0.08, 0.06, 0.06], ant: [0.694, 0.105], col: ['#5a2416', '#a2523a', '#2c120b']},
  major: {body: 'major_b', clear: 0.19, cox: [[0.452, 0.438], [0.524, 0.45], [0.595, 0.438]], foot: [0.15, 0.465, 0.7],
    fem: [0.22, 0.14, 0.155], tib: [0.25, 0.15, 0.165], tar: [0.07, 0.05, 0.05], ant: [0.726, 0.158], col: ['#4f1c11', '#94442f', '#27100a']}
};
const STANCE = 0.56;
/* pied d'une patte : phase u (0 à 1) ; appui = le pied recule sous le corps, vol = il revient en se levant */
function footAt(u, x0, stride, lift) {
  u = ((u % 1) + 1) % 1;
  if (u < STANCE) return [x0 + stride * (0.5 - u / STANCE), 0];
  const v = (u - STANCE) / (1 - STANCE);
  return [x0 + stride * (v - 0.5), -lift * Math.sin(Math.PI * v)];
}
function knee(hx, hy, fx, fy, a, b) {
  const dx = fx - hx, dy = fy - hy, d = Math.max(Math.abs(a - b) + 1e-3, Math.min(a + b - 1e-3, Math.hypot(dx, dy)));
  const base = Math.atan2(dy, dx), off = Math.acos(Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d))));
  const k1 = [hx + a * Math.cos(base - off), hy + a * Math.sin(base - off)], k2 = [hx + a * Math.cos(base + off), hy + a * Math.sin(base + off)];
  return k1[1] < k2[1] ? k1 : k2;                     // genou vers le haut, comme chez les insectes vus de profil
}
function seg(c, x0, y0, x1, y1, w, col, hi) {
  c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  if (hi) { const nx = (y1 - y0), ny = -(x1 - x0), n = Math.hypot(nx, ny) || 1, o = w * 0.22;
    c.strokeStyle = hi; c.lineWidth = w * 0.3; c.globalAlpha *= 0.55; c.beginPath(); c.moveTo(x0 + nx / n * o, y0 + ny / n * o - w * 0.1); c.lineTo(x1 + nx / n * o, y1 + ny / n * o - w * 0.1); c.stroke(); c.globalAlpha /= 0.55; }
}
function drawLegs(c, R, w, h, bcx, fy, L, ph, far, walk, bob) {
  const [c0, c1, c2] = R.col, base = far ? '#2b120b' : c0, hi = far ? null : c1;
  const stride = L * 0.16, lift = L * 0.05;
  for (let i = 0; i < 3; i++) {
    /* trépied : avant et arrière du côté visible ensemble, milieu en opposition ; l'autre côté à l'inverse */
    const off = ((i === 1) !== far) ? 0.5 : 0, u = walk ? ph + off : 0.25;
    const hx = R.cox[i][0] * w - bcx + (far ? L * 0.015 : 0), hy = R.cox[i][1] * h - fy - bob - (far ? L * 0.02 : 0);
    let [fx, fyy] = footAt(u, R.foot[i] * w - bcx + (far ? L * 0.03 * (i - 1) : 0), walk ? stride : 0, walk ? lift : 0);
    const a = R.fem[i] * L, b = R.tib[i] * L, [kx, ky] = knee(hx, hy, fx, fyy, a, b);
    const tdir = i === 0 ? -1 : i === 1 ? -0.4 : 1, tx = fx + tdir * R.tar[i] * L, ty = fyy + L * 0.005;
    c.lineCap = 'round'; c.lineJoin = 'round';
    seg(c, hx, hy, kx, ky, L * (far ? 0.03 : 0.036), base, hi);
    seg(c, kx, ky, fx, fyy, L * (far ? 0.022 : 0.026), base, hi);
    seg(c, fx, fyy, tx, ty, L * 0.016, far ? base : c2, null);
    c.fillStyle = far ? base : c2; c.beginPath(); c.arc(kx, ky, L * 0.022, 0, 7); c.fill();
  }
}
function drawAntenna(c, R, w, h, bcx, fy, L, t, seed, far, bob) {
  const bx = R.ant[0] * w - bcx - (far ? L * 0.02 : 0), by = R.ant[1] * h - fy - bob + (far ? L * 0.01 : 0);
  const s = Math.sin(t * 3.1 + seed * 1.7 + (far ? 1.3 : 0)), s2 = Math.sin(t * 5.3 + seed + (far ? 0.7 : 0));
  const a1 = -0.75 + s * 0.16, l1 = L * 0.16, ex = bx + Math.cos(a1) * l1, ey = by + Math.sin(a1) * l1;
  const a2 = a1 + 1.25 + s2 * 0.28, l2 = L * 0.23, tx = ex + Math.cos(a2) * l2, ty = ey + Math.sin(a2) * l2;
  c.lineCap = 'round'; const col = far ? '#1a0f0a' : '#2a1a12';
  seg(c, bx, by, ex, ey, L * 0.016, col, far ? null : '#6a4a38');
  c.strokeStyle = col; c.lineWidth = L * 0.012; c.beginPath(); c.moveTo(ex, ey);
  c.quadraticCurveTo(ex + Math.cos(a2) * l2 * 0.55 + Math.cos(a2 - 1.2) * L * 0.02, ey + Math.sin(a2) * l2 * 0.55 + Math.sin(a2 - 1.2) * L * 0.02, tx, ty); c.stroke();
}
/* o : ang (cap), up (1 : pattes du côté +y local, -1 : retourné), ph (phase de marche en cycles), walk, t, seed, carry, alpha, flash */
function gAntRig(c, caste, x, y, L, o) {
  const R = RIG[caste]; let im = gImg(R.body); if (!im) return false;
  const M = GMETA[caste], w = L / (M.b1 - M.b0), h = w * M.h / M.w, bcx = (M.b0 + M.b1) / 2 * w, fy = (M.belly + R.clear) * h;
  const walk = !!o.walk, t = o.t || 0, ph = o.ph || 0;
  const bob = walk ? Math.abs(Math.sin(ph * Math.PI * 2)) * L * 0.012 : Math.sin(t * 1.7 + (o.seed || 0)) * L * 0.006;
  const ang = o.ang != null ? o.ang : (o.dir || 1) > 0 ? 0 : Math.PI;
  const tf = c.getTransform ? c.getTransform() : null;
  if (tf && Math.hypot(tf.a, tf.b) * w < 160) im = gMini(R.body, im);
  c.save(); c.translate(x, y); c.rotate(ang + (o.tilt || 0));
  const up = o.up != null ? o.up : (Math.cos(ang) < 0 ? -1 : 1);
  if (up < 0) c.scale(1, -1);
  c.globalAlpha = o.alpha == null ? 1 : o.alpha;
  if (o.flash) c.filter = `brightness(${1 + o.flash * 1.6})`;
  drawAntenna(c, R, w, h, bcx, fy, L, t, o.seed || 0, true, bob);
  drawLegs(c, R, w, h, bcx, fy, L, ph, true, walk, bob);
  c.drawImage(im, -bcx, -fy - bob, w, h);
  drawLegs(c, R, w, h, bcx, fy, L, ph, false, walk, bob);
  drawAntenna(c, R, w, h, bcx, fy, L, t, o.seed || 0, false, bob);
  if (o.carry) {
    const it = o.carry === 'prey' ? 'fly' : o.carry, ii = gImg(it);
    const mx = M.mouth[0] * w - bcx, my = M.mouth[1] * h - fy - bob;
    if (ii) { const s = L * (it === 'fly' ? 0.42 : it === 'drop' ? 0.26 : it === 'larva' ? 0.3 : it === 'eggs' ? 0.22 : 0.3), sh = s * GMETA[it].h / GMETA[it].w; c.drawImage(ii, mx - s * 0.25, my - sh * 0.35, s, sh); }
    else if (it === 'soil') { c.fillStyle = '#7a5a3c'; c.beginPath(); c.ellipse(mx + L * 0.04, my + L * 0.02, L * 0.075, L * 0.06, 0.3, 0, 7); c.fill(); c.fillStyle = 'rgba(255,230,190,.25)'; c.beginPath(); c.arc(mx + L * 0.02, my, L * 0.025, 0, 7); c.fill(); }
  }
  c.restore();
  return true;
}
const gAnt = (c, x, y, L, o = {}) => {
  const caste = o.caste === 'major' ? 'major' : o.caste === 'queen' ? 'queen' : 'minor';
  if (o.rig && caste !== 'queen' && o.pose !== 'dead' && gAntRig(c, caste, x, y, L, {...o, walk: o.pose === 'walk'})) return true;
  return gCritter(c, caste, x, y, L, o);
};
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
