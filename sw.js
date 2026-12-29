/* 记账本 Service Worker —— 缓存应用外壳，离线可用；GitHub API 不拦截 */
const VERSION = 'jizhang-v167';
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
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())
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
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || Response.error()))
  );
});
