/* global self, caches, fetch, URL */
// Cache only the app. Each phone saves its event and unsent actions separately.
const prefix = 'krsni-shell-';
const cacheName = prefix + new URL(self.location.href).searchParams.get('build');
const countdownSound = '/start-countdown.mp3';

async function install() {
  const cache = await caches.open(cacheName);
  const page = await fetch('/', { cache: 'reload' });
  if (!page.ok) throw new Error('Cannot load the timing app');
  const html = await page.clone().text();
  const assets = [...html.matchAll(/"(\/assets\/[^"]+\.(?:js|css))"/g)].map((match) => match[1]);
  if (!assets.length) throw new Error('Missing app assets');
  await cache.addAll([...assets, '/k.svg', '/mountains.svg', '/trail.svg', countdownSound]);
  // The font filenames include build hashes. Read them from the cached CSS
  // so an offline reload keeps the same layout and Croatian characters.
  for (const asset of assets.filter((path) => path.endsWith('.css'))) {
    const css = await (await cache.match(asset)).text();
    const fonts = [...css.matchAll(/url\(["']?(\/assets\/[\w.-]+\.woff2)/g)];
    await cache.addAll([...new Set(fonts.map((match) => match[1]))]);
  }
  await cache.put('/', page);
  await self.skipWaiting();
}

self.addEventListener('install', (event) => event.waitUntil(install()));
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      for (const name of await caches.keys()) {
        if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
      }
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/')
  )
    return;
  if (request.mode === 'navigate') {
    // Check for new deployments on reload, even when an older app is installed.
    event.respondWith(
      fetch(request)
        .then((response) => (response.status >= 500 ? caches.match('/', { cacheName }) : response))
        .catch(() => caches.match('/', { cacheName })),
    );
  } else if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.endsWith('.svg') ||
    url.pathname === countdownSound
  ) {
    event.respondWith(
      caches.match(request, { cacheName }).then((cached) => cached || fetch(request)),
    );
  }
});
