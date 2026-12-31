// 저장해 둔 파일로 바로 열고, 뒤에서 새 버전을 받아 다음에 열 때 적용한다.
const C = 'sales-dash-v1', F = ['./', 'index.html', 'logic.js', 'app.js', 'install.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'lib/fflate.js', 'lib/xlsx.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('sales-dash-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  const net = caches.open(C).then(c => fetch(e.request, { cache: 'no-cache' }).then(async r => { if (r.ok) await c.put(e.request, r.clone()); return r; }));
  e.waitUntil(net.catch(() => {}));
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || net));
});
