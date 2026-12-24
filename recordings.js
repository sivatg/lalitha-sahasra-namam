/* Chapter recordings kept on this device by choice. The web app streams them otherwise.
   The Android app bundles every recording, so there is nothing to keep there. */
window.Recordings = (() => {
  'use strict';

  const CACHE = 'devi-recordings-1'; // sw.js reads the same cache
  const native = window.Capacitor?.isNativePlatform?.();
  const available = !native && 'caches' in window && 'serviceWorker' in navigator;
  const jobs = new Map();
  const listeners = new Set();
  let kept = new Set(), tracks = {};

  /** The version in the address changes with the recording, so a new render is never mixed with an old copy. */
  const path = i => 'audio/devi-' + i + '.mp3' + (native || i === 0 || !tracks[i]?.v ? '' : '?v=' + tracks[i].v);
  const url = i => new URL('./' + path(i), location.href.split('#')[0]).href;
  const tell = i => listeners.forEach(listener => listener(i));

  /** Reads what is on the device and drops copies of recordings that have since been replaced. */
  async function open(list) {
    tracks = list;
    if (!available) return;
    try {
      const cache = await caches.open(CACHE);
      const wanted = new Map(Object.keys(tracks).filter(i => i !== '0').map(i => [url(Number(i)), Number(i)]));
      kept = new Set();
      for (const { url: stored } of await cache.keys()) {
        if (wanted.has(stored)) kept.add(wanted.get(stored));
        else await cache.delete(stored);
      }
    } catch { kept = new Set(); }
  }

  async function keep(i) {
    if (jobs.has(i) || kept.has(i)) return;
    const job = { abort: new AbortController(), done: 0, error: '' };
    jobs.set(i, job);
    tell(i);
    let error = '';
    try {
      navigator.storage?.persist?.().catch(() => {});
      const response = await fetch(url(i), { signal: job.abort.signal });
      if (response.status !== 200) throw Error('status');
      const chunks = [], reader = response.body.getReader();
      let size = 0, shown = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        size += value.length;
        job.done = Math.min(1, size / tracks[i].bytes);
        if (job.done - shown > .02) { shown = job.done; tell(i); }
      }
      // Only a whole recording is kept. A broken download leaves nothing behind.
      if (size !== tracks[i].bytes) throw Error('incomplete');
      await (await caches.open(CACHE)).put(url(i), new Response(new Blob(chunks, { type: 'audio/mpeg' }),
        { headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(size) } }));
      kept.add(i);
    } catch (problem) {
      if (problem.name === 'QuotaExceededError') error = 'Not enough space on this device.';
      else if (problem.name !== 'AbortError') error = navigator.onLine ? 'Could not save it. Try again.' : 'Connect to the internet to save it.';
    }
    jobs.delete(i);
    tell(i);
    return error;
  }

  async function remove(i) {
    await (await caches.open(CACHE)).delete(url(i));
    kept.delete(i);
    tell(i);
  }

  return {
    available, open, keep, remove, path,
    cancel: i => jobs.get(i)?.abort.abort(),
    isKept: i => kept.has(i),
    progress: i => jobs.get(i)?.done ?? null,
    size: i => (tracks[i].bytes / 1e6).toFixed(1) + ' MB',
    onChange: listener => listeners.add(listener),
  };
})();
