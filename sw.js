/* EPS Joliot Curie - Endurance : mode hors ligne
   - Tous les fichiers de l'appli (page, icônes, bibliothèque Excel) sont gardés sur l'appareil.
   - L'appli s'ouvre toujours depuis cette copie (instantané, même sans réseau ou avec un Wi-Fi filtré),
     puis la copie est rafraîchie en arrière-plan quand le réseau répond correctement.
   - Une nouvelle version (CACHE incrémenté) ne remplace l'ancienne que si TOUS ses fichiers ont été téléchargés.
   - Google (synchronisation, import) et toute autre adresse extérieure : jamais interceptés. */
const CACHE = 'eps-endurance-v4';
const CORE = ['Endurance.html', 'index.html', 'manifest.json', 'xlsx.full.min.js',
  'icon.png', 'icon-192.png', 'icon-maskable-192.png', 'icon-maskable-512.png'];

/* Réponse acceptable : 200, pas redirigée (portail Wi-Fi, filtre du réseau…) */
const good = res => res && res.ok && res.status === 200 && !res.redirected && res.type === 'basic';

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const files = await Promise.all(CORE.map(async u => {
      const res = await fetch(new Request(u, { cache: 'reload' }));
      if (!good(res)) throw new Error('téléchargement incomplet : ' + u);
      return [u, res];
    }));
    // tout est arrivé : on peut écrire la nouvelle copie (sinon l'ancienne version reste en place)
    const c = await caches.open(CACHE);
    await Promise.all(files.map(([u, res]) => c.put(u, res)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('eps-endurance-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/* Rafraîchit la copie en arrière-plan (sans jamais bloquer l'affichage) */
function refresh(key, req) {
  return fetch(req, { cache: 'no-cache' }).then(res => {
    if (good(res)) return caches.open(CACHE).then(c => c.put(key, res.clone())).then(() => res);
    return res;
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const scope = new URL(self.registration.scope);
  const rel = url.pathname.startsWith(scope.pathname) ? url.pathname.slice(scope.pathname.length) : '';

  if (req.mode === 'navigate') {
    // l'adresse du dossier (…/EPSEndurance/) ou toute page de l'appli → la page Endurance gardée sur l'appareil
    const key = CORE.includes(rel) && rel.endsWith('.html') ? rel : 'Endurance.html';
    e.respondWith(caches.open(CACHE).then(c => c.match(key)).then(hit => {
      const net = refresh(key, new Request(key));
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      return net.catch(() => fetch(req));
    }));
    return;
  }

  e.respondWith(caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true })).then(hit => {
    if (hit) {
      if (CORE.includes(rel)) e.waitUntil(refresh(rel, req).catch(() => {}));
      return hit;
    }
    return fetch(req);
  }));
});
