'use strict';
/* Scène de combat : le combat est simulé d'avance (gFight), la scène le raconte comme une planche animée.
   Carton de titre, ligne de fourmis dans la galerie, morsures, salves d'acide, ralenti sur le dernier coup. */
const Battle = (() => {
  const AW = 320;
  let AH = 300, FLOOR = 214, CEIL = 70, cv, c, raf, dpr, W, H, t0, st, onEnd, skipTo = null;
  const SPS = 96;

  function setup(res, boss) {
    const ants = res.ants.slice(0, 10).map((a, i) => {
      const row = i % 2, col = Math.floor(i / 2);
      const L = a.c === 'major' ? 80 : 62;
      return {...a, L: L * (row ? 0.86 : 1), row, x0: 150 - col * 44 - row * 22, y: FLOOR - row * 20, dx: 0, flash: 0, dead: false, fall: 0, ph: Math.random() * 6};
    });
    return {ants, sp: {x: 252, x0: 252, lunge: 0, hurt: 0, alpha: 1, ph: 0, away: false}, hp: res.hp0, hp0: res.hp0, fx: [], nums: [], shake: 0,
      ev: res.ev, i: 0, next: 2.6, slow: 1, done: false, win: res.win, title: 1, boss};
  }
  function spark(x, y, n, col) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 40 + Math.random() * 90; st.fx.push({k: 'sp', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: 0.5 + Math.random() * 0.4, col}); } }
  function mist(x0, y0, x1, y1) { for (let i = 0; i < 70; i++) { const t = Math.random(); st.fx.push({k: 'mist', x: x0, y: y0, tx: x1 + (Math.random() - 0.5) * 50, ty: y1 + (Math.random() - 0.5) * 40, t: -t * 0.5, life: 1.2}); } }
  function num(x, y, txt, col) { st.nums.push({x, y, txt, col, life: 1.4}); }
  function front() { return st.ants.filter(a => !a.dead).slice(0, st.ev[st.i] && st.ev[st.i].n || 6); }

  function play(e) {
    const sp = st.sp;
    if (e.k === 'acid') { for (const a of front()) { a.dx = -6; mist(a.x0 - a.L * 0.35, a.y - a.L * 0.02, sp.x - 20, FLOOR - 30); } st.shake = 6; }
    else if (e.k === 'hit') {
      for (const a of front()) a.dx = 34;
      setTimeout(() => {
        sp.hurt = 1; st.hp = e.hp; spark(sp.x - 24, FLOOR - 34, e.big ? 26 : 14, '#2a1a10');
        num(sp.x - 10, FLOOR - 96, '−' + e.dmg.toLocaleString(lang() === 'fr' ? 'fr-FR' : 'en-GB'), '#e8c98a');
        if (e.big) st.shake = 9;
        if (e.hp <= 0) { st.slow = 0.3; setTimeout(() => { st.slow = 1; }, 900); }
      }, 260 / st.slow);
    }
    else if (e.k === 'miss') { for (const a of front()) a.dx = 16; num(sp.x - 20, FLOOR - 90, lang() === 'fr' ? 'trop loin' : 'too far', '#cdb898'); }
    else if (e.k === 'bite') {
      const a = st.ants.find(x => x.id === e.t) || st.ants[0];
      sp.lunge = 1; sp.tx = a.x0 + a.L * 0.75 + 30;
      setTimeout(() => { a.flash = 1; spark(a.x0 + 10, a.y - 20, 10, '#7a2617'); st.shake = 5; if (e.dead) { a.dead = true; } }, 300);
    }
    else if (e.k === 'retreat') { setTimeout(() => { sp.tx = 300; sp.away = true; }, 700); }
    else if (e.k === 'return') { sp.tx = sp.x0; sp.away = false; }
  }
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    if (!t0) t0 = ts;
    let dt = Math.min(0.05, (ts - (st.last || ts)) / 1000); st.last = ts; dt *= st.slow;
    st.clock = (st.clock || 0) + dt;
    if (skipTo != null) { while (st.i < st.ev.length) { const e = st.ev[st.i++]; if (e.k === 'hit') st.hp = e.hp; if (e.k === 'bite' && e.dead) { const a = st.ants.find(x => x.id === e.t); if (a) { a.dead = true; a.fall = 1; } } } st.title = 0; st.next = 1e9; skipTo = null; st.endAt = st.clock + 0.3; }
    if (st.clock > 2.2) st.title = Math.max(0, st.title - dt * 2);
    if (st.clock >= st.next && st.i < st.ev.length) {
      const e = st.ev[st.i++]; play(e);
      const nx = st.ev[st.i];
      st.next = st.clock + (e.k === 'retreat' || e.k === 'return' ? 0.9 : nx && nx.r === e.r ? 0.95 : 1.35);
      if (st.i >= st.ev.length) st.endAt = st.clock + 1.8;
    }
    const sp = st.sp;
    if (sp.tx != null) { sp.x += (sp.tx - sp.x) * Math.min(1, dt * 7); if (Math.abs(sp.tx - sp.x) < 1) { if (sp.lunge && sp.tx !== 300 && sp.tx !== sp.x0) sp.tx = sp.x0; } }
    sp.lunge = Math.max(0, sp.lunge - dt * 1.6); sp.hurt = Math.max(0, sp.hurt - dt * 3); sp.ph += dt * (sp.tx != null && Math.abs(sp.tx - sp.x) > 2 ? 14 : 1.5);
    if (st.endAt && st.clock > st.endAt - 1.2 && !st.outro) {
      st.outro = true;
      if (st.win) { sp.tx = 520; sp.fleeing = true; } else { sp.tx = 520; const v = st.ants.find(a => a.dead) || null; if (v) v.dragged = true; }
    }
    if (sp.fleeing) sp.alpha = Math.max(0, sp.alpha - dt * 0.7);
    for (const a of st.ants) { a.dx *= Math.pow(0.02, dt); a.flash = Math.max(0, a.flash - dt * 2.5); if (a.dead) a.fall = Math.min(1, a.fall + dt * 2); a.ph += dt * (Math.abs(a.dx) > 2 ? 16 : 1); if (a.dragged) a.x0 += (sp.x - 30 - a.x0) * dt * 3; }
    draw(dt);
    if (st.endAt && st.clock > st.endAt && !st.done) { st.done = true; cancelAnimationFrame(raf); onEnd && onEnd(); }
  }
  function draw(dt) {
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
    const s = W / AW, ox = 0, oy = 0;
    st.shake *= Math.pow(0.01, dt);
    const sx = (Math.random() - 0.5) * st.shake, sy = (Math.random() - 0.5) * st.shake;
    c.setTransform(dpr * s, 0, 0, dpr * s, dpr * (ox + sx * s), dpr * (oy + sy * s));
    /* galerie au crépuscule */
    const g = c.createLinearGradient(0, 0, AW, 0); g.addColorStop(0, '#2b1b10'); g.addColorStop(0.72, '#4a3020'); g.addColorStop(1, '#8a6440');
    c.fillStyle = g; c.fillRect(-40, CEIL - 30, AW + 80, FLOOR - CEIL + 60);
    c.fillStyle = '#6c4a2e'; c.beginPath(); c.moveTo(-40, FLOOR + 6);
    for (let x = -40; x <= AW + 40; x += 10) c.lineTo(x, FLOOR + 6 + (vnoise(x / 40, 1, 3) - 0.5) * 8); c.lineTo(AW + 40, AH + 60); c.lineTo(-40, AH + 60); c.fill();
    const below = c.createLinearGradient(0, FLOOR, 0, AH); below.addColorStop(0, 'rgba(0,0,0,0)'); below.addColorStop(1, 'rgba(10,6,3,.75)'); c.fillStyle = below; c.fillRect(-40, FLOOR, AW + 80, AH - FLOOR + 60);
    c.fillStyle = '#1f140c'; c.beginPath(); c.moveTo(-40, CEIL);
    for (let x = -40; x <= AW + 40; x += 10) c.lineTo(x, CEIL + (vnoise(x / 30, 2, 4) - 0.5) * 16); c.lineTo(AW + 40, -60); c.lineTo(-40, -60); c.fill();
    c.strokeStyle = 'rgba(70,46,28,.7)'; c.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) { let x = 30 + i * 66, y = -10; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 9; j++) { x += (h2(i, j, 42) - 0.5) * 16; y += (CEIL + 10) / 9; c.lineTo(x, y); } c.stroke(); }
    const light = c.createRadialGradient(AW + 20, CEIL + 50, 10, AW + 20, CEIL + 50, 280); light.addColorStop(0, 'rgba(255,210,150,.38)'); light.addColorStop(1, 'rgba(255,210,150,0)');
    c.fillStyle = light; c.fillRect(-40, -60, AW + 80, AH + 120);
    for (let i = 0; i < 60; i++) { c.fillStyle = 'rgba(200,170,130,.22)'; c.fillRect(h2(i, 1, 5) * AW, FLOOR + 10 + h2(i, 2, 5) * (AH - FLOOR), 1.2, 1.2); }
    /* fourmis : rang lointain puis rang proche */
    for (const row of [1, 0]) for (const a of st.ants) {
      if (a.row !== row) continue;
      a.x = a.x0 + a.dx;
      const al = a.dead ? Math.max(0.25, 1 - a.fall * 0.6) : row ? 0.82 : 1;
      drawAnt(c, a.x, a.y - a.L * 0.2 + (a.dead ? a.fall * 6 : 0), a.L, {caste: a.c, dir: 1, ph: a.ph, t: st.clock, seed: a.id, pose: a.dead ? 'dead' : Math.abs(a.dx) > 2 ? 'walk' : 'idle', alpha: al, px: a.L * s * dpr, rot: a.dx > 10 ? -0.08 : 0});
      if (a.flash) { c.fillStyle = `rgba(255,240,215,${a.flash * 0.7})`; c.beginPath(); c.ellipse(a.x, a.y - a.L * 0.2, a.L * 0.45, a.L * 0.22, 0, 0, 7); c.fill(); }
    }
    /* araignée */
    const sp = st.sp;
    drawSpider(c, sp.x, FLOOR - SPS * 0.36 + 2, SPS, {dir: -1, ph: sp.ph, lunge: sp.lunge, hurt: sp.hurt, alpha: sp.alpha});
    /* effets */
    for (const f of st.fx) {
      if (f.k === 'sp') { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 160 * dt; f.life -= dt; c.strokeStyle = f.col; c.globalAlpha = Math.max(0, f.life); c.lineWidth = 1.4; c.beginPath(); c.moveTo(f.x, f.y); c.lineTo(f.x - f.vx * 0.03, f.y - f.vy * 0.03); c.stroke(); c.globalAlpha = 1; }
      else { f.t += dt; if (f.t > 0) { const u = Math.min(1, f.t / 0.7); const x = lerp(f.x, f.tx, u), y = lerp(f.y, f.ty, u) - Math.sin(u * Math.PI) * 40; f.life -= dt; c.fillStyle = `rgba(242,232,170,${Math.max(0, f.life) * 0.5})`; c.beginPath(); c.arc(x, y, 2.5 + u * 5, 0, 7); c.fill(); } }
    }
    st.fx = st.fx.filter(f => f.life > 0);
    c.textAlign = 'center';
    for (const n of st.nums) { n.y -= 22 * dt; n.life -= dt; c.globalAlpha = Math.max(0, Math.min(1, n.life)); c.fillStyle = n.col; c.font = `italic 600 22px ${SERIF}`; c.fillText(n.txt, n.x, n.y); c.globalAlpha = 1; }
    st.nums = st.nums.filter(n => n.life > 0);
    /* jauge de vie, à l'encre */
    const gy = Math.max(14, CEIL - 86), gx = 30, gw = AW - 60;
    c.fillStyle = 'rgba(243,234,214,.94)'; c.fillRect(gx, gy, gw, 38);
    c.strokeStyle = INK; c.lineWidth = 1; c.strokeRect(gx, gy, gw, 38);
    c.fillStyle = INK; c.font = `12px ${FELL}`; c.fillText(L(st.boss.name).toUpperCase(), AW / 2, gy + 15);
    c.fillStyle = 'rgba(60,40,25,.25)'; c.fillRect(gx + 10, gy + 22, gw - 20, 8);
    c.fillStyle = '#7a2617'; c.fillRect(gx + 10, gy + 22, (gw - 20) * Math.max(0, st.hp / st.hp0), 8);
    c.strokeStyle = INK; c.strokeRect(gx + 10, gy + 22, gw - 20, 8);
    /* carton de titre */
    if (st.title > 0) {
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = st.title;
      c.fillStyle = c.createPattern(paperTile(false), 'repeat'); c.fillRect(0, 0, cv.width, cv.height);
      c.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
      const ty = AH / 2 - 120;
      c.strokeStyle = 'rgba(40,28,18,.6)'; c.strokeRect(14, ty, AW - 28, 250);
      drawSpider(c, AW / 2, ty + 62, 64, {dir: -1, ph: 0.6});
      c.fillStyle = INK; c.font = `13px ${FELL}`; c.fillText(t('plate', st.boss.plate).toUpperCase(), AW / 2, ty + 120);
      c.font = `23px ${FELL}`; c.fillText(L(st.boss.name), AW / 2, ty + 155);
      c.font = `italic 15px ${SERIF}`; c.fillText(st.boss.latin, AW / 2, ty + 178);
      c.font = `13px ${SERIF}`; wrap(L(st.boss.intro), AW / 2, ty + 202, 260, 17);
      c.globalAlpha = 1;
    }
  }
  function wrap(txt, x, y, w, lh) { const words = txt.split(' '); let line = ''; for (const wd of words) { const tst = line ? line + ' ' + wd : wd; if (c.measureText(tst).width > w && line) { c.fillText(line, x, y); line = wd; y += lh; } else line = tst; } c.fillText(line, x, y); }
  return {
    start(canvas, boss, res, done) {
      cv = canvas; c = cv.getContext('2d'); dpr = Math.min(3, window.devicePixelRatio || 1);
      W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      AH = H / (W / AW); FLOOR = Math.round(AH * 0.56); CEIL = FLOOR - 150;
      st = setup(res, boss); t0 = 0; onEnd = done; skipTo = null;
      raf = requestAnimationFrame(frame);
    },
    skip() { skipTo = 1; },
    stop() { cancelAnimationFrame(raf); }
  };
})();
