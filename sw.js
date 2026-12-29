const CACHE = 'sxs-crew-v8';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './privacy.html',
  './terms.html',
  './icon-192.png',
  './icon-512.png',
  './backend/firebase-config.js',
  './backend/firebase-service.js',
  './backend/mayday-live-sync.js'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  // Always let Firebase and Supabase network/auth traffic go directly to the network
  if (
    url.hostname.endsWith('.supabase.co') ||
    url.hostname.endsWith('.googleapis.com') ||
    url.hostname.endsWith('.firebaseapp.com') ||
    url.hostname.endsWith('.firebaseio.com')
  ) {
    return;
  }
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
