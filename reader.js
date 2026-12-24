(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const STORAGE_KEY = 'ls_state_v1';
  const LANG = { dev: 'sa', iast: 'sa-Latn', tam: 'ta', tel: 'te' };
  const native = window.Capacitor?.isNativePlatform?.();
  const defaults = { script: 'dev', theme: 'sandhya', fontScale: 1, sandhi: true, dualScript: false, partCards: true };
  const state = { ...defaults, bookmarks: [], chantId: 'D1', hasChanted: false };
  let verses = [];
  let verseById = new Map();
  let namaByNumber = new Map();
  let route = { page: 'home' };
  let filter = 'all';
  let loading = false;
  let loadFailed = false;
  let dialogTrigger = null;

  function loadSettings() {
    try {
      const previous = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
      const script = previous.script || localStorage.getItem('ls_script');
      const theme = previous.theme || localStorage.getItem('ls_theme');
      if (Object.hasOwn(LANG, script)) state.script = script;
      if (['sandhya', 'sandstone'].includes(theme)) state.theme = theme;
      const fontScale = Number(previous.fontScale);
      if (fontScale >= 0.85 && fontScale <= 1.35) state.fontScale = fontScale;
      for (const key of ['sandhi', 'dualScript', 'hasChanted', 'partCards']) {
        if (typeof previous[key] === 'boolean') state[key] = previous[key];
      }
      if (Array.isArray(previous.bookmarks)) {
        state.bookmarks = [...new Set(previous.bookmarks.filter(id => typeof id === 'string'))];
      }
      const place = [previous.chantId, previous.activeVerseId].find(id => typeof id === 'string');
      if (place) state.chantId = place;
      if (!Object.hasOwn(previous, 'hasChanted') && place && place !== 'D1') state.hasChanted = true;
    } catch (error) {
      if (!(error instanceof SyntaxError)) $('storageBanner').hidden = false;
    }
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      $('storageBanner').hidden = false;
    }
  }

  function applySettings() {
    document.documentElement.dataset.theme = state.theme;
    document.documentElement.style.setProperty('--reading-scale', state.fontScale);
    paintStatusBar();
    for (const input of document.querySelectorAll('[data-setting]')) {
      const value = state[input.dataset.setting];
      if (input.type === 'checkbox') input.checked = value;
      else input.value = value;
    }
  }

  /* The bar above the page takes the colour of what is under it: the sky, or the paper. */
  function paintStatusBar() {
    const sky = route.page === 'listen' ? Scene.SKY.night : ['home', 'durga'].includes(route.page) && Scene.SKY[Scene.hour()];
    const dark = Boolean(sky) || state.theme === 'sandhya';
    const color = sky || (dark ? '#0e0c0a' : '#f5eedf');
    document.querySelector('meta[name="theme-color"]').content = color;
    const statusBar = window.Capacitor?.Plugins?.StatusBar;
    statusBar?.setBackgroundColor({ color }).catch(() => {});
    statusBar?.setStyle({ style: dark ? 'DARK' : 'LIGHT' }).catch(() => {});
  }

  function icon(name, className = 'icon') {
    return '<svg class="' + className + '" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  }

  function escape(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function indic(text, script = state.script, tag = 'span', className = '') {
    return '<' + tag + ' class="script script-' + script + ' ' + className + '" lang="' + LANG[script] + '">' +
      escape(text).replace(/ (?=[।॥|‖])/g, '&nbsp;') + '</' + tag + '>';
  }

  function fold(text) {
    return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  function passageTitle(verse) {
    if (verse.category === 'dhyanam') return verse.sloka;
    if (verse.sloka === '182a') return 'Śloka 182';
    if (verse.sloka === '182b') return 'Concluding couplet';
    return (verse.sloka.includes('–') ? 'Ślokas ' : 'Śloka ') + verse.sloka;
  }

  function passageRange(verse) {
    if (!verse.namaRange) return 'Contemplation';
    const [first, last] = verse.namaRange;
    return first === last ? 'Nāma ' + first : 'Nāmas ' + first + '–' + last;
  }

  // Every way into a text is the one recitation screen.
  function parseRoute() {
    const hash = location.hash.slice(1);
    if (['saved', 'dhyanam', 'namas'].includes(hash)) return { page: 'library', filter: hash };
    if (hash === 'learn') return { page: 'library', filter: 'names' };
    if (hash === 'guide') return { page: 'guide' };
    if (hash === 'durga') return { page: 'durga' };
    const name = /^n(\d+)$/i.exec(hash);
    if (name) return { page: 'library', filter: 'names', name: Number(name[1]) };
    const durga = /^(?:listen\/)?durga\/([0-9]|1[0-3])(?:\/(\d+))?$/.exec(hash);
    if (durga) return { page: 'listen', work: 'durga', chapter: Number(durga[1]), passage: durga[2] };
    // Older links (#chant, #practice, #lalita) and bookmarks keep working.
    const lalita = /^(?:(?:listen\/)?lalita|chant(?:\/text)?|practice|learn)(?:\/([sd]\d+[ab]?))?$/i.exec(hash) ||
      /^([sd]\d+[ab]?)$/i.exec(hash);
    if (lalita) return { page: 'listen', work: 'lalita', passage: lalita[1]?.toUpperCase() };
    return { page: 'home' };
  }

  function updateResume() {
    const listened = stage.last();
    const verse = state.hasChanted && verseById.get(state.chantId);
    const href = listened?.hash || '#listen/lalita/' + (verse ? verse.id : 'D1');
    $('continue').href = href;
    $('continueKicker').textContent = listened || verse ? 'Continue' : 'Begin';
    $('continueTitle').textContent = listened ? listened.label : verse ? passageTitle(verse) : 'Dhyānam';
    // The ribbons show each text to scale, with a mark at the place you last stopped.
    const lalitaAt = verses.indexOf(verse);
    const chapter = devi.last(), mantra = chapter && stage.place('durga/' + chapter);
    const sapta = stage.place('durga/0');
    const places = {
      lalita: verse && lalitaAt >= 0 ? Scene.position('lalita', { index: lalitaAt }) : null,
      durga: mantra ? Scene.position('durga', { chapter, passage: Number(mantra) }) : null,
      sapta: sapta ? Scene.position('sapta', { index: Number(sapta) - 1 }) : null,
    };
    for (const slot of document.querySelectorAll('[data-ribbon]')) slot.innerHTML = Scene.ribbon(slot.dataset.ribbon, places[slot.dataset.ribbon]);
    $('lalitaDetail').textContent = places.lalita === null ? 'Dhyānam and 182 ślokas' : 'You are at ' + passageTitle(verse);
    $('durgaDetail').textContent = places.durga === null ? '13 chapters, 700 mantras' : 'You are at chapter ' + chapter + ', mantra ' + mantra;
    $('saptaDetail').textContent = places.sapta === null ? 'Seven verses' : 'You are at verse ' + sapta;
  }

  function renderPage() {
    document.body.dataset.page = route.page;
    paintStatusBar();
    const requiresData = route.page === 'library';
    for (const page of ['home', 'durga', 'library', 'guide']) {
      $(page).hidden = route.page !== page || (requiresData && !verses.length);
    }
    $('loadStatus').hidden = !requiresData || Boolean(verses.length);
    $('loadMessage').textContent = loadFailed ? 'The text could not be loaded. Please try again.' : 'Loading the stotram…';
    $('retryLoad').hidden = !loadFailed;
    const active = route.page === 'library' ? 'learn' : route.page === 'guide' ? 'home' : route.page;
    $('searchButton').hidden = route.page === 'durga';
    devi.show(route);
    if (route.page === 'listen') stage.show(route);
    else stage.hide();
    for (const link of document.querySelectorAll('[data-nav]')) {
      if (link.dataset.nav === active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    updateResume();
    if (route.page === 'library' && verses.length) renderLibrary();
  }

  function navigate(moveFocus = false) {
    route = parseRoute();
    if (route.page === 'library') filter = route.filter || 'all';
    renderPage();
    if (route.page === 'listen') return;
    // The remote needs a focused control once the new page has settled.
    requestAnimationFrame(() => stage.focusFirst());
    if (!moveFocus) return;
    window.scrollTo(0, 0);
    if (route.name && namaByNumber.has(route.name)) openMeaning(route.name, $('mainContent'));
    else $('mainContent').focus({ preventScroll: true });
  }

  function passageRows(versesToShow, query) {
    const term = fold(query.trim());
    const nameNumber = /^(?:#|n(?:ama\s*)?)(\d{1,4})$/i.exec(term);
    if (nameNumber) {
      const result = namaByNumber.get(Number(nameNumber[1]));
      return result && versesToShow.includes(result.verse) ? [{ ...result }] : [];
    }
    const verseNumber = /^(?:(?:verse|sloka|shloka)\s*)?(\d{1,3})$/.exec(term);
    if (verseNumber) {
      const number = Number(verseNumber[1]);
      return versesToShow.filter(verse => {
        if (verse.category !== 'namas') return false;
        const parts = verse.sloka.match(/\d+/g).map(Number);
        return number >= parts[0] && number <= parts.at(-1);
      }).map(verse => ({ verse }));
    }
    const tokens = term.split(/\s+/);
    return versesToShow.flatMap(verse => {
      if (!term) return [{ verse }];
      const names = verse.namas.filter(name => name.n && tokens.every(token => name.search.includes(token)));
      if (names.length) return names.map(name => ({ verse, name }));
      return tokens.every(token => verse.search.includes(token)) ? [{ verse }] : [];
    });
  }

  function rowContent(verse, name) {
    const meta = name ? 'Nāma ' + name.n + ' · ' + passageTitle(verse) : passageTitle(verse) + ' · ' + passageRange(verse);
    const text = name ? name.scripts[state.script] : verse.scripts[state.script].split('\n')[0];
    const gloss = name?.gloss;
    return '<span class="row-text"><span class="row-meta">' + escape(meta) + '</span>' +
      indic(text) + (gloss ? '<span class="row-gloss">' + escape(gloss) + '</span>' : '') + '</span>' +
      (state.bookmarks.includes(verse.id) ? icon('bookmark', 'icon row-saved') : '') + icon('arrow', 'icon row-arrow');
  }

  function renderLibrary() {
    const query = $('learnSearch').value;
    const subset = verses.filter(verse => filter === 'all' ||
      (filter === 'saved' ? state.bookmarks.includes(verse.id) : verse.category === filter));
    const term = fold(query.trim());
    const number = /^(?:#|n(?:ama\s*)?)?(\d+)$/i.exec(term);
    const tokens = term.split(/\s+/);
    const rows = filter === 'names'
      ? [...namaByNumber.values()].filter(({ name }) => number
        ? Number(number[1]) === name.n
        : tokens.every(token => name.search.includes(token)))
      : passageRows(subset, query);
    $('learnSearch').placeholder = filter === 'names' ? 'Search by name, meaning or number' : 'Search verses, meanings or #name';
    for (const button of document.querySelectorAll('[data-filter]')) {
      button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
    }
    $('libraryList').innerHTML = rows.length ? rows.map(({ verse, name }) => filter === 'names'
      ? '<button type="button" class="index-row" data-meaning="' + name.n + '">' + rowContent(verse, name) + '</button>'
      : '<a class="index-row" href="#listen/lalita/' + escape(verse.id) + '">' + rowContent(verse, name) + '</a>').join('') :
      '<p class="empty-state">' + (filter === 'saved' && !query ? 'Use Save on any verse to keep it here.' : 'No matches. Try a different spelling, a verse number, or # followed by a name number.') + '</p>';
  }

  function renderJump() {
    if (!verses.length) {
      $('jumpList').textContent = loadFailed ? 'The verse index is unavailable. Try reloading the text.' : 'Loading the verse index…';
      return;
    }
    const rows = passageRows(verses, $('jumpSearch').value);
    $('jumpList').innerHTML = rows.length ? rows.map(({ verse, name }) =>
      '<button type="button" class="index-row" data-jump="' + escape(verse.id) + '">' + rowContent(verse, name) + '</button>').join('') :
      '<p class="empty-state">No matching verses or names.</p>';
  }

  function wordList(name) {
    return '<dl class="word-list">' + name.words.map(word => '<div><dt>' + indic(word[state.script]) +
      '</dt><dd>' + escape(word.gloss) + '</dd></div>').join('') + '</dl>';
  }

  function openMeaning(number, trigger) {
    const entry = namaByNumber.get(Number(number));
    if (!entry) return;
    const { name, verse } = entry;
    const parts = name.sandhi[state.script];
    $('meaningNumber').textContent = 'Nāma ' + name.n + ' · ' + passageTitle(verse);
    $('meaningTitle').innerHTML = indic(name.scripts[state.script]);
    $('meaningBody').innerHTML = '<p class="meaning-gloss">' + escape(name.gloss) + '</p><p>' +
      escape(name.meaning) + '</p>' + (state.sandhi && parts.length > 1
        ? '<p class="word-breaks">' + indic(parts.join(' · ')) + '</p>' : '') + wordList(name) +
        (route.page === 'library' ? '<a class="text-link" href="#listen/lalita/' + escape(verse.id) + '">Open ' +
          escape(passageTitle(verse)) + icon('arrow') + '</a>' : '');
    openDialog('meaningDialog', trigger);
  }

  function openDialog(id, trigger) {
    const dialog = $(id);
    if (document.querySelector('dialog[open]')) return;
    dialogTrigger = trigger || document.activeElement;
    if (id === 'indexDialog') {
      $('jumpSearch').value = '';
      renderJump();
      $('jumpList').scrollTop = 0;
    }
    dialog.showModal();
  }

  async function loadDataset() {
    if (loading) return;
    loading = true;
    loadFailed = false;
    renderPage();
    try {
      const response = await fetch('./data/verses.json');
      if (!response.ok) throw new Error('Dataset unavailable');
      const { verses: items } = await response.json();
      if (!Array.isArray(items) || !items.length) throw new Error('Dataset empty');
      for (const verse of items) {
        verse.search = fold([verse.id, verse.label, verse.meaning, verse.sandhiDisplay.iast, ...Object.values(verse.scripts)].join(' '));
        for (const name of verse.namas) {
          name.search = fold([name.gloss, name.meaning, name.sandhi.iast.join(''), ...Object.values(name.scripts)].join(' '));
          if (name.n) namaByNumber.set(name.n, { name, verse });
        }
      }
      verses = items;
      verseById = new Map(verses.map(verse => [verse.id, verse]));
      if (!verseById.has(state.chantId)) state.chantId = 'D1';
      navigate(Boolean(route.name));
      if ($('indexDialog').open) renderJump();
    } catch {
      loadFailed = true;
      renderPage();
      if ($('indexDialog').open) renderJump();
    } finally {
      loading = false;
    }
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) {
      const anchor = event.target.closest('a[href^="#"]');
      if (anchor && anchor.hash === location.hash && anchor.getAttribute('href') !== '#mainContent') {
        navigate(true);
      }
      return;
    }
    const { dialog, close, jump, meaning, filter: selectedFilter } = button.dataset;
    if (meaning) openMeaning(meaning, button);
    if (dialog) openDialog(dialog, button);
    if (close !== undefined) button.closest('dialog').close();
    if (selectedFilter) {
      filter = selectedFilter;
      renderLibrary();
    }
    if (jump) {
      $('indexDialog').close('jump');
      location.hash = 'listen/lalita/' + jump;
    }
  });

  document.addEventListener('change', event => {
    const input = event.target.closest('[data-setting]');
    if (!input) return;
    state[input.dataset.setting] = input.type === 'checkbox' ? input.checked : input.type === 'range' ? Number(input.value) : input.value;
    applySettings();
    persist();
    renderPage();
  });

  document.addEventListener('keydown', event => {
    if (route.page === 'listen') return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openDialog('indexDialog');
    }
    if (event.key === 'Enter' && event.target === $('jumpSearch')) {
      $('jumpList').querySelector('button')?.click();
    }
  });

  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) {
        dialog.close();
      }
    });
    dialog.addEventListener('close', () => {
      if (!['jump', 'route-change'].includes(dialog.returnValue)) dialogTrigger?.focus();
      dialog.returnValue = '';
    });
  }
  $('learnSearch').addEventListener('input', renderLibrary);
  $('jumpSearch').addEventListener('input', renderJump);
  $('retryLoad').addEventListener('click', loadDataset);
  $('skipLink').addEventListener('click', event => {
    event.preventDefault();
    $('mainContent').focus();
  });
  window.addEventListener('hashchange', () => {
    if ($('meaningDialog').open) $('meaningDialog').close('route-change');
    navigate(true);
  });

  const devi = createDeviReader({ icon, escape });
  const stage = window.createListenStage({
    icon, indic, escape, passageTitle, devi,
    getVerses: () => verses, getSettings: () => state,
    lalita: {
      place: () => (state.hasChanted ? state.chantId : null),
      remember(id) { state.chantId = id; state.hasChanted = true; persist(); },
      isSaved: id => state.bookmarks.includes(id),
      toggleSave(id) {
        state.bookmarks = state.bookmarks.includes(id) ? state.bookmarks.filter(item => item !== id) : [...state.bookmarks, id];
        persist();
      },
    },
  });
  const sky = document.querySelector('[data-scene="lalita"]');
  sky.insertAdjacentHTML('afterbegin', Scene.stars + Scene.river());
  sky.insertAdjacentHTML('beforeend', Scene.ghat(34, 332));
  const setHour = () => { for (const item of document.querySelectorAll('.sky')) item.dataset.hour = Scene.hour(); };
  setHour();
  document.addEventListener('visibilitychange', setHour);
  loadSettings();
  applySettings();
  navigate();
  loadDataset();

  if ('serviceWorker' in navigator && !native) {
    $('installArea').hidden = false;
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    $('installHelp').hidden = standalone || !(/iPhone|iPad/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
    window.addEventListener('beforeinstallprompt', event => {
      event.preventDefault();
      $('installApp').hidden = false;
      $('installApp').onclick = async () => {
        $('installApp').hidden = true;
        await event.prompt();
      };
    });
    window.addEventListener('appinstalled', () => { $('installApp').hidden = true; });
    window.addEventListener('load', async () => {
      try {
        const registration = await navigator.serviceWorker.register('./sw.js');
        registration.installing?.addEventListener('statechange', event => {
          if (event.target.state === 'redundant' && !registration.active) {
            $('offlineStatus').textContent = 'Offline setup failed. Check storage and reload.';
          }
        });
        await navigator.serviceWorker.ready;
        $('offlineStatus').textContent = 'All texts, the opening of Lalitā and Saptaślokī are on this device. You can keep Durgā chapter recordings from the Durgā page.';
      } catch {
        $('offlineStatus').textContent = 'Offline storage is unavailable in this browser.';
      }
    });
  }
})();
