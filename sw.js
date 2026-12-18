const CACHE_NAME = 'arp-notifier-v3.1.3';
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/main.css?v=3.1.3',
  './css/themes.css?v=3.1.3',
  './css/animations.css?v=3.1.3',
  './js/app.js?v=3.1.3',
  './js/firebase-config.js?v=3.1.3',
  './js/arp-calculator.js?v=3.1.3',
  './js/train-api.js?v=3.1.3',
  './js/coach-layout.js?v=3.1.3',
  './js/festivals.js?v=3.1.3',
  './js/events-manager.js?v=3.1.3',
  './js/ui-components.js?v=3.1.3',
  './js/ticket-studio.js?v=3.1.3',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

// Install
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS.map(url => new Request(url, { cache: 'reload' })));
    }).catch(() => {})
  );
});

// Activate - Purge all old caches immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Fetch - Network First for app scripts, Cache fallback for offline
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Skip non-GET
  if (event.request.method !== 'GET') return;
  if (url.hostname.includes('firestore') || url.hostname.includes('firebase')) return;
  if (url.hostname.includes('confirmtkt') || url.hostname.includes('rail')) return;
  if (url.pathname.startsWith('/api/')) return;

  // Network-first for HTML, JS, and CSS to ensure latest updates
  if (url.pathname.endsWith('.html') || url.pathname.endsWith('.js') || url.pathname.endsWith('.css') || url.pathname === '/' || url.pathname.endsWith('/arpnotifier/')) {
    event.respondWith(
      fetch(event.request).then(response => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return response;
      }).catch(() => caches.match(event.request))
    );
    return;
  }

  // Cache first for static images and styles
  event.respondWith(
    caches.match(event.request).then((cached) => {
      return cached || fetch(event.request).then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return response;
      });
    })
  );
});

// Background sync for saving events
self.addEventListener('sync', (event) => {
  if (event.tag === 'save-event') {
    event.waitUntil(syncSavedEvents());
  }
});

async function syncSavedEvents() {
  // Sync pending events when back online
  const clients = await self.clients.matchAll();
  clients.forEach(client => client.postMessage({ type: 'SYNC_EVENTS' }));
}
