// Lets Hourline open without a connection. Online, the page always comes from
// the network, so nobody is stuck on an old version.

const NAME = 'hourline'; // other sites share this origin, so only this cache is touched

/** Store the current page and exactly the files it uses. */
async function refresh() {
  const page = await fetch('./', { cache: 'no-cache' });
  if (!page.ok) return;
  const html = await page.clone().text();
  const files = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((m) => new URL(m[1], self.registration.scope).href);
  const cache = await caches.open(NAME);
  for (const file of files) if (!(await saved(file))) await cache.add(file);
  await cache.put('./', page);
  const keep = [new URL('./', self.registration.scope).href, ...files];
  for (const old of await cache.keys()) if (!keep.includes(old.url)) await cache.delete(old);
}

const saved = async (request) => (await caches.open(NAME)).match(request, { ignoreVary: true });

self.addEventListener('install', (e) => e.waitUntil(refresh().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  if (request.mode === 'navigate') {
    const online = fetch(request);
    e.waitUntil(online.then(refresh).catch(() => {}));
    e.respondWith(online.catch(async () => (await saved('./')) ?? Response.error()));
  } else {
    e.respondWith(saved(request).then((hit) => hit ?? fetch(request)));
  }
});
