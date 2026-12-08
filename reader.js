(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const STORAGE_KEY = 'ls_state_v1';
  const LANG = { dev: 'sa', iast: 'sa-Latn', tam: 'ta', tel: 'te' };
  const READER_MODES = ['chant', 'practice', 'learn'];
  const native = window.Capacitor?.isNativePlatform?.();
  const defaults = {
    script: 'dev', theme: 'sandstone', fontScale: 1, speed: 1, practiceLine: 0, sandhi: true, dualScript: false,
    listeningTrack: 0, listeningTime: 0, youtubeRate: 1, listeningLight: 'night', listenFollow: true,
  };
  const state = { ...defaults, bookmarks: [], chantId: 'D1', practiceId: 'S1', learnId: 'S1', hasChanted: false, listeningTimings: {} };
  let verses = [];
  let verseById = new Map();
  let namaByNumber = new Map();
  let route = { page: 'home' };
  let filter = 'all';
  let practiceLine = 0;
  let practicePhase = 'listen';
  let recall = false;
  const PHASES = [['listen', 'Listen'], ['repeat', 'Repeat'], ['recall', 'Recall']];
  const SPEEDS = [0.65, 0.8, 1, 1.5, 2];
  const CUES = window.lalitaRecitationCues || {};
  const AUDIO_PATH = './audio/opening-verses.mp3';
  const audio = $('recitationAudio');
  let currentClip = null;
  let audioFrame = 0;
  let loop = false;
  let follow = true;
  let lastAudioLine = -1;
  let savedOnly = false;
  let loading = false;
  let loadFailed = false;
  let jumpContext = 'learn';
  let jumpSavedOnly = false;
  let dialogTrigger = null;
  let scrollTimer = 0;
  let onboardingStep = 0;
  const onboarding = $('onboardingDialog');
  const START_LABELS = { chant: 'Open Chant', practice: 'Start practicing', learn: 'Open Learn' };
  const fullRecitation = $('fullRecitationDialog');
  const ASHRAM_RECORDINGS = [
    { id: 'FShZ6fCUcyw', label: 'Full stotram' },
    { id: 'e5mdcoxX9Dg', label: 'Guided class · Ślokas 1–14', firstSloka: 1 },
    { id: 'ExohWY8lTlc', label: 'Recitation · Ślokas 15–35', firstSloka: 15 },
    { id: 'mHmosuqBnUw', label: 'Guided class · Ślokas 36–56', firstSloka: 36 },
  ];
  let fullRecitationIndex = 0;
  let youtubeApi;
  let youtubePlayer;
  const youtubeSpeed = $('youtubeSpeed');
  const listeningTrack = $('listeningTrack');
  const listeningSeek = $('listeningSeek');
  const listeningPlay = $('listeningPlay');
  const listenFollow = $('listenFollow');
  const timingStatus = $('timingStatus');
  const MAX_TIMING_BYTES = 128 * 1024;
  const MAX_TIMING_CUES = 500;
  let youtubeReady = false;
  let youtubeRateApplied = false;
  let listeningClock;
  let listeningScrub = false;
  const START_ROUTES = { chant: '#chant', practice: '#practice', learn: '#learn/S1' };

  function continuousChant() {
    return route.page === 'chant' && route.continuous;
  }

  function chantHash(id) {
    return '#chant' + (continuousChant() ? '/text' : '') + (id ? '/' + id : '');
  }

  function loadSettings() {
    try {
      const previous = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
      const script = previous.script || localStorage.getItem('ls_script');
      const theme = previous.theme || localStorage.getItem('ls_theme');
      if (Object.hasOwn(LANG, script)) state.script = script;
      if (theme === 'sandhya') state.theme = theme;
      const fontScale = Number(previous.fontScale);
      if (fontScale >= 0.85 && fontScale <= 1.35) state.fontScale = fontScale;
      if (SPEEDS.includes(previous.speed)) state.speed = previous.speed;
      if (Number.isInteger(previous.listeningTrack) && ASHRAM_RECORDINGS[previous.listeningTrack]) {
        state.listeningTrack = previous.listeningTrack;
        if (Number.isFinite(previous.listeningTime) && previous.listeningTime >= 0) state.listeningTime = previous.listeningTime;
      }
      if (Number.isFinite(previous.youtubeRate) && previous.youtubeRate > 0) state.youtubeRate = previous.youtubeRate;
      if (previous.listeningLight === 'day') state.listeningLight = 'day';
      if (Number.isInteger(previous.practiceLine) && previous.practiceLine >= 0) state.practiceLine = previous.practiceLine;
      practiceLine = state.practiceLine;
      for (const key of ['sandhi', 'dualScript', 'hasChanted', 'onboardingSeen', 'listenFollow']) {
        if (typeof previous[key] === 'boolean') state[key] = previous[key];
      }
      for (const track of ASHRAM_RECORDINGS) {
        const cues = previous.listeningTimings?.[track.id];
        if (Array.isArray(cues) && cues.length <= MAX_TIMING_CUES) state.listeningTimings[track.id] = cues;
      }
      if (Array.isArray(previous.bookmarks)) {
        state.bookmarks = [...new Set(previous.bookmarks.filter(id => typeof id === 'string'))];
      }
      const legacyId = typeof previous.activeVerseId === 'string' ? previous.activeVerseId : undefined;
      for (const mode of READER_MODES) {
        const key = mode + 'Id';
        if (typeof previous[key] === 'string') state[key] = previous[key];
        else if (legacyId) state[key] = legacyId;
      }
      if (!Object.hasOwn(previous, 'hasChanted') && (previous.view === 'chant' || (legacyId && legacyId !== 'D1'))) {
        state.hasChanted = true;
      }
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
    const dark = state.theme === 'sandhya';
    const color = dark ? '#1e1617' : '#faf6ee';
    document.querySelector('meta[name="theme-color"]').content = color;
    const statusBar = window.Capacitor?.Plugins?.StatusBar;
    statusBar?.setBackgroundColor({ color }).catch(() => {});
    statusBar?.setStyle({ style: dark ? 'DARK' : 'LIGHT' }).catch(() => {});
    for (const input of document.querySelectorAll('[data-setting]')) {
      const value = state[input.dataset.setting];
      if (input.type === 'checkbox') input.checked = value;
      else input.value = value;
    }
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
      escape(text) + '</' + tag + '>';
  }

  function fold(text) {
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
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

  function setPosition(mode, id) {
    if (!verseById.has(id)) return;
    if (mode === 'practice' && state.practiceId !== id) {
      practiceLine = state.practiceLine = 0;
      practicePhase = 'listen';
      recall = false;
    }
    state[mode + 'Id'] = id;
    if (mode === 'chant') state.hasChanted = true;
    persist();
  }

  function currentVerse() {
    return verseById.get(state[route.page + 'Id']) || verses[0];
  }

  function updateResume() {
    const verse = verseById.get(state.chantId);
    $('resumeLabel').textContent = state.hasChanted && verse ? 'Resume ' + passageTitle(verse) : 'Begin with Dhyānam';
    const practice = verseById.get(state.practiceId);
    if (practice) {
      $('homePractice').href = '#practice/' + practice.id;
      $('practiceResumeLabel').textContent = 'Practice ' + passageTitle(practice);
      $('practiceResumeDetail').textContent = state.practiceLine > 0
        ? 'Continue with line ' + (state.practiceLine + 1) : 'Listen, repeat, then recite from memory';
    }
  }

  function parseRoute() {
    const hash = location.hash.slice(1);
    if (['saved', 'dhyanam', 'namas'].includes(hash)) return { page: 'library', filter: hash };
    if (hash === 'learn') return { page: 'library' };
    if (hash === 'guide') return { page: 'guide' };
    const [mode, target, passage] = hash.split('/');
    if (mode === 'chant' && target === 'text') return { page: 'chant', target: passage, continuous: true };
    if (READER_MODES.includes(mode)) return { page: mode, target };
    if (/^[sd]\d+$/i.test(hash)) return { page: 'learn', target: hash.toUpperCase() };
    if (/^n\d+$/i.test(hash)) return { page: 'learn', name: Number(hash.slice(1)) };
    return { page: 'home' };
  }

  function renderPage() {
    const reader = READER_MODES.includes(route.page);
    const requiresData = reader || route.page === 'library';
    for (const page of ['home', 'library', 'reader', 'guide']) {
      $(page).hidden = (page === 'reader' ? !reader : route.page !== page) || (requiresData && !verses.length);
    }
    $('loadStatus').hidden = !requiresData || Boolean(verses.length);
    $('loadMessage').textContent = loadFailed ? 'The text could not be loaded. Please try again.' : 'Loading the stotram…';
    $('retryLoad').hidden = !loadFailed;
    const active = route.page === 'library' ? 'learn' : route.page;
    for (const link of document.querySelectorAll('[data-nav]')) {
      if (link.dataset.nav === active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    updateResume();
    $('chantFormat').hidden = route.page !== 'chant' || !verses.length;
    if (!verses.length) return;
    for (const button of document.querySelectorAll('[data-format]')) {
      button.setAttribute('aria-pressed', String((button.dataset.format === 'continuous') === Boolean(continuousChant())));
    }
    if (route.page === 'library') renderLibrary();
    if (reader) renderReader();
    else if (currentClip?.key !== 'onboarding') stopRecitation();
  }

  function navigate(moveFocus = false) {
    route = parseRoute();
    if (route.page === 'library') filter = route.filter || 'all';
    if (READER_MODES.includes(route.page) && verses.length) {
      const match = namaByNumber.get(route.name);
      setPosition(route.page, match?.verse.id || route.target?.toUpperCase() || currentVerse().id);
      if (route.page === 'practice' && !state.bookmarks.includes(state.practiceId)) savedOnly = false;
    }
    renderPage();
    if (moveFocus || (continuousChant() && verses.length)) {
      if (continuousChant() && state.chantId !== 'D1') {
        $('chant-' + state.chantId)?.scrollIntoView();
      } else {
        window.scrollTo(0, 0);
      }
      const name = route.name ? $('name-' + route.name) : null;
      if (name) {
        name.focus({ preventScroll: true });
        openMeaning(route.name, name);
      } else {
        $('mainContent').focus({ preventScroll: true });
      }
    }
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
    const rows = passageRows(subset, query);
    for (const button of document.querySelectorAll('[data-filter]')) {
      button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
    }
    $('libraryList').innerHTML = rows.length ? rows.map(({ verse, name }) =>
      '<a class="index-row" href="' + (name ? '#n' + name.n : '#learn/' + escape(verse.id)) + '">' +
      rowContent(verse, name) + '</a>').join('') :
      '<p class="empty-state">' + (filter === 'saved' && !query ? 'Use the bookmark icon on any verse to save it here.' : 'No matches. Try a different spelling, a verse number, or # followed by a name number.') + '</p>';
  }

  function renderJump() {
    if (!verses.length) {
      $('jumpList').textContent = loadFailed ? 'The verse index is unavailable. Try reloading the text.' : 'Loading the verse index…';
      return;
    }
    const options = jumpSavedOnly ? verses.filter(verse => state.bookmarks.includes(verse.id)) : verses;
    const rows = passageRows(options, $('jumpSearch').value);
    $('jumpList').innerHTML = rows.length ? rows.map(({ verse, name }) =>
      '<button type="button" class="index-row" data-jump="' + escape(verse.id) +
      '"' + (name ? ' data-name="' + name.n + '"' : '') + '>' + rowContent(verse, name) + '</button>').join('') :
      '<p class="empty-state">' + (jumpSavedOnly && !$('jumpSearch').value ? 'Save a verse to bring it into your practice list.' : 'No matching verses or names.') + '</p>';
  }

  function renderLines(verse) {
    const lines = verse.scripts[state.script].split('\n');
    const iast = verse.scripts.iast.split('\n');
    const practice = route.page === 'practice';
    const companion = state.dualScript && state.script !== 'iast';
    return lines.map((line, index) => {
      const selected = practice && practiceLine === index;
      const concealed = selected && recall;
      const body = concealed
        ? '<span class="recall-placeholder">Recite this line from memory</span>'
        : indic(line) + (companion && iast[index] ? indic(iast[index], 'iast', 'span', 'companion') : '');
      const className = 'verse-line' + (selected ? ' selected-line' : '') + (concealed ? ' concealed-line' : '');
      return practice
        ? '<button type="button" class="' + className + '" data-line="' + index + '" aria-pressed="' + selected +
          '" data-focus="line-' + index + '">' + body + '</button>'
        : '<div class="' + className + '" data-audio-line="' + index + '">' + body + '</div>';
    }).join('');
  }

  function studyDetail(verse) {
    const hasNames = verse.category === 'namas';
    const items = verse.namas.map(name => {
      if (!hasNames) return '<details class="name-detail"><summary>' + escape(name.gloss) +
        '</summary><div class="name-body">' + wordList(name) + '</div></details>';
      return '<button type="button" class="name-trigger" id="name-' + name.n + '" data-meaning="' + name.n +
        '" aria-haspopup="dialog"><span class="name-number">' + name.n + '</span>' + indic(name.scripts[state.script]) +
        '<span class="name-gloss">' + escape(name.gloss) + '</span>' + icon('arrow') + '</button>';
    }).join('');
    return '<section class="study-detail"><h2>Verse meaning</h2><p>' + escape(verse.meaning) +
      '</p><h2>' + (hasNames ? 'Names in this verse' : 'Key words') + '</h2>' + items + '</section>';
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
        ? '<p class="word-breaks">' + indic(parts.join(' · ')) + '</p>' : '') + wordList(name);
    openDialog('meaningDialog', trigger);
  }

  function listenLink(verse) {
    if (verse.category !== 'namas') {
      return '<a class="text-link" href="https://www.svbfcanada.com/SVBF/LS.html" target="_blank" rel="noopener noreferrer">Slow recitation on the Sringeri Foundation site ' + icon('external') + '</a>';
    }
    const numbers = [...new Set(verse.sloka.match(/\d+/g))];
    return numbers.map(number => '<a class="text-link" href="https://lalita.study/shloka/' +
      number.padStart(3, '0') + '" target="_blank" rel="noopener noreferrer">Śloka ' + number + ' on Lalita Study ' + icon('external') + '</a>').join('');
  }

  function clipFor(verse) {
    const cues = CUES[verse.id];
    if (cues?.length !== verse.scripts.iast.split('\n').length + 1 || continuousChant() || !['chant', 'practice'].includes(route.page)) return null;
    const line = route.page === 'practice' ? practiceLine : 0;
    const to = route.page === 'practice' ? line + 1 : cues.length - 1;
    return { key: route.page + '/' + verse.id + '/' + line, start: cues[line], end: cues[to], cues };
  }

  function player(verse, practice) {
    if (!clipFor(verse)) return practice
      ? '<button type="button" class="button button-outline source-trigger" data-action="audio-sources" data-focus="audio-sources">' +
        icon('chant') + 'Online recordings</button>' : '';
    const speedOptions = SPEEDS.map(speed => '<option value="' + speed + '"' +
      (speed === state.speed ? ' selected' : '') + '>' + speed + '×</option>').join('');
    return '<div class="recitation-player' + (practice ? '' : ' chant-player') + '" aria-label="Recitation player">' +
      '<div class="transport"><button type="button" class="transport-play" data-action="play-clip" data-focus="play-clip"></button>' +
      '<button type="button" class="transport-loop" data-action="loop-clip" data-focus="loop-clip" aria-label="Loop ' +
      (practice ? 'line' : 'verse') + '" aria-pressed="' + loop + '" title="Loop playback">' + icon('repeat') + '</button>' +
      '<label><span class="sr-only">Playback speed</span><select id="recitationSpeed" data-focus="recitation-speed">' +
      speedOptions + '</select></label>' +
      (practice ? '' : '<label class="transport-follow"><input type="checkbox" id="followText" data-focus="follow-text"' +
        (follow ? ' checked' : '') + '>Follow text</label>') + '</div>' +
      '<p class="recitation-error" id="recitationError" role="status"></p></div>';
  }

  function updatePlayback() {
    const button = document.querySelector('[data-action="play-clip"]');
    const playing = currentClip && !audio.paused;
    const previewPlaying = playing && currentClip.key === 'onboarding';
    $('onboardingPlay').innerHTML = icon(previewPlaying ? 'pause' : 'play');
    $('onboardingPlay').setAttribute('aria-label', previewPlaying ? 'Pause preview' : 'Play the opening line');
    if (button) button.innerHTML = icon(playing && !previewPlaying ? 'pause' : 'play') + (playing && !previewPlaying ? 'Pause' : route.page === 'practice' ? 'Play line' : 'Play verse');
    if (!playing) {
      $('versePanel').querySelector('.is-playing')?.classList.remove('is-playing');
      lastAudioLine = -1;
    }
  }

  function stopRecitation() {
    if (currentClip) {
      currentClip = null;
      audio.pause();
    }
    cancelAnimationFrame(audioFrame);
    updatePlayback();
  }

  function syncPlayback() {
    if (!currentClip || audio.paused || audio.seeking) return;
    if (audio.currentTime >= currentClip.end) {
      if (loop && currentClip.key !== 'onboarding') audio.currentTime = currentClip.start;
      else stopRecitation();
      return;
    }
    if (currentClip.key === 'onboarding' || route.page !== 'chant' || !follow) return;
    const line = Math.min(currentClip.cues.length - 2,
      currentClip.cues.findLastIndex(cue => cue <= audio.currentTime));
    if (line < 0 || line === lastAudioLine) return;
    lastAudioLine = line;
    $('versePanel').querySelector('.is-playing')?.classList.remove('is-playing');
    const section = $('versePanel').querySelector('[data-audio-line="' + line + '"]');
    section?.classList.add('is-playing');
    if (section && (section.getBoundingClientRect().bottom > window.innerHeight ||
        section.getBoundingClientRect().top < document.querySelector('.site-header').getBoundingClientRect().bottom)) {
      section.scrollIntoView({ block: 'center' });
    }
  }

  function watchPlayback() {
    syncPlayback();
    if (currentClip && !audio.paused) audioFrame = requestAnimationFrame(watchPlayback);
  }

  function playRecitation(clip, errorId, rate = state.speed) {
    if (!clip) return;
    if (currentClip?.key === clip.key && !audio.paused) {
      audio.pause();
      return;
    }
    $(errorId).textContent = '';
    const resume = currentClip?.key === clip.key && audio.currentTime >= clip.start && audio.currentTime < clip.end;
    if (!audio.getAttribute('src') || audio.error) audio.src = AUDIO_PATH;
    currentClip = clip;
    audio.playbackRate = rate;
    if (!resume) audio.currentTime = clip.start;
    audio.play().catch(error => {
      if (error.name === 'AbortError' || currentClip !== clip) return;
      stopRecitation();
      const status = $(errorId);
      if (status) status.textContent = 'The recording could not play. Tap Play to try again.';
    });
  }

  function renderPracticeControls(verse, lineCount) {
    const prompt = {
      listen: 'Listen to the selected line.',
      repeat: 'Say the line at your own pace.',
      recall: 'Say the line from memory, then reveal it to check.',
    }[practicePhase];
    return '<div class="practice-controls"><p class="practice-prompt">' + prompt + '</p>' +
      (practicePhase === 'recall' ? '' : player(verse, true)) +
      '<div class="practice-tools"><span>Line ' + (practiceLine + 1) + ' of ' + lineCount + '</span><div>' +
      (practicePhase === 'recall' ? '<button type="button" class="button button-outline" data-action="recall" data-focus="recall">' +
      (recall ? 'Reveal line' : 'Hide line') + '</button>' : '') +
      '<button type="button" class="button button-outline" data-action="next-line" data-focus="next-line"' +
      (practiceLine >= lineCount - 1 ? ' disabled' : '') + '>Next line ' + icon('arrow') + '</button></div></div></div>';
  }

  function renderReader() {
    const verse = currentVerse();
    const mode = route.page;
    const practice = mode === 'practice';
    const learn = mode === 'learn';
    const saved = state.bookmarks.includes(verse.id);
    const oldFocus = document.activeElement?.dataset.focus;
    $('reader').dataset.mode = mode;
    const lineCount = verse.scripts[state.script].split('\n').length;
    if (practice) practiceLine = Math.min(practiceLine, lineCount - 1);
    if (currentClip && currentClip.key !== 'onboarding' && currentClip.key !== clipFor(verse)?.key) stopRecitation();
    const sequence = practice && savedOnly ? verses.filter(item => state.bookmarks.includes(item.id)) : verses;
    const index = sequence.indexOf(verse);
    $('readerTitle').textContent = { chant: 'Chant', practice: 'Practice a verse', learn: 'Study a verse' }[mode];
    $('readerKicker').textContent = { chant: 'The stotram', practice: 'Listen · Repeat · Recall', learn: 'The thousand names' }[mode];
    $('verseRecordingLinks').innerHTML = continuousChant() ? '' : listenLink(verse);
    const phases = practice ? '<div class="practice-phases" role="group" aria-label="Practice step">' +
      PHASES.map(([key, label]) => '<button type="button" data-phase="' + key + '" data-focus="phase-' + key +
        '" aria-pressed="' + (key === practicePhase) + '">' + label + '</button>').join('') + '</div>' : '';
    $('versePanel').classList.toggle('continuous-panel', Boolean(continuousChant()));
    if (continuousChant()) {
      $('versePanel').innerHTML = verses.map(passage => '<section class="continuous-passage" id="chant-' +
        escape(passage.id) + '"><h2>' + escape(passageTitle(passage)) + '</h2><div class="verse-body">' +
        renderLines(passage) + '</div></section>').join('');
    } else {
      $('versePanel').innerHTML =
      '<header class="verse-top"><div><p class="eyebrow">' + escape(passageRange(verse)) + '</p><h2 tabindex="-1" id="verseTitle">' +
      escape(passageTitle(verse)) + '</h2></div><button class="icon-button bookmark-button" type="button" data-action="bookmark" data-focus="bookmark" aria-pressed="' +
      saved + '" aria-label="Save verse" title="Save verse">' + icon('bookmark') + '</button></header>' +
      phases + '<div class="verse-body' + (practice ? ' practice-focus' : '') + '">' + renderLines(verse) + '</div>' +
      (practice ? renderPracticeControls(verse, lineCount) : mode === 'chant' ? player(verse, false) : '') +
      '<div class="verse-nav"><button class="button button-outline" data-step="-1" data-focus="prev" type="button"' +
      (index <= 0 ? ' disabled' : '') + '>' + icon('back') + ' Previous</button><span>' +
      (practice && savedOnly ? (index + 1) + ' of ' + sequence.length + ' saved' : '') +
      '</span><button class="button button-primary" data-step="1" data-focus="next" type="button"' +
      (index >= sequence.length - 1 ? ' disabled' : '') + '>Next ' + icon('arrow') + '</button></div>' +
      (learn ? studyDetail(verse) : '');
    }
    updatePlayback();
    lastAudioLine = -1;
    syncPlayback();
    if (oldFocus) {
      const control = $('reader').querySelector('[data-focus="' + oldFocus + '"]');
      if (control && !control.disabled) control.focus({ preventScroll: true });
      else $('verseTitle')?.focus({ preventScroll: true });
    }
    const start = '<a class="text-link" href="' + chantHash('D1') + '">Start from the Dhyānam ' + icon('back') + '</a>';
    $('readerAside').innerHTML = practice
      ? '<section class="aside-card"><div class="aside-title">' + icon('chant') + '<h2>Listen &amp; repeat</h2></div>' +
        '<p>Tap either line to choose where to practice.</p>' +
        '<a class="text-link" href="#guide">Pronunciation guide ' + icon('arrow') + '</a></section>' +
        '<section class="aside-card"><div class="aside-title">' + icon('bookmark') + '<h2>Saved verses</h2></div>' +
        '<p>Save passages you want to come back to.</p><button type="button" class="button button-outline" data-action="saved-sequence" aria-pressed="' +
        savedOnly + '"' + (!state.bookmarks.length ? ' disabled' : '') + '>' + (savedOnly ? 'Practice all verses' : 'Practice saved verses') + '</button></section>'
      : learn
        ? '<section class="aside-card"><div class="aside-title">' + icon('repeat') + '<h2>Practice this verse</h2></div>' +
          '<a class="text-link" href="#practice/' + escape(verse.id) + '">Open in Practice ' + icon('arrow') + '</a></section>' +
          '<section class="aside-card"><div class="aside-title">' + icon('chant') + '<h2>Hear the verse</h2></div>' +
          '<button type="button" class="button button-outline source-trigger" data-action="audio-sources">Online recordings</button></section>'
        : '<section class="aside-card"><div class="aside-title">' + icon('book') + '<h2>This passage</h2></div>' +
          '<p>' + (continuousChant() ? 'Your place is saved as you scroll.' : 'Your place is saved as you turn each passage.') +
          '</p><div class="aside-links">' + (continuousChant() ? '' : '<a class="text-link" href="#learn/' +
          escape(verse.id) + '">Read the meaning ' + icon('arrow') + '</a>') + start +
          (clipFor(verse) ? '' : '<a class="text-link" href="#chant/S1">Play the opening verses ' + icon('arrow') + '</a>') +
          '</div></section>';
  }

  function moveVerse(offset) {
    const sequence = route.page === 'practice' && savedOnly
      ? verses.filter(verse => state.bookmarks.includes(verse.id)) : verses;
    const destination = sequence[sequence.indexOf(currentVerse()) + offset];
    if (!destination) return;
    selectVerse(route.page, destination.id);
    window.scrollTo(0, 0);
    $('srAnnouncer').textContent = passageTitle(destination);
  }

  function selectVerse(mode, id) {
    setPosition(mode, id);
    const hash = mode === 'chant' ? chantHash(id) : '#' + mode + '/' + id;
    history.replaceState(null, '', hash);
    route = parseRoute();
    renderPage();
  }

  function openDialog(id, trigger) {
    const dialog = $(id);
    if (document.querySelector('dialog[open]')) return;
    dialogTrigger = trigger || document.activeElement;
    if (id === 'indexDialog') {
      jumpContext = READER_MODES.includes(route.page) ? route.page : 'learn';
      jumpSavedOnly = jumpContext === 'practice' && savedOnly;
      $('jumpSearch').value = '';
      renderJump();
      $('jumpList').scrollTop = 0;
    }
    dialog.showModal();
  }

  function activeListeningVideoId() {
    return ASHRAM_RECORDINGS[state.listeningTrack].id;
  }

  function listeningCues() {
    return state.listeningTimings[activeListeningVideoId()] || [];
  }

  function timingCuesAreValid(cues) {
    return Array.isArray(cues) && cues.length > 0 && cues.length <= MAX_TIMING_CUES &&
      cues.every((cue, index) => Array.isArray(cue) && cue.length === 2 &&
        Number.isFinite(cue[0]) && cue[0] >= 0 && cue[0] <= 86400 &&
        (index === 0 || cue[0] > cues[index - 1][0]) &&
        (cue[1] === null || verseById.has(cue[1]))) &&
      cues.some(cue => cue[1] !== null);
  }

  function refreshListeningFollowControls() {
    const cues = listeningCues();
    listenFollow.disabled = !cues.slice(0, -1).some(cue => cue[1] !== null);
    listenFollow.checked = !listenFollow.disabled && state.listenFollow;
    $('timingExport').disabled = !cues.length;
    if (listenFollow.disabled) {
      $('listenFollowStatus').textContent = 'Add a timing file or mark verses below.';
    } else if (!state.listenFollow) {
      $('listenFollowStatus').textContent = 'Manual verse navigation.';
    } else {
      $('listenFollowStatus').textContent = 'Waiting for a timed verse.';
    }
  }

  function followListeningVerse(time) {
    if (listenFollow.disabled || !state.listenFollow) return;
    const cues = listeningCues();
    const current = cues.findLastIndex(cue => cue[0] <= time);
    const id = current >= 0 && current < cues.length - 1 ? cues[current][1] : null;
    const status = $('listenFollowStatus');
    const message = id ? 'Following the recording.' : 'Waiting for a timed verse.';
    if (status.textContent !== message) status.textContent = message;
    if (!id || id === verses[fullRecitationIndex].id) return;
    fullRecitationIndex = verses.indexOf(verseById.get(id));
    renderFullRecitationVerse();
  }

  async function importListeningTimings(file) {
    if (!file) return;
    const videoId = activeListeningVideoId();
    if (file.size > MAX_TIMING_BYTES) {
      timingStatus.textContent = 'Choose a timing file under 128 KB.';
      return;
    }
    try {
      const timing = JSON.parse(await file.text());
      if (activeListeningVideoId() !== videoId || !fullRecitation.open) return;
      if (timing?.videoId !== videoId) {
        timingStatus.textContent = 'This timing file is for a different YouTube recording.';
        return;
      }
      if (!timingCuesAreValid(timing.cues)) {
        timingStatus.textContent = 'Use increasing timestamps and verse IDs from this app.';
        return;
      }
      state.listeningTimings[videoId] = timing.cues;
      state.listenFollow = true;
      persist();
      refreshListeningFollowControls();
      refreshListeningProgress();
      timingStatus.textContent = 'Timing file loaded for this recording.';
    } catch {
      timingStatus.textContent = 'Could not read this JSON timing file.';
    }
  }

  function exportListeningTimings() {
    const videoId = activeListeningVideoId();
    const json = JSON.stringify({ videoId, cues: listeningCues() }, null, 2);
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const download = document.createElement('a');
    download.href = url;
    download.download = videoId + '-verse-timings.json';
    download.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function markListeningTiming(endOfSection) {
    if (!youtubeReady || listeningSeek.disabled) return;
    const time = Math.round(youtubePlayer.getCurrentTime() * 10) / 10;
    const verse = verses[fullRecitationIndex];
    const previous = listeningCues();
    if (!Number.isFinite(time) || time < 0 || previous.some(cue => cue[0] === time && cue[1] !== verse.id)) {
      timingStatus.textContent = 'Seek or play to a different time before marking the next cue.';
      return;
    }
    if (endOfSection && (!previous.length || time <= previous.at(-1)[0])) {
      timingStatus.textContent = 'Mark the section end after its last verse start.';
      return;
    }
    const cues = endOfSection ? previous.slice() : previous.filter(cue => cue[1] !== verse.id);
    cues.push([time, endOfSection ? null : verse.id]);
    cues.sort((a, b) => a[0] - b[0]);
    if (!timingCuesAreValid(cues)) {
      timingStatus.textContent = 'This marker could not be added. Check the timestamp and cue count.';
      return;
    }
    state.listeningTimings[activeListeningVideoId()] = cues;
    state.listenFollow = false;
    persist();
    refreshListeningFollowControls();
    timingStatus.textContent = (endOfSection ? 'Section end' : passageTitle(verse)) + ' marked at ' + listeningTimeLabel(time) + '.';
    if (!endOfSection && fullRecitationIndex < verses.length - 1) {
      fullRecitationIndex += 1;
      renderFullRecitationVerse();
    }
  }

  function renderFullRecitationVerse() {
    const verse = verses[fullRecitationIndex];
    $('fullRecitationVerseTitle').textContent = passageTitle(verse);
    $('timingVerse').textContent = 'Selected verse · ' + passageTitle(verse);
    const lines = verse.scripts[state.script].split('\n');
    const iast = verse.scripts.iast.split('\n');
    const companion = state.dualScript && state.script !== 'iast';
    $('fullRecitationText').innerHTML = lines.map((line, index) => '<p class="verse-line">' +
      indic(line) + (companion ? indic(iast[index], 'iast', 'span', 'companion') : '') + '</p>').join('');
    fullRecitation.querySelector('[data-recitation-step="-1"]').disabled = fullRecitationIndex === 0;
    fullRecitation.querySelector('[data-recitation-step="1"]').disabled = fullRecitationIndex >= verses.length - 1;
  }

  function loadYouTubeApi() {
    if (window.YT?.Player) return Promise.resolve();
    if (!youtubeApi) {
      youtubeApi = new Promise((resolve, reject) => {
        window.onYouTubeIframeAPIReady = resolve;
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.onerror = () => {
          script.remove();
          youtubeApi = null;
          reject(new Error('YouTube controls unavailable'));
        };
        document.head.append(script);
      });
    }
    return youtubeApi;
  }

  function listeningTimeLabel(seconds) {
    const total = Math.max(0, Math.floor(seconds) || 0);
    const hours = Math.floor(total / 3600);
    const minutes = hours ? String(Math.floor(total / 60) % 60).padStart(2, '0') : Math.floor(total / 60);
    return (hours ? hours + ':' : '') + minutes + ':' + String(total % 60).padStart(2, '0');
  }

  function saveListeningTime(time, force = false) {
    if (!Number.isFinite(time) || time < 0) return;
    const seconds = Math.floor(time);
    if (seconds === state.listeningTime || (!force && Math.abs(seconds - state.listeningTime) < 5)) return;
    state.listeningTime = seconds;
    persist();
  }

  function refreshListeningProgress() {
    if (!youtubeReady || listeningScrub) return;
    const duration = youtubePlayer.getDuration();
    const time = youtubePlayer.getCurrentTime();
    if (!(duration > 0) || !Number.isFinite(time)) return;
    $('listeningProgress').hidden = false;
    listeningSeek.disabled = false;
    listeningSeek.max = Math.ceil(duration);
    listeningSeek.value = time;
    listeningSeek.setAttribute('aria-valuetext', listeningTimeLabel(time));
    $('listeningElapsed').textContent = listeningTimeLabel(time);
    $('listeningDuration').textContent = listeningTimeLabel(duration);
    $('timingMarkVerse').disabled = false;
    $('timingMarkEnd').disabled = false;
    if ([1, 2].includes(youtubePlayer.getPlayerState())) followListeningVerse(time);
    if (youtubePlayer.getPlayerState() === 1) saveListeningTime(time);
  }

  function updateListeningPlay() {
    const playing = youtubeReady && [1, 3].includes(youtubePlayer.getPlayerState());
    listeningPlay.disabled = !youtubeReady;
    listeningPlay.innerHTML = icon(playing ? 'pause' : 'play');
    listeningPlay.setAttribute('aria-label', playing ? 'Pause recording' : 'Play recording');
  }

  function renderListeningRecording() {
    const track = ASHRAM_RECORDINGS[state.listeningTrack];
    listeningTrack.value = String(state.listeningTrack);
    refreshListeningFollowControls();
    $('listeningSource').href = 'https://www.youtube.com/watch?v=' + track.id;
    fullRecitation.dataset.light = state.listeningLight;
    const night = state.listeningLight === 'night';
    $('listeningLight').innerHTML = icon(night ? 'moon' : 'sun');
    $('listeningLight').setAttribute('aria-pressed', String(night));
    fullRecitation.querySelector('[data-recording-step="-1"]').disabled = state.listeningTrack === 0;
    fullRecitation.querySelector('[data-recording-step="1"]').disabled = state.listeningTrack === ASHRAM_RECORDINGS.length - 1;
  }

  function clearFullRecitationPlayer() {
    const player = youtubePlayer;
    if (youtubeReady && [1, 2, 3].includes(player.getPlayerState())) saveListeningTime(player.getCurrentTime(), true);
    youtubeReady = false;
    youtubeRateApplied = false;
    youtubePlayer = null;
    listeningScrub = false;
    clearInterval(listeningClock);
    player?.destroy();
    $('fullRecitationPlayer').replaceChildren();
    $('youtubeSpeedControl').hidden = true;
    $('listeningProgress').hidden = true;
    listeningSeek.disabled = true;
    $('timingMarkVerse').disabled = true;
    $('timingMarkEnd').disabled = true;
    updateListeningPlay();
  }

  function updateYouTubeSpeed(event) {
    if (youtubePlayer !== event.target || !youtubeReady) return;
    const rates = event.target.getAvailablePlaybackRates();
    $('youtubeSpeedControl').hidden = rates.length < 2;
    if (rates.length < 2) return;
    if (!youtubeRateApplied) {
      youtubeRateApplied = true;
      if (rates.includes(state.youtubeRate)) event.target.setPlaybackRate(state.youtubeRate);
    }
    youtubeSpeed.replaceChildren(...rates.map(rate => new Option(rate + '×', rate)));
    youtubeSpeed.value = String(event.target.getPlaybackRate());
  }

  function onListeningPlayerReady(event) {
    if (youtubePlayer !== event.target) return;
    youtubeReady = true;
    updateListeningPlay();
    updateYouTubeSpeed(event);
    refreshListeningProgress();
    clearInterval(listeningClock);
    listeningClock = setInterval(refreshListeningProgress, 375);
  }

  function onListeningStateChange(event) {
    if (youtubePlayer !== event.target || !youtubeReady) return;
    updateListeningPlay();
    updateYouTubeSpeed(event);
    refreshListeningProgress();
    if (event.data === 0) {
      saveListeningTime(0, true);
      refreshListeningFollowControls();
    }
    if (event.data === 2) saveListeningTime(event.target.getCurrentTime(), true);
  }

  function showFullRecitationStatus(message) {
    clearFullRecitationPlayer();
    $('fullRecitationMessage').textContent = message;
    $('fullRecitationStatus').hidden = false;
  }

  function loadFullRecitation() {
    if (!navigator.onLine) {
      showFullRecitationStatus('Connect to the internet to play the YouTube recitation.');
      return;
    }
    clearFullRecitationPlayer();
    const frame = document.createElement('iframe');
    const track = ASHRAM_RECORDINGS[state.listeningTrack];
    frame.title = track.label + ' · Bhaskara Prakasha Ashram on YouTube';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.allow = 'autoplay; encrypted-media; fullscreen';
    frame.allowFullscreen = true;
    const url = new URL('https://www.youtube-nocookie.com/embed/' + track.id);
    url.searchParams.set('playsinline', '1');
    if (state.listeningTime) url.searchParams.set('start', String(Math.floor(state.listeningTime)));
    url.searchParams.set('enablejsapi', '1');
    url.searchParams.set('origin', location.origin);
    frame.src = url.href;
    $('fullRecitationStatus').hidden = true;
    $('fullRecitationPlayer').append(frame);
    loadYouTubeApi().then(() => {
      if (!frame.isConnected || !fullRecitation.open) return;
      youtubePlayer = new window.YT.Player(frame, {
        events: {
          onReady: onListeningPlayerReady,
          onStateChange: onListeningStateChange,
          onPlaybackRateChange(event) {
            if (!youtubeReady || event.target !== youtubePlayer) return;
            state.youtubeRate = event.data;
            updateYouTubeSpeed(event);
            persist();
          },
        },
      });
    }).catch(() => {
      // The YouTube player retains its native controls if the optional API fails to load.
    });
  }

  function openFullRecitation(trigger) {
    if (!verses.length || document.querySelector('dialog[open]')) return;
    stopRecitation();
    if (!listeningTrack.options.length) {
      listeningTrack.replaceChildren(...ASHRAM_RECORDINGS.map((track, index) => new Option(track.label, index)));
    }
    fullRecitationIndex = verses.indexOf(currentVerse());
    renderListeningRecording();
    renderFullRecitationVerse();
    timingStatus.textContent = '';
    fullRecitation.querySelector('.full-recitation-reading').scrollTop = 0;
    openDialog('fullRecitationDialog', trigger);
    loadFullRecitation();
  }

  function chooseListeningRecording(index) {
    const track = ASHRAM_RECORDINGS[index];
    if (!track || index === state.listeningTrack) return;
    clearFullRecitationPlayer();
    state.listeningTrack = index;
    state.listeningTime = 0;
    timingStatus.textContent = '';
    if (track.firstSloka) {
      const first = verses.findIndex(verse => verse.category === 'namas' && Number.parseInt(verse.sloka, 10) === track.firstSloka);
      if (first >= 0) fullRecitationIndex = first;
    } else {
      fullRecitationIndex = verses.indexOf(currentVerse());
    }
    persist();
    renderListeningRecording();
    renderFullRecitationVerse();
    loadFullRecitation();
  }

  function refreshOnboarding() {
    const script = onboarding.querySelector('[name="onboarding-script"]:checked');
    const choice = onboarding.querySelector('[name="onboarding-path"]:checked').value;
    const scripts = verseById.get('S1')?.namas[0]?.scripts;
    $('onboardingSample').innerHTML = indic(scripts?.[script.value] || script.dataset.sample, script.value);
    $('onboardingNextLabel').textContent = ['Choose a script', 'Continue', START_LABELS[choice]][onboardingStep];
    const chantVerse = state.hasChanted && verseById.get(state.chantId);
    const practiceVerse = verseById.get(state.practiceId);
    $('onboardingChantHint').textContent = chantVerse ? 'Resume ' + passageTitle(chantVerse) : 'Begin with the Dhyānam';
    $('onboardingPracticeHint').textContent = practiceVerse && practiceVerse.id !== 'S1'
      ? 'Return to ' + passageTitle(practiceVerse) : 'Listen, repeat, and recall a line';
  }

  function showOnboardingStep(step) {
    onboardingStep = step;
    for (const panel of onboarding.querySelectorAll('[data-onboarding-page]')) {
      panel.hidden = Number(panel.dataset.onboardingPage) !== step;
    }
    for (const dot of onboarding.querySelectorAll('[data-onboarding-dot]')) {
      dot.classList.toggle('is-reached', Number(dot.dataset.onboardingDot) <= step);
    }
    $('onboardingProgress').textContent = 'Step ' + (step + 1) + ' of 3';
    $('onboardingBack').hidden = step === 0;
    const title = $('onboardingTitle' + step);
    onboarding.setAttribute('aria-labelledby', title.id);
    refreshOnboarding();
    $('onboardingScroll').scrollTop = 0;
    if (onboarding.open) title.focus({ preventScroll: true });
  }

  function startOnboarding(trigger) {
    stopRecitation();
    onboarding.querySelector('[name="onboarding-script"][value="' + state.script + '"]').checked = true;
    onboarding.querySelector('[name="onboarding-path"][value="practice"]').checked = true;
    $('onboardingAudioError').textContent = '';
    showOnboardingStep(0);
    openDialog('onboardingDialog', trigger);
    $('onboardingTitle0').focus({ preventScroll: true });
  }

  function handleOnboarding(action, button) {
    if (action === 'replay') {
      const trigger = dialogTrigger;
      button.closest('dialog').close('onboarding');
      startOnboarding(trigger);
      return;
    }
    if (!onboarding.open) return;
    if (action === 'audio') {
      const cues = CUES.S1;
      if (cues) playRecitation({ key: 'onboarding', start: cues[0], end: cues[1] }, 'onboardingAudioError', 1);
      else $('onboardingAudioError').textContent = 'The recording is unavailable right now.';
    }
    if (action === 'skip') onboarding.close();
    if (action === 'back') {
      stopRecitation();
      showOnboardingStep(onboardingStep - 1);
    }
    if (action === 'next' && onboardingStep < 2) showOnboardingStep(onboardingStep + 1);
    else if (action === 'next') {
      const script = onboarding.querySelector('[name="onboarding-script"]:checked').value;
      const choice = onboarding.querySelector('[name="onboarding-path"]:checked').value;
      const destination = START_ROUTES[choice];
      state.script = script;
      stopRecitation();
      onboarding.close('start');
      applySettings();
      if (location.hash === destination) navigate(true);
      else location.hash = destination;
    }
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
      for (const [videoId, cues] of Object.entries(state.listeningTimings)) {
        if (!timingCuesAreValid(cues)) delete state.listeningTimings[videoId];
      }
      for (const mode of READER_MODES) {
        if (!verseById.has(state[mode + 'Id'])) state[mode + 'Id'] = mode === 'chant' ? 'D1' : 'S1';
      }
      navigate(Boolean(route.name));
      if ($('indexDialog').open) renderJump();
      if (onboarding.open) refreshOnboarding();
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
    const { dialog, close, action, step, line, jump, name, phase, meaning, filter: selectedFilter } = button.dataset;
    if (button.dataset.onboarding) {
      handleOnboarding(button.dataset.onboarding, button);
      return;
    }
    if (button.dataset.recordingStep) {
      chooseListeningRecording(state.listeningTrack + Number(button.dataset.recordingStep));
      if (button.disabled) listeningTrack.focus({ preventScroll: true });
      return;
    }
    if (button.dataset.recitationStep) {
      if (listenFollow.checked) {
        state.listenFollow = false;
        persist();
        refreshListeningFollowControls();
      }
      fullRecitationIndex += Number(button.dataset.recitationStep);
      renderFullRecitationVerse();
      if (button.disabled) $('fullRecitationVerseTitle').focus({ preventScroll: true });
      return;
    }
    if (meaning) openMeaning(meaning, button);
    if (dialog) openDialog(dialog, button);
    if (close !== undefined) button.closest('dialog').close();
    if (selectedFilter) {
      filter = selectedFilter;
      renderLibrary();
    }
    if (jump) {
      $('indexDialog').close('jump');
      if (name && jumpContext === 'learn') {
        location.hash = 'n' + name;
        if (route.name === Number(name)) navigate(true);
      } else {
        selectVerse(jumpContext, jump);
        if (continuousChant()) $('chant-' + jump)?.scrollIntoView();
        else window.scrollTo(0, 0);
        ($('verseTitle') || $('mainContent')).focus({ preventScroll: true });
      }
    }
    if (button.dataset.format) {
      const targetHash = '#chant' + (button.dataset.format === 'continuous' ? '/text/' : '/') + state.chantId;
      if (targetHash !== location.hash) location.hash = targetHash;
    }
    if (step) moveVerse(Number(step));
    if (phase) {
      stopRecitation();
      practicePhase = phase;
      recall = phase === 'recall';
      renderReader();
    }
    if (line !== undefined || action === 'next-line') {
      stopRecitation();
      practiceLine = state.practiceLine = line !== undefined ? Number(line) : practiceLine + 1;
      if (action === 'next-line') practicePhase = 'listen';
      recall = practicePhase === 'recall';
      persist();
      renderReader();
      if (action === 'next-line') $('versePanel').querySelector('.selected-line')?.focus({ preventScroll: true });
    }
    if (action === 'play-clip') playRecitation(clipFor(currentVerse()), 'recitationError');
    if (action === 'open-full-recitation') openFullRecitation(button);
    if (action === 'load-full-recitation') loadFullRecitation();
    if (action === 'mark-timing-verse') markListeningTiming(false);
    if (action === 'mark-timing-end') markListeningTiming(true);
    if (action === 'export-timings') exportListeningTimings();
    if (action === 'listening-light') {
      state.listeningLight = state.listeningLight === 'night' ? 'day' : 'night';
      renderListeningRecording();
      persist();
    }
    if (action === 'listening-play' && youtubeReady) {
      if ([1, 3].includes(youtubePlayer.getPlayerState())) youtubePlayer.pauseVideo();
      else youtubePlayer.playVideo();
    }
    if (action === 'audio-sources') {
      const sources = $('readerAudioSources');
      sources.open = true;
      sources.querySelector('summary').focus({ preventScroll: true });
      sources.scrollIntoView({ block: 'start' });
    }
    if (action === 'loop-clip') {
      loop = !loop;
      button.setAttribute('aria-pressed', String(loop));
    }
    if (action === 'recall') {
      recall = !recall;
      renderReader();
      $('srAnnouncer').textContent = recall ? 'Line hidden for recall.' : 'Line revealed.';
    }
    if (action === 'bookmark') {
      const id = currentVerse().id;
      const wasSaved = state.bookmarks.includes(id);
      state.bookmarks = wasSaved ? state.bookmarks.filter(savedId => savedId !== id) : [...state.bookmarks, id];
      if (wasSaved) savedOnly = false;
      persist();
      renderReader();
      $('srAnnouncer').textContent = wasSaved ? 'Removed from saved verses.' : 'Verse saved.';
    }
    if (action === 'saved-sequence') {
      savedOnly = !savedOnly;
      const next = savedOnly && !state.bookmarks.includes(state.practiceId)
        ? verses.find(verse => state.bookmarks.includes(verse.id)) : currentVerse();
      selectVerse('practice', next.id);
      $('readerAside').querySelector('[data-action="saved-sequence"]').focus({ preventScroll: true });
    }
  });

  document.addEventListener('change', event => {
    if (onboarding.contains(event.target)) {
      refreshOnboarding();
      return;
    }
    if (event.target === listenFollow) {
      state.listenFollow = listenFollow.checked;
      persist();
      refreshListeningFollowControls();
      refreshListeningProgress();
      return;
    }
    if (event.target.id === 'timingImport') {
      importListeningTimings(event.target.files[0]);
      event.target.value = '';
      return;
    }
    if (event.target === listeningTrack) {
      chooseListeningRecording(Number(listeningTrack.value));
      return;
    }
    if (event.target === listeningSeek) {
      listeningScrub = false;
      if (youtubeReady) youtubePlayer.seekTo(Number(listeningSeek.value), true);
      return;
    }
    if (event.target === youtubeSpeed && youtubeReady) {
      const rate = Number(youtubeSpeed.value);
      youtubeSpeed.value = String(youtubePlayer.getPlaybackRate());
      youtubePlayer.setPlaybackRate(rate);
      return;
    }
    if (event.target.id === 'recitationSpeed') {
      audio.playbackRate = state.speed = Number(event.target.value);
      persist();
    }
    if (event.target.id === 'followText') {
      follow = event.target.checked;
      $('versePanel').querySelector('.is-playing')?.classList.remove('is-playing');
      lastAudioLine = -1;
      syncPlayback();
    }
    const input = event.target.closest('[data-setting]');
    if (!input) return;
    state[input.dataset.setting] = input.type === 'checkbox' ? input.checked : input.type === 'range' ? Number(input.value) : input.value;
    applySettings();
    persist();
    renderPage();
    if (fullRecitation.open) renderFullRecitationVerse();
    else if (continuousChant()) $('chant-' + state.chantId)?.scrollIntoView();
  });

  document.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openDialog('indexDialog');
    }
    if (event.key === 'Enter' && event.target === $('jumpSearch')) {
      $('jumpList').querySelector('button')?.click();
    }
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        document.querySelector('dialog[open]') || continuousChant() || !READER_MODES.includes(route.page) || !verses.length ||
        event.target.closest('input, select, textarea, button, a, summary, [contenteditable]')) return;
    if (['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      moveVerse(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });

  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('click', event => {
      if (event.target !== dialog || dialog === onboarding) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) {
        dialog.close();
      }
    });
    dialog.addEventListener('close', () => {
      if (dialog === fullRecitation) {
        clearFullRecitationPlayer();
        $('fullRecitationText').replaceChildren();
        const verse = verses[fullRecitationIndex];
        if (dialog.returnValue !== 'route-change' && route.page === 'chant' && verse.id !== state.chantId) {
          selectVerse('chant', verse.id);
          if (continuousChant()) $('chant-' + verse.id)?.scrollIntoView();
        }
      }
      if (dialog === onboarding) {
        if (currentClip?.key === 'onboarding') stopRecitation();
        state.onboardingSeen = true;
        persist();
      }
      if (!['jump', 'start', 'onboarding', 'route-change'].includes(dialog.returnValue)) dialogTrigger?.focus();
      dialog.returnValue = '';
    });
  }
  audio.addEventListener('playing', () => {
    updatePlayback();
    cancelAnimationFrame(audioFrame);
    watchPlayback();
  });
  audio.addEventListener('pause', updatePlayback);
  audio.addEventListener('timeupdate', syncPlayback);
  audio.addEventListener('ended', () => {
    if (loop && currentClip && currentClip.key !== 'onboarding') {
      audio.currentTime = currentClip.start;
      audio.play().catch(stopRecitation);
    } else stopRecitation();
  });
  listeningSeek.addEventListener('input', () => {
    listeningScrub = true;
    const time = listeningTimeLabel(Number(listeningSeek.value));
    $('listeningElapsed').textContent = time;
    listeningSeek.setAttribute('aria-valuetext', time);
  });
  listeningSeek.addEventListener('blur', () => { listeningScrub = false; });
  $('learnSearch').addEventListener('input', renderLibrary);
  $('jumpSearch').addEventListener('input', renderJump);
  $('retryLoad').addEventListener('click', loadDataset);
  $('skipLink').addEventListener('click', event => {
    event.preventDefault();
    $('mainContent').focus();
  });
  window.addEventListener('hashchange', () => {
    if (fullRecitation.open) fullRecitation.close('route-change');
    navigate(true);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && fullRecitation.open && $('fullRecitationPlayer').childElementCount) {
      showFullRecitationStatus('Tap to reopen the YouTube player.');
    }
  });
  window.addEventListener('scroll', () => {
    if (!continuousChant() || fullRecitation.open) return;
    window.clearTimeout(scrollTimer);
    scrollTimer = window.setTimeout(() => {
      if (!continuousChant() || fullRecitation.open) return;
      const marker = document.querySelector('.site-header').getBoundingClientRect().bottom + 85;
      const lastVisible = [...document.querySelectorAll('.continuous-passage')].findLast(
        section => section.getBoundingClientRect().top <= marker
      );
      const id = lastVisible?.id.slice(6);
      if (id && id !== state.chantId) {
        setPosition('chant', id);
        history.replaceState(null, '', chantHash(id));
      }
    }, 150);
  }, { passive: true });

  loadSettings();
  applySettings();
  navigate();
  loadDataset();
  if (!state.onboardingSeen && ['', '#home'].includes(location.hash) &&
      (native || matchMedia('(max-width: 740px)').matches)) {
    startOnboarding(document.querySelector('.brand'));
  }
  if ('serviceWorker' in navigator && !native) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  }
})();
