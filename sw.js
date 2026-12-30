/* 记账本 Service Worker —— 缓存应用外壳，离线可用；GitHub API 不拦截 */
const VERSION = 'jizhang-v173';
const SHELL = [
  './',
  './index.html',
  './style.css',
  './app-core.js',
  './app-nav.js',
  './app-views.js',
  './app-transit.js',
  './app-data.js',
  './app-boot.js',
  './sync.js',
  './manifest.webmanifest',
  './icons/icon-192-classic.png',
  './icons/icon-512-classic.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION)
      .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // GitHub API 等跨域请求直接放行
  if (url.pathname.indexOf('/vendor/') >= 0) return; // OCR worker/wasm/语言包直连，不拦截不缓存
  const key = new Request(url.origin + url.pathname);
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const cached = await cache.match(key);
    const network = fetch(e.request)
      .then(async (res) => {
        if (res && res.ok) {
          try { await cache.put(key, res.clone()); } catch (err) { /* 缓存失败不影响当前请求 */ }
        }
        return res;
      })
      .catch(() => null);
    if (cached) {
      // 缓存优先：先秒开，再在后台更新；部署新版本时由新 SW 接管并刷新
      e.waitUntil(network.then(() => {}).catch(() => {}));
      return cached;
    }
    const fresh = await network;
    return fresh || Response.error();
  })());
});
