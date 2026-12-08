const CACHE_PREFIX = 'lalitha-sahasranamam-';
const CACHE_VERSION = 'v11';
const SHELL_CACHE = `${CACHE_PREFIX}${CACHE_VERSION}-shell`;
const DATA_CACHE = `${CACHE_PREFIX}${CACHE_VERSION}-data`;
const FONTS_CACHE = `${CACHE_PREFIX}${CACHE_VERSION}-fonts`;
const ACTIVE_CACHES = new Set([SHELL_CACHE, DATA_CACHE, FONTS_CACHE]);

const SHELL_ASSETS = [
  './',
  './index.html',
  './design.css',
  './sripura-cover.webp',
  './reader.js',
  './recitation-cues.js',
  './audio/opening-verses.mp3',
  './manifest.json',
  './icon.svg',
  './icon-32.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png'
];

const DATA_ASSETS = [
  './data/verses.json'
];

function offlineHtmlResponse() {
  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline — Śrī Lalitā Sahasranāmam</title></head>
<body style="font-family:system-ui,sans-serif;background:#FAF6F0;color:#231815;padding:2rem;max-width:34rem;margin:0 auto;">
  <h1 style="color:#B83B2B;">Offline</h1>
  <p>The app shell is not yet cached in this browser. Reconnect once to finish offline setup.</p>
</body>
</html>`;
  return new Response(html, {
    status: 503,
    statusText: 'Offline',
    headers: { 'Content-Type': 'text/html; charset=utf-8' }
  });
}

function offlineJsonResponse() {
  return new Response(
    JSON.stringify({ error: 'offline', message: 'Dataset unavailable while offline.' }),
    {
      status: 503,
      statusText: 'Offline',
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    }
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS.map(asset => new Request(asset, { cache: 'reload' })))),
      caches.open(DATA_CACHE).then((cache) => cache.addAll(DATA_ASSETS))
    ]).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((name) => name.startsWith(CACHE_PREFIX) && !ACTIVE_CACHES.has(name))
            .map((name) => caches.delete(name))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

async function handleNavigation(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok) {
      await cache.put('./index.html', networkResponse.clone());
      return networkResponse;
    }
  } catch {
    // Fall through to cached shell
  }
  const cached = (await cache.match(request, { ignoreSearch: true })) || (await cache.match('./index.html'));
  return cached || offlineHtmlResponse();
}

async function handleData(request) {
  const cache = await caches.open(DATA_CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });

  const networkFetch = fetch(request)
    .then(async (networkResponse) => {
      if (networkResponse && networkResponse.ok) {
        await cache.put(request, networkResponse.clone());
      }
      return networkResponse;
    })
    .catch(() => null);

  if (cached) {
    // Keep cached dataset fresh in background without blocking offline/instant reads.
    networkFetch.catch(() => null);
    return cached;
  }

  const networkResponse = await networkFetch;
  if (networkResponse && networkResponse.ok) {
    return networkResponse;
  }
  return offlineJsonResponse();
}

async function handleFonts(request, url) {
  const cache = await caches.open(FONTS_CACHE);
  const cached = await cache.match(request);
  if (cached) {
    return cached;
  }

  try {
    const networkResponse = await fetch(request);
    if (networkResponse && (networkResponse.ok || networkResponse.type === 'opaque')) {
      await cache.put(request, networkResponse.clone());
    }
    return networkResponse;
  } catch {
    if (url.hostname === 'fonts.googleapis.com') {
      return new Response('', {
        status: 200,
        headers: { 'Content-Type': 'text/css; charset=utf-8' }
      });
    }
    return new Response('', { status: 504, statusText: 'Font Unavailable Offline' });
  }
}

async function serveAudioRange(request, cached) {
  const bytes = await cached.arrayBuffer();
  const match = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range'));
  if (!match || (!match[1] && !match[2])) return new Response(null, {
    status: 416, headers: { 'Content-Range': `bytes */${bytes.byteLength}` }
  });

  const start = match[1] ? Number(match[1]) : Math.max(0, bytes.byteLength - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), bytes.byteLength - 1) : bytes.byteLength - 1;
  if (start > end || start >= bytes.byteLength) return new Response(null, {
    status: 416, headers: { 'Content-Range': `bytes */${bytes.byteLength}` }
  });
  return new Response(bytes.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Range': `bytes ${start}-${end}/${bytes.byteLength}`,
      'Content-Length': String(end - start + 1),
      'Content-Type': 'audio/mpeg',
      'Accept-Ranges': 'bytes'
    }
  });
}

async function handleStaticAsset(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) {
    if (request.headers.has('range') && new URL(request.url).pathname.endsWith('/audio/opening-verses.mp3')) {
      return serveAudioRange(request, cached);
    }
    return cached;
  }

  try {
    const networkResponse = await fetch(request);
    if (networkResponse.status === 200 && networkResponse.type === 'basic') {
      await cache.put(request, networkResponse.clone());
    }
    return networkResponse;
  } catch {
    return new Response('', { status: 503, statusText: 'Offline' });
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }

  const isSameOrigin = url.origin === self.location.origin;
  if (isSameOrigin && /\/data\/[^/]+\.json$/.test(url.pathname)) {
    event.respondWith(handleData(request));
    return;
  }

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(handleFonts(request, url));
    return;
  }

  if (isSameOrigin) {
    event.respondWith(handleStaticAsset(request));
  }
});
