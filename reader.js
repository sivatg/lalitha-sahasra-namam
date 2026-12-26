(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const STORAGE_KEY = 'ls_state_v1';
  const LANG = { dev: 'sa', iast: 'sa-Latn', tam: 'ta', tel: 'te' };
  const SAMPLE = { dev: 'श्रीमाता श्रीमहाराज्ञी', iast: 'śrīmātā śrīmahārājñī', tam: 'ஸ்ரீமாதா ஸ்ரீமஹாராஜ்ஞீ', tel: 'శ్రీమాతా శ్రీమహారాజ్ఞీ' };
  const OPENING = {
    lalita: { dev: 'श्रीमात्रे नमः', iast: 'śrīmātre namaḥ', tam: 'ஸ்ரீமாத்ரே நமஃ', tel: 'శ్రీమాత్రే నమః' },
    durga: { dev: 'या देवी सर्वभूतेषु', iast: 'yā devī sarvabhūteṣu', tam: 'யா தே³வீ ஸர்வபூ⁴தேஷு', tel: 'యా దేవీ సర్వభూతేషు' },
  };
  // How each choice is named: in its own letters on the button, and in words people use.
  const SCRIPTS = [['tam', 'Tamil', 'தமிழ்'], ['dev', 'Devanagari', 'Sanskrit and Hindi letters'], ['tel', 'Telugu', 'తెలుగు'], ['iast', 'English letters', 'With marks for the sounds (IAST)']];
  const SCRIPT_NAME = { tam: 'தமிழ்', dev: 'देवनागरी', tel: 'తెలుగు', iast: 'English' };
  const SCRIPT_SAMPLE = { dev: 'श्रीमाता', iast: 'śrīmātā', tam: 'ஸ்ரீமாதா', tel: 'శ్రీమాతా' };
  const native = window.Capacitor?.isNativePlatform?.();
  const onTv = () => document.documentElement.classList.contains('tv');
  // Most readers of this app read Tamil. A script chosen in the Aa menu is kept.
  const defaults = { script: 'tam', theme: 'sandhya', fontScale: 1, sandhi: true, dualScript: false, partCards: true, bells: true, pitch: 'F', tanpura: .5, bhagas: false, bhagasAsked: false, labels: 'script' };
  const state = { ...defaults, bookmarks: [], chantId: 'D1', hasChanted: false };
  let verses = [];
  let bhagas = []; // the Pūrva Bhāga and Uttara Bhāga, chanted only by those who choose them
  let verseById = new Map();
  let namaByNumber = new Map();
  let route = { page: 'home' };
  let filter = 'all';
  let loading = false;
  let loadFailed = false;
  let dialogTrigger = null;
  let durgaDown = false;
  let cameFrom = ''; // the row a passage was opened from, to come back to

  function loadSettings() {
    try {
      const previous = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
      const script = previous.script || localStorage.getItem('ls_script');
      const theme = previous.theme || localStorage.getItem('ls_theme');
      if (Object.hasOwn(LANG, script)) state.script = script;
      if (['sandhya', 'sandstone'].includes(theme)) state.theme = theme;
      if (Object.hasOwn(Tanpura.PITCHES, previous.pitch)) state.pitch = previous.pitch;
      if (previous.labels === 'en') state.labels = 'en';
      if (previous.tanpura >= 0 && previous.tanpura <= 1) state.tanpura = Number(previous.tanpura);
      const fontScale = Number(previous.fontScale);
      if (fontScale >= 0.85 && fontScale <= 1.35) state.fontScale = fontScale;
      for (const key of ['sandhi', 'dualScript', 'hasChanted', 'partCards', 'bells', 'bhagas', 'bhagasAsked']) {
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

  /** The words over the painting on Home and the Durgā page, in the chosen script. */
  function paintOpenings() {
    for (const slot of document.querySelectorAll('[data-opening]')) slot.innerHTML = indic(OPENING[slot.dataset.opening][state.script]);
  }

  function setScript(script) {
    state.script = script;
    applySettings();
    persist();
    renderPage();
  }

  function paintScripts() {
    for (const slot of document.querySelectorAll('[data-script-name]')) slot.innerHTML = indic(SCRIPT_NAME[state.script]);
    for (const group of document.querySelectorAll('[data-script-choices]')) {
      group.innerHTML ||= SCRIPTS.map(([id, name, note]) => '<button type="button" role="radio" class="script-choice" data-script="' + id + '">' +
        indic(SCRIPT_SAMPLE[id], id) + '<span><b>' + name + '</b><small>' + note + '</small></span></button>').join('');
      for (const choice of group.children) choice.setAttribute('aria-checked', choice.dataset.script === state.script);
    }
  }

  function applySettings() {
    Words.use(state.labels, state.script);
    $('labelsRow').hidden = state.script !== 'tam';
    paintScripts();
    Practice.render();
    Bell.allow(state.bells);
    Tanpura.setVolume(state.tanpura);
    paintOpenings();
    document.documentElement.dataset.theme = state.theme;
    document.documentElement.style.setProperty('--reading-scale', state.fontScale);
    paintStatusBar();
    $('sample').innerHTML = indic(SAMPLE[state.script]) + (state.dualScript && state.script !== 'iast' ? indic(SAMPLE.iast, 'iast', 'span', 'companion') : '');
    for (const input of document.querySelectorAll('[data-setting]')) {
      const value = state[input.dataset.setting];
      if (input.type === 'checkbox') input.checked = value;
      else input.value = value;
    }
  }

  /* The bar above the page takes the colour of what is under it: the sky, or the paper. */
  function paintStatusBar() {
    const sky = route.page === 'listen' ? Scene.SKY.night : route.page === 'durga' && Scene.SKY[Scene.hour()];
    const dark = Boolean(sky) || state.theme === 'sandhya';
    const color = sky || (dark ? '#12131c' : '#f3e6c8');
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

  /* Search ignores marks and accepts everyday spellings: Mahisha, Chamunda, Shiva, Lakshmee. */
  function fold(text) {
    return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/sh/g, 's').replace(/ch/g, 'c').replace(/w/g, 'v').replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/oo/g, 'u');
  }

  function passageTitle(verse) {
    if (verse.category === 'dhyanam') return verse.sloka;
    if (verse.english) return verse.label;
    if (verse.sloka === '182a') return 'Śloka 182';
    if (verse.sloka === '182b') return 'Concluding couplet';
    return (verse.sloka.includes('–') ? 'Ślokas ' : 'Śloka ') + verse.sloka;
  }

  function passageRange(verse) {
    if (verse.english) return verse.category === 'purva' ? 'How the names came to be' : 'The fruits of chanting';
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
    const lalita = /^(?:(?:listen\/)?lalita|chant(?:\/text)?|practice|learn)(?:\/([sdpu]\d+[ab]?))?$/i.exec(hash) ||
      /^([sd]\d+[ab]?)$/i.exec(hash);
    if (lalita) return { page: 'listen', work: 'lalita', passage: lalita[1]?.toUpperCase() };
    return { page: 'home' };
  }

  function updateResume() {
    const listened = stage.last();
    const verse = state.hasChanted && verseById.get(state.chantId);
    const href = listened?.hash || '#listen/lalita' + (verse ? '/' + verse.id : '');
    const work = href.startsWith('#listen/durga/0') ? 'sapta' : href.startsWith('#listen/durga') ? 'durga' : 'lalita';
    // Someone who only opened a text and came back still sees the three texts, and nothing more to decide.
    const begun = Practice.begun() || Boolean(listened || verse) && !/^#listen\/(lalita(\/(D1|P1))?|durga\/0\/1|durga\/1\/1)$/i.test(href);
    const resume = begun && Boolean(listened || verse);
    document.body.classList.toggle('begun', begun);
    $('continue').href = href;
    $('continue').hidden = !resume;
    const card = document.querySelector('.folio[data-work="' + work + '"]');
    $('continueTitle').textContent = card.querySelector('b').textContent;
    $('continueArt').src = card.querySelector('img').getAttribute('src');
    // "Lalitā, śloka 3" is said here without the title above it. A chapter keeps its number.
    const at = listened ? work === 'durga' ? listened.label : listened.label.replace(/^[^,]*, /, '') : verse ? passageTitle(verse) : 'Dhyānam 1';
    $('continueNote').textContent = T('You are at {place}', { place: Words.place(at) });
    $('doorsRoom').src = './art/room-' + (href.includes('durga') ? 'durga' : 'lalita') + '.webp'; // whose Pūjāgṛha the door opens on
    for (const row of document.querySelectorAll('.folio')) row.hidden = resume && row.dataset.work === work;
    const chapter = devi.last(), mantra = chapter && stage.place('durga/' + chapter), sapta = stage.place('durga/0');
    const here = place => T('You are at {place}', { place: Words.place(place) });
    // On TV what it is and how long it lasts have a line each, the time smaller and beside a clock. folio.css shows one form.
    const detail = (id, whole, what, more, clock) => {
      if (!what) { $(id).textContent = whole; return; }
      $(id).innerHTML = '<span class="in-one">' + escape(whole) + '</span><span class="in-two">' + escape(what) + '</span><span class="lasts">' + (clock ? '<svg class="icon" aria-hidden="true"><use href="#i-clock"></use></svg>' : '') + escape(more) + '</span>';
    };
    // The length is shown once the whole hymn has a recording.
    const sung = Object.values(window.lalitaRecitationCues || {});
    const minutes = sung.length && sung.length === verses.length ? Math.round(sung.at(-1).at(-1) / 60) : 0;
    if (begun && verse) detail('lalitaDetail', here(passageTitle(verse)));
    else if (minutes) detail('lalitaDetail', T('The thousand names, {n} minutes', { n: minutes }), T('The thousand names'), T('{n} minutes', { n: minutes }), true);
    else detail('lalitaDetail', T('The thousand names'));
    if (begun && sapta && sapta !== '1') detail('saptaDetail', here('Verse ' + sapta));
    else detail('saptaDetail', T('Seven verses, about a minute'), T('Seven verses'), T('About a minute'), true);
    if (mantra) detail('durgaDetail', here('Chapter ' + chapter + ', mantra ' + mantra));
    else detail('durgaDetail', T('Thirteen chapters, one at a time'), T('Thirteen chapters'), T('One at a time'));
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
    const active = ['library', 'guide'].includes(route.page) ? 'learn' : route.page === 'durga' ? 'home' : route.page;
    let settled = devi.show(route);
    if (route.page === 'listen') settled = stage.show(route);
    else stage.hide();
    for (const link of document.querySelectorAll('[data-nav]')) {
      if (link.dataset.nav === active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    paintOpenings();
    updateResume();
    if (route.page === 'library' && verses.length) renderLibrary();
    return settled;
  }

  function navigate(moveFocus = false) {
    const before = route.page;
    route = parseRoute();
    if (before !== 'listen') cameFrom = route.page === 'listen' ? cameFrom : '';
    if (route.page === 'library') filter = route.filter || 'all';
    const settled = renderPage();
    arrive(moveFocus, settled);
    return settled;
  }

  function arrive(moveFocus, settled) {
    if (route.page === 'listen') return;
    const row = cameFrom && [...document.querySelectorAll('main a[href="' + cameFrom + '"]')].find(link => link.getClientRects().length);
    cameFrom = '';
    // The remote needs a focused control once the new page has settled.
    Promise.resolve(settled).catch(() => {}).then(() => requestAnimationFrame(() => { if (route.page !== 'library' || verses.length || loadFailed) stage.focusFirst(); })); // the names are still coming
    if (!moveFocus) return;
    window.scrollTo(0, 0);
    if (row) { row.scrollIntoView({ block: 'center' }); row.focus({ preventScroll: true }); return; }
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

  // A Durgā chapter or passage, as a row like the Lalitā ones.
  function durgaRow(item, tag, target) {
    const text = item.title ? '<span class="row-title">' + escape(item.title) + '</span>' : indic(item.scripts[state.script].split('\n')[0]);
    return '<' + tag + ' class="index-row" ' + target + '="' + escape(item.hash) + '"><span class="row-text"><span class="row-meta">' +
      escape(item.meta) + '</span>' + text + '</span>' + icon('arrow', 'icon row-arrow') + '</' + tag.split(' ')[0] + '>';
  }

  function renderLibrary() {
    const query = $('learnSearch').value;
    const subset = (filter === 'saved' ? [...verses, ...bhagas] : verses).filter(verse => filter === 'all' ||
      (filter === 'saved' ? state.bookmarks.includes(verse.id) : verse.category === filter));
    const term = fold(query.trim());
    const number = /^(?:#|n(?:ama\s*)?)?(\d+)$/i.exec(term);
    const tokens = term.split(/\s+/);
    const rows = filter === 'names'
      ? [...namaByNumber.values()].filter(({ name }) => number
        ? Number(number[1]) === name.n
        : tokens.every(token => name.search.includes(token)))
      : passageRows(subset, query);
    $('learnSearch').placeholder = T(filter === 'names' ? 'Search by name, meaning or number' : 'Search verses, meanings or #name');
    if (onTv()) $('learnSearch').placeholder = T('Press OK to search by name or number');
    // A thousand rows are too many to walk through.
    $('nameJumps').hidden = filter !== 'names' || Boolean(query);
    for (const button of document.querySelectorAll('[data-filter]')) {
      button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
    }
    const tokensIn = item => tokens.every(token => fold(item.meta + ' ' + Object.values(item.scripts).join(' ')).includes(token));
    if (filter === 'saved' && devi.hasMarks()) devi.load().then(() => {
      if (filter !== 'saved' || $('learnSearch').value !== query) return;
      const marked = devi.marked().filter(tokensIn).map(item => durgaRow(item, 'a', 'href')).join('');
      if (!marked) return;
      if (!rows.length) $('libraryList').textContent = '';
      $('libraryList').insertAdjacentHTML('beforeend', marked);
    }).catch(() => {});
    $('libraryList').innerHTML = rows.length ? rows.map(({ verse, name }) => filter === 'names'
      ? '<button type="button" class="index-row" data-meaning="' + name.n + '">' + rowContent(verse, name) + '</button>'
      : '<a class="index-row" href="#listen/lalita/' + escape(verse.id) + '">' + rowContent(verse, name) + '</a>').join('') :
      '<p class="empty-state">' + (filter === 'saved' && !query ? 'Use Save on any passage to keep it here.' : 'No matches. Try a different spelling, a verse number, or # followed by a name number.') + '</p>';
  }

  function renderJump() {
    if (!verses.length) {
      $('jumpList').textContent = loadFailed ? 'The verse index is unavailable. Try reloading the text.' : 'Loading the verse index…';
      return;
    }
    const query = $('jumpSearch').value.trim();
    // "4.12" can only be a Durgā chapter and mantra.
    const rows = /^\d+[\s.:/]+\d+$/.test(query) ? [] : passageRows(verses, query);
    const durga = devi.find(query);
    const group = (title, items) => items.length ? '<h3>' + title + '<small>' + items.length + '</small></h3>' + items.join('') : '';
    const lalita = group('Lalitā', rows.map(({ verse, name }) =>
      '<button type="button" class="index-row" ' + (name ? 'data-meaning="' + name.n + '"' : 'data-jump="#listen/lalita/' + escape(verse.id) + '"') + '>' + rowContent(verse, name) + '</button>'));
    const both = [group('Durgā', durga.map(item => durgaRow(item, 'button type="button"', 'data-jump')))];
    // With nothing typed, the 14 chapters come before the 183 passages.
    if (query) both.unshift(lalita); else both.push(lalita);
    const start = query ? '' : '<div class="jump-try" role="group" aria-label="Examples"><span>Try</span>' + ['Mahisha', 'lotus', 'śloka 12', '4.12', '#1000'].map(text => '<button type="button" class="button" data-try="' + text + '">' + text + '</button>').join('') + '</div>';
    const missing = durgaDown ? '<p class="empty-state">Durgā could not be searched. Check the connection and open this again.</p>' : '';
    $('jumpList').innerHTML = start + missing + both.join('') || '<p class="empty-state">Nothing found. Try another spelling, a śloka number, 4.12 for a Durgā mantra, or #1000 for a name.</p>';
  }

  function wordList(name) {
    return '<dl class="word-list">' + name.words.map(word => '<div><dt>' + indic(word[state.script]) +
      '</dt><dd>' + escape(word.gloss) + '</dd></div>').join('') + '</dl>';
  }

  let openName = 0;

  function fillMeaning(number) {
    const entry = namaByNumber.get(Number(number));
    if (!entry) return false;
    openName = Number(number);
    for (const button of document.querySelectorAll('[data-name-step]')) {
      const next = namaByNumber.get(openName + Number(button.dataset.nameStep));
      // Not "disabled": that would drop the keyboard focus at the first and last name.
      button.setAttribute('aria-disabled', String(!next));
    }
    const { name, verse } = entry;
    const parts = name.sandhi[state.script];
    $('meaningNumber').textContent = 'Nāma ' + name.n + ' · ' + passageTitle(verse);
    $('meaningTitle').innerHTML = indic(name.scripts[state.script]);
    $('meaningBody').innerHTML = '<p class="meaning-gloss">' + escape(name.gloss) + '</p><p class="credit">Translation: R. Ananthakrishna Sastry, 1925</p>' +
        (route.page !== 'listen' ? '<a class="text-link" href="#listen/lalita/' + escape(verse.id) + '">Open ' +
          escape(passageTitle(verse)) + icon('arrow') + '</a>' : '') + (state.sandhi && parts.length > 1
        ? '<p class="word-breaks">' + indic(parts.join(' · ')) + '</p>' : '') + wordList(name) + '<p class="credit">Word notes: compiled by Uma Nagaswamy</p>';
    $('meaningDialog').scrollTop = 0;
    return true;
  }

  function openMeaning(number, trigger) {
    if (fillMeaning(number)) openDialog('meaningDialog', trigger);
  }

  function openDialog(id, trigger) {
    const dialog = $(id);
    if (document.querySelector('dialog[open]')) return;
    dialogTrigger = trigger || document.activeElement;
    if (id === 'indexDialog') {
      $('jumpSearch').value = '';
      renderJump();
      $('jumpList').scrollTop = 0;
      devi.load().then(() => { durgaDown = false; if (dialog.open) renderJump(); }).catch(() => { durgaDown = true; if (dialog.open) renderJump(); });
    }
    dialog.showModal();
    if (id === 'scriptDialog') dialog.querySelector('[aria-checked="true"]').focus();
  }

  async function loadDataset() {
    if (loading) return;
    loading = true;
    loadFailed = false;
    renderPage();
    try {
      // Without the two outer parts the hymn is still whole, so their absence stops nothing.
      const outer = fetch('./data/bhaga.json').then(response => response.ok ? response.json() : []).catch(() => []);
      const response = await fetch('./data/verses.json');
      if (!response.ok) throw new Error('Dataset unavailable');
      const { verses: items } = await response.json();
      if (!Array.isArray(items) || !items.length) throw new Error('Dataset empty');
      for (const verse of items) {
        verse.search = fold([verse.id, verse.label, verse.meaning, verse.sandhiDisplay.iast, ...Object.values(verse.scripts)].join(' '));
        for (const name of verse.namas) {
          name.search = fold([name.gloss, name.sandhi.iast.join(''), ...Object.values(name.scripts)].join(' '));
          if (name.n) namaByNumber.set(name.n, { name, verse });
        }
      }
      bhagas = (await outer).map(verse => ({ ...verse, namas: [], search: fold([verse.id, verse.label, verse.english.text, ...Object.values(verse.scripts)].join(' ')) }));
      verses = items;
      verseById = new Map(verses.map(verse => [verse.id, verse]));
      if (!verseById.has(state.chantId)) state.chantId = 'D1';
      navigate(Boolean(route.name));
      if ($('indexDialog').open) renderJump();
    } catch {
      loadFailed = true;
      renderPage();
      if (route.page === 'library') stage.focusFirst();
      if ($('indexDialog').open) renderJump();
    } finally {
      loading = false;
    }
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) {
      const anchor = event.target.closest('a[href^="#"]');
      // Pages of the menu take each other's place, so Back goes Home and not through every page looked at.
      if (anchor?.closest('.primary-nav') && !['home', 'listen'].includes(route.page) && !anchor.hash.startsWith('#listen') && anchor.hash !== location.hash) {
        event.preventDefault();
        location.replace(anchor.hash);
        return;
      }
      if (anchor?.closest('main') && anchor.hash.startsWith('#listen')) cameFrom = anchor.getAttribute('href');
      if (anchor && anchor.hash === location.hash && anchor.getAttribute('href') !== '#mainContent') {
        navigate(true);
      }
      return;
    }
    if (button.dataset.script) {
      setScript(button.dataset.script);
      Bell.strike();
      // Chosen: go back to the text, which has already changed behind.
      if (button.closest('#scriptDialog')) setTimeout(() => $('scriptDialog').close(), 260);
      return;
    }
    if (button.id === 'openPractice') { $('settingsDialog').close('jump'); $('todayOpen').click(); return; }
    if (button.id === 'openWelcome') { $('settingsDialog').close('jump'); welcome({ again: true }); return; }
    if (button.id === 'openDoors') { welcome({ visit: true }); return; }
    const { dialog, close, jump, meaning, nameStep, filter: selectedFilter } = button.dataset;
    if (nameStep) fillMeaning(openName + Number(nameStep));
    if (meaning) {
      // A name found by searching opens on its own sheet, with the way to its verse.
      if (button.closest('#indexDialog')) { $('indexDialog').close('jump'); openMeaning(meaning, $('searchButton')); }
      else openMeaning(meaning, button);
    }
    if (button.dataset.from) {
      const row = $('libraryList').querySelector('[data-meaning="' + button.dataset.from + '"]');
      row.scrollIntoView({ block: 'center' });
      row.focus({ preventScroll: true });
      // The rows above take their real height only now, so it is found once more.
      requestAnimationFrame(() => row.scrollIntoView({ block: 'center' }));
    }
    if (button.dataset.try) { $('jumpSearch').value = button.dataset.try; renderJump(); $('jumpList').querySelector('.index-row')?.focus(); }
    if (dialog) openDialog(dialog, button);
    if (close !== undefined) button.closest('dialog').close();
    if (selectedFilter) {
      filter = selectedFilter;
      renderLibrary();
    }
    if (jump) {
      $('indexDialog').close('jump');
      location.hash = jump;
    }
  });

  // The sample follows the slider while it moves.
  document.addEventListener('input', event => {
    if (event.target.dataset.setting === 'tanpura') Tanpura.setVolume(Number(event.target.value));
    if (event.target.dataset.setting !== 'fontScale') return;
    document.documentElement.style.setProperty('--reading-scale', event.target.value);
  });

  document.addEventListener('change', event => {
    const input = event.target.closest('[data-setting]');
    if (!input) return;
    state[input.dataset.setting] = input.type === 'checkbox' ? input.checked : input.type === 'range' ? Number(input.value) : input.value;
    if (input.dataset.setting === 'bhagas') state.bhagasAsked = true;
    applySettings();
    persist();
    if (input.dataset.setting === 'pitch' && Tanpura.isOn()) Tanpura.start(state.pitch);
    renderPage();
  });

  $('meaningDialog').addEventListener('keydown', event => {
    if (document.documentElement.classList.contains('tv') || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    fillMeaning(openName + (event.key === 'ArrowLeft' ? -1 : 1));
  });

  document.addEventListener('keydown', event => {
    if (route.page === 'listen') return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openDialog('indexDialog');
    }
    if (event.key === 'Enter' && event.target === $('jumpSearch')) {
      $('jumpList').querySelector('.index-row')?.click();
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
    // Behind the doors the page changes unseen.
    if (Welcome.isOpen() || Finish.isOpen()) navigate(true);
    else Ambience.transition(route, parseRoute(), () => navigate(true));
  });

  function welcome(how) {
    Welcome.open({
      scripts: SCRIPTS, script: () => state.script, setScript, sample: id => indic(SCRIPT_SAMPLE[id], id), paintOpenings,
      shrine: ShrineView.available, stayOut: () => stage.stayOut(), place: () => $('continue').hash, left() { Practice.render(); stage.focusFirst(); },
    }, how);
  }

  const devi = createDeviReader({ icon, escape, fold, paintOpenings });
  const stage = window.createListenStage({
    paintOpenings, paintScripts, textsFailed: () => loadFailed, loadTexts: loadDataset, icon, indic, escape, passageTitle, devi,
    getVerses: () => verses, getBhagas: () => bhagas, getSettings: () => state,
    chooseBhagas(on) { state.bhagas = on; state.bhagasAsked = true; applySettings(); persist(); renderPage(); },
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
  Tour.start({ stage });
  $('nameJumps').innerHTML = Array.from({ length: 10 }, (_, i) => '<button type="button" class="button" data-from="' + (i * 100 + 1) + '">' + (i * 100 + 1) + '–' + (i + 1) * 100 + '</button>').join('');
  const setTv = () => {
    $('jumpSearch').placeholder = T('Press OK to type a name, verse or chapter');
    $('learnSearch').placeholder = T('Press OK to search by name or number');
    // A website opened on a TV has no pointer and no way back, so there the sources are named, not linked.
    for (const link of document.querySelectorAll('#guide a[href^="http"]')) link.removeAttribute('href');
  };
  if (onTv()) setTv(); else document.addEventListener('tv', setTv, { once: true });
  const setHour = () => { for (const item of document.querySelectorAll('.sky')) item.dataset.hour = Scene.hour(); };
  setHour();
  document.addEventListener('visibilitychange', setHour);
  const hadState = Boolean(localStorage.getItem(STORAGE_KEY) || localStorage.getItem('devi-listen-1') || Practice.welcomed());
  loadSettings();
  applySettings();
  navigate();
  loadDataset();
  Practice.start();
  // A link straight to a passage is never held up by the welcome.
  const newcomer = !hadState;
  if (route.page === 'home' && !Practice.welcomed()) welcome();
  Updates.start(stage.busy, !newcomer);

  // The opening screen stays until the letters and the pictures in view are there, though never for long.
  const early = event => { if (!event.metaKey && !event.ctrlKey && !event.altKey && !document.querySelector('dialog[open]')) { event.preventDefault(); event.stopImmediatePropagation(); } };
  window.addEventListener('keydown', early, true); // nothing behind it can be pressed yet
  const seen = [...document.images].filter(image => image.getClientRects().length && image.getBoundingClientRect().top < innerHeight);
  Promise.race([Promise.allSettled([document.fonts.ready, ...seen.map(image => image.decode())]), new Promise(done => setTimeout(done, 3000))]).then(() => requestAnimationFrame(() => {
    window.removeEventListener('keydown', early, true);
    $('opening').classList.add('gone');
    setTimeout(() => $('opening').remove(), 300);
  }));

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
        $('offlineStatus').textContent = 'All the texts and the Saptaślokī recording are on this device. To keep the Lalitā recording, choose “Keep offline” under its verse. Durgā chapters are kept from the Durgā page.';
      } catch {
        $('offlineStatus').textContent = 'Offline storage is unavailable in this browser.';
      }
    });
  }
})();
