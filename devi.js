/* Durgā chapter menu, plus the saved places and passages the recitation screen uses.
   Chapter zero is the seven-verse selection. */
function createDeviReader({ icon, escape }) {
  const root = document.getElementById('durga');
  const names = ['Saptaślokī Durgā', 'Madhu and Kaiṭabha', 'The army of Mahiṣāsura',
    'The defeat of Mahiṣāsura', 'The gods praise Devī', 'Śumbha’s messenger',
    'Dhūmralocana', 'Caṇḍa and Muṇḍa', 'Raktabīja', 'Niśumbha', 'Śumbha',
    'Nārāyaṇī Stuti', 'Devī’s promise', 'Boons for Suratha and Samādhi'];
  const divisions = {1:'Prathama carita · Mahākālī', 2:'Madhyama carita · Mahālakṣmī', 5:'Uttama carita · Mahāsarasvatī'};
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

  const coverage = i => {
    const count = tracks[i]?.cues.length - 1;
    if (!count) return '';
    return count === chapters[i].length ? 'Recording' : 'Recording · 1–' + chapters[i][count-1].n.replace('-', '–');
  };

  function chapterList() {
    const links = names.map((title,i) => {
      const row = chapters[i][place[i]];
      const sub = row ? 'Resume ' + (i ? 'mantra ' : 'verse ') + row.n.replace('-', '–')
        : (i ? chapters[i].at(-1).n + ' mantras' : 'Seven verses');
      return (divisions[i] ? '<h2 class="division">' + divisions[i] + '</h2>' : '') +
        '<a href="#listen/durga/' + i + '" class="sitting"><img src="./art/s-durga-' + thumbs[i] + '.jpg" alt="" loading="lazy" width="62" height="62">' +
        '<span>' + (i ? '<span class="number">' + i + '</span>' : '') + title + '<small>' + sub + (tracks[i] ? ' · ' + coverage(i) : '') + '</small></span>' + icon('arrow') + '</a>';
    });
    root.innerHTML = '<div class="shrine chapters"><div class="frontispiece"><img class="painting" src="./durga.webp" alt="Durgā seated on a lion beneath a vermilion halo">' +
      '<p class="invocation script-dev" lang="sa">या देवी सर्वभूतेषु</p><h1>Durgā Saptaśatī</h1>' +
      '<p class="credit">Devī Māhātmya · 13 chapters · 700 mantras</p>' +
      (last ? '<a class="button button-primary continue" href="#listen/durga/' + last + '">Resume chapter ' + last + '</a>' : '') +
      '</div><div class="chapter-list">' + links.shift() +
      (marks.size ? '<details class="saved-devi"><summary>Saved passages (' + marks.size + ')</summary>' +
        [...marks].map(id => {
          const [c,n] = id.split('/');
          return '<a class="sitting" href="#listen/durga/' + escape(id) + '">' + icon('bookmark') +
            '<span>' + escape(names[c]) + '<small>' + (c === '0' ? 'Verse ' : 'Mantra ') + escape(n) + '</small></span>' + icon('arrow') + '</a>';
        }).join('') + '</details>' : '') + links.join('') + '</div></div>';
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

  root.addEventListener('click', event => {
    if (event.target.closest('#retryDevi')) show({ page: 'durga' });
  });

  return {
    show,
    place: chapter => place[chapter],
    remember(chapter, index) { last = chapter; place[chapter] = index; save(); },
    isMarked: key => marks.has(key),
    toggleMark(key) {
      if (marks.has(key)) marks.delete(key); else marks.add(key);
      save();
    },
  };
}
