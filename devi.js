/* Durgā chapter menu, plus the saved places and passages the recitation screen uses.
   Chapter zero is the seven-verse selection. */
function createDeviReader({ icon, escape }) {
  const root = document.getElementById('durga');
  const names = ['Saptaślokī Durgā', 'Madhu and Kaiṭabha', 'The army of Mahiṣāsura',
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
  let chapters, tracks, request, visible = false;

  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify({ ...saved, place, marks:[...marks], last })); }
    catch { document.getElementById('storageBanner').hidden = false; }
  }

  function subtitle(i) {
    const row = chapters[i][place[i]];
    const parts = [row ? 'Resume at ' + (i ? 'mantra ' : 'verse ') + row.n.replace('-', '–')
      : i ? chapters[i].at(-1).n + ' mantras' : 'Seven verses'];
    const count = tracks[i]?.cues.length - 1;
    if (count) parts.push(count === chapters[i].length ? 'recording' : 'recording of 1\u2060–\u2060' + chapters[i][count - 1].n.split('-').at(-1));
    return parts.join(', ');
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

  Recordings.onChange(i => {
    const button = root.querySelector('[data-keep="' + i + '"]');
    if (!button) return;
    const focused = button === document.activeElement;
    button.outerHTML = keepButton(i);
    if (focused) root.querySelector('[data-keep="' + i + '"]').focus();
  });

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
    root.innerHTML = '<div class="sky" data-hour="' + Scene.hour() + '">' + Scene.stars + Scene.river() +
      '<h1>Durgā Saptaśatī</h1><p class="invocation script-dev" lang="sa">या देवी सर्वभूतेषु</p>' +
      '<img class="painting" src="./durga.webp" alt="Durgā seated on a lion beneath a vermilion halo" width="1200" height="800">' +
      Scene.ghat(34, 332) + '</div>' +
      '<div class="ground"><div class="whole is-big">' + Scene.ribbon('durga', mantra ? Scene.position('durga', { chapter: last, passage: Number(mantra) }) : null) +
      '<p>' + (mantra ? 'You are at chapter ' + last + ', mantra ' + mantra + '. ' : '') + '13 chapters in three caritas, 700 mantras, drawn to scale.</p></div>' +
      (last ? '<a class="continue" href="#listen/durga/' + last + '"><span><small>Continue</small><b>' + names[last] + '</b></span>' + icon('play') + '</a>' : '') +
      kept + '<h2 class="division">The seven verses</h2>' + names.map((_, i) => row(i)).join('') +
      '<p class="keep-note" role="status" id="keepNote"></p></div>';
  }

  async function show(route) {
    visible = route.page === 'durga';
    if (!visible) return;
    if (!chapters) {
      root.innerHTML = '<p role="status">Opening the text…</p>';
      try {
        request ||= Promise.all(['data/devi.json','data/tracks.json'].map(async url => {
          const response = await fetch('./' + url);
          if (!response.ok) throw Error(url);
          return response.json();
        }));
        [chapters,tracks] = await request;
        await Recordings.open(tracks);
      } catch {
        request = null;
        root.innerHTML = '<p>Could not load the text.</p><button class="button button-primary" id="retryDevi">Retry</button>';
        return;
      }
    }
    if (!visible) return;
    chapterList();
    window.focusTv?.();
  }

  root.addEventListener('click', async event => {
    const button = event.target.closest('[data-keep]');
    if (button) {
      const i = Number(button.dataset.keep);
      const note = message => { const el = document.getElementById('keepNote'); if (el) el.textContent = message; };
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
    show,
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
