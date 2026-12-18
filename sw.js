/* =========================================================
   Service worker de "Control de Hipertensión"
   - Guarda la app en el dispositivo para que abra sin conexión.
   - Cuando subas cambios, SUBÍ EL NÚMERO DE VERSIÓN de abajo
     (por ejemplo 'v1.0.0' -> 'v1.0.1'). Así el celular baja la
     versión nueva, borra la vieja y la app se recarga sola.
   ========================================================= */
const VERSION = 'v1.0.0';
const CACHE = `hta-${VERSION}`;

// Todo lo que la app necesita para funcionar sin internet (rutas relativas).
const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/css/app.css',
  './assets/js/app.js',
  './assets/js/icons.js',
  './assets/vendor/chart.umd.js',
  './assets/fonts/atkinson-hyperlegible-latin-400-normal.woff2',
  './assets/fonts/atkinson-hyperlegible-latin-400-italic.woff2',
  './assets/fonts/atkinson-hyperlegible-latin-700-normal.woff2',
  './assets/fonts/bricolage-grotesque-latin-wght-normal.woff2',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

// 1) Instalación: descarga todo (sin usar copias viejas del navegador).
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(FILES.map(url => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()) // la versión nueva toma el control enseguida
  );
});

// 2) Activación: borra las versiones anteriores.
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('hta-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 3) Pedidos:
//    - Página, estilos, código y manifest: primero internet (así siempre ves
//      lo último que subiste); si no hay conexión, se usa la copia guardada.
//    - Fuentes, íconos y la librería de gráficos: la copia guardada (casi
//      nunca cambian), que se renueva cada vez que cambia la versión.
const STATIC = /\/(assets\/fonts|assets\/vendor|icons)\//;

function fromNetwork(req, cacheKey) {
  return fetch(req, { cache: 'no-cache' }).then(res => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(cacheKey || req, copy));
    }
    return res;
  });
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fromNetwork(req, './index.html').catch(() => caches.match('./index.html', { ignoreSearch: true }))
    );
    return;
  }

  if (STATIC.test(url.pathname)) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then(hit => hit || fromNetwork(req))
    );
    return;
  }

  event.respondWith(
    fromNetwork(req).catch(() => caches.match(req, { ignoreSearch: true }))
  );
});

// 4) Al tocar el aviso de una alarma, abre (o trae al frente) la app.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) { if ('focus' in c) return c.focus(); }
      return self.clients.openWindow('./');
    })
  );
});
