const CACHE_PREFIX = 'lalitha-sahasranamam-';
const CACHE_VERSION = 'v14-dev';
const SHELL_CACHE = `${CACHE_PREFIX}${CACHE_VERSION}-shell`;
const DATA_CACHE = `${CACHE_PREFIX}${CACHE_VERSION}-data`;
// Chapter recordings the reader chose to keep. recordings.js writes it. It survives app updates.
const RECORDINGS_CACHE = 'devi-recordings-1';
const ACTIVE_CACHES = new Set([SHELL_CACHE, DATA_CACHE]);

const SHELL_ASSETS = [
  './',
  './design.css', './folio.css', './border.svg', './words.js',
  './scene.js',
  './ambience.js',
  './tanpura.js',
  './tanpura.mp3',
  './bell.js', './practice.js', './updates.js', './welcome.js', './tour.js', './tour.css', './finish.js', './welcome.css', './finish.css',
  './recordings.js',
  './fonts/tiro-devanagari-sanskrit-devanagari-400-normal.woff2',
  './fonts/tiro-devanagari-sanskrit-latin-400-italic.woff2',
  './fonts/tiro-devanagari-sanskrit-latin-400-normal.woff2',
  './fonts/tiro-devanagari-sanskrit-latin-ext-400-italic.woff2',
  './fonts/tiro-devanagari-sanskrit-latin-ext-400-normal.woff2',
  './fonts/arima-latin.woff2', './fonts/arima-latin-ext.woff2', './fonts/arima-tamil.woff2',
  './fonts/anek-latin-latin.woff2', './fonts/anek-latin-latin-ext.woff2', './fonts/anek-tamil-tamil.woff2', './fonts/noto-serif-tamil-tamil.woff2',
  './fonts/tiro-telugu-telugu-400-normal.woff2',

  './lalita.webp', './durga.webp', './devi.js',
  './listen.js',
  './shrine-view.js', './shrine.css', './shrine.js', './shrine/lalita.webp', './shrine/durga.webp', './shrine/card.webp',
  './listen.css',
  /* paintings */
  './audio/devi-0.mp3',
  './reader.js',
  './recitation-cues.js', './bhaga-cues.js',
  './manifest.json',
  './icon.svg',
  './icon-32.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png'
];

const DATA_ASSETS = [
  './data/bhaga.json', './data/devi.json', './data/devi-en.json', './data/tracks.json', './data/verses.json', './data/voice-light.json', './data/whats-new.json'
];

function offlineHtmlResponse() {
  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline — Devī Pārāyaṇa</title></head>
<body style="font-family:system-ui,sans-serif;background:#0E0C0A;color:#EFE6D3;padding:2rem;max-width:34rem;margin:0 auto;">
  <h1 style="color:#F2A93B;font-weight:400;">Offline</h1>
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

// The SHA-256 of every saved file, written by scripts/build_web.mjs.
const DIGESTS = {/* digests */};

/* For a few seconds after a release the network can still hand out an old file beside the new ones. A file that is not
   this version's is fetched again, and if it stays wrong nothing is saved: the version already here goes on working. */
async function fetchExact(asset) {
  const wanted = DIGESTS[asset];
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(new Request(asset, { cache: 'reload' }));
    if (!response.ok) throw new Error(asset + ' ' + response.status);
    if (!wanted) return response;
    const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
    if ([...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('') === wanted) return response;
    if (attempt === 5) throw new Error(asset + ' is from another version');
    await new Promise(resolve => setTimeout(resolve, 4000));
  }
}

/** Downloads the app and its texts. With onlyMissing, it fetches just the files that are no longer saved. */
async function fillCaches(onlyMissing = false) {
  await Promise.all([[SHELL_CACHE, SHELL_ASSETS], [DATA_CACHE, DATA_ASSETS]].map(async ([name, assets]) => {
    const cache = await caches.open(name);
    const wanted = [];
    for (const asset of assets) if (!onlyMissing || !(await cache.match(asset))) wanted.push(asset);
    await Promise.all(wanted.map(async asset => cache.put(asset, await fetchExact(asset))));
  }));
}

let refilling = null;
const refill = () => refilling ||= fillCaches(true).catch(() => {}).finally(() => { refilling = null; });

self.addEventListener('install', (event) => {
  event.waitUntil(fillCaches().then(() => self.skipWaiting()));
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

/* A browser can clear the saved copy and leave this worker running. The page then comes from the network,
   and the saved copy is rebuilt. "Offline" is shown only when the network fails too. */
async function handleNavigation(event) {
  const { request } = event;
  const cache = await caches.open(SHELL_CACHE);
  const cached = (await cache.match(request, { ignoreSearch: true })) || (await cache.match('./'));
  if (cached) return cached;
  try {
    const response = await fetch(request);
    event.waitUntil(refill());
    return response;
  } catch { return offlineHtmlResponse(); }
}

async function handleData(request) {
  const cache = await caches.open(DATA_CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  try { return await fetch(request); } catch { return offlineJsonResponse(); }
}

async function serveAudioRange(request, cached) {
  // A Blob slices without copying the whole recording into memory on every seek.
  const bytes = await cached.blob();
  const match = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range'));
  if (!match || (!match[1] && !match[2])) return new Response(null, {
    status: 416, headers: { 'Content-Range': `bytes */${bytes.size}` }
  });

  const start = match[1] ? Number(match[1]) : Math.max(0, bytes.size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), bytes.size - 1) : bytes.size - 1;
  if (start > end || start >= bytes.size) return new Response(null, {
    status: 416, headers: { 'Content-Range': `bytes */${bytes.size}` }
  });
  return new Response(bytes.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Range': `bytes ${start}-${end}/${bytes.size}`,
      'Content-Length': String(end - start + 1),
      'Content-Type': 'audio/mpeg',
      'Accept-Ranges': 'bytes'
    }
  });
}

/* Lalitā, its two outer parts and chapters 1 to 13 are streamed unless they were kept, and are never stored on their own. */
async function handleRecording(request) {
  const cached = await (await caches.open(RECORDINGS_CACHE)).match(request.url);
  if (cached) return request.headers.has('range') ? serveAudioRange(request, cached) : cached;
  try { return await fetch(request); } catch { return new Response('', { status: 503, statusText: 'Offline' }); }
}

async function handleStaticAsset(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) {
    if (request.headers.has('range') && new URL(request.url).pathname.endsWith('.mp3')) {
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

/* The daily reminder. worker.js sends an empty push at the chosen time. */
self.addEventListener('push', (event) => {
  event.waitUntil(self.registration.showNotification('Time for today’s chanting', {
    body: 'Continue where you stopped.', icon: './icon-192.png', badge: './icon-192.png', tag: 'daily-chanting', renotify: true
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    .then(([client]) => client ? client.focus() : self.clients.openWindow('./')));
});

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

  if (/^\/(reminder|push)\//.test(url.pathname)) return; // made by worker.js

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(event));
    return;
  }

  const isSameOrigin = url.origin === self.location.origin;
  if (isSameOrigin && /\/data\/[^/]+\.json$/.test(url.pathname)) {
    event.respondWith(handleData(request));
    return;
  }

  if (isSameOrigin && /\/audio\/(devi-[1-9]\d?|lalita|purva|uttara)\.mp3$/.test(url.pathname)) {
    event.respondWith(handleRecording(request));
    return;
  }

  if (isSameOrigin) {
    event.respondWith(handleStaticAsset(request));
  }
});
