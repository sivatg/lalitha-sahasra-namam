/* Durgā chapter menu, plus the saved places and passages the recitation screen uses.
   Chapter zero is the seven-verse selection. */
function createDeviReader({ icon, escape, fold, paintOpenings }) {
  const root = document.getElementById('durga');
  const names = ['Durgā Saptaślokī', 'Madhu and Kaiṭabha', 'The army of Mahiṣāsura',
    'The defeat of Mahiṣāsura', 'The gods praise Devī', 'Śumbha’s messenger',
    'Dhūmralocana', 'Caṇḍa and Muṇḍa', 'Raktabīja', 'Niśumbha', 'Śumbha',
    'Nārāyaṇī Stuti', 'Devī’s promise', 'Boons for Suratha and Samādhi'];
  const divisions = {1:['Prathama carita','Mahākālī'], 2:['Madhyama carita','Mahālakṣmī'], 5:['Uttama carita','Mahāsarasvatī']};
  const thumbs = ['stuti', 'yoganidra', 'mahishasura', 'mahishasura', 'stuti', 'stuti', 'chamunda', 'chamunda',
    'matrikas', 'matrikas', 'matrikas', 'stuti', 'boon', 'boon'];
  const storageKey = 'devi-reading-1';
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch {}
  const place = saved.place || {};
  const marks = new Set(Array.isArray(saved.marks) ? saved.marks : []);
  let last = Number.isInteger(saved.last) && names[saved.last] ? saved.last : null;
  let chapters, tracks, request, visible = false, keepingAll = false;

  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify({ ...saved, place, marks:[...marks], last })); }
    catch { document.getElementById('storageBanner').hidden = false; }
  }

  function subtitle(i) {
    const row = chapters[i][place[i]];
    const parts = [row ? 'Resume at ' + (i ? 'mantra ' : 'verse ') + row.n.replace('-', '–')
      : i ? chapters[i].at(-1).n + ' mantras' : 'Seven verses'];
    const count = tracks[i]?.cues.length - 1;
    const minutes = count ? Math.round(tracks[i].cues.at(-1) / 60) : 0;
    if (!count) parts.push('to\u00a0read');
    else parts.push(count === chapters[i].length ? (minutes || 1) + '\u00a0min' : 'recording of 1\u2060–\u2060' + chapters[i][count - 1].n.split('-').at(-1));
    return parts.join(', ');
  }

  function load() {
    request ||= Promise.all(['data/devi.json','data/tracks.json'].map(async url => {
      const response = await fetch('./' + url);
      if (!response.ok) throw Error(url);
      return response.json();
    })).then(async data => {
      [chapters, tracks] = data;
      await Recordings.open(tracks);
    }).catch(error => { request = null; throw error; });
    return request;
  }

  const passage = (chapter, row) => ({
    hash: '#listen/durga/' + chapter + '/' + row.n.split('-')[0], scripts: row.scripts,
    meta: (chapter ? 'Durgā ' + chapter + '.' + row.n.replace('-', '–') : 'Saptaślokī ' + row.n) + ' · ' + names[chapter],
  });

  /** Finds "4", "4.12", a chapter title or words of the text. An empty query lists the chapters. */
  function find(query) {
    if (!chapters) return [];
    const term = fold(query.trim());
    const place = /^(?:durga\s*|chapter\s*|capter\s*)?(\d{1,2})(?:[\s.:/]+(\d{1,3}))?$/.exec(term);
    const chapter = i => ({ hash: '#listen/durga/' + i, title: names[i],
      meta: i ? 'Durgā, chapter ' + i + ' · ' + chapters[i].at(-1).n + ' mantras' : 'Durgā · seven verses' });
    if (place?.[2]) {
      const n = Number(place[2]);
      const row = chapters[place[1]]?.find(({ n: range }) => {
        const [first, last = first] = range.split('-').map(Number);
        return n >= first && n <= last;
      });
      return row ? [passage(Number(place[1]), row)] : [];
    }
    if (place) return names[place[1]] && place[1] !== '0' ? [chapter(Number(place[1]))] : [];
    const tokens = term.split(/\s+/);
    const hits = text => tokens.every(token => text.includes(token));
    const titles = names.map((name, i) => i).filter(i => hits(fold('durga ' + names[i]))).map(chapter);
    if (!term) return titles;
    return [...titles, ...chapters.flatMap((rows, i) => rows.filter(row =>
      hits(row.search ??= fold(Object.values(row.scripts).join(' ')))).map(row => passage(i, row)))];
  }

  /* Keep a chapter recording on this device, or take it off again. */
  function keepButton(i) {
    if (!Recordings.available || !i || !tracks[i]) return '';
    const done = Recordings.progress(i), size = Recordings.size(i);
    const [state, glyph, label, name] = done !== null
      ? ['busy', '<span class="ring" style="--done:' + Math.round(done * 100) + '%"></span>', 'Stop', 'Stop saving chapter ' + i]
      : Recordings.isKept(i) ? ['kept', icon('check'), 'Kept', 'Chapter ' + i + ' recording is on this device. Remove it']
      : ['', icon('download'), size, 'Keep chapter ' + i + ' recording on this device, ' + size];
    return '<button type="button" class="keep" data-keep="' + i + '" data-state="' + state + '" aria-label="' + name + '">' + glyph + label + '</button>';
  }

  /* One control for every chapter, once there is more than one recording to keep. */
  function keepAll() {
    const all = Object.keys(tracks).map(Number).filter(Boolean);
    const left = all.filter(i => !Recordings.isKept(i));
    if (!Recordings.available || all.length < 2) return '';
    if (keepingAll) return '<button type="button" class="button" data-keep-all>Stop saving. ' + left.length + ' left</button>';
    if (!left.length) return '<p class="keep-note">' + icon('check') + ' All ' + all.length + ' chapter recordings are on this device.</p>';
    const size = left.reduce((sum, i) => sum + tracks[i].bytes, 0) / 1e6;
    return '<button type="button" class="button" data-keep-all>' + icon('download') + (left.length === all.length ? T('Keep the {n} recordings, {m} MB', { n: all.length, m: size.toFixed(0) }) + '</button>'
      : 'Keep the other ' + left.length + (left.length > 1 ? ' recordings' : ' recording') + ', ' + size.toFixed(0) + ' MB</button>');
  }

  function paintKeepAll() {
    const slot = root.querySelector('.keep-all');
    if (!slot) return;
    const focused = slot.contains(document.activeElement);
    slot.innerHTML = keepAll();
    if (focused) slot.querySelector('button')?.focus();
  }

  Recordings.onChange(i => {
    if (Recordings.progress(i) === null || !Recordings.progress(i)) paintKeepAll();
    const button = root.querySelector('[data-keep="' + i + '"]');
    if (!button) return;
    const focused = button === document.activeElement;
    button.outerHTML = keepButton(i);
    if (focused) root.querySelector('[data-keep="' + i + '"]').focus();
  });

  /** Which chapters can be heard, said once above the list. */
  function heard() {
    const sung = Object.keys(tracks).map(Number).filter(Boolean).sort((a, b) => a - b);
    if (!sung.length) return T('All are here to read.');
    if (sung.length === 13) return T('All can be heard.');
    const run = sung.at(-1) - sung[0] === sung.length - 1;
    return T('All are here to read.') + ' ' + (run && sung.length > 1 ? T('Chapters {n} to {m} can also be heard.', { n: sung[0], m: sung.at(-1) }) : (sung.length === 1 ? 'Chapter ' + sung[0] : 'Chapters ' + (run ? sung[0] + ' to ' + sung.at(-1) : sung.join(', '))) + ' can also be heard.');
  }

  function chapterList() {
    const row = i => (divisions[i] ? '<h2 class="division">' + divisions[i][0] + '<small>' + divisions[i][1] + '</small></h2>' : '') +
      '<div class="chapter"><a href="#listen/durga/' + i + '" class="sitting"><img src="./art/s-durga-' + thumbs[i] + '.jpg" alt="" loading="lazy" width="62" height="62">' +
      '<span>' + (i ? '<span class="number">' + i + '</span>' : '') + names[i] + '<small>' + subtitle(i) + '</small></span></a>' + keepButton(i) + '</div>';
    const mantra = last ? chapters[last][place[last]]?.n.split('-')[0] : null;
    const kept = marks.size ? '<details class="saved-devi"><summary>Saved passages (' + marks.size + ')</summary>' +
      [...marks].map(id => {
        const [c, n] = id.split('/');
        return '<div class="chapter"><a class="sitting" href="#listen/durga/' + escape(id) + '">' + icon('bookmark') +
          '<span>' + escape(names[c]) + '<small>' + (c === '0' ? 'Verse ' : 'Mantra ') + escape(n) + '</small></span></a></div>';
      }).join('') + '</details>' : '';
    root.innerHTML = '<div class="sky" data-hour="' + Scene.hour() + '">' + Scene.stars + Scene.moon() + Scene.river() +
      '<h1>Durgā Saptaśatī</h1><p class="invocation" data-opening="durga"></p>' +
      '<img class="painting" src="./durga.webp" alt="Durgā seated on a lion beneath a vermilion halo" width="1200" height="800">' +
      Scene.ghat(34, 332) + '</div>' +
      '<div class="ground"><div class="whole is-big">' + Scene.ribbon('durga', mantra ? Scene.position('durga', { chapter: last, passage: Number(mantra) }) : null) +
      '<p>' + T('13 chapters in three parts, called caritas, with 700 mantras.') + ' ' + heard() + '</p></div>' +
      (last ? '<a class="continue" href="#listen/durga/' + last + '"><span><small>' + T('Continue at {place}', { place: mantra ? (Words.tamil() ? T('Chapter {n}, mantra {m}', { n: last, m: mantra }) : 'chapter ' + last + ', mantra ' + mantra) : Words.tamil() ? T('Chapter {n}', { n: last }) : 'chapter ' + last }) + '</small><b>' + names[last] + '</b><i class="folio-go">' + Words.span('Continue') + icon('play') + '</i></span></a>' : '') +
      kept + '<div class="keep-all">' + keepAll() + '</div>' + names.map((_, i) => i ? row(i) : '').join('') +
      '<p class="keep-note" role="status" id="keepNote"></p></div>';
  }

  async function show(route) {
    visible = route.page === 'durga';
    if (!visible) return;
    if (!chapters) {
      root.innerHTML = '<p role="status">Opening the text…</p>';
      try {
        await load();
      } catch {
        if (!visible) return;
        root.innerHTML = '<p>Could not load the text.</p><button class="button button-primary" id="retryDevi">Retry</button>';
        return;
      }
    }
    if (!visible) return;
    chapterList();
    paintOpenings();
    window.focusTv?.();
  }

  root.addEventListener('click', async event => {
    if (event.target.closest('[data-keep-all]')) {
      const list = Object.keys(tracks).map(Number).filter(i => i && !Recordings.isKept(i));
      const note = message => { const el = document.getElementById('keepNote'); if (el) { el.textContent = message; root.querySelector('.keep-all').after(el); } };
      if (keepingAll) { keepingAll = false; list.forEach(Recordings.cancel); paintKeepAll(); return; }
      keepingAll = true;
      paintKeepAll();
      let problem = '';
      for (const i of list) {
        if (keepingAll) problem = await Recordings.keep(i);
        if (problem) break;
      }
      const stopped = !keepingAll;
      keepingAll = false;
      paintKeepAll();
      note(problem || (stopped ? 'Stopped. The recordings saved so far stay on this device.' : 'The chapter recordings are on this device.'));
      return;
    }
    const button = event.target.closest('[data-keep]');
    if (button) {
      const i = Number(button.dataset.keep);
      // Said under the chapter it is about, not at the far end of the list.
      const note = message => {
        const el = document.getElementById('keepNote');
        if (!el) return;
        el.textContent = message;
        if (message) root.querySelector('[data-keep="' + i + '"]')?.closest('.chapter').after(el);
      };
      note('');
      if (Recordings.progress(i) !== null) Recordings.cancel(i);
      else if (Recordings.isKept(i)) { await Recordings.remove(i); note('Chapter ' + i + ' recording removed from this device.'); }
      else {
        const problem = await Recordings.keep(i);
        note(problem || (Recordings.isKept(i) ? 'Chapter ' + i + ' recording is on this device.' : ''));
      }
      return;
    }
    if (event.target.closest('#retryDevi')) show({ page: 'durga' });
  });

  return {
    show, load, find,
    marked: () => !chapters ? [] : [...marks].flatMap(id => {
      const [chapter, n] = id.split('/');
      const row = chapters[chapter]?.find(item => item.n.split('-')[0] === n);
      return row ? [passage(Number(chapter), row)] : [];
    }),
    hasMarks: () => marks.size > 0,
    place: chapter => place[chapter],
    last: () => last,
    remember(chapter, index) { last = chapter; place[chapter] = index; save(); },
    isMarked: key => marks.has(key),
    toggleMark(key) {
      if (marks.has(key)) marks.delete(key); else marks.add(key);
      save();
    },
  };
}
