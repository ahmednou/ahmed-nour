// Minimal Service Worker: activates cleanly without caching exams,
// timers, or Supabase API responses.

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});
