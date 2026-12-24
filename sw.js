/* 《21克博物馆》R12 网页版 Service Worker：
   图片/音频缓存优先 + 失败重试；页面与脚本网络优先（保证更新）。 */
const CACHE = 'museum-r12-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
  await clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const isAsset = /\.(jpeg|png|m4a|mp3)$/.test(url.pathname);
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (isAsset) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
    }
    let lastErr = null;
    for (let i = 0; i < 4; i++) {
      try {
        const res = await fetch(req);
        if (res.ok) {
          if (isAsset && res.status === 200 && !req.headers.has('range')) {
            cache.put(req, res.clone()).catch(() => {});
          }
          return res;
        }
        if (i === 3) return res;
      } catch (err) {
        lastErr = err;
        if (i === 3) {
          const hit = await cache.match(req, { ignoreSearch: true });
          if (hit) return hit;
          throw err;
        }
      }
      await new Promise((r) => setTimeout(r, 600 * (i + 1)));
    }
    throw lastErr;
  })());
});
