const CACHE = 'gongji-app-v23';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-180.png'];

/* 安装：强制绕过 HTTP 缓存拿最新文件 */
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    for (const u of ASSETS) {
      try {
        const r = await fetch(new Request(u, {cache: 'reload'}));
        if (r && r.ok) await c.put(u, r);
      } catch (err) {}
    }
    await self.skipWaiting();
  })());
});

/* 激活：清掉旧缓存，接管页面，并让已打开的页面自动刷新一次（拿到新版本） */
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const ks = await caches.keys();
    await Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
    const cs = await self.clients.matchAll({type: 'window'});
    cs.forEach(c => { try { c.navigate(c.url); } catch (err) {} });
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  /* 页面文档：联网优先（拿不到再退回缓存，离线可用） */
  const isDoc = req.mode === 'navigate' || req.destination === 'document';
  if (isDoc) {
    e.respondWith(
      fetch(new Request(req.url, {cache: 'no-store'})).then(res => {
        try {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put('./index.html', copy));
          }
        } catch (err) {}
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  /* 其余静态资源：缓存优先，后台更新 */
  e.respondWith(
    caches.match(req, {ignoreSearch: true}).then(hit => {
      const net = fetch(req).then(res => {
        try {
          if (res && res.status === 200 && new URL(req.url).origin === location.origin) {
            const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy));
          }
        } catch (err) {}
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
