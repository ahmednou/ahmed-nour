// Pass-through Service Worker: enables Android/Brave/Chrome PWA Install
// without caching exams, timers, or Supabase API responses.

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function () {
  // Always let the browser handle network requests directly.
});
