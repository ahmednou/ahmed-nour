// Service Worker — بنيان الرياضيات (أ/ أحمد نورالدين)
// Strategy:
// - Never cache non-GET, cross-origin, Supabase API/Auth/REST/Storage/Edge Functions, esm.sh, or sw.js.
// - HTML navigations: stale-while-revalidate (ignoreSearch for match; normalized pathname key for put).
// - Exam diagram PNGs: cache-first in dedicated bunyan-diagrams cache.
// - Static JS/CSS/images/manifest: cache-first in bunyan-static cache (exact URL preserves ?v=).

var VERSION = '20261227a';
var CALC_VERSION = '20261228a';
var STATIC_CACHE = 'bunyan-static-v' + CALC_VERSION;
var DIAGRAM_CACHE = 'bunyan-diagrams-v' + VERSION;

var PRECACHE_SHELL = [
  './',
  './index.html',
  './exam.html',
  './student.html',
  './calc.html',
  './lessons.html',
  './manifest.webmanifest',
  './assets/exam/exam.css?v=' + CALC_VERSION,
  './assets/core/calc-engine.js?v=' + CALC_VERSION,
  './assets/core/calc-ui.js?v=' + CALC_VERSION,
  './assets/logo.png',
  './assets/favicon.png',
  './assets/core/config.js?v=' + VERSION,
  './assets/core/grades.js?v=' + VERSION,
  './assets/core/exam-core.js?v=' + VERSION,
  './assets/core/math-html.js?v=' + VERSION,
  './assets/core/portal-login.js?v=' + VERSION,
  './assets/exam/student.js?v=' + VERSION,
  './assets/exam/student-dash.js?v=' + VERSION,
  './assets/exam/canvas.js?v=' + VERSION,
  './assets/exam/camera.js?v=' + VERSION
];

function isCacheableResponse(res) {
  return Boolean(res && res.status === 200 && res.type === 'basic' && !res.redirected);
}

function shouldBypass(request, url) {
  if (request.method !== 'GET') return true;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true;
  if (url.origin !== self.location.origin) return true;
  if (url.hostname.indexOf('supabase.co') !== -1) return true;
  if (url.hostname === 'esm.sh') return true;
  var p = url.pathname;
  if (/\/(?:functions|rest|auth|storage)\/v1\//i.test(p)) return true;
  if (/\/sw\.js$/i.test(p)) return true;
  return false;
}

function precacheOne(cache, url) {
  return fetch(new Request(url, { cache: 'reload' }))
    .then(function (res) {
      if (isCacheableResponse(res)) {
        return cache.put(url, res);
      }
      return undefined;
    })
    .catch(function () {
      // Fault-tolerant: a single optional file must never block SW install.
      return undefined;
    });
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(function (cache) {
      var tasks = PRECACHE_SHELL.map(function (url) {
        return precacheOne(cache, url);
      });
      return Promise.allSettled
        ? Promise.allSettled(tasks)
        : Promise.all(tasks);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      var deletions = keys
        .filter(function (k) {
          return k.indexOf('bunyan-') === 0 && k !== STATIC_CACHE && k !== DIAGRAM_CACHE;
        })
        .map(function (k) {
          return caches.delete(k);
        });
      return Promise.all(deletions);
    }).then(function () {
      return self.clients.claim();
    })
  );
});

function handleHtmlStaleWhileRevalidate(event, request, url) {
  var cacheKey = url.origin + url.pathname;
  event.respondWith(
    caches.open(STATIC_CACHE).then(function (cache) {
      return cache.match(request, { ignoreSearch: true }).then(function (cached) {
        var networkPromise = fetch(request)
          .then(function (res) {
            if (isCacheableResponse(res)) {
              cache.put(cacheKey, res.clone()).catch(function () {});
            }
            return res;
          });

        if (cached) {
          event.waitUntil(networkPromise.catch(function () {}));
          return cached;
        }
        return networkPromise;
      });
    })
  );
}

function handleCacheFirst(event, request, cacheName) {
  event.respondWith(
    caches.open(cacheName).then(function (cache) {
      return cache.match(request).then(function (cached) {
        if (cached) return cached;
        return fetch(request).then(function (res) {
          if (isCacheableResponse(res)) {
            cache.put(request, res.clone()).catch(function () {});
          }
          return res;
        });
      });
    })
  );
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  var url;
  try {
    url = new URL(request.url);
  } catch (_err) {
    return;
  }

  if (shouldBypass(request, url)) return;

  var p = url.pathname;
  var isHtml =
    request.mode === 'navigate' ||
    p === '/' ||
    p.charAt(p.length - 1) === '/' ||
    /\.html$/i.test(p);

  if (isHtml) {
    handleHtmlStaleWhileRevalidate(event, request, url);
    return;
  }

  if (p.indexOf('/assets/exam-diagrams/') !== -1) {
    handleCacheFirst(event, request, DIAGRAM_CACHE);
    return;
  }

  if (/\.(?:js|mjs|css|png|jpg|jpeg|webp|svg|ico|webmanifest|json|woff2)$/i.test(p)) {
    handleCacheFirst(event, request, STATIC_CACHE);
  }
});
