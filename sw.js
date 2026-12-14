// Rodeo Brainrot — kill-switch service worker.
// The old v0.3 game registered a service worker that keeps serving the
// cached old version. This worker replaces it: on activate it clears
// every cache, unregisters itself and reloads open pages so visitors
// get the current game (Beta v78) straight from the network.
self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.map(function (key) { return caches.delete(key); }));
      })
      .then(function () { return self.registration.unregister(); })
      .then(function () { return self.clients.matchAll({ type: 'window' }); })
      .then(function (clients) {
        clients.forEach(function (client) {
          if (client.url && 'navigate' in client) {
            client.navigate(client.url);
          }
        });
      })
      .catch(function () { /* never block the page */ })
  );
});

// Network only: never serve anything from cache while this worker
// is still around for a moment.
self.addEventListener('fetch', function (event) {
  event.respondWith(fetch(event.request));
});
