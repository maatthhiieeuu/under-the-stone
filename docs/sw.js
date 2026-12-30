/* Under the Stone : service worker. L'appli et les cours restent dans le téléphone. */
const SHELL_V = 'sp-shell-40b0bd06c2';
const SHELL = ['./', 'index.html', 'app.js', 'i18n.js', 'style.css', 'manifest.webmanifest',
  'game/content.js', 'game/world_content.js', 'game/lessons.js', 'game/engine.js', 'game/world.js', 'game/art.js', 'game/gfx.js', 'game/sky.js', 'game/gl.js', 'vendor/pixi-gl.min.js', 'game/scene.js', 'game/battle.js', 'game/views.js', 'game/world_views.js', 'game/found.js', 'game/english.js', 'game/explore.js', 'game/ants.js', 'game/nest.js', 'game/herds.js', 'game/care.js', 'game/life.js', 'game/reward.js', 'game/defend.js', 'game/events.js', 'figs.js', 'notion.js', 'adapt.js', 'journal.js', 'study.js', 'memo.js', 'audio.js', 'backup.js', 'drop.js',
  'fonts/eb-garamond-latin-400-normal.woff2', 'fonts/eb-garamond-latin-400-italic.woff2', 'fonts/eb-garamond-latin-600-normal.woff2',
  'fonts/im-fell-english-latin-400-normal.woff2', 'fonts/im-fell-english-latin-400-italic.woff2', 'img/paper.jpg', 'img/paper-dark.jpg', 'img/key.jpg',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-180.png',
  'img/game/battle.webp', 'img/game/cocoon.webp', 'img/game/drop.webp', 'img/game/eggs.webp', 'img/game/fly.webp', 'img/game/icon-f.webp', 'img/game/icon-n.webp', 'img/game/icon-p.webp', 'img/game/icon-w.webp', 'img/game/larva.webp', 'img/game/major.webp', 'img/game/minor.webp', 'img/game/minor-body.webp', 'img/game/major-body.webp', 'img/game/nest-GB.webp', 'img/game/nest-LG.webp', 'img/game/nest-LNS.webp', 'img/game/nest-LRN.webp', 'img/game/nest-MB.webp', 'img/game/nest-S1.webp', 'img/game/nest-S2.webp', 'img/game/nest-S3.webp', 'img/game/nest-S4.webp', 'img/game/nest-base.webp', 'img/game/nest-deep.webp', 'img/game/nest-gate.webp', 'img/game/nest-guard.webp', 'img/game/nest-midden.webp', 'img/game/nest-nursery.webp', 'img/game/nest-royal.webp', 'img/game/nest-store.webp', 'img/game/nest-top.webp', 'img/game/queen.webp', 'img/game/queen-body.webp', 'img/game/seed.webp', 'img/game/spider.webp'];

self.addEventListener('install', e => {
  // cache: 'reload' : chaque fichier vient du réseau, jamais du cache HTTP du navigateur (GitHub Pages le garde 10 min),
  // sinon une nouvelle version pourrait s'installer avec d'anciens fichiers
  e.waitUntil(caches.open(SHELL_V).then(c => c.addAll(SHELL.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('sp-shell-') && k !== SHELL_V).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;
  if (u.pathname.includes('/data/')) {
    // index et métadonnées : le réseau d'abord ; cours (versionnés par ?v=) : le cache d'abord
    const fresh = /\/(meta\.json|index\.enc|index\.json)$/.test(u.pathname);
    const key = fresh ? u.pathname : u.pathname + u.search;
    e.respondWith((async () => {
      const cache = await caches.open('sp-data');
      if (!fresh) { const hit = await cache.match(key); if (hit) return hit; }
      try {
        const r = await fetch(e.request, {cache: 'no-store'});
        if (r.ok) await cache.put(key, r.clone());
        return r;
      } catch (err) {
        const hit = await cache.match(key);
        if (hit) return hit;
        throw err;
      }
    })());
    return;
  }
  e.respondWith((async () => {
    const cache = await caches.open(SHELL_V);
    const hit = await cache.match(e.request, {ignoreSearch: true}) || (e.request.mode === 'navigate' ? await cache.match('index.html') : null);
    if (hit) return hit;
    try { return await fetch(e.request); } catch (err) { return (await cache.match('index.html')) || Response.error(); }
  })());
});
