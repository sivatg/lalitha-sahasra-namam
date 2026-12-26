/* Full-screen recitation stage, shared by phone, tablet, PWA and Android TV. */
(() => {
  'use strict';

  const plugin = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.Recitation : null;
  const root = document.documentElement;
  const isTv = () => root.classList.contains('tv');
  const markTv = () => {
    root.classList.add('tv');
    // Reaching a search field must not open the on-screen keyboard, which would take over the arrow keys.
    for (const field of document.querySelectorAll('input[type="search"]')) field.readOnly = true;
    window.Practice?.render();
    document.dispatchEvent(new Event('tv')); // the app learns this a moment after the first drawing
  };
  if (new URLSearchParams(location.search).has('tv')) markTv();
  plugin?.device().then(info => {
    if (!info.tv) return;
    markTv();
    requestAnimationFrame(() => focusFirst());
  }).catch(() => {});

  // Paintings. Each passage has a list of scenes that the screen moves through.
  const ART = {
    pattaLalita: ['lalita.webp', 'Lalitā on the lotus'],
    pattaDurga: ['durga.webp', 'Durgā on her lion'],
    sripura: ['art/lalita-sripura.webp', 'Lalitā in Śrīpura'],
    chidagni: ['art/lalita-chidagni.webp', 'Rising from the fire of consciousness'],
    yoganidra: ['art/durga-yoganidra.webp', 'Yoganidrā and the waking of Viṣṇu'],
    mahishasura: ['art/durga-mahishasura.webp', 'Mahiṣāsuramardinī'],
    stuti: ['art/durga-stuti.webp', 'The gods praise Devī'],
    chamunda: ['art/durga-chamunda.webp', 'Kālī Cāmuṇḍā with Ambikā'],
    matrikas: ['art/durga-matrikas.webp', 'The seven Mothers'],
    boon: ['art/durga-boon.webp', 'Suratha and Samādhi worship Devī'],
  };
  const CHAPTER_ART = [
    ['stuti'], ['yoganidra'], ['mahishasura'], ['mahishasura'], ['stuti', 'mahishasura'], ['stuti'],
    ['chamunda'], ['chamunda'], ['matrikas', 'chamunda'], ['matrikas'], ['matrikas', 'mahishasura'],
    ['stuti'], ['boon'], ['boon', 'stuti'],
  ];
  const CARITA = { 1: 'Prathama carita, Mahākālī', 2: 'Madhyama carita, Mahālakṣmī', 5: 'Uttama carita, Mahāsarasvatī' };
  const CARD_SECONDS = 9;
  const CHAPTERS = ['Durgā Saptaślokī', 'Madhu and Kaiṭabha', 'The army of Mahiṣāsura', 'The defeat of Mahiṣāsura',
    'The gods praise Devī', 'Śumbha’s messenger', 'Dhūmralocana', 'Caṇḍa and Muṇḍa', 'Raktabīja', 'Niśumbha',
    'Śumbha', 'Nārāyaṇī Stuti', 'Devī’s promise', 'Boons for Suratha and Samādhi'];

  const KEY = 'devi-listen-1';
  // Paces of the voice, as in Sandhyavandanam, and a slow one to learn with. The pitch never changes, so it stays on the tanpura's Sa.
  const PACES = [[.65, 'For learning'], [.85, 'Slower'], [1, 'As recorded'], [1.15, 'Faster'], [1.35, 'Brisk']];
  const paceNear = value => PACES.reduce((best, pace) => Math.abs(pace[0] - value) < Math.abs(best[0] - value) ? pace : best)[0];
  const lasts = seconds => { const m = Math.round(seconds / 60);
    return seconds < 600 ? Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0') : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + m % 60 + ' min'; };
  const ART_SECONDS = 45;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  saved.places ||= {};

  function store() {
    try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {}
  }

  /* ---------- playback: one interface, two backends ---------- */

  function webBackend(emit) {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.preservesPitch = audio.webkitPreservesPitch = true;
    let cues = [], repeat = false, timer = 0, meta = null, pending = null;

    const passageAt = time => Math.max(0, Math.min(cues.length - 2, cues.findLastIndex(c => c <= time + .02)));
    const report = (ended = false) => emit({ playing: !audio.paused && !audio.ended, position: pending ?? audio.currentTime, ended }); // a slow stream has not reached its place yet

    // timeupdate is too coarse for looping, so schedule the jump at the passage end.
    function schedule() {
      clearTimeout(timer);
      if (!repeat || audio.paused || cues.length < 2) return;
      const i = passageAt(audio.currentTime);
      const wait = (cues[i + 1] - audio.currentTime) / audio.playbackRate * 1000 - 30;
      timer = setTimeout(() => {
        audio.currentTime = cues[i];
        schedule();
      }, Math.max(0, wait));
    }

    audio.addEventListener('loadedmetadata', () => {
      if (pending !== null) audio.currentTime = pending;
      pending = null;
    });
    audio.addEventListener('play', () => { report(); schedule(); });
    audio.addEventListener('pause', () => { clearTimeout(timer); report(); });
    audio.addEventListener('seeked', () => { report(); schedule(); });
    audio.addEventListener('timeupdate', () => report());
    audio.addEventListener('ended', () => {
      if (repeat && cues.length > 1) { audio.currentTime = cues.at(-2); audio.play().catch(() => {}); }
      else report(true);
    });
    audio.addEventListener('error', () => emit({ playing: false, position: 0, error: true }));

    const session = navigator.mediaSession;
    function announce() {
      if (!session || !meta) return;
      session.metadata = new MediaMetadata({
        title: meta.title, artist: 'Devī Pārāyaṇa', album: meta.album,
        artwork: [{ src: meta.artwork, sizes: '512x512', type: 'image/jpeg' }],
      });
    }

    return {
      load(track) {
        cues = track.cues;
        meta = track;
        audio.src = './' + track.src;
        audio.defaultPlaybackRate = audio.playbackRate = track.rate;
        pending = track.position;
        audio.load();
        announce();
      },
      describe(title) { if (meta) { meta.title = title; announce(); } },
      play() {
        audio.play().catch(error => {
          if (error.name !== 'AbortError') emit({ playing: false, position: audio.currentTime, error: true });
        });
      },
      pause() { audio.pause(); },
      // Safari lets a page start sound later only if a tap has already started it once.
      prime() { audio.play().catch(() => {}); audio.pause(); },
      seek(seconds) {
        if (audio.readyState) audio.currentTime = seconds;
        else pending = seconds;
      },
      loops(track) { cues = track.cues; schedule(); },
      rate(value) { audio.defaultPlaybackRate = audio.playbackRate = value; schedule(); },
      repeat(value) { repeat = value; schedule(); },
      stop() {
        audio.pause();
        audio.removeAttribute('src');
        meta = null;
        if (session) session.metadata = null;
      },
      sync() { if (meta) report(); },
      handlers(actions) {
        if (!session) return;
        for (const [name, handler] of Object.entries(actions)) {
          try { session.setActionHandler(name, handler); } catch {}
        }
      },
      progress(duration, position, playbackRate) {
        try { session?.setPositionState({ duration, position: Math.min(position, duration), playbackRate }); } catch {}
      },
    };
  }

  function nativeBackend(emit) {
    // A report of the last recording must not be read as a place in the one being loaded.
    let loading = 0;
    plugin.addListener('state', state => { if (!loading) emit(state); });
    const call = (name, args) => plugin[name](args).catch(() => emit({ playing: false, position: 0, error: true }));
    return {
      load(track) { loading++; return plugin.load(track).then(() => loading--, () => { loading--; emit({ playing: false, position: 0, error: true }); }); },
      describe() {},
      play: () => call('play'),
      pause: () => call('pause'),
      seek: position => call('seek', { position }),
      // The service reads its boundaries from the loaded item, so load it again.
      loops(track, repeat, resume) {
        call('load', track);
        call('setRepeat', { repeat });
        if (resume) call('play');
      },
      rate: rate => call('setRate', { rate }),
      repeat: repeat => call('setRepeat', { repeat }),
      stop: () => call('stop'),
      sync: () => plugin.state().then(emit).catch(() => {}),
      handlers() {},
      progress() {},
    };
  }

  /* ---------- remote and keyboard focus ---------- */

  const FOCUSABLE = 'a[href], button:not(:disabled), select, input:not([type="hidden"]), summary';

  function focusScope() {
    const due = document.getElementById('dueBanner');
    // The reminder holds the remote until it is answered: it floats over the page, where the arrows could not find it again.
    return document.querySelector('dialog[open]') || (isTv() && !due.hidden && !document.body.classList.contains('stage-open') ? due : null) || (document.body.classList.contains('stage-open')
      ? document.getElementById('stage') : document.body);
  }

  function candidates() {
    return [...focusScope().querySelectorAll(FOCUSABLE)].filter(el =>
      el.offsetParent !== null || getComputedStyle(el).position === 'fixed')
      .filter(el => !el.closest('[inert], .skip-link, .tv .brand') && el.tabIndex >= 0 && el.getClientRects().length)
      .filter(inSight);
  }

  /** On the recitation screen a verse or name scrolled out of its pane lies, unseen, behind the controls. In a pane that
      holds the focus, the next one along can be scrolled to. */
  function inSight(el) {
    const pane = el.closest('.stage-reading, #stage > .stage-meaning');
    if (!pane || pane.contains(document.activeElement)) return true;
    const box = pane.getBoundingClientRect(), at = el.getBoundingClientRect();
    return at.bottom > box.top + 8 && at.top < box.bottom - 8;
  }

  function focusFirst() {
    if (!isTv()) return;
    const scope = focusScope();
    if (scope.contains(document.activeElement) && document.activeElement !== scope &&
        document.activeElement.matches(FOCUSABLE) && document.activeElement.getClientRects().length) return;
    const items = candidates();
    (items.find(el => el.matches('[data-stage="kindle"]')) || items.find(el => el.matches('[data-stage="play"], .stage-onward, .continue, .folio, .sitting, #libraryList .index-row')) ||
      items.find(el => el.closest('main')) || items.find(el => el.matches('[aria-current]')) || items[0])?.focus({ preventScroll: true });
  }

  const inMenu = el => Boolean(el.closest('.site-header'));
  let leftFrom = null;

  function moveFocus(key) {
    const items = candidates();
    const current = document.activeElement;
    if (!items.includes(current)) { focusFirst(); return; }
    // The long scroll of all the text is walked verse by verse. Left and Right leave it for the controls.
    if (current.matches('.stage-item')) {
      const list = [...current.parentElement.querySelectorAll('.stage-item')], at = list.indexOf(current);
      const next = /Up|Down/.test(key) ? list[at + (key === 'ArrowUp' ? -1 : 1)] : null;
      if (next) { next.focus({ preventScroll: true }); next.scrollIntoView({ block: 'center' }); return; }
      if (!/Up/.test(key)) { document.querySelector('#stage [data-el="play"], #stage [data-el="onward"]')?.focus(); return; }
    }
    const from = current.getBoundingClientRect();
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
    const sign = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
    const centre = rect => [rect.left + rect.width / 2, rect.top + rect.height / 2];
    const [x, y] = centre(from);
    const scope = focusScope();
    let choices = items.filter(item => item !== current && item.getAttribute('aria-disabled') !== 'true');
    if (scope === document.body) {
      // The menu and the page are separate columns. Up and Down stay inside one, Left and Right cross over.
      const menu = inMenu(current);
      const same = choices.filter(item => inMenu(item) === menu);
      if (!horizontal) choices = same;
      else if (menu) choices = choices.filter(item => !inMenu(item));
      else if (sign < 0) {
        const beside = same.filter(item => {
          const rect = item.getBoundingClientRect();
          // Beside it, or a wide row that this control stands on, as "I chanted today" does.
          return (rect.right <= from.left + 4 || (rect.left < from.left - 4 && rect.right >= from.right)) && rect.top < from.bottom && rect.bottom > from.top;
        });
        if (beside.length) choices = beside;
        else {
          leftFrom = current;
          const here = choices.find(item => inMenu(item) && item.matches('[aria-current]'));
          choices = here ? [here] : choices.filter(inMenu);
        }
      } else choices = same;
      if (horizontal && menu && sign > 0 && items.includes(leftFrom)) {
        // Return to the row the menu was opened from.
        leftFrom.focus({ preventScroll: true });
        leftFrom.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        return;
      }
    }
    let best = null, bestScore = Infinity;
    for (const item of choices) {
      const rect = item.getBoundingClientRect(), [ix, iy] = centre(rect);
      const along = (horizontal ? ix - x : iy - y) * sign;
      if (along < 4) continue;
      // A control that stands on this row is the next one down, wherever along the row it stands.
      const onRow = key === 'ArrowDown' && rect.left >= from.left && rect.right <= from.right && rect.top < from.bottom;
      const across = onRow ? 0 : Math.abs(horizontal ? iy - y : ix - x);
      const score = along + across * (horizontal ? 4 : 2);
      if (score < bestScore) { best = item; bestScore = score; }
    }
    const scroller = scope.matches('dialog') ? scope : scope === document.body && !inMenu(current) ? document.scrollingElement : null;
    if (!horizontal && scroller) {
      // Text between two controls is read by scrolling before the focus moves on.
      const target = best?.getBoundingClientRect();
      const gap = !target ? Infinity : sign > 0 ? target.top - innerHeight : -target.bottom;
      const before = scroller.scrollTop;
      if (gap > innerHeight * .2) scroller.scrollBy(0, sign * innerHeight * .4);
      if (scroller.scrollTop !== before) return;
    }
    if (best) {
      best.focus({ preventScroll: true });
      best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  window.focusTv = () => focusFirst();

  /* ---------- stage ---------- */

  window.createListenStage = ({ paintOpenings, paintScripts, textsFailed, loadTexts, icon, indic, escape, getVerses, getBhagas, chooseBhagas, getSettings, passageTitle, lalita, devi }) => {
    const stage = document.getElementById('stage');
    const $ = name => stage.querySelector('[data-el="' + name + '"]');
    const behind = () => [document.querySelector('.site-header'), document.getElementById('mainContent'),
      document.querySelector('.site-footer'), document.getElementById('skipLink')];
    const player = (plugin ? nativeBackend : webBackend)(onState);
    // The voice never comes in cold: the tanpura is heard first, and the voice enters over it.
    const backend = { ...player, play: arrive,
      pause() { settle(); player.pause(); },
      load(track) { settle(); begun = false; player.load(track); },
      stop() { settle(); player.stop(); } };
    const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    let durga = null, loading = null, deck = null, index = 0, playing = false, position = 0;
    let open = false, opened = null, token = 0, hideTimer = 0, artTimer = 0, artIndex = 0, artList = [];
    let repeat = 0, direction = 1, lastRoute = null, hidden = false, listKey = '', rate = saved.rate > 0 ? paceNear(saved.rate) : 1;
    let card = null, cardTimer = 0, entering = 0, carryOn = false, voiceless = false;
    let arriving = null, begun = false; // the tanpura is sounding and the voice is about to enter; this recording has been started
    let asked = null; // the route last asked for, to try again when its text could not be loaded
    let touring = false; // the guide is showing the controls: nothing is saved, counted or hidden
    let wakeLock = null, enteredFromApp = false, lastSave = 0, sleepTimer = 0;

    const underway = () => playing || Boolean(arriving);

    function arrive() {
      if (arriving) return;
      const first = !begun, silent = Tanpura.isSilent() || !deck.audio.sa;
      const lead = silent ? 0 : first ? 2500 : 900;
      begun = true;
      // With the screen off a browser may not let the voice start later.
      if (document.hidden || !lead) { player.play(); return; }
      const mine = arriving = { timer: 0, entered: false, enter() { // over once the player says the voice is sounding
        if (mine.entered) return;
        mine.entered = true;
        clearTimeout(mine.timer);
        player.play();
      } };
      player.prime?.();
      Tanpura.accompany(deck.audio.sa);
      awake(true);
      renderControls();
      saidWait = true;
      status('The tanpura first, then the voice.');
      // The first time, the tanpura may still be loading. The voice does not wait long for it.
      Promise.race([Tanpura.heard(), new Promise(done => setTimeout(done, 1500))]).then(() => {
        if (arriving === mine && !mine.entered) mine.timer = setTimeout(mine.enter, lead);
      });
    }

    let saidWait = false; // the line under the verse says that the voice is coming
    function heardVoice() { if (saidWait) { saidWait = false; status(); } }

    /** Gives up the wait, and the tanpura fades. */
    function settle() {
      if (!arriving) return;
      clearTimeout(arriving.timer);
      arriving = null;
      Tanpura.accompany();
      if (open && deck) { heardVoice(); awake(playing); renderControls(); }
    }

    async function loadDurga() {
      loading ||= Promise.all(['data/devi.json', 'data/tracks.json', 'data/devi-en.json'].map(async url => {
        const response = await fetch('./' + url);
        if (!response.ok) throw Error(url);
        return response.json();
      })).catch(error => { loading = null; throw error; });
      const [chapters, tracks, english] = await loading;
      await Recordings.open(tracks);
      return { chapters, tracks, english };
    }

    function lalitaDeck() {
      const verses = getVerses();
      const cues = window.lalitaRecitationCues || {};
      const ids = Object.keys(cues);
      // The Pūrva Bhāga goes before the Dhyānam and the Uttara Bhāga after the names, for those who chant them.
      const outer = getSettings().bhagas ? getBhagas() : [], before = outer.filter(verse => verse.category === 'purva');
      const all = [...before, ...verses, ...outer.filter(verse => verse.category === 'uttara')];
      const complete = ids.length === verses.length, sung = window.bhagaCues || {};
      // Up to three recordings, chanted as one: the Pūrva Bhāga, the Dhyānam with the names, and the Uttara Bhāga.
      const part = (key, ids, cues, sa, covers) => ids.length && ids.every(id => cues[id]) ? {
        key, sa, src: Recordings.path(key), streamed: Recordings.available, covers, credit: 'Study recording, synthesized with Vāgdhenu',
        first: all.findIndex(verse => verse.id === ids[0]), cues: [...ids.map(id => cues[id][0]), cues[ids.at(-1)].at(-1)],
        lines: [...ids.flatMap(id => cues[id].slice(0, -1)), cues[ids.at(-1)].at(-1)],
      } : null;
      const of = category => outer.filter(verse => verse.category === category).map(verse => verse.id);
      const names = part('lalita', ids, cues, window.lalitaSa, complete ? before.length ? 'the Dhyānam and the names' : 'the whole hymn'
        : 'Ślokas 1–' + passageTitle(verses.find(verse => verse.id === ids.at(-1)) || verses[0]).match(/\d+(?!.*\d)/)[0]);
      const parts = [part('purva', of('purva'), sung.purva || {}, window.bhagaSa, 'the Pūrva Bhāga'), names,
        part('uttara', of('uttara'), sung.uttara || {}, window.bhagaSa, 'the Uttara Bhāga')].filter(Boolean);
      const timed = Object.assign({}, cues, sung.purva, sung.uttara);
      return {
        whole: Boolean(outer.length), work: 'lalita', key: 'lalita', album: 'Śrī Lalitā Sahasranāmam', heading: 'Śrī Lalitā Sahasranāmam',
        passages: all.map(verse => ({
          id: verse.id, title: passageTitle(verse), scripts: verse.scripts, verse,
          lines: timed[verse.id]?.length === verse.scripts.dev.split('\n').length + 1 ? timed[verse.id] : undefined,
        })),
        start: () => saved.places.lalita?.passage || lalita.place() || all[0].id,
        isSaved: i => lalita.isSaved(all[i].id),
        toggleSave: i => lalita.toggleSave(all[i].id),
        parts, audio: names || null,
        art: passage => {
          const early = /^S(\d+)$/.exec(passage.id);
          return early && Number(early[1]) <= 20
            ? ['chidagni', 'pattaLalita', 'sripura'] : ['sripura', 'pattaLalita', 'chidagni'];
        },
        thumb: 'art/thumb-lalita.jpg',
      };
    }

    function durgaDeck(chapter) {
      const rows = durga.chapters[chapter];
      const cues = durga.tracks[chapter]?.cues;
      const count = cues ? cues.length - 1 : 0;
      const starts = durga.tracks[chapter]?.starts;
      const label = chapter ? 'Mantra ' : 'Verse ';
      // One piece of English may cover several mantras, where the translator's sentence runs across them.
      const english = number => durga.english[chapter]?.find(({ n }) => {
        const [first, last = first] = n.split('-').map(Number);
        return number >= first && number <= last;
      });
      return {
        work: 'durga', chapter, key: 'durga/' + chapter, album: 'Durgā Saptaśatī',
        heading: chapter ? chapter + '. ' + CHAPTERS[chapter] : CHAPTERS[0],
        passages: rows.map((row, i) => ({ id: row.n.split('-')[0], title: label + row.n.replace('-', '–'), scripts: row.scripts, ref: row.ref,
          english: english(parseInt(row.n, 10)), n: row.n,
          lines: starts?.[i] && row.scripts.dev.split('\n').length === starts[i].length + 1
            ? [cues[i], ...starts[i].map(start => cues[i] + start), cues[i + 1]] : undefined })),
        start: () => (rows[devi.place(chapter)] || rows[0]).n.split('-')[0],
        next: chapter && chapter < CHAPTERS.length - 1 ? '#listen/durga/' + (chapter + 1) + '/1' : null,
        isSaved: i => devi.isMarked(chapter + '/' + rows[i].n.split('-')[0]),
        toggleSave: i => devi.toggleMark(chapter + '/' + rows[i].n.split('-')[0]),
        audio: count ? {
          sa: durga.tracks[chapter].sa, src: Recordings.path(chapter), first: 0, cues, streamed: Recordings.available && chapter > 0,
          covers: count === rows.length ? 'the whole ' + (chapter ? 'chapter' : 'hymn')
            : label + rows[0].n + '–' + rows[count - 1].n.split('-').at(-1),
          credit: 'Study recording, synthesized with Vāgdhenu',
          lines: starts && [...starts.flatMap((lines, i) => [cues[i], ...lines.map(start => cues[i] + start)]), cues.at(-1)],
        } : null,
        art: () => [...CHAPTER_ART[chapter], 'pattaDurga'],
        thumb: 'art/thumb-durga.jpg',
      };
    }

    /** The recording that holds a passage. deck.audio is always the one that holds the reader's place, where there is one. */
    const partOf = i => (deck.parts || [deck.audio]).find(part => part && i >= part.first && i < part.first + part.cues.length - 1);

    const audioSlot = (i = index) => {
      const slot = deck?.audio ? i - deck.audio.first : -1;
      return slot >= 0 && slot < deck.audio?.cues.length - 1 ? slot : -1;
    };

    /* Everything but Play, Back and Next is under More, each with a line that says what it does or how it stands.
       "stays": the sheet stays open, because nothing on the screen behind has changed. */
    const TOOLS = [['meaning', 'meaningToggle', 'Meaning', 'book', 'In English'], ['repeat', 'repeat', 'Repeat', 'repeat', '', 'stays'], ['rate', 'rate', 'Pace', 'chant', ''],
      ['settings', 'size', 'Text size', 'size', 'And other settings'], ['tanpura', 'tanpura', 'Tanpura', 'tanpura', '', 'stays'], ['save', 'saveToggle', 'Save', 'bookmark', 'Keep this verse in Names', 'stays'],
      ['hide', 'hideToggle', 'Hide the words', 'eye', 'To chant from memory'], ['all', 'allToggle', 'All text', 'list', 'One long page'], ['picture', 'pictureToggle', 'Picture', 'image', ''],
      ['shrine', 'shrineToggle', 'Pūjāgṛha', 'lamp', 'Bell, lamp, chanting and ārati']];
    // On a wide screen the meaning takes the painting's side. On a phone it takes the painting's room.
    const WIDE = matchMedia('(min-aspect-ratio: 1/1), (min-width: 840px)');
    const beside = () => WIDE.matches && !saved.all;
    const crowded = () => Boolean(saved.meaning) && !saved.all && !inShrine();

    function frame() {
      stage.innerHTML =
        '<div class="stage-shrine"></div><div class="stage-art night">' + Scene.stars + Scene.river() + Ambience.motes +
          '<div class="stage-frame" data-el="frame"></div>' +
          '<button type="button" class="stage-caption" data-stage="art" data-el="caption" aria-label="Show the next painting"></button></div>' +
        '<header class="stage-top stage-chrome"><button type="button" data-stage="back" data-t-label="Leave the text" aria-label="Leave the text">' + icon('back') + '</button>' +
          '<span class="stage-side"><button type="button" class="script-button" data-dialog="scriptDialog"><span class="sr-only">Script: </span><span data-script-name></span></button>' +
          '<button type="button" class="stage-help" data-open-tour>' + icon('help') + Words.span('Help') + '</button></span></header>' +
        '<div class="stage-main">' +
          '<button type="button" class="stage-grab" data-stage="size" data-el="grab" aria-label="Resize the text sheet"></button>' +
          '<div class="stage-title stage-chrome"><h1 data-el="heading"></h1>' +
            '<div class="stage-passage"><select data-el="pick" aria-label="Go to passage"></select></div><div class="stage-ribbon" data-el="ribbon"></div>' +
            '<button type="button" class="stage-way" data-stage="way" data-el="way" aria-haspopup="dialog" hidden></button>' +
            '<button type="button" class="stage-undo" data-stage="undo" data-el="undo" hidden>' + Words.span('Back to where I was') + '</button></div>' +
          '<div class="stage-reading" data-el="reading" tabindex="-1">' +
            '<div class="stage-verse" data-el="verse"></div>' +
            '<button type="button" class="stage-peek stage-chrome" data-stage="peek" data-el="peek" hidden></button>' +
            '<section class="stage-meaning" data-el="meaning" hidden aria-label="Meaning"></section></div>' +
          '<div class="shrine-name" data-el="named" hidden></div>' +
          '<div class="stage-controls stage-chrome">' +
            '<p class="stage-status" data-el="status" role="status"></p>' +
            '<div class="stage-buttons">' +
              '<button type="button" data-stage="previous" data-el="previous">' + icon('back') + Words.span('Back') + '</button>' +
              '<button type="button" data-stage="play" data-el="play" class="stage-play"></button>' +
              '<button type="button" data-stage="next" data-el="onward" class="stage-onward button button-primary"><span></span></button>' +
              '<button type="button" data-stage="next" data-el="next">' + icon('arrow') + '<span></span></button>' +
              '<button type="button" class="stage-more-button" data-stage="more" data-el="more" aria-haspopup="dialog">' + icon('more') + Words.span('More') + '</button>' +
            '</div></div></div>' +
        '<dialog class="stage-more" data-el="sheet" aria-labelledby="moreName"><div class="dialog-heading"><h2 id="moreName">' + Words.span('More') + '</h2><button type="button" class="icon-button" data-close data-t-label="Close" aria-label="Close">' + icon('close') + '</button></div>' +
          '<div class="stage-track" data-el="track"><input type="range" data-el="seek" min="0" step=".01" aria-label="Recitation position">' +
            '<span><em data-el="clock"></em><em data-el="total"></em></span></div>' +
          '<div class="tools">' + TOOLS.map(([action, name, label, glyph, note]) =>
            '<button type="button" class="tool" data-stage="' + action + '" data-el="' + name + '">' + icon(glyph) + '<span>' + Words.span(label) + '<small>' + (note ? Words.span(note) : '') + '</small></span></button>').join('') + '</div>' +
          '<p class="stage-credit" data-el="credit" role="status"></p></dialog>' +
        '<div class="shrine-acts stage-chrome" role="group" aria-label="In the Pūjāgṛha">' + [['bell', 'Ring the bell'], ['flowers', 'Offer flowers'], ['arati', 'Close with the ārati']].map(([name, label]) =>
          '<button type="button" data-stage="' + name + '" data-el="' + name + '" aria-label="' + label + '" data-t-label="' + label + '">' + icon(name) + '<span aria-hidden="true">' + Words.span(label.split(' ').at(-1).replace(/^./u, c => c.toUpperCase())) + '</span></button>').join('') + '</div>' +
        '<section class="shrine-gate" data-el="gate" aria-label="Before you begin" hidden><p class="gate-word" data-el="gateWord"></p><h2 data-el="gateTitle"></h2><p data-el="gatePlace"></p>' +
          '<button type="button" class="button button-primary" data-stage="kindle">' + icon('lamp') + Words.span('Light the lamp') + '</button>' +
          '<button type="button" class="gate-other" data-stage="kindle-other" data-el="gateOther"></button><p class="gate-close">' + Words.span('When you finish, or wish to stop, offer the ārati.') + '</p></section>' +
        '<p class="sr-only" aria-live="polite" data-el="announce"></p>';
      $('shrineToggle').hidden = !ShrineView.available();
      // On TV the paintings change by themselves, and their name is not a stop for the remote.
      if (isTv()) $('caption').tabIndex = -1;
      if (isTv()) $('seek').setAttribute('aria-label', 'Recitation position. Left and right move ten seconds');
      size(SIZES.includes(saved.size) ? saved.size : SIZES[0]);
      paintScripts();
      Words.paint(stage);
      // The sheet closes when the space round it is pressed.
      $('sheet').addEventListener('click', event => { if (event.target === $('sheet')) { const box = $('sheet').getBoundingClientRect(); if (event.clientY < box.top || event.clientY > box.bottom || event.clientX < box.left || event.clientX > box.right) $('sheet').close(); } });
    }

    /* ---------- the Pūjāgṛha ("shrine" in the code): bell, lamp, recitation, ārati and closing doors as one act of worship ---------- */
    const PUJAGRHA = { dev: 'पूजागृहम्', iast: 'Pūjāgṛham', tam: 'பூஜாக்³ருஹம்', tel: 'పూజాగృహమ్' };
    const shrine = ShrineView.create({
      stage, icon, tv: isTv(),
      ask: () => ({ deck, index, position, playing, rate, slot: audioSlot(), sounding: Tanpura.isOn() || Boolean(arriving) }),
      name(nama) {
        const box = $('named');
        if (!box || !deck) return;
        // Its room is kept for the whole verse, so the text does not move when the first name lights.
        box.hidden = !deck.passages[index]?.verse?.namas?.length;
        // The name itself is already on screen, being sung. Only its meaning is added here.
        box.innerHTML = !nama ? '' : '<span>' + escape(nama.gloss) + '</span><small>' + (nama.n ? 'Name ' + nama.n + ' · ' : '') + 'Sastry, 1925</small>';
      },
      turned() {},
      fail() {
        saved.shrine = false;
        store();
        if (!open || !deck) return;
        dress();
        renderControls();
        status('The Pūjāgṛha cannot be shown on this device.');
      },
    });
    Recordings.onChange(i => { if (typeof i === 'string' && open && deck?.work === 'lalita') status(); });

    const inShrine = () => !touring && Boolean(saved.shrine) && ShrineView.available();
    const gated = () => stage.classList.contains('gated');

    /** Puts the screen in the shrine or takes it out, as chosen. */
    function dress() {
      const on = inShrine(), gate = on && !shrine.kindled;
      stage.classList.toggle('in-shrine', on);
      stage.classList.toggle('gated', gate);
      $('gate').hidden = !gate;
      stage.querySelector('.stage-main').inert = stage.querySelector('.shrine-acts').inert = gate;
      if (!on) { shrine.close(); return; }
      // The word as the Uttara Bhāga of Lalitā has it (docs/research/pujagrha.md).
      $('gateWord').innerHTML = indic(PUJAGRHA[getSettings().script], getSettings().script);
      $('gateTitle').textContent = deck.heading;
      const here = deck.passages[index].title, voiced = audioSlot() >= 0, listen = opensAtVoice();
      $('gatePlace').textContent = voiced ? T('{place}, with the recitation', { place: Words.place(here) }) : listen ? 'The recitation of ' + deck.audio.covers
        : here + (Tanpura.isSilent() ? '. No recording here yet.' : '. No recording here yet, so the tanpura plays.');
      $('gateOther').hidden = voiced || !deck.audio;
      if (deck.audio) $('gateOther').textContent = listen ? 'Read from ' + here + (Tanpura.isSilent() ? '' : ' with the tanpura') : 'Listen to ' + deck.audio.covers;
      shrine.open(deck);
      if (gate) $('gate').querySelector('button').focus({ preventScroll: true });
    }

    /** Before the recorded verses, the lamp leads to the voice. Further on, it keeps the reader's place. */
    const opensAtVoice = () => Boolean(deck.audio) && audioSlot() < 0 && index < deck.audio.first && deck.passages[index].verse?.category !== 'purva';

    function kindle(other = false) {
      const listen = audioSlot() >= 0 || (deck.audio && opensAtVoice() !== other);
      shrine.kindle();
      dress();
      main().focus({ preventScroll: true });
      // A recording starts by itself. Where there is none, the bell is rung and the tanpura begins.
      const rung = atDoors;
      atDoors = false;
      if (listen) {
        // One bell to begin: at the doors, or here for those who came another way.
        if (!rung && !underway() && !bellBefore(index)) shrine.ring();
        if (!underway()) play();
      }
      else {
        if (!rung) shrine.ring();
        if (!Tanpura.isOn() && Tanpura.start(getSettings().pitch)) awake(true);
        renderControls();
      }
      wake();
    }

    let atDoors = false; // the bell at the doors has been rung for this recitation
    let before = false; // whether the shrine was already chosen when its doors were shown
    /** The doors were closed again without going in. */
    function stayOut() { atDoors = false; saved.shrine = before; store(); if (open && deck) { dress(); renderControls(); } }
    document.addEventListener('click', event => {
      if (event.target.closest?.('[data-enter-shrine]')) { before = Boolean(saved.shrine); atDoors = event.target.closest('#openDoors') !== null; saved.shrine = true; store(); }
      // Every other way to a text opens it for reading, straight away.
      else if (saved.shrine && !open && event.target.closest?.('a[href^="#listen"], [data-jump]')) { saved.shrine = false; store(); }
    }, true);

    /* The sheet rests at one of these painting heights on a portrait phone. */
    const SIZES = [40, 56, 26];
    function size(value) {
      // The resting height is left to CSS, which shrinks it on short screens.
      if (value === SIZES[0]) stage.style.removeProperty('--art');
      else stage.style.setProperty('--art', value + 'dvh');
    }

    function showArt(next, instant = false) {
      artIndex = (next + artList.length) % artList.length;
      const [src, caption] = ART[artList[artIndex]];
      const frameEl = $('frame');
      $('caption').textContent = caption;
      $('caption').setAttribute('aria-label', caption + '. Show the next painting');
      if (frameEl.lastElementChild?.dataset.src === src) return;
      const image = new Image();
      image.dataset.src = src;
      image.alt = caption;
      image.src = './' + src;
      const place = () => {
        if (frameEl.lastElementChild?.dataset.src === src) return;
        if (instant) frameEl.textContent = '';
        frameEl.append(image);
        setTimeout(() => { while (frameEl.childElementCount > 1 && frameEl.lastElementChild === image) frameEl.firstElementChild.remove(); }, 1300);
      };
      image.decode().then(() => { if (open && artList[artIndex] && ART[artList[artIndex]][0] === src) place(); }).catch(() => {});
    }

    function cycleArt() {
      clearInterval(artTimer);
      artTimer = setInterval(() => { if (!document.hidden) showArt(artIndex + 1); }, ART_SECONDS * 1000);
    }

    function meaningHtml(passage) {
      if (deck.work === 'durga') {
        const { english } = passage;
        const ref = passage.ref?.split('.');
        const source = ref ? '<p class="' + (english ? 'credit' : 'stage-unavailable') + '"><a class="text-link" href="#listen/durga/' + ref[0] + '/' + parseInt(ref[1], 10) +
          '">Saptaśatī ' + escape(passage.ref) + '</a></p>' : '';
        if (english) {
          const [first, last] = english.n.split('-');
          return (last && english.n !== passage.n ? '<p class="credit">Mantras ' + first + '–' + last + ' together</p>' : '') +
            '<p class="english">' + escape(english.text) + '</p>' + (english.note ? '<p class="credit">' + escape(english.note) + '</p>' : '') +
            '<p class="credit">Translation: F. Eden Pargiter, 1904</p>' + source;
        }
        return '<p class="stage-unavailable">No English translation for this passage yet.</p>' + source;
      }
      const script = getSettings().script;
      const credit = '<p class="credit">Translation: R. Ananthakrishna Sastry, 1925</p>';
      const { english: outer } = passage.verse;
      if (outer) return (outer.n !== passage.verse.sloka ? '<p class="credit">Verses ' + outer.n + ' together</p>' : '') +
        '<p class="english">' + escape(outer.text) + '</p>' + credit;
      if (passage.verse.category === 'dhyanam') return passage.verse.meaning ? '<p>' + escape(passage.verse.meaning) + '</p>' + credit
        : '<p class="stage-unavailable">Sastry’s book does not translate this verse, so there is no English for it here.</p>';
      return '<div class="stage-names">' + passage.verse.namas.map(name =>
        '<button type="button" data-meaning="' + name.n + '" aria-haspopup="dialog">' + indic(name.scripts[script]) + ' ' +
        '<span>' + escape(name.gloss) + '</span></button>').join('') + '</div>' + credit;
    }

    /** Marks where a long word may be divided: between whole syllables, two or more from either end, never inside a conjunct.
        The marks are soft hyphens. They do nothing until a word is too long for the screen (see fit). */
    const letters = window.Intl?.Segmenter ? new Intl.Segmenter('und', { granularity: 'grapheme' }) : null;
    const JOINED = /[\u094D\u0BCD\u0C4D][\u00B2\u00B3\u00B9\u2070-\u2079]*$/;
    function divide(line, script) {
      if (!letters) return line;
      return line.split(' ').map(word => {
        const parts = [];
        if (script === 'iast') parts.push(...word.split(/(?<=[aiuāīūṛṝḷeo])(?=[^aiuāīūṛṝḷeoṃḥ\s][aiuāīūṛṝḷeo])/));
        else for (const { segment } of letters.segment(word)) {
          const last = parts.length - 1;
          if (last >= 0 && (JOINED.test(parts[last]) || JOINED.test(segment) || /^[\u00B2\u00B3\u00B9\u2070-\u2079]/.test(segment))) parts[last] += segment;
          else parts.push(segment);
        }
        return parts.length < 4 ? word : parts.map((part, i) => part + (i > 0 && i < parts.length - 2 ? '\u00AD' : '')).join('');
      }).join(' ');
    }

    /** Sets each verse as large as its room allows. First it is made smaller until its longest word fits on a line.
        Only when that would be too small to read is the word divided. A single verse is also kept within the height. */
    function fit() {
      if (!open || !deck || !$('verse')) return;
      const verse = $('verse'), reading = $('reading'), items = saved.all ? [...verse.querySelectorAll('.stage-item')] : [verse];
      for (const item of [verse, ...items]) { item.style.removeProperty('--fit'); item.classList.remove('divided'); }
      const room = (items[0].querySelector('.stage-line')?.clientWidth || 0) - 2;
      if (room < 60) return;
      const size = parseFloat(getComputedStyle(items[0]).fontSize), least = Math.min(1, (isTv() ? 18 : 17) / size);
      verse.classList.add('measuring');
      const widths = items.map(item => Math.max(...[...item.querySelectorAll('.stage-line > .script')].map(line => line.getBoundingClientRect().width)));
      verse.classList.remove('measuring');
      items.forEach((item, i) => {
        const scale = Math.min(1, room / widths[i]);
        if (scale >= Math.max(least, .72)) { if (scale < 1) item.style.setProperty('--fit', scale.toFixed(3)); }
        else { item.classList.add('divided'); item.style.setProperty('--fit', Math.max(least, .86).toFixed(3)); }
      });
      if (saved.all) return;
      const height = (reading.clientHeight - 22 - $('peek').offsetHeight) * (saved.meaning && !beside() ? .5 : 1);
      let scale = parseFloat(verse.style.getPropertyValue('--fit')) || 1;
      const floor = Math.min(least, (isTv() ? 18 : 15.5) / size); // only the few four-line verses need this; across a room, scrolling is better
      while (verse.offsetHeight > height && scale > floor) {
        scale = Math.max(floor, scale - .04);
        verse.style.setProperty('--fit', scale.toFixed(3));
      }
    }
    let fitting = 0, roomBefore = '';
    const refit = () => { cancelAnimationFrame(fitting); fitting = requestAnimationFrame(fit); };
    const roomWatch = window.ResizeObserver && new ResizeObserver(([entry]) => {
      const now = Math.round(entry.contentRect.width) + 'x' + Math.round(entry.contentRect.height);
      if (now !== roomBefore) { roomBefore = now; refit(); }
    });
    new MutationObserver(refit).observe(document.documentElement, { attributes: true, attributeFilter: ['style'] }); // the text size setting
    document.fonts?.addEventListener?.('loadingdone', refit);

    function verseHtml(passage) {
      const { script, dualScript } = getSettings();
      const companion = dualScript && script !== 'iast' ? passage.scripts.iast.split('\n') : null;
      return passage.scripts[script].split('\n').map((line, i) => '<span class="stage-line" data-line="' + i + '">' +
        indic(divide(line, script)) + (companion?.[i] ? indic(companion[i], 'iast', 'span', 'companion') : '') + '</span>').join('');
    }

    function renderText(animate) {
      const passage = deck.passages[index];
      const { script, dualScript } = getSettings();
      const verse = $('verse'), meaning = $('meaning'), reading = $('reading');
      const key = [deck.key, saved.all ? 'all' : index, script, dualScript, Words.tamil()].join('/');
      const rebuilt = key !== listKey;
      if (rebuilt || !$('pick').length) $('pick').innerHTML = deck.passages.map((passage, i) => '<option value="' + i + '">' + escape(Words.place(passage.title + (deck.work === 'durga' ? ' of ' + deck.passages.at(-1).title.match(/\d+$/)[0] : ''))) + (when(i) && ' · ' + when(i)) + '</option>').join('');
      $('pick').value = index;
      stage.classList.toggle('has-way', deck.work === 'lalita');
      $('way').hidden = deck.work !== 'lalita';
      const work = deck.work === 'lalita' ? 'lalita' : deck.chapter ? 'durga' : 'sapta';
      $('ribbon').innerHTML = Scene.ribbon(work, Scene.position(work, { chapter: deck.chapter, index, passage: Number(passage.id) }));
      stage.classList.toggle('all-text', Boolean(saved.all));
      (beside() ? stage : reading).append(meaning);
      if (rebuilt) {
        listKey = key;
        verse.innerHTML = saved.all ? deck.passages.map((item, i) =>
          '<button type="button" class="stage-item" data-pick="' + i + '">' +
          '<small>' + escape(item.title) + (when(i) && '<time>' + when(i) + '</time>') + '</small>' + verseHtml(item) + '</button>').join('') : verseHtml(passage);
      }
      meaning.innerHTML = meaningHtml(passage);
      showMeaning();
      if (rebuilt && !saved.all) fit();
      if (saved.all) {
        verse.querySelector('.selected')?.classList.remove('selected');
        const item = verse.children[index];
        item.classList.add('selected');
        item.after(meaning);
        if (rebuilt) { fit(); browsedAt = 0; }
        if (!browsing()) item.scrollIntoView({ block: rebuilt || item.offsetHeight > reading.clientHeight - 20 ? 'start' : 'nearest' });
      } else if (rebuilt) reading.scrollTop = 0;
      if (animate && !saved.all && !calm()) {
        verse.animate([{ opacity: 0, transform: 'translateX(' + direction * 56 + 'px)' }, { opacity: 1, transform: 'none' }],
          { duration: 420, easing: 'cubic-bezier(.2,0,0,1)' });
      }
    }

    /** What is hidden to be said from memory is hidden from everyone: the words, their meaning, and a screen reader. */
    function showMeaning() {
      const secret = hidden && !stage.classList.contains('revealed');
      $('meaning').hidden = !saved.meaning || secret;
      $('peek').hidden = !hidden;
      $('peek').textContent = T(secret ? 'Show the words' : 'Hide the words');
      for (const line of $('verse').querySelectorAll('.stage-line')) line.toggleAttribute('aria-hidden', secret) && line.setAttribute('aria-hidden', 'true');
    }

    /* In the long scroll, someone looking at another verse is not pulled back to the voice for a while. */
    let browsedAt = 0;
    const browsing = () => Boolean(saved.all) && Date.now() - browsedAt < 12000;
    for (const type of ['wheel', 'touchmove']) stage.addEventListener(type, event => { if (event.target.closest('.stage-reading')) browsedAt = Date.now(); }, { passive: true });
    stage.addEventListener('focusin', event => { if (event.target.matches('.stage-item:not(.selected)')) browsedAt = Date.now(); });
    WIDE.addEventListener('change', () => { if (open && deck) { renderText(false); renderControls(); refit(); } });

    /** Brings the line now being sung into view when the text is taller than its room. */
    function follow(line) {
      if (browsing()) return;
      const reading = $('reading'), box = reading.getBoundingClientRect(), at = line.getBoundingClientRect();
      if (at.top >= box.top + 10 && at.bottom <= box.bottom - 14) return;
      reading.scrollBy({ top: at.top - box.top - Math.max(14, (box.height - at.height) / 2), behavior: calm() ? 'auto' : 'smooth' });
    }

    function highlight() {
      const passage = deck.passages[index];
      const lines = passage.lines;
      let current = -1;
      if (lines && playing && position >= lines[0] && position < lines.at(-1)) current = lines.findLastIndex(c => c <= position);
      stage.classList.toggle('following', current >= 0);
      const verse = saved.all ? $('verse').querySelector('.selected') : $('verse');
      for (const line of verse.querySelectorAll('.stage-line')) {
        const on = Number(line.dataset.line) === current;
        if (on && !line.classList.contains('current')) follow(line);
        line.classList.toggle('current', on);
        // The last half second or so of a line is its closing pause.
        if (on) line.style.setProperty('--sung', Math.min(100, (position - lines[current]) / (lines[current + 1] - lines[current] - .5) * 100).toFixed(1) + '%');
        else line.style.removeProperty('--sung');
      }
    }

    function clock(seconds) {
      return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
    }

    /** Where a passage begins in its recording, as the clock under the scrubber shows it. Empty where there is no recording. */
    const when = i => { const part = partOf(i); return part ? clock(part.cues[i - part.first]) : ''; };

    // Without a recording for this passage, the lit action is to read on.
    const main = () => $(stage.classList.contains('unvoiced') ? 'onward' : 'play');

    /* ---------- the way through the thousand names ----------
       The arch, the numbering and "Go there" follow Sandhyavandanam's Viṣṇu Sahasranāma. */
    let way = null, aim = 0, undoTo = null, undoTimer = 0;

    /** Every passage has its share of the arch, as long as it takes to chant. Those without a recording count as the usual length. */
    function layWay() {
      if (deck.work !== 'lalita') { way = null; return; }
      const cues = deck.audio?.cues || [], usual = cues.length > 1 ? (cues.at(-1) - cues[0]) / (cues.length - 1) : 1;
      const at = [0];
      deck.passages.forEach((_, i) => { const part = partOf(i), n = i - part?.first; at.push(at[i] + (part ? part.cues[n + 1] - part.cues[n] : usual)); });
      const total = at.at(-1), names = deck.passages.findIndex(passage => passage.id === 'S1');
      const hundreds = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(h => deck.passages.findIndex(({ verse }) => verse.namas?.some(nama => nama.n === h * 100 + 1)));
      const dhyanam = deck.passages.findIndex(({ verse }) => verse.category === 'dhyanam'), after = deck.passages.findIndex(({ verse }) => verse.category === 'uttara');
      way = { at: at.map(x => x / total), total, names, dhyanam, after, hundreds, whole: deck.passages.every((_, i) => partOf(i)) };
    }

    /** What a passage is called: its number among the ślokas, or its place in the Dhyānam. */
    function called(i) {
      const { title, verse } = deck.passages[i];
      const of = verse.category === 'dhyanam' ? way.names - way.dhyanam : verse.english ? (verse.category === 'purva' ? 50 : 87) : /\d/.test(title) ? 182 : 0;
      return [Words.place(title), of ? T('of {n}', { n: of }) : ''];
    }

    function namesIn(i) {
      const { category } = deck.passages[i].verse;
      if (category === 'purva') return 'How the names came to be';
      if (category === 'uttara') return 'The fruits of chanting';
      const numbers = (deck.passages[i].verse.namas || []).map(nama => nama.n).filter(Boolean);
      return !numbers.length ? T('Contemplation') : numbers.length === 1 ? T('Name {n}', { n: numbers[0] }) : T('Names {n} to {m}', { n: numbers[0], m: numbers.at(-1) });
    }

    /** Minutes still to come. Said only when the recording covers the whole hymn. */
    function left(share) {
      if (!way.whole) return '';
      const minutes = Math.round((1 - share) * way.total / rate / 60);
      return minutes < 1 ? T('Under a minute left') : T('{n} min left', { n: minutes });
    }

    /** The tiruvāci, the arch of fire round a deity. The flame climbs from the left foot, over the top and down to the right.
        One dot marks where each hundred names begins. */
    const ARCH = 'M5 38V19a15 15 0 0 1 30 0v19';
    function onArch(share) {
      const post = 19, all = post * 2 + Math.PI * 15, q = share * all;
      if (q < post) return [5, 38 - q];
      if (q > all - post) return [35, 38 - (all - q)];
      const a = (q - post) / 15;
      return [20 - Math.cos(a) * 15, 19 - Math.sin(a) * 15];
    }
    function arch(share) {
      const dot = (s, r, name) => { const [x, y] = onArch(s); return '<circle class="' + name + '" cx="' + x.toFixed(2) + '" cy="' + y.toFixed(2) + '" r="' + r + '"/>'; };
      return '<svg viewBox="0 0 40 42" aria-hidden="true"><path d="' + ARCH + '"/><path class="lit" d="' + ARCH + '" pathLength="1" stroke-dasharray="' + share.toFixed(4) + ' 2"/>' +
        way.hundreds.map(i => dot(way.at[i], 1.1, 'joint')).join('') + dot(share, 3.4, 'flame') + '</svg>';
    }

    let wayShown = '';
    function renderWay() {
      if (!way) return;
      const slot = audioSlot(), start = way.at[index], length = way.at[index + 1] - start;
      const within = slot >= 0 ? Math.min(1, Math.max(0, (position - deck.audio.cues[slot]) / (deck.audio.cues[slot + 1] - deck.audio.cues[slot]))) : 0;
      const share = start + length * within, [name, of] = called(index), time = left(share), note = [namesIn(index), time].filter(Boolean).join(' · ');
      const key = [share.toFixed(4), name, note].join();
      if (key === wayShown && $('way').firstChild) return;
      wayShown = key;
      $('way').innerHTML = arch(share) + '<span><b>' + escape(name) + ' <i>' + of + '</i></b><small>' + escape(note) + '</small></span>';
      $('way').setAttribute('aria-label', [name + ' ' + of, note, 'Go to another śloka'].join('. '));
    }

    /** The sheet that chooses another place. Nothing moves until "Go there". */
    function renderAim(focus) {
      const dialog = document.getElementById('wayDialog'), passage = deck.passages[aim], [name, of] = called(aim), script = getSettings().script;
      const group = aim < way.names || (way.after >= 0 && aim >= way.after) ? -1 : way.hundreds.findLastIndex(i => i <= aim);
      const chip = (label, i, on) => '<button type="button" data-aim="' + i + '"' + (/\d/.test(label) ? '' : ' class="way-part"') + ' aria-pressed="' + on + '">' + label + '</button>';
      dialog.innerHTML = '<p class="way-k" id="wayNames">Go to a part, or to the names by number</p><div class="way-chips" role="group" aria-labelledby="wayNames">' + (deck.whole ? chip('Pūrva Bhāga', 0, aim < way.dhyanam) : '') + chip('Dhyānam', way.dhyanam, aim >= way.dhyanam && aim < way.names) +
        way.hundreds.map((i, h) => chip((h * 100 + 1) + '–' + (h + 1) * 100, i, group === h)).join('') + (deck.whole ? chip('Uttara Bhāga', way.after, aim >= way.after) : '') + '</div>' +
        '<div class="way-at"><button type="button" data-step="-1" aria-label="Śloka before"' + (aim ? '' : ' disabled') + '>' + icon('back') + '</button>' +
          '<p aria-live="polite"><b>' + escape(name) + ' ' + of + '</b>' + indic(passage.scripts[script].split('\n')[0], script) +
          '<small>' + escape([namesIn(aim), when(aim) ? 'at ' + when(aim) : 'no recording yet'].join(' · ')) + '</small></p>' +
          '<button type="button" data-step="1" aria-label="Next śloka"' + (aim === deck.passages.length - 1 ? ' disabled' : '') + '>' + icon('arrow') + '</button></div>' +
        '<div class="way-do"><button type="button" class="button button-outline" data-close>' + T('Stay here') + '</button><button type="button" class="button button-primary" data-way-go>' + T('Go there') + '</button></div>' +
        (getBhagas().length ? '<button type="button" class="way-whole" role="switch" data-whole aria-checked="' + deck.whole + '">With Pūrva and Uttara Bhāga<i></i></button>' : '');
      // A long word is made a little smaller rather than broken in the middle.
      const line = dialog.querySelector('.way-at .script');
      line.style.overflowWrap = 'normal';
      for (let size = 1.1; line.scrollWidth > line.clientWidth + 1; size -= .05) {
        if (size < .8) { line.style.overflowWrap = ''; break; }
        line.style.fontSize = size + 'rem';
      }
      (dialog.querySelector(focus) || dialog.querySelector('[data-way-go]')).focus({ preventScroll: true });
    }

    function renderPaces() {
      const length = (deck.parts || [deck.audio]).reduce((sum, part) => sum + part.cues.at(-1), 0);
      document.getElementById('paces').innerHTML = PACES.map(([value, name]) => '<button type="button" role="radio" data-pace="' + value +
        '" aria-checked="' + (value === rate) + '"><b>' + name + '</b><small>' + lasts(length / value) + '</small></button>').join('');
    }
    document.getElementById('paces').addEventListener('click', event => {
      const button = event.target.closest('[data-pace]');
      if (!button || !deck?.audio) return;
      rate = Number(button.dataset.pace);
      backend.rate(rate);
      renderPaces();
      document.querySelector('#paces [aria-checked="true"]').focus();
      renderControls();
      remember(true);
    });
    document.getElementById('wayDialog').addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button || !way) return;
      if (button.dataset.aim) { aim = Number(button.dataset.aim); renderAim('[data-aim="' + aim + '"]'); }
      if (button.dataset.step) { aim += Number(button.dataset.step); renderAim('[data-step="' + button.dataset.step + '"]:not(:disabled)'); }
      if ('whole' in button.dataset) { chooseBhagas(!deck.whole); aim = index; renderAim('[data-whole]'); }
      if ('wayGo' in button.dataset) {
        const from = index;
        event.currentTarget.close();
        if (aim === from) return;
        go(aim);
        undoTo = from;
        $('undo').hidden = false;
        clearTimeout(undoTimer);
        undoTimer = setTimeout(forgetUndo, 9000);
      }
    });

    function forgetUndo() {
      clearTimeout(undoTimer);
      undoTo = null;
      const button = $('undo');
      if (!button) return;
      if (button === document.activeElement) main().focus({ preventScroll: true });
      button.hidden = true;
    }

    function renderControls() {
      renderWay();
      const track = deck.audio;
      const slot = audioSlot();
      const last = index === deck.passages.length - 1;
      const held = document.activeElement?.closest('.stage-buttons');
      if (stage.classList.toggle('unvoiced', slot < 0) !== Boolean(voiceless)) {
        voiceless = slot < 0;
        if (!voiceless) Tanpura.stop();
        if (held) main().focus({ preventScroll: true });
      }
      $('onward').firstElementChild.textContent = $('next').lastChild.textContent = !last ? T('Next') : deck.next ? T('Chapter {n}', { n: deck.chapter + 1 }) : T('Finish');
      $('play').innerHTML = icon(underway() ? 'pause' : 'play') + '<span>' + T(underway() ? 'Pause' : 'Play') + '</span>';
      $('play').disabled = !track;
      $('previous').disabled = index === 0;
      $('tanpura').hidden = !Tanpura.available;
      $('tanpura').setAttribute('aria-pressed', String(Tanpura.isOn()));
      const says = (name, text) => { $(name).querySelector('small').textContent = text; };
      says('tanpura', T(Tanpura.isOn() ? 'On' : 'Off'));
      stage.classList.toggle('reciting', underway() || Tanpura.isOn());
      $('repeat').disabled = slot < 0;
      $('repeat').setAttribute('aria-pressed', String(repeat > 0));
      says('repeat', T(['Repeat off', 'Repeating this passage', 'Repeating this line'][repeat]));
      $('repeat').dataset.mode = repeat === 2 ? 'line' : '';
      says('rate', rate + '×' + (Words.tamil() ? '' : ', ' + PACES.find(pace => pace[0] === rate)[1].toLowerCase()));
      $('rate').disabled = !track;
      $('track').hidden = slot < 0;
      for (const [name, on] of [['shrine', inShrine()], ['picture', saved.picture !== false && !crowded()], ['meaning', saved.meaning], ['all', saved.all],
          ['hide', hidden], ['save', deck.isSaved(index)]]) {
        $(name + 'Toggle').setAttribute('aria-pressed', String(Boolean(on)));
      }
      stage.classList.toggle('with-meaning', Boolean(saved.meaning));
      stage.classList.toggle('no-picture', saved.picture === false || (crowded() && !WIDE.matches));
      stage.classList.toggle('concealed', hidden);
      says('pictureToggle', T($('pictureToggle').getAttribute('aria-pressed') === 'true' ? 'Shown' : 'Hidden'));
      says('saveToggle', T(deck.isSaved(index) ? 'Saved' : 'Keep this verse in Names'));
      // Something under More is changing how the text is heard or seen.
      $('more').toggleAttribute('data-on', Boolean(repeat || hidden || saved.all || saved.meaning));
      showMeaning();
      if (track) {
        const end = track.cues.at(-1);
        $('seek').max = end;
        $('seek').value = slot >= 0 ? position : 0;
        $('seek').disabled = slot < 0;
        $('seek').setAttribute('aria-valuetext', clock($('seek').valueAsNumber));
        $('clock').textContent = clock($('seek').valueAsNumber);
        $('total').textContent = clock(end);
        $('seek').style.setProperty('--fill', $('seek').valueAsNumber / end * 100 + '%');
      }
    }

    // Every part of the recitation is kept, one after the other.
    let keeping = null;
    async function keepAll() {
      const mine = keeping = { key: '' };
      let problem = '';
      for (const { key } of deck.parts) {
        mine.key = key;
        problem = await Recordings.keep(key);
        if (problem || keeping !== mine) break;
      }
      if (keeping === mine) keeping = null;
      if (open && deck?.work === 'lalita') status(problem || undefined);
    }

    /** action: [data-stage, label] for something the reader can do about the message. */
    function status(message, action) {
      $('status').classList.toggle('said', message !== undefined);
      const bare = message === undefined && audioSlot() < 0, button = (name, label) => ' <button type="button" data-stage="' + name + '">' + escape(T(label)) + '</button>';
      $('status').innerHTML = message !== undefined ? '<span>' + escape(T(message)) + '</span>' : bare ? Words.span('No recording here yet. Read at your own pace.', 'bare') : '<span class="credit-line">' + escape(T(deck.audio.credit)) + '</span>';
      if (action) $('status').insertAdjacentHTML('beforeend', button(...action));
      if (bare && deck.audio) $('status').insertAdjacentHTML('beforeend', button('listen', 'Listen to ' + deck.audio.covers));
      // Under More: the same message when there is one, who made the recording, and keeping it on this device.
      const credit = $('credit');
      credit.innerHTML = (message !== undefined ? '<b>' + escape(T(message)) + '</b>' : '') + (deck?.audio ? '<span>' + escape(T(deck.audio.credit)) + '</span>' : '');
      // The chapters are kept from the Durgā page. Lalitā is kept from here.
      if (deck?.work === 'lalita' && Recordings.available && window.lalitaRecording) {
        const keys = deck.parts.map(part => part.key), left = keys.filter(key => !Recordings.isKept(key));
        const total = keys.reduce((sum, key) => sum + Recordings.bytes(key), 0);
        const done = keeping ? keys.reduce((sum, key) => sum + Recordings.bytes(key) * (Recordings.isKept(key) ? 1 : Recordings.progress(key) ?? 0), 0) / total : null;
        const held = credit.contains(document.activeElement);
        credit.insertAdjacentHTML('beforeend', !left.length ? '<span>. ' + T('Kept on this device') + '</span>'
          : button('keep', done !== null ? T('Saving, {n}%. Stop', { n: Math.round(done * 100) }) : T('Keep offline, {n} MB', { n: (left.reduce((sum, key) => sum + Recordings.bytes(key), 0) / 1e6).toFixed(1) })));
        if (held) credit.querySelector('button')?.focus();
      }
    }

    function remember(force = false) {
      if (!deck || touring || (!force && Date.now() - lastSave < 5000)) return;
      lastSave = Date.now();
      saved.places[deck.key] = { passage: deck.passages[index].id, seconds: audioSlot() >= 0 ? position : 0 };
      saved.last = {
        hash: '#listen/' + deck.key + '/' + deck.passages[index].id,
        label: (deck.work === 'lalita' ? 'Lalitā' : deck.chapter ? 'Chapter ' + deck.chapter : 'Saptaślokī') +
          ', ' + deck.passages[index].title.toLowerCase(),
      };
      saved.rate = rate;
      store();
      if (deck.work === 'durga') devi.remember(deck.chapter, index);
      else lalita.remember(deck.passages[index].id);
    }

    function update({ animate = false } = {}) {
      renderText(animate);
      highlight();
      renderControls();
      showScene();
      history.replaceState(history.state, '', '#listen/' + deck.key + '/' + deck.passages[index].id);
      backend.describe(deck.passages[index].title);
    }

    function showScene() {
      const scenes = deck.art(deck.passages[index]);
      if (scenes.join() === artList.join()) return;
      artList = scenes;
      showArt(0);
      cycleArt();
    }

    function go(next, { fromAudio = false, carry = false } = {}) {
      // Past the last mantra of a chapter, carry on into the next one.
      if (next === deck.passages.length && deck.next && !fromAudio) {
        entering = deck.chapter + 1;
        history.replaceState(history.state, '', deck.next);
        window.dispatchEvent(new HashChangeEvent('hashchange'));
        return;
      }
      if (!deck.passages[next] || next === index) return;
      direction = next > index ? 1 : -1;
      const names = !fromAudio && !carry && !underway() && next === index + 1 && deck.work === 'lalita' && deck.passages[next].id === 'S1';
      const after = !fromAudio && !carry && !underway() && next === index + 1 && deck.passages[next].id === 'U1';
      index = next;
      const part = partOf(index), swap = Boolean(part) && part !== deck.audio, resume = swap && (carry || underway());
      if (swap) deck.audio = part;
      stage.classList.remove('revealed');
      if (!fromAudio) browsedAt = 0;
      const slot = audioSlot();
      if (!fromAudio) {
        turnedAt = Date.now();
        if (slot >= 0) position = deck.audio.cues[slot];
        if (swap) { playing = false; backend.load(track(position)); backend.repeat(repeat > 0); }
        else if (slot >= 0) backend.seek(position);
        else if (underway()) backend.pause();
        $('announce').textContent = deck.passages[index].title;
      }
      update({ animate: true });
      status();
      remember(true);
      if (resume) play();
      if (after) showCard({ kicker: 'Part 4 of 4', title: 'Uttara Bhāga', note: 'The fruits of chanting the names', button: 'Begin' });
      if (names) showCard({ kicker: deck.whole ? 'Part 3 of 4' : 'Part 2 of 2', title: 'The thousand names', note: '182 ślokas', button: 'Begin' });
    }

    /* A quiet card between two parts. It shows only when moving forward, never over a recitation, and goes on by itself. */
    function showCard({ kicker, title, note, button }) {
      closeCard();
      if (!getSettings().partCards || touring) return;
      card = document.createElement('section');
      card.className = 'part-card night';
      card.setAttribute('aria-label', kicker + '. ' + title);
      card.innerHTML = Scene.stars + Scene.moon() + Scene.river() + '<div class="part-in"><p class="part-k">' + escape(kicker) + '</p><h2>' + escape(title) +
        '</h2><p class="part-n">' + escape(note) + '</p><button type="button" class="button button-primary">' + escape(button) + '</button></div>' + Scene.ghat(130);
      stage.append(card);
      for (const part of stage.querySelectorAll('.stage-art, .stage-main')) part.inert = true;
      card.querySelector('button').focus({ preventScroll: true });
      cardTimer = setTimeout(passCard, CARD_SECONDS * 1000);
    }

    function closeCard() {
      clearTimeout(cardTimer);
      if (!card) return;
      card.remove();
      card = null;
      for (const part of stage.querySelectorAll('.stage-art, .stage-main')) part.inert = false;
      if (isTv()) main().focus();
      else $('reading').focus({ preventScroll: true });
    }

    // The reader, or the nine seconds, moved the card on. A recitation that reached it carries on.
    function passCard() {
      closeCard();
      if (carryOn) { carryOn = false; play(); }
    }

    /* In Lalitā a bell marks the start, the first of the names, and each hundred names once its śloka is complete.
       The hand bell at the very end is rung by finished(). */
    function bellBefore(i) {
      if (deck.work !== 'lalita') return false;
      if (i === deck.audio.first || deck.passages[i].id === 'S1') return true;
      return Boolean(deck.passages[i - 1]?.verse?.namas?.some(nama => nama.n && nama.n % 100 === 0 && nama.n < 1000));
    }
    // A bell must never keep the voice from starting.
    function mark() { try { Bell.mark(); if (inShrine()) shrine.swing(); } catch {} }

    function onState(state) {
      if (!open || !deck?.audio) return;
      if (state.error) { playing = false; settle(); Tanpura.accompany(); renderControls(); status(deck.audio.streamed && !Recordings.isKept(deck.audio.key ?? deck.chapter)
        ? 'This recording is not on this device. Connect to play it, or read at your own pace.' : 'The recording could not play.'); return; }
      const changed = playing !== state.playing;
      playing = state.playing;
      if (playing) { arriving = null; heardVoice(); }
      Tanpura.accompany(underway() && deck.audio.sa);
      const slot = audioSlot();
      if (playing) {
        position = state.position;
        const at = deck.audio.cues.findLastIndex(c => c <= position + .02);
        const current = Math.max(0, Math.min(deck.audio.cues.length - 2, at)) + deck.audio.first;
        const sungOn = current === index + 1 && Math.abs(position - deck.audio.cues[at]) < 2;
        if (sungOn && bellBefore(current)) mark();
        if (current !== index) go(current, { fromAudio: true });
        else remember();
      } else if (slot >= 0) {
        // While paused, ignore positions that belong to another passage, such as a seek still loading.
        if (state.position >= deck.audio.cues[slot] - .05 && state.position <= deck.audio.cues[slot + 1] + .05) position = state.position;
      }
      highlight();
      renderControls();
      backend.progress(deck.audio.cues.at(-1), position, rate);
      if (changed) { awake(playing); wake(); if (!playing) remember(true); }
      if (state.ended) finished();
    }

    /* The log of days counts time with the voice or the tanpura, and silent reading while the pages are being turned. */
    let counted = 0, turnedAt = 0;
    setInterval(() => {
      const now = Date.now(), reciting = open && deck && (playing || (!document.hidden && (Tanpura.isOn() || now - turnedAt < 45000)));
      if (reciting && counted && !touring) Practice.note(deck.key, Math.min(90, (now - counted) / 1000));
      counted = reciting ? now : 0;
    }, 5000);

    /* At the end of a chapter the recitation goes on into the next one, when that has a recording. */
    function finished() {
      if (touring) return;
      const lit = Practice.done() ? ' ' + T('Today’s lamp is lit.') : '';
      const onward = deck.audio.first + deck.audio.cues.length - 1;
      if (partOf(onward)) { go(onward, { carry: true }); return; } // the next part has a recording of its own
      if (deck.audio.first + deck.audio.cues.length - 1 < deck.passages.length) { status(T('End of the recording. The text continues.') + lit);
        // Those who chant the whole of it read on into the Uttara Bhāga, with the tanpura.
        if (deck.whole && deck.passages[index + 1]?.verse.category === 'uttara') {
          go(index + 1);
          if (!document.hidden && !Tanpura.isOn() && Tanpura.start(getSettings().pitch)) awake(true);
          renderControls();
        }
        return;
      }
      if (!deck.next) { status(T('Recitation complete.') + lit); closeRecitation(); return; }
      if (!durga.tracks[deck.chapter + 1]) { status(T('End of the chapter. The next one is to read, with no recording yet.') + lit, ['next', T('Read chapter {n}', { n: deck.chapter + 1 })]); Bell.ring(); return; }
      carryOn = true;
      go(deck.passages.length);
    }

    function play() {
      if (!deck.audio) return;
      if (underway()) { backend.pause(); return; }
      Tanpura.stop();
      const end = deck.audio.cues.at(-1);
      if (audioSlot() < 0 || position >= end - .1) {
        const slot = audioSlot() < 0 ? 0 : audioSlot();
        if (audioSlot() < 0) go(deck.audio.first);
        position = deck.audio.cues[slot];
        backend.seek(position);
      }
      const slot = audioSlot();
      if (slot >= 0 && (slot === 0 || deck.passages[index].id === 'S1') && position - deck.audio.cues[slot] < 1 && bellBefore(index)) mark();
      backend.play();
    }

    /* Screen stays on while reciting; released two minutes after a pause. */
    function awake(on) {
      clearTimeout(sleepTimer);
      if (!on) { sleepTimer = setTimeout(release, 120000); return; }
      if (plugin) plugin.keepAwake({ on: true }).catch(() => {});
      else if (!wakeLock && navigator.wakeLock) {
        navigator.wakeLock.request('screen').then(lock => {
          wakeLock = lock;
          lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; });
        }).catch(() => {});
      }
    }

    function release() {
      clearTimeout(sleepTimer);
      if (plugin) plugin.keepAwake({ on: false }).catch(() => {});
      wakeLock?.release().catch(() => {});
      wakeLock = null;
    }

    /* Controls fade while the recitation plays and return on any input. */
    function wake() {
      stage.classList.remove('quiet');
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        if (!open || !playing || touring || document.querySelector('dialog[open]')) return;
        const held = stage.querySelector('.stage-chrome :focus-visible');
        if (held && !isTv()) return;
        stage.classList.add('quiet');
        Tour.tip('quiet', isTv() ? 'Up shows the controls. Left and right change the verse. OK pauses.' : 'Tap the screen to bring the controls back');
        if (isTv()) document.activeElement?.blur();
      }, isTv() ? 5000 : 4000);
    }

    function leave() {
      if (enteredFromApp) history.back();
      else location.hash = deck?.work === 'durga' && deck.chapter ? 'durga' : 'home';
    }

    function track(position) {
      return {
        src: deck.audio.src, cues: repeat === 2 ? deck.audio.lines : deck.audio.cues, position, rate,
        title: deck.passages[index].title, album: deck.heading, artwork: deck.thumb,
      };
    }

    /* The close of a whole text: Finish asks nothing of a reader who stops half way. */
    const finishes = () => index === deck.passages.length - 1 && !deck.next;
    /* early: closed with the ārati button, part of the way through. The place is kept, and no text is counted as completed. */
    function closeRecitation(early = false) {
      if (Finish.isOpen() || document.querySelector('dialog[open]')) return;
      if (underway()) backend.pause();
      const part = early && !finishes(), here = deck.passages[index].title;
      if (part) remember(true);
      const shrineOpen = inShrine() && shrine.kindled;
      stage.classList.add('closing');
      if (!document.hidden && !Tanpura.isOn()) Tanpura.start(getSettings().pitch);
      awake(true);
      // The next recitation starts from the beginning again.
      const restart = () => { if (deck) { go(deck.audio && !deck.whole ? deck.audio.first : 0); remember(true); } };
      Finish.open({
        key: deck.key, part: part ? here : '', tv: isTv(), escape, indic, paintOpenings, script: () => getSettings().script,
        title: deck.work === 'lalita' ? 'The thousand names are complete' : deck.chapter ? 'Durgā Saptaśatī is complete' : 'Saptaślokī is complete',
        picture: deck.work === 'lalita' ? './lalita.webp' : './durga.webp',
        scene: shrineOpen ? { farewell: shrine.farewell, front: shrine.front, where: shrine.where, swing: shrine.swing, offer: shrine.offer } : null,
        quiet: () => Tanpura.stop(),
        home() { if (!part) restart(); location.hash = 'home'; },
        again() {
          if (!part) restart();
          if (!deck?.audio || audioSlot() < 0) return;
          Tanpura.stop();
          play();
        },
        left() {
          stage.classList.remove('closing');
          if (!open) {
            // Back on Home, the lamp that was just lit is seen lighting.
            const lamps = document.getElementById('todayLamps');
            lamps.classList.add('just-lit');
            setTimeout(() => lamps.classList.remove('just-lit'), 3000);
            focusFirst();
            return;
          }
          Tanpura.stop();
          awake(playing);
          renderControls();
          main().focus({ preventScroll: true });
        },
      });
    }

    function setRepeat() {
      const modes = deck.audio?.lines ? 3 : 2;
      const wasLine = repeat === 2;
      repeat = (repeat + 1) % modes;
      if (wasLine || repeat === 2) backend.loops(track(position), repeat > 0, playing);
      backend.repeat(repeat > 0);
      renderControls();
      status(['Repeat off', 'Repeating this passage', isTv() ? 'Repeating this line' : 'Repeating one line. Tap a line to choose it.'][repeat]);
    }

    stage.addEventListener('click', event => {
      const wasQuiet = stage.classList.contains('quiet');
      wake();
      if (looked) { looked = false; return; } // the end of a drag round the shrine is not a tap
      if (card && !event.target.closest('.stage-top')) { passCard(); return; }
      const picked = event.target.closest('[data-pick]');
      const line = event.target.closest('.stage-line');
      if (deck && hidden && event.target.closest('.stage-verse')) { stage.classList.toggle('revealed'); renderControls(); }
      if (deck && repeat === 2 && line && deck.passages[index].lines && (!picked || Number(picked.dataset.pick) === index)) {
        position = deck.passages[index].lines[Number(line.dataset.line)];
        backend.seek(position);
        if (!underway()) backend.play();
        return;
      }
      if (deck && picked) { go(Number(picked.dataset.pick)); return; }
      const button = event.target.closest('[data-stage]');
      if (!button) {
        // A tap on the text or painting only toggles the controls.
        if (!wasQuiet && playing && !event.target.closest('a, button, select, input, .stage-chrome, .stage-meaning')) stage.classList.add('quiet');
        return;
      }
      const action = button.dataset.stage;
      if (action === 'more') { $('sheet').showModal(); $('meaningToggle').focus({ preventScroll: true }); return; }
      // What was chosen under More is seen on the screen behind it.
      if (button.closest('.stage-more') && action !== 'keep' && !TOOLS.some(tool => tool[0] === action && tool[5])) $('sheet').close();
      if (action === 'settings') { document.getElementById('settingsDialog').showModal(); return; }
      if (action === 'back') leave();
      if (action === 'retry' && asked) { status('Opening the text…'); if (asked.work === 'durga') show(asked); else loadTexts(); return; }
      if ((action === 'kindle' || action === 'kindle-other') && deck) { kindle(action === 'kindle-other'); return; }
      if (action === 'way') { aim = index; renderAim(); document.getElementById('wayDialog').showModal(); renderAim(); }
      if (action === 'undo' && undoTo !== null) { const to = undoTo; forgetUndo(); go(to); }
      if (action === 'bell') shrine.ring();
      if (action === 'flowers') { shrine.offer(); $('announce').textContent = 'Flowers offered'; }
      if (action === 'arati' && deck) { closeRecitation(true); return; }
      if (action === 'keep') {
        if (keeping) { const { key } = keeping; keeping = null; Recordings.cancel(key); }
        else keepAll();
      }
      // A tap on the grabber steps through the sheet heights, for those who do not drag.
      if (action === 'size' && !dragged) {
        saved.size = SIZES[(SIZES.indexOf(saved.size ?? SIZES[0]) + 1) % SIZES.length];
        size(saved.size);
        store();
      }
      if (action === 'size') dragged = false;
      if (!deck) return;
      if (action === 'play' || action === 'listen') play();
      if (action === 'tanpura') {
        if (Tanpura.isOn()) Tanpura.stop();
        else if (!Tanpura.start(getSettings().pitch)) status(Tanpura.isSilent() ? 'The tanpura is off. Set its volume in Aa.' : 'The tanpura could not play on this device.');
        awake(Tanpura.isOn());
        renderControls();
      }
      if (action === 'previous') go(index - 1);
      if (action === 'next') { if (finishes()) { Practice.done(); closeRecitation(); } else go(index + 1); }
      if (action === 'art') { showArt(artIndex + 1); cycleArt(); }
      if (action === 'repeat') setRepeat();
      if (action === 'rate') {
        renderPaces();
        document.getElementById('paceDialog').showModal();
        document.querySelector('#paces [aria-checked="true"]').focus();
      }
      if (action === 'shrine') {
        saved.shrine = !inShrine();
        store();
        // Already being sung: go straight in. A gate here would hide Pause while the voice went on.
        if (saved.shrine && underway()) shrine.kindle();
        dress();
        renderControls();
        return;
      }
      if (action === 'picture') {
        // The meaning has the painting's room, so asking for the painting puts the meaning away.
        if (crowded()) { saved.meaning = false; saved.picture = true; } else saved.picture = saved.picture === false;
        store();
        renderControls();
        refit();
      }
      if (action === 'hide') { hidden = !hidden; stage.classList.remove('revealed'); renderControls(); refit(); }
      if (action === 'peek') { stage.classList.toggle('revealed'); renderControls(); }
      if (action === 'save') { deck.toggleSave(index); renderControls(); }
      if (action === 'all') { saved.all = !saved.all; store(); renderText(false); highlight(); renderControls(); }
      if (action === 'meaning') {
        saved.meaning = !saved.meaning;
        store();
        renderText(false);
        renderControls();
        // In one long scroll, bring the meaning into view without pushing the śloka off the screen.
        const reading = $('reading');
        if (saved.meaning && !saved.all) reading.scrollTop = 0;
        else if (saved.meaning) reading.scrollBy({ top: Math.max(0, $('meaning').getBoundingClientRect().top -
          reading.getBoundingClientRect().top - reading.clientHeight * .55), behavior: 'smooth' });
      }
    });

    stage.addEventListener('change', event => {
      if (deck && event.target.dataset.el === 'pick') go(Number(event.target.value));
    });

    stage.addEventListener('input', event => {
      if (event.target.dataset.el !== 'seek' || !deck?.audio) return;
      wake();
      position = event.target.valueAsNumber;
      backend.seek(position);
      const slot = Math.max(0, Math.min(deck.audio.cues.length - 2, deck.audio.cues.findLastIndex(c => c <= position)));
      go(slot + deck.audio.first, { fromAudio: true });
      highlight();
      renderControls();
    });

    let swipe = null, drag = null, dragged = false, looked = false, press = null;

    function spring() {
      const verse = $('verse');
      if (!verse?.style.transform) return;
      const from = verse.style.transform, faded = verse.style.opacity;
      verse.style.transform = verse.style.opacity = '';
      if (!calm()) verse.animate([{ transform: from, opacity: faded }, { transform: 'none', opacity: 1 }],
        { duration: 380, easing: 'cubic-bezier(.22,1.25,.36,1)' });
    }

    stage.addEventListener('pointerdown', event => {
      dragged = looked = false;
      press = event.target.closest('.stage-shrine') ? event.clientX : null;
      if (event.target.closest('[data-stage="size"]')) {
        drag = { y: event.clientY, height: stage.querySelector('.stage-art').offsetHeight - 28 };
        event.target.setPointerCapture(event.pointerId);
        return;
      }
      swipe = event.pointerType === 'mouse' || !event.target.closest('.stage-reading') ? null
        : { x: event.clientX, y: event.clientY, live: false };
    });
    stage.addEventListener('pointermove', event => {
      if (press !== null && event.buttons && Math.abs(event.clientX - press) > 6) looked = true;
      if (drag) {
        const percent = (drag.height + event.clientY - drag.y) / innerHeight * 100;
        if (Math.abs(event.clientY - drag.y) > 6) dragged = true;
        stage.classList.add('dragging');
        size(Math.max(18, Math.min(62, percent)));
        return;
      }
      if (!swipe || !deck || saved.all) return;
      const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y;
      if (!swipe.live && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5) swipe.live = true;
      if (!swipe.live) return;
      const edge = (dx > 0 && index === 0) || (dx < 0 && index === deck.passages.length - 1 && !deck.next);
      $('verse').style.transform = 'translateX(' + dx * (edge ? .2 : .7) + 'px)';
      $('verse').style.opacity = String(Math.max(.25, 1 - Math.abs(dx) / 420));
    });
    const letGo = event => {
      if (drag) {
        stage.classList.remove('dragging');
        if (dragged) {
          const percent = (drag.height + event.clientY - drag.y) / innerHeight * 100;
          saved.size = SIZES.reduce((best, item) => Math.abs(item - percent) < Math.abs(best - percent) ? item : best);
          size(saved.size);
          store();
        }
        drag = null;
        return;
      }
      if (!swipe || !deck) return;
      const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y;
      const far = event.type !== 'pointercancel' && Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.7;
      swipe = null;
      if (far) {
        $('verse').style.transform = $('verse').style.opacity = '';
        go(index + (dx < 0 ? 1 : -1));
      } else spring();
    };
    stage.addEventListener('pointerup', letGo);
    stage.addEventListener('pointercancel', letGo);
    stage.addEventListener('pointermove', event => { if (event.pointerType === 'mouse' && open) wake(); });
    stage.addEventListener('focusin', () => { if (!isTv()) wake(); });

    // On TV, OK on a search field opens the keyboard. OK on the keyboard goes to the first result.
    document.addEventListener('keydown', event => {
      const field = event.target;
      if (!isTv() || event.key !== 'Enter' || !field.matches?.('input[type="search"]')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (field.readOnly) {
        field.readOnly = false; // Android then opens its keyboard.
        return;
      }
      // Leaving the field can still refresh the results, so the first one is focused after that.
      field.readOnly = true;
      setTimeout(() => (field.closest('dialog') || document.querySelector('main')).querySelector('.index-row')?.focus(), 120);
    }, true);
    document.addEventListener('focusout', event => {
      const field = event.target;
      if (isTv() && field.matches('input[type="search"]')) setTimeout(() => {
        if (document.activeElement !== field) field.readOnly = true;
      });
    });

    document.addEventListener('keydown', event => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const arrow = event.key.startsWith('Arrow');
      const dialog = document.querySelector('dialog[open]');
      if (isTv() && open && deck && event.target === $('seek') && /Left|Right/.test(event.key)) {
        event.preventDefault();
        event.target.value = event.target.valueAsNumber + (event.key === 'ArrowLeft' ? -10 : 10);
        event.target.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
      if (!open || dialog) {
        // Remote navigation through the rest of the app.
        if (isTv() && arrow && !(event.target.matches('input[type="range"]') && /Left|Right/.test(event.key))) {
          event.preventDefault();
          moveFocus(event.key);
        }
        return;
      }
      if (!deck) {
        if (event.key === 'Escape') { event.preventDefault(); leave(); }
        else if (arrow && isTv()) { event.preventDefault(); moveFocus(event.key); }
        return;
      }
      const quiet = stage.classList.contains('quiet');
      if (event.key === 'Escape') { event.preventDefault(); leave(); return; }
      if (gated()) {
        // Only the lamp and the way back are here.
        if (arrow && isTv()) { event.preventDefault(); moveFocus(event.key); }
        return;
      }
      if (card) {
        if (event.key === 'Tab' || event.target.closest('.stage-top')) return;
        if (arrow || event.key === 'Enter' || event.key === ' ') { event.preventDefault(); passCard(); }
        return;
      }
      if (isTv()) {
        const idle = quiet || document.activeElement === document.body || !stage.contains(document.activeElement);
        wake();
        if (idle && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); main().click(); main().focus(); }
        else if (idle && event.key === 'ArrowLeft') { event.preventDefault(); go(index - 1); }
        else if (idle && event.key === 'ArrowRight') { event.preventDefault(); go(index + 1); }
        else if (idle && arrow) { event.preventDefault(); main().focus(); }
        else if (arrow) {
          event.preventDefault();
          const before = document.activeElement;
          moveFocus(event.key);
          // Nothing further up: scroll a long stanza or meaning instead.
          if (document.activeElement === before && /Up|Down/.test(event.key)) for (const pane of [$('reading'), $('meaning')]) pane.scrollBy(0, event.key === 'ArrowUp' ? -120 : 120);
        }
        return;
      }
      wake();
      if (event.target.closest('input, select, button, a') && (event.key === ' ' || arrow)) return;
      const actions = {
        ' ': () => main().click(), ArrowLeft: () => go(index - 1), ArrowRight: () => go(index + 1),
        r: () => $('repeat').click(), m: () => $('meaningToggle').click(),
      };
      if (actions[event.key]) { event.preventDefault(); actions[event.key](); }
    });

    backend.handlers({
      play: () => backend.play(), pause: () => backend.pause(),
      previoustrack: () => go(index - 1), nexttrack: () => go(index + 1),
      seekto: details => { position = details.seekTime; backend.seek(position); },
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && arriving) arriving.enter();
      if (!open) return;
      if (document.hidden) { remember(true); return; }
      backend.sync();
      if (playing) awake(true);
    });
    window.addEventListener('pagehide', () => remember(true));

    function stuck() {
      status('The text could not be opened. Check the connection.', ['retry', 'Try again']);
      if (isTv()) $('status').querySelector('button').focus();
    }

    async function show(route) {
      const request = ++token;
      asked = route;
      if (!open) {
        open = true;
        enteredFromApp = Boolean(opened);
        frame();
        roomWatch?.disconnect();
        roomWatch?.observe($('reading'));
        stage.hidden = false;
        document.body.classList.add('stage-open');
        for (const element of behind()) if (element) element.inert = true;
        plugin?.immersive({ on: true }).catch(() => {});
        wake();
        focusFirst();
      }
      try {
        if (route.work === 'durga') durga ||= await loadDurga();
        else if (!getVerses().length) {
          if (textsFailed()) stuck(); else status('Opening the text…');
          return;
        }
      } catch {
        if (request === token) stuck();
        return;
      }
      if (request !== token) return;
      const moved = route !== lastRoute;
      if (moved) closeCard();
      lastRoute = route;
      const nextKey = route.work === 'lalita' ? 'lalita' : 'durga/' + route.chapter;
      // A saved verse of the Pūrva or Uttara Bhāga brings the two parts with it.
      if (moved && /^[PU]/i.test(route.passage || '') && nextKey === 'lalita' && !getSettings().bhagas && getBhagas().length) { chooseBhagas(true); return; }
      const place = saved.places[nextKey];
      const other = deck?.key === 'lalita' && nextKey === 'lalita' && deck.whole !== Boolean(getSettings().bhagas && getBhagas().length);
      if (deck?.key !== nextKey || other) {
        remember(true);
        // With the outer parts put in or left out, the reader stays at the same verse, or at the nearest one still there.
        const here = other && deck.passages[index], ends = !here ? '' : here.verse.category === 'uttara' ? getVerses().at(-1).id : here.verse.category === 'purva' ? getVerses()[0].id : here.id;
        if (other && underway()) backend.pause();
        deck = route.work === 'lalita' ? lalitaDeck() : durgaDeck(route.chapter);
        const wanted = ends || route.passage || deck.start();
        index = Math.max(0, deck.passages.findIndex(passage => passage.id.toUpperCase() === wanted.toUpperCase()));
        deck.audio = partOf(index) || deck.audio;
        playing = false;
        listKey = '';
        hidden = false;
        if (repeat === 2) repeat = 1;
        artList = [];
        layWay();
        forgetUndo();
        $('heading').textContent = deck.heading;
        const slot = audioSlot();
        position = 0;
        if (deck.audio) {
          position = deck.audio.cues[Math.max(0, slot)];
          if (slot >= 0 && place?.passage === deck.passages[index].id &&
              place.seconds > position && place.seconds < deck.audio.cues[slot + 1] - .2) position = place.seconds;
          backend.load(track(position));
          backend.repeat(repeat > 0);
        } else backend.stop();
        status();
      } else {
        listKey = '';
        const target = moved && route.passage
          ? deck.passages.findIndex(passage => passage.id.toUpperCase() === route.passage.toUpperCase()) : -1;
        if (target >= 0 && target !== index) { update(); go(target); return; }
      }
      update();
      sound();
      dress();
      focusFirst();
      const chapter = deck.chapter;
      if (!entering || entering !== chapter) carryOn = false;
      // With the screen off there is no one to see a card, and a browser may not let playback start later.
      else if (!(carryOn && document.hidden)) showCard({
        kicker: 'Chapter ' + chapter + ' of 13', title: CHAPTERS[chapter],
        note: (CARITA[chapter] ? CARITA[chapter] + '\n' : '') + Scene.MANTRAS[chapter - 1] + ' mantras', button: 'Begin',
      });
      ask();
      entering = 0;
      if (carryOn && !card) { carryOn = false; play(); }
    }

    /* Asked once, of a reader who has chanted before and is about to begin: straight to the names, or with the two outer parts. */
    const bhagaDialog = document.getElementById('bhagaDialog');
    function ask() {
      if (!open || touring || deck?.work !== 'lalita' || !Practice.begun() || getSettings().bhagasAsked || !getBhagas().length || underway()) return;
      if (index > deck.passages.findIndex(passage => passage.id === 'S1') || document.querySelector('dialog[open]')) return;
      bhagaDialog.showModal();
      bhagaDialog.querySelector('button').focus();
    }
    bhagaDialog.addEventListener('click', event => {
      const choice = event.target.closest('[data-bhagas]');
      if (!choice) return;
      chooseBhagas(choice.dataset.bhagas === 'true');
      if (deck?.whole) { go(0); dress(); }
      bhagaDialog.close();
    });
    // Put away without a choice: straight to the names, as before.
    bhagaDialog.addEventListener('close', () => { if (!getSettings().bhagasAsked) chooseBhagas(false); focusFirst(); });

    function hide() {
      opened = true;
      if (!open) return;
      remember(true);
      open = touring = false;
      lastRoute = null;
      token++;
      deck = null;
      playing = false;
      backend.stop();
      release();
      clearTimeout(hideTimer);
      clearInterval(artTimer);
      clearTimeout(cardTimer);
      card = null;
      carryOn = voiceless = false;
      Tanpura.stop();
      shrine.close();
      shrine.forget();
      // Each time the Pūjāgṛha is entered by its doors. Continue opens the text itself.
      if (saved.shrine) { saved.shrine = false; store(); }
      stage.hidden = true;
      stage.textContent = '';
      stage.classList.remove('quiet', 'following', 'revealed', 'unvoiced', 'reciting', 'in-shrine', 'gated');
      document.body.classList.remove('stage-open');
      for (const element of behind()) if (element) element.inert = false;
      plugin?.immersive({ on: false }).catch(() => {});
    }

    // On the recitation screen a new version waits, unless the app is in the background with nothing sounding.
    const busy = () => underway() || Tanpura.isOn() || (open && !document.hidden);

    /** The guide begins or ends. leaving: the stage is about to close, and closing it must save nothing either. */
    let kept; // whether the meaning was showing before the guide
    function tour(on, leaving = false) {
      if (!on && underway()) backend.pause();
      if (on === touring || (!on && leaving && open)) return;
      if (!on && deck) go(Math.max(0, deck.passages.findIndex(passage => passage.id === deck.start())));
      if (on) kept = saved.meaning;
      else if (Boolean(saved.meaning) !== Boolean(kept)) { saved.meaning = kept; store(); if (open && deck) renderText(false); }
      touring = on;
      if (!open || !deck) return;
      closeCard();
      sound();
      dress();
      renderControls();
      wake();
    }
    // Play and the pace are shown where there is a recording. The reader's own place comes back at the end.
    const sound = () => { if (touring && deck.audio && audioSlot() < 0) go(deck.audio.first); };

    return { tour, stayOut, show, hide, ask, busy, last: () => saved.last, place: key => saved.places[key]?.passage, focusFirst };
  };

  /* Android system Back and the TV remote's Back button. Returns false to leave the app. */
  window.appBack = () => {
    const dialog = document.querySelector('dialog[open]');
    if (dialog?.id === 'welcome') return Welcome.back();
    if (dialog) { dialog.close(); return true; }
    if (Tour.isOpen()) { Tour.end(); return true; }
    if (focusScope().id === 'dueBanner') { document.getElementById('dueLater').click(); return true; }
    if (isTv() && !document.body.classList.contains('stage-open') && scrollY > innerHeight) {
      // Far down a long list, Back first returns to the top.
      window.scrollTo(0, 0);
      document.activeElement.blur();
      focusFirst();
      return true;
    }
    if (!location.hash || location.hash === '#home') return false;
    if (document.body.classList.contains('stage-open')) document.querySelector('[data-stage="back"]')?.click();
    // From a page of the menu, Back is always Home, never the pages looked at before it.
    else location.hash = location.hash === '#guide' ? 'learn' : 'home';
    return true;
  };
})();
