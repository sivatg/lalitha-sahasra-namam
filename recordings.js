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
  // i is a chapter number, or 'lalita', 'purva' or 'uttara'. The build adds window.lalitaRecording and window.bhagaRecordings to their timings.
  const NAMED = ['lalita', 'purva', 'uttara'];
  const about = i => i === 'lalita' ? window.lalitaRecording : NAMED.includes(i) ? window.bhagaRecordings?.[i] : tracks[i];
  const path = i => 'audio/' + (NAMED.includes(i) ? i : 'devi-' + i) + '.mp3' + (native || i === 0 || !about(i)?.v ? '' : '?v=' + about(i).v);
  const url = i => new URL('./' + path(i), location.href.split('#')[0]).href;
  const tell = i => listeners.forEach(listener => listener(i));

  /** Reads what is on the device and drops copies of recordings that have since been replaced. */
  async function open(list) {
    if (list) tracks = list;
    if (!available) return;
    try {
      const cache = await caches.open(CACHE);
      const wanted = new Map(Object.keys(tracks).filter(i => i !== '0').map(i => [url(Number(i)), Number(i)]));
      for (const i of NAMED) if (about(i)) wanted.set(url(i), i);
      const found = new Set();
      for (const { url: stored } of await cache.keys()) {
        if (!list && !/\/(lalita|purva|uttara)\.mp3/.test(stored)) continue; // the chapters are not known yet
        if (wanted.has(stored)) found.add(wanted.get(stored));
        else await cache.delete(stored);
      }
      kept = found;
      tell('lalita');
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
        job.done = Math.min(1, size / about(i).bytes);
        if (job.done - shown > .02) { shown = job.done; tell(i); }
      }
      // Only a whole recording is kept. A broken download leaves nothing behind.
      if (size !== about(i).bytes) throw Error('incomplete');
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

  if (available && window.lalitaRecording) open();

  return {
    available, open, keep, remove, path,
    cancel: i => jobs.get(i)?.abort.abort(),
    isKept: i => kept.has(i),
    progress: i => jobs.get(i)?.done ?? null,
    bytes: i => about(i)?.bytes || 0,
    size: i => (about(i).bytes / 1e6).toFixed(1) + ' MB',
    onChange: listener => listeners.add(listener),
  };
})();
