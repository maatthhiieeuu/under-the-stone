'use strict';
/* Under the Stone — le ciel de la fourmilière (version 3.0, piste A du cahier des charges) : soleil et lune à leur vraie place
   à l'heure du téléphone, couleurs du jour, effets de la météo du jeu. Rien ici ne change les règles : c'est seulement ce
   qu'on voit. Le nid est dans les collines du sud de la France : 44° nord, 4° est. Calculs : formules courtes de l'almanach
   astronomique (soleil à 0,01° près, lune à 0,5° près). */

const SKY_LAT = 44, SKY_LON = 4, SKY_H = 44;          // SKY_H : unités de ciel ajoutées au-dessus de l'image peinte
const SKY_HZ = 42;                                    // hauteur de l'horizon dans la scène
const RD = Math.PI / 180;

/* hauteur et direction d'un astre (degrés ; direction depuis le nord, vers l'est) */
function skyAltAz(ra, dec, d) {
  const lst = ((18.697374558 + 24.06570982441908 * d) * 15 + SKY_LON) * RD, H = lst - ra, f = SKY_LAT * RD;
  const alt = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(f) - Math.tan(dec) * Math.cos(f)) + Math.PI;
  return {alt: alt / RD, az: (az / RD + 360) % 360};
}
function sunLon(d) { const g = (357.529 + 0.98560028 * d) * RD; return (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RD; }
const skyD = ts => (ts - 946728000000) / 864e5;       // jours depuis le 1er janvier 2000 à midi (temps universel)
function sunPos(ts) {
  const d = skyD(ts), L0 = sunLon(d), e = 23.439 * RD;
  return skyAltAz(Math.atan2(Math.cos(e) * Math.sin(L0), Math.cos(L0)), Math.asin(Math.sin(e) * Math.sin(L0)), d);
}
/* lit : part éclairée du disque, 0 à 1 ; wax : 1 quand la lune croît (éclairée à droite), −1 quand elle décroît */
function moonPos(ts) {
  const d = skyD(ts), e = 23.439 * RD, M = (134.963 + 13.064993 * d) * RD, F = (93.272 + 13.22935 * d) * RD;
  const lo = (218.316 + 13.176396 * d) * RD + 6.289 * RD * Math.sin(M), la = 5.128 * RD * Math.sin(F);
  const ra = Math.atan2(Math.sin(lo) * Math.cos(e) - Math.tan(la) * Math.sin(e), Math.cos(lo)), dec = Math.asin(Math.sin(la) * Math.cos(e) + Math.cos(la) * Math.sin(e) * Math.sin(lo));
  const el = lo - sunLon(d);
  return {...skyAltAz(ra, dec, d), lit: (1 - Math.cos(el)) / 2, wax: Math.sin(el) >= 0 ? 1 : -1};
}
/* place dans la scène : on regarde vers le sud, l'est à gauche ; l'horizon est à SKY_HZ */
const skyXY = p => [180 + (((p.az - 180 + 540) % 360) - 180) * 1.75, SKY_HZ - (p.alt > 0 ? 82 * (1 - Math.exp(-p.alt / 36)) : p.alt * 2.28)];   // haut dans le ciel, l'astre reste dans l'image

/* ---------- couleurs selon la hauteur du soleil ----------
   zen, hor : haut du ciel et horizon ; cl, cd : nuages, côté éclairé et côté sombre ; amb : lumière sur la surface (l'image
   d'origine est peinte au couchant : 1 = telle quelle) ; ent : lumière qui entre dans le nid */
const SKY_KEYS = [
  [-18, {zen: [.018, .030, .080], hor: [.062, .088, .178], cl: [.105, .130, .215], cd: [.028, .038, .080], amb: [.195, .262, .450], ent: [.100, .145, .300]}],
  [-9, {zen: [.044, .066, .170], hor: [.215, .190, .300], cl: [.280, .235, .320], cd: [.088, .094, .172], amb: [.255, .290, .470], ent: [.165, .180, .310]}],
  [-4, {zen: [.140, .185, .370], hor: [.800, .480, .350], cl: [.900, .520, .420], cd: [.290, .260, .380], amb: [.500, .440, .510], ent: [.420, .330, .330]}],
  [0, {zen: [.250, .330, .550], hor: [1.00, .660, .370], cl: [1.00, .700, .450], cd: [.450, .400, .490], amb: [.860, .740, .690], ent: [.880, .620, .420]}],
  [5, {zen: [.300, .470, .740], hor: [.990, .840, .620], cl: [1.00, .910, .760], cd: [.600, .580, .640], amb: [1.10, 1.01, .910], ent: [1.20, .990, .720]}],
  [14, {zen: [.250, .490, .820], hor: [.780, .880, .950], cl: [1.00, .985, .955], cd: [.660, .700, .780], amb: [1.21, 1.19, 1.14], ent: [1.38, 1.27, 1.05]}],
  [45, {zen: [.170, .430, .820], hor: [.690, .850, .970], cl: [1.00, 1.00, 1.00], cd: [.700, .750, .830], amb: [1.32, 1.30, 1.24], ent: [1.60, 1.50, 1.28]}]
];
const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
function skyColors(alt) {
  let i = 0; while (i < SKY_KEYS.length - 2 && alt > SKY_KEYS[i + 1][0]) i++;
  const [a0, A] = SKY_KEYS[i], [a1, B] = SKY_KEYS[i + 1], k = clamp01((alt - a0) / (a1 - a0)), o = {};
  for (const n in A) o[n] = lerp3(A[n], B[n], k);
  return o;
}
/* ---------- météo du jeu -> ce qu'on voit : nuages, vent, pluie, neige qui tombe, neige au sol ---------- */
const WX_LOOK = {sun: [.24, .35], cloud: [.70, .5], rain: [.92, .7], storm: [1, 1], heat: [.05, .15], frost: [.52, .3]};
const wxSnowy = wx => wx.k === 'frost' || (wx.rain > 0 && wx.t <= 2);
/* tout ce dont le dessin a besoin, à l'instant ts */
function skyLook(ts, wx) {
  const s = sunPos(ts), m = moonPos(ts), C = skyColors(s.alt), [cloud, wind] = WX_LOOK[wx.k] || WX_LOOK.sun, D = new Date(ts), h = D.getHours() + D.getMinutes() / 60;
  const day = smooth(-5, 9, s.alt), night = 1 - smooth(-13, -4, s.alt), snowy = wxSnowy(wx);
  const grey = clamp01((cloud - .45) / .55), g = [.56, .60, .66].map((v, i) => v * ([.10, .125, .19][i] + (1 - [.10, .125, .19][i]) * day));
  const zen = lerp3(C.zen, g.map(v => v * .80), grey * .88), hor = lerp3(C.hor, g.map(v => v * 1.18), grey * .80);
  const dim = 1 - (.34 * grey + (wx.k === 'storm' ? .22 : 0)) * (.35 + .65 * day), mo = clamp01(m.alt / 12) * m.lit * night * (1 - .75 * grey);      // clair de lune
  const amb = C.amb.map((v, i) => v * dim + mo * [.10, .13, .19][i]), ent = C.ent.map((v, i) => v * (1 - .42 * grey) + mo * [.10, .13, .20][i]);
  const st = wx.k === 'storm' ? .70 : 1, dark = v => st < 1 ? v.map(x => x * st) : v;                                  // orage : tout le ciel s'assombrit
  const [sx, sy] = skyXY(s), [mx, my] = skyXY(m);
  /* neige au sol : elle s'épaissit pendant la journée ; gel : une fine couche, plus mince l'après-midi */
  const cover = !snowy ? 0 : wx.k === 'frost' ? .62 - .22 * smooth(11, 15, h) + .12 * smooth(17, 21, h) : .45 + .5 * smooth(0, 14, h);
  return {ts, sun: {x: sx, y: sy, alt: s.alt}, moon: {x: mx, y: my, alt: m.alt, lit: m.lit, wax: m.wax}, day, night, zen: dark(zen), hor: dark(hor), cl: dark(lerp3(C.cl, g.map(v => v * 1.25), grey * .7)), cd: dark(lerp3(C.cd, g.map(v => v * .62), grey * .7)), amb, ent,
    cloud, wind, grey, rain: snowy ? 0 : wx.k === 'storm' ? 1 : wx.rain > 0 ? .55 : 0, snow: !snowy ? 0 : wx.k === 'frost' ? .4 : 1, cover, storm: wx.k === 'storm', heat: wx.k === 'heat', wet: wx.rain > 0 && !snowy ? 1 : 0};
}
