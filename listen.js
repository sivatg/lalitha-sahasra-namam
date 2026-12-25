/* Full-screen recitation stage, shared by phone, tablet, PWA and Android TV. */
(() => {
  'use strict';

  const plugin = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.Recitation : null;
  const root = document.documentElement;
  const isTv = () => root.classList.contains('tv');
  if (new URLSearchParams(location.search).has('tv')) root.classList.add('tv');
  plugin?.device().then(info => {
    if (!info.tv) return;
    root.classList.add('tv');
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
  const CHAPTERS = ['Saptaślokī Durgā', 'Madhu and Kaiṭabha', 'The army of Mahiṣāsura', 'The defeat of Mahiṣāsura',
    'The gods praise Devī', 'Śumbha’s messenger', 'Dhūmralocana', 'Caṇḍa and Muṇḍa', 'Raktabīja', 'Niśumbha',
    'Śumbha', 'Nārāyaṇī Stuti', 'Devī’s promise', 'Boons for Suratha and Samādhi'];

  const KEY = 'devi-listen-1';
  const SPEEDS = [0.65, 0.8, 1, 1.25, 1.5];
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
    let cues = [], repeat = false, timer = 0, meta = null, pending = null;

    const passageAt = time => Math.max(0, Math.min(cues.length - 2, cues.findLastIndex(c => c <= time + .02)));
    const report = (ended = false) => emit({ playing: !audio.paused && !audio.ended, position: audio.currentTime, ended });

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
    plugin.addListener('state', emit);
    const call = (name, args) => plugin[name](args).catch(() => emit({ playing: false, position: 0, error: true }));
    return {
      load: track => call('load', track),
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
    return document.querySelector('dialog[open]') || (document.body.classList.contains('stage-open')
      ? document.getElementById('stage') : document.body);
  }

  function candidates() {
    return [...focusScope().querySelectorAll(FOCUSABLE)].filter(el =>
      el.offsetParent !== null || getComputedStyle(el).position === 'fixed')
      .filter(el => !el.closest('[inert], .skip-link') && el.tabIndex >= 0 && el.getClientRects().length);
  }

  function focusFirst() {
    if (!isTv()) return;
    const scope = focusScope();
    if (scope.contains(document.activeElement) && document.activeElement !== scope &&
        document.activeElement.matches(FOCUSABLE)) return;
    const items = candidates();
    (items.find(el => el.matches('[data-stage="play"], [data-listen], .continue, .sitting')) || items[0])?.focus();
  }

  function moveFocus(key) {
    const items = candidates();
    const current = document.activeElement;
    if (!items.includes(current)) { focusFirst(); return; }
    const from = current.getBoundingClientRect();
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
    const sign = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
    const centre = rect => [rect.left + rect.width / 2, rect.top + rect.height / 2];
    const [x, y] = centre(from);
    let best = null, bestScore = Infinity;
    for (const item of items) {
      if (item === current) continue;
      const [ix, iy] = centre(item.getBoundingClientRect());
      const along = (horizontal ? ix - x : iy - y) * sign;
      if (along < 4) continue;
      const across = Math.abs(horizontal ? iy - y : ix - x);
      const score = along + across * (horizontal ? 4 : 2);
      if (score < bestScore) { best = item; bestScore = score; }
    }
    if (best) {
      best.focus({ preventScroll: true });
      best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else if (!horizontal) window.scrollBy(0, sign * innerHeight * .4);
  }

  window.focusTv = () => focusFirst();

  /* ---------- stage ---------- */

  window.createListenStage = ({ icon, indic, escape, getVerses, getSettings, passageTitle, lalita, devi }) => {
    const stage = document.getElementById('stage');
    const $ = name => stage.querySelector('[data-el="' + name + '"]');
    const behind = () => [document.querySelector('.site-header'), document.getElementById('mainContent'),
      document.querySelector('.site-footer'), document.getElementById('skipLink')];
    const backend = (plugin ? nativeBackend : webBackend)(onState);
    const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    let durga = null, loading = null, deck = null, index = 0, playing = false, position = 0;
    let open = false, opened = null, token = 0, hideTimer = 0, artTimer = 0, artIndex = 0, artList = [];
    let repeat = 0, direction = 1, lastRoute = null, hidden = false, listKey = '', rate = SPEEDS.includes(saved.rate) ? saved.rate : 1;
    let card = null, cardTimer = 0, entering = 0;
    let wakeLock = null, enteredFromApp = false, lastSave = 0, sleepTimer = 0;

    async function loadDurga() {
      loading ||= Promise.all(['data/devi.json', 'data/tracks.json'].map(async url => {
        const response = await fetch('./' + url);
        if (!response.ok) throw Error(url);
        return response.json();
      })).catch(error => { loading = null; throw error; });
      const [chapters, tracks] = await loading;
      await Recordings.open(tracks);
      return { chapters, tracks };
    }

    function lalitaDeck() {
      const verses = getVerses();
      const cues = window.lalitaRecitationCues || {};
      const first = verses.findIndex(verse => verse.id === 'S1');
      const ids = Object.keys(cues);
      return {
        work: 'lalita', key: 'lalita', album: 'Śrī Lalitā Sahasranāmam', heading: 'Śrī Lalitā Sahasranāmam',
        passages: verses.map(verse => ({
          id: verse.id, title: passageTitle(verse), scripts: verse.scripts, verse, lines: cues[verse.id],
        })),
        start: () => saved.places.lalita?.passage || lalita.place() || verses[0].id,
        isSaved: i => lalita.isSaved(verses[i].id),
        toggleSave: i => lalita.toggleSave(verses[i].id),
        audio: ids.length ? {
          src: 'audio/lalita.mp3', first, cues: [...ids.map(id => cues[id][0]), cues[ids.at(-1)].at(-1)],
          covers: 'Ślokas 1–' + ids.at(-1).slice(1), credit: 'Study recording, synthesized with Vāgdhenu',
          lines: [...ids.flatMap(id => cues[id].slice(0, -1)), cues[ids.at(-1)].at(-1)],
        } : null,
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
      const label = chapter ? 'Mantra ' : 'Verse ';
      return {
        work: 'durga', chapter, key: 'durga/' + chapter, album: 'Durgā Saptaśatī',
        heading: chapter ? chapter + '. ' + CHAPTERS[chapter] : CHAPTERS[0],
        passages: rows.map(row => ({ id: row.n.split('-')[0], title: label + row.n.replace('-', '–'), scripts: row.scripts, ref: row.ref })),
        start: () => (rows[devi.place(chapter)] || rows[0]).n.split('-')[0],
        next: chapter && chapter < CHAPTERS.length - 1 ? '#listen/durga/' + (chapter + 1) + '/1' : null,
        isSaved: i => devi.isMarked(chapter + '/' + rows[i].n.split('-')[0]),
        toggleSave: i => devi.toggleMark(chapter + '/' + rows[i].n.split('-')[0]),
        audio: count ? {
          src: Recordings.path(chapter), first: 0, cues, streamed: Recordings.available && chapter > 0,
          covers: count === rows.length ? 'the whole ' + (chapter ? 'chapter' : 'hymn')
            : label + rows[0].n + '–' + rows[count - 1].n.split('-').at(-1),
          credit: 'Study recording, synthesized with Vāgdhenu',
        } : null,
        art: () => [...CHAPTER_ART[chapter], 'pattaDurga'],
        thumb: 'art/thumb-durga.jpg',
      };
    }

    const audioSlot = (i = index) => {
      const slot = deck?.audio ? i - deck.audio.first : -1;
      return slot >= 0 && slot < deck.audio?.cues.length - 1 ? slot : -1;
    };

    const TOGGLES = [['picture', 'Picture', 'image'], ['meaning', 'Meaning', 'book'], ['all', 'All text', 'list'],
      ['hide', 'Hide text', 'eye'], ['save', 'Save', 'bookmark']];

    function frame() {
      stage.innerHTML =
        '<div class="stage-art night">' + Scene.stars + Scene.river() +
          '<div class="stage-frame" data-el="frame"></div>' +
          '<button type="button" class="stage-caption" data-stage="art" data-el="caption" aria-label="Show the next painting"></button></div>' +
        '<header class="stage-top stage-chrome"><button type="button" data-stage="back" aria-label="Back">' + icon('back') + '</button>' +
          '<button type="button" data-dialog="settingsDialog" aria-label="Script and text size">Aa</button></header>' +
        '<div class="stage-main">' +
          '<button type="button" class="stage-grab" data-stage="size" data-el="grab" aria-label="Resize the text sheet"></button>' +
          '<div class="stage-title stage-chrome"><h1 data-el="heading"></h1>' +
            '<div class="stage-passage"><select data-el="pick" aria-label="Go to passage"></select></div><div class="stage-ribbon" data-el="ribbon"></div></div>' +
          '<div class="stage-reading" data-el="reading" tabindex="-1">' +
            '<div class="stage-verse" data-el="verse"></div>' +
            '<section class="stage-meaning" data-el="meaning" hidden aria-label="Meaning"></section></div>' +
          '<div class="stage-controls stage-chrome">' +
            '<p class="stage-status" data-el="status" role="status"></p>' +
            '<div class="stage-track" data-el="track"><input type="range" data-el="seek" min="0" step=".01" aria-label="Recitation position">' +
              '<span><em data-el="clock"></em><em data-el="total"></em></span></div>' +
            '<div class="stage-buttons">' +
              '<button type="button" data-stage="repeat" data-el="repeat" aria-label="Repeat passage">' + icon('repeat') + '</button>' +
              '<button type="button" data-stage="previous" data-el="previous" aria-label="Previous passage">' + icon('back') + '</button>' +
              '<button type="button" data-stage="play" data-el="play" class="stage-play"></button>' +
              '<button type="button" data-stage="next" data-el="next" aria-label="Next passage">' + icon('arrow') + '</button>' +
              '<button type="button" data-stage="rate" data-el="rate" aria-label="Playback speed"></button>' +
            '</div>' +
            '<div class="stage-toggles" role="group" aria-label="View">' + TOGGLES.map(([name, label, glyph]) =>
              '<button type="button" data-stage="' + name + '" data-el="' + name + 'Toggle">' + icon(glyph) + label + '</button>').join('') +
            '</div></div></div>' +
        '<p class="sr-only" aria-live="polite" data-el="announce"></p>';
      $('seek').tabIndex = isTv() ? -1 : 0;
      size(SIZES.includes(saved.size) ? saved.size : SIZES[0]);
    }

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
        const ref = passage.ref?.split('.');
        return '<p class="stage-unavailable">No reviewed English meaning for this passage yet.</p>' + (ref
          ? '<p class="stage-unavailable"><a class="text-link" href="#listen/durga/' + ref[0] + '/' + parseInt(ref[1], 10) +
            '">Saptaśatī ' + escape(passage.ref) + '</a></p>' : '');
      }
      const script = getSettings().script;
      return '<p>' + escape(passage.verse.meaning) + '</p><div class="stage-names">' + passage.verse.namas.map(name => {
        const inner = indic(name.scripts[script]) + '<span>' + escape(name.gloss) + '</span>';
        return name.n ? '<button type="button" data-meaning="' + name.n + '" aria-haspopup="dialog">' + inner + '</button>'
          : '<div>' + inner + '</div>';
      }).join('') + '</div><p class="credit">Study gloss: Swamy Uma edition</p>';
    }

    function verseHtml(passage) {
      const { script, dualScript } = getSettings();
      const companion = dualScript && script !== 'iast' ? passage.scripts.iast.split('\n') : null;
      return passage.scripts[script].split('\n').map((line, i) => '<span class="stage-line" data-line="' + i + '">' +
        indic(line) + (companion?.[i] ? indic(companion[i], 'iast', 'span', 'companion') : '') + '</span>').join('');
    }

    function renderText(animate) {
      const passage = deck.passages[index];
      const { script, dualScript } = getSettings();
      const verse = $('verse'), meaning = $('meaning'), reading = $('reading');
      const key = [deck.key, saved.all ? 'all' : index, script, dualScript].join('/');
      const rebuilt = key !== listKey;
      $('pick').value = index;
      const work = deck.work === 'lalita' ? 'lalita' : deck.chapter ? 'durga' : 'sapta';
      $('ribbon').innerHTML = Scene.ribbon(work, Scene.position(work, { chapter: deck.chapter, index, passage: Number(passage.id) }));
      stage.classList.toggle('all-text', Boolean(saved.all));
      reading.append(meaning);
      if (rebuilt) {
        listKey = key;
        verse.innerHTML = saved.all ? deck.passages.map((item, i) =>
          '<button type="button" class="stage-item" data-pick="' + i + '" aria-label="' + escape(item.title) + '">' +
          '<small>' + escape(item.title) + '</small>' + verseHtml(item) + '</button>').join('') : verseHtml(passage);
      }
      meaning.innerHTML = meaningHtml(passage);
      meaning.hidden = !saved.meaning;
      if (saved.all) {
        verse.querySelector('.selected')?.classList.remove('selected');
        const item = verse.children[index];
        item.classList.add('selected');
        item.after(meaning);
        item.scrollIntoView({ block: rebuilt ? 'start' : 'nearest' });
      } else if (rebuilt) reading.scrollTop = 0;
      if (animate && !saved.all && !calm()) {
        verse.animate([{ opacity: 0, transform: 'translateX(' + direction * 56 + 'px)' }, { opacity: 1, transform: 'none' }],
          { duration: 420, easing: 'cubic-bezier(.2,0,0,1)' });
      }
    }

    function highlight() {
      const passage = deck.passages[index];
      const lines = passage.lines;
      let current = -1;
      if (lines && playing && position >= lines[0] && position < lines.at(-1)) current = lines.findLastIndex(c => c <= position);
      stage.classList.toggle('following', current >= 0);
      const verse = saved.all ? $('verse').querySelector('.selected') : $('verse');
      for (const line of verse.querySelectorAll('.stage-line')) line.classList.toggle('current', Number(line.dataset.line) === current);
    }

    function clock(seconds) {
      return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
    }

    function renderControls() {
      const track = deck.audio;
      const slot = audioSlot();
      $('play').innerHTML = icon(playing ? 'pause' : 'play');
      $('play').disabled = !track;
      $('play').setAttribute('aria-label', playing ? 'Pause' : slot >= 0 || !track ? 'Play' : 'Play ' + track.covers);
      $('previous').disabled = index === 0;
      $('next').disabled = index === deck.passages.length - 1 && !deck.next;
      $('repeat').disabled = slot < 0;
      $('repeat').setAttribute('aria-pressed', String(repeat > 0));
      $('repeat').setAttribute('aria-label', ['Repeat off', 'Repeating this passage', 'Repeating this line'][repeat]);
      $('repeat').dataset.mode = repeat === 2 ? 'line' : '';
      $('rate').textContent = rate + '×';
      $('rate').disabled = !track;
      $('track').hidden = !track;
      for (const [name, on] of [['picture', saved.picture !== false], ['meaning', saved.meaning], ['all', saved.all],
          ['hide', hidden], ['save', deck.isSaved(index)]]) {
        $(name + 'Toggle').setAttribute('aria-pressed', String(Boolean(on)));
      }
      stage.classList.toggle('no-picture', saved.picture === false);
      stage.classList.toggle('concealed', hidden);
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

    function status(message) {
      $('status').textContent = message ?? (!deck.audio ? 'No recording yet. Read at your own pace.'
        : audioSlot() < 0 ? 'The recording covers ' + deck.audio.covers + '. Play starts there.'
        : deck.audio.credit);
    }

    function remember(force = false) {
      if (!deck || (!force && Date.now() - lastSave < 5000)) return;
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

    function go(next, { fromAudio = false } = {}) {
      // Past the last mantra of a chapter, carry on into the next one.
      if (next === deck.passages.length && deck.next && !fromAudio) {
        entering = deck.chapter + 1;
        history.replaceState(history.state, '', deck.next);
        window.dispatchEvent(new HashChangeEvent('hashchange'));
        return;
      }
      if (!deck.passages[next] || next === index) return;
      direction = next > index ? 1 : -1;
      const names = !fromAudio && !playing && next === index + 1 && deck.work === 'lalita' && deck.passages[next].id === 'S1';
      index = next;
      stage.classList.remove('revealed');
      const slot = audioSlot();
      if (!fromAudio) {
        if (slot >= 0) { position = deck.audio.cues[slot]; backend.seek(position); }
        else if (playing) backend.pause();
        $('announce').textContent = deck.passages[index].title;
      }
      update({ animate: true });
      status();
      remember(true);
      if (names) showCard({ kicker: 'Part 2 of 2', title: 'The thousand names', note: '182 ślokas', button: 'Begin' });
    }

    /* A quiet card between two parts. It shows only when moving forward, never over a recitation, and goes on by itself. */
    function showCard({ kicker, title, note, button }) {
      closeCard();
      if (!getSettings().partCards) return;
      card = document.createElement('section');
      card.className = 'part-card night';
      card.setAttribute('aria-label', kicker + '. ' + title);
      card.innerHTML = Scene.stars + Scene.river() + '<div class="part-in"><p class="part-k">' + escape(kicker) + '</p><h2>' + escape(title) +
        '</h2><p class="part-n">' + escape(note) + '</p><button type="button" class="button button-primary">' + escape(button) + '</button></div>' + Scene.ghat(130);
      stage.append(card);
      for (const part of stage.querySelectorAll('.stage-art, .stage-main')) part.inert = true;
      card.querySelector('button').focus({ preventScroll: true });
      cardTimer = setTimeout(closeCard, CARD_SECONDS * 1000);
    }

    function closeCard() {
      clearTimeout(cardTimer);
      if (!card) return;
      card.remove();
      card = null;
      for (const part of stage.querySelectorAll('.stage-art, .stage-main')) part.inert = false;
      if (isTv()) ($('play').disabled ? $('next') : $('play')).focus();
      else $('reading').focus({ preventScroll: true });
    }

    function onState(state) {
      if (!open || !deck?.audio) return;
      if (state.error) { playing = false; renderControls(); status(deck.audio.streamed && !Recordings.isKept(deck.chapter)
        ? 'This recording is not on this device. Connect to play it, or read at your own pace.' : 'The recording could not play.'); return; }
      const changed = playing !== state.playing;
      playing = state.playing;
      const slot = audioSlot();
      if (playing) {
        position = state.position;
        const at = deck.audio.cues.findLastIndex(c => c <= position + .02);
        const current = Math.max(0, Math.min(deck.audio.cues.length - 2, at)) + deck.audio.first;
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
      if (state.ended) status(deck.audio.first + deck.audio.cues.length - 1 < deck.passages.length
        ? 'End of the recording. The text continues.' : 'Recitation complete.');
    }

    function play() {
      if (!deck.audio) return;
      if (playing) { backend.pause(); return; }
      const end = deck.audio.cues.at(-1);
      if (audioSlot() < 0 || position >= end - .1) {
        const slot = audioSlot() < 0 ? 0 : audioSlot();
        if (audioSlot() < 0) go(deck.audio.first);
        position = deck.audio.cues[slot];
        backend.seek(position);
      }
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
        if (!open || !playing || document.querySelector('dialog[open]')) return;
        const held = stage.querySelector('.stage-chrome :focus-visible');
        if (held && !isTv()) return;
        stage.classList.add('quiet');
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

    function setRepeat() {
      const modes = deck.audio?.lines ? 3 : 2;
      const wasLine = repeat === 2;
      repeat = (repeat + 1) % modes;
      if (wasLine || repeat === 2) backend.loops(track(position), repeat > 0, playing);
      backend.repeat(repeat > 0);
      renderControls();
      status(['Repeat off', 'Repeating this passage', 'Repeating one line. Tap a line to choose it.'][repeat]);
    }

    stage.addEventListener('click', event => {
      const wasQuiet = stage.classList.contains('quiet');
      wake();
      if (card && !event.target.closest('.stage-top')) { closeCard(); return; }
      const picked = event.target.closest('[data-pick]');
      const line = event.target.closest('.stage-line');
      if (deck && hidden && event.target.closest('.stage-verse')) stage.classList.toggle('revealed');
      if (deck && repeat === 2 && line && deck.passages[index].lines && (!picked || Number(picked.dataset.pick) === index)) {
        position = deck.passages[index].lines[Number(line.dataset.line)];
        backend.seek(position);
        if (!playing) backend.play();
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
      if (action === 'back') leave();
      // A tap on the grabber steps through the sheet heights, for those who do not drag.
      if (action === 'size' && !dragged) {
        saved.size = SIZES[(SIZES.indexOf(saved.size ?? SIZES[0]) + 1) % SIZES.length];
        size(saved.size);
        store();
      }
      if (action === 'size') dragged = false;
      if (!deck) return;
      if (action === 'play') play();
      if (action === 'previous') go(index - 1);
      if (action === 'next') go(index + 1);
      if (action === 'art') { showArt(artIndex + 1); cycleArt(); }
      if (action === 'repeat') setRepeat();
      if (action === 'rate') {
        rate = SPEEDS[(SPEEDS.indexOf(rate) + 1) % SPEEDS.length];
        backend.rate(rate);
        renderControls();
        remember(true);
      }
      if (action === 'picture') { saved.picture = saved.picture === false; store(); renderControls(); }
      if (action === 'hide') { hidden = !hidden; stage.classList.remove('revealed'); renderControls(); }
      if (action === 'save') { deck.toggleSave(index); renderControls(); }
      if (action === 'all') { saved.all = !saved.all; store(); renderText(false); highlight(); renderControls(); }
      if (action === 'meaning') {
        saved.meaning = !saved.meaning;
        store();
        renderText(false);
        renderControls();
        // Bring the meaning into view without pushing the śloka off the screen.
        const reading = $('reading');
        if (saved.meaning) reading.scrollBy({ top: Math.max(0, $('meaning').getBoundingClientRect().top -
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

    let swipe = null, drag = null, dragged = false;

    function spring() {
      const verse = $('verse');
      if (!verse?.style.transform) return;
      const from = verse.style.transform, faded = verse.style.opacity;
      verse.style.transform = verse.style.opacity = '';
      if (!calm()) verse.animate([{ transform: from, opacity: faded }, { transform: 'none', opacity: 1 }],
        { duration: 380, easing: 'cubic-bezier(.22,1.25,.36,1)' });
    }

    stage.addEventListener('pointerdown', event => {
      dragged = false;
      if (event.target.closest('[data-stage="size"]')) {
        drag = { y: event.clientY, height: stage.querySelector('.stage-art').offsetHeight - 28 };
        event.target.setPointerCapture(event.pointerId);
        return;
      }
      swipe = event.pointerType === 'mouse' || !event.target.closest('.stage-reading') ? null
        : { x: event.clientX, y: event.clientY, live: false };
    });
    stage.addEventListener('pointermove', event => {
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

    document.addEventListener('keydown', event => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const arrow = event.key.startsWith('Arrow');
      const dialog = document.querySelector('dialog[open]');
      if (!open || dialog) {
        // Remote navigation through the rest of the app.
        if (isTv() && arrow && !(event.target.matches('input[type="range"]') && /Left|Right/.test(event.key))) {
          event.preventDefault();
          moveFocus(event.key);
        }
        return;
      }
      if (!deck) return;
      const quiet = stage.classList.contains('quiet');
      if (event.key === 'Escape') { event.preventDefault(); leave(); return; }
      if (card) {
        if (event.key === 'Tab' || event.target.closest('.stage-top')) return;
        if (arrow || event.key === 'Enter' || event.key === ' ') { event.preventDefault(); closeCard(); }
        return;
      }
      if (isTv()) {
        const idle = quiet || document.activeElement === document.body || !stage.contains(document.activeElement);
        wake();
        if (idle && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); play(); $('play').focus(); }
        else if (idle && event.key === 'ArrowLeft') { event.preventDefault(); go(index - 1); }
        else if (idle && event.key === 'ArrowRight') { event.preventDefault(); go(index + 1); }
        else if (idle && arrow) { event.preventDefault(); $('play').disabled ? focusFirst() : $('play').focus(); }
        else if (arrow) {
          event.preventDefault();
          const reading = $('reading');
          const before = document.activeElement;
          moveFocus(event.key);
          // Nothing further up: scroll a long stanza or meaning instead.
          if (document.activeElement === before && /Up|Down/.test(event.key)) reading.scrollBy(0, event.key === 'ArrowUp' ? -120 : 120);
        }
        return;
      }
      wake();
      if (event.target.closest('input, select, button, a') && (event.key === ' ' || arrow)) return;
      const actions = {
        ' ': play, ArrowLeft: () => go(index - 1), ArrowRight: () => go(index + 1),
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
      if (!open) return;
      if (document.hidden) { remember(true); return; }
      backend.sync();
      if (playing) awake(true);
    });
    window.addEventListener('pagehide', () => remember(true));

    async function show(route) {
      const request = ++token;
      if (!open) {
        open = true;
        enteredFromApp = Boolean(opened);
        frame();
        stage.hidden = false;
        document.body.classList.add('stage-open');
        for (const element of behind()) if (element) element.inert = true;
        plugin?.immersive({ on: true }).catch(() => {});
        wake();
        focusFirst();
      }
      try {
        if (route.work === 'durga') durga ||= await loadDurga();
        else if (!getVerses().length) { status('Opening the text…'); return; }
      } catch {
        status('Could not load the text. Go back and try again.');
        return;
      }
      if (request !== token) return;
      const moved = route !== lastRoute;
      if (moved) closeCard();
      lastRoute = route;
      const nextKey = route.work === 'lalita' ? 'lalita' : 'durga/' + route.chapter;
      const place = saved.places[nextKey];
      if (deck?.key !== nextKey) {
        deck = route.work === 'lalita' ? lalitaDeck() : durgaDeck(route.chapter);
        const wanted = route.passage || deck.start();
        index = Math.max(0, deck.passages.findIndex(passage => passage.id.toUpperCase() === wanted.toUpperCase()));
        playing = false;
        listKey = '';
        hidden = false;
        if (repeat === 2) repeat = 1;
        artList = [];
        $('heading').textContent = deck.heading;
        $('pick').innerHTML = deck.passages.map((passage, i) => '<option value="' + i + '">' + escape(passage.title) + '</option>').join('');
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
      focusFirst();
      const chapter = deck.chapter;
      if (entering && entering === chapter) showCard({
        kicker: 'Chapter ' + chapter + ' of 13', title: CHAPTERS[chapter],
        note: (CARITA[chapter] ? CARITA[chapter] + '\n' : '') + Scene.MANTRAS[chapter - 1] + ' mantras', button: 'Begin',
      });
      entering = 0;
    }

    function hide() {
      opened = true;
      if (!open) return;
      remember(true);
      open = false;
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
      stage.hidden = true;
      stage.textContent = '';
      stage.classList.remove('quiet', 'following', 'revealed');
      document.body.classList.remove('stage-open');
      for (const element of behind()) if (element) element.inert = false;
      plugin?.immersive({ on: false }).catch(() => {});
    }

    return { show, hide, last: () => saved.last, place: key => saved.places[key]?.passage, focusFirst };
  };

  /* Android system Back and the TV remote's Back button. Returns false to leave the app. */
  window.appBack = () => {
    const dialog = document.querySelector('dialog[open]');
    if (dialog) { dialog.close(); return true; }
    if (!location.hash || location.hash === '#home') return false;
    if (document.body.classList.contains('stage-open')) {
      document.querySelector('[data-stage="back"]')?.click();
    } else if (history.length > 1) history.back();
    else location.hash = 'home';
    return true;
  };
})();
