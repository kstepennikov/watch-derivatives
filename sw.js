// офлайн-кэш: после первого открытия с интернетом приложение открывается и без сети
const CACHE = 'fx-v43';
const FILES = ['./', './index.html', './style.css', './cas.js', './mathfit.js', './teor.js', './app.js', './worker.js', './manifest.webmanifest', './icon.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // сначала сеть (чтобы получать обновления), без сети — кэш
  // страницу подставляем только вместо страницы: вместо скрипта она ломает приложение
  const old = () => caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || (e.request.mode === 'navigate' ? caches.match('./index.html') : null));
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => {
    if (!r.ok) return old().then(q => q || r);
    const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); return r;
  }).catch(() => old().then(q => q || Response.error())));
});
