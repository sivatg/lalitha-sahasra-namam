/* New versions, and what changed in them. The words live in data/whats-new.json, newest first; scripts/release.sh will not
   publish a version without a new entry. */
window.Updates = (() => {
  'use strict';

  const KEY = 'devi-news-seen';
  const $ = id => document.getElementById(id);
  const native = window.Capacitor?.isNativePlatform?.();
  let entries = [], busy = () => false;

  const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const seen = () => { try { if (entries.length) localStorage.setItem(KEY, entries[0].id); } catch {} $('newsBanner').hidden = true; };

  /* A new version is ready: load it at once, or as soon as nothing would be interrupted. */
  function reload() {
    if (!document.hidden && (busy() || document.querySelector('dialog[open]') || document.activeElement?.matches('input[type="search"]'))) { setTimeout(reload, 2000); return; }
    if (document.hidden && busy()) { setTimeout(reload, 2000); return; }
    location.reload();
  }

  function watch() {
    if (native || !navigator.serviceWorker) return;
    // On the very first visit there is no older version to replace.
    let updating = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (updating) reload(); updating = true; });
    const look = () => navigator.serviceWorker.getRegistration().then(found => found?.update()).catch(() => {});
    document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
    window.addEventListener('online', look);
    setInterval(look, 15 * 60000);
  }

  const escape = text => text.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  function open() {
    const last = read();
    const fresh = entries.findIndex(entry => entry.id === last);
    $('newsList').innerHTML = entries.map((entry, i) => {
      const [y, m, d] = entry.date.split('-').map(Number);
      return '<section><h3>' + escape(entry.title) + (fresh > i ? ' <em>New</em>' : '') + '</h3><small>' + new Date(y, m - 1, d).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' }) +
        '</small><ul>' + entry.items.map(item => '<li>' + escape(item) + '</li>').join('') + '</ul></section>';
    }).join('');
    seen();
    $('newsDialog').showModal();
    $('newsDialog').scrollTop = 0;
    // The card it was opened from is gone, so the remote needs a new place.
    $('newsDialog').addEventListener('close', () => setTimeout(() => window.focusTv?.()), { once: true });
  }

  async function start(isBusy, returning) {
    busy = isBusy;
    watch();
    try { entries = await (await fetch('./data/whats-new.json')).json(); } catch { return; }
    if (!Array.isArray(entries) || !entries.length) { entries = []; return; }
    // Someone new has nothing to catch up on.
    if (!returning) { seen(); return; }
    if (read() === entries[0].id) return;
    // A row of Home, never a card over the page: first on TV, where the remote looks for it, and under Continue elsewhere.
    if (document.documentElement.classList.contains('tv')) document.querySelector('#home .ground').prepend($('newsBanner'));
    else $('continue').after($('newsBanner'));
    $('newsText').innerHTML = '<small>New in the app</small>' + escape(entries[0].title);
    $('newsBanner').hidden = false;
  }

  document.addEventListener('click', event => {
    const id = event.target.closest?.('button')?.id;
    if (id === 'newsOpen') open();
    if (id === 'newsClose') { seen(); window.focusTv?.(); }
    if (id === 'openNews') { $('settingsDialog').close('jump'); open(); }
  });

  return { start };
})();
