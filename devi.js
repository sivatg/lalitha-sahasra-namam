/* Durgā chapter reader. Chapter zero is the seven-verse selection. */
function createDeviReader({ icon, indic, escape, stopRecitation }) {
  const $ = id => document.getElementById(id);
  const root = $('durga');
  const audio = new Audio();
  audio.preload = 'none';
  const names = ['Saptaślokī Durgā', 'Madhu and Kaiṭabha', 'The army of Mahiṣāsura',
    'The defeat of Mahiṣāsura', 'The gods praise Devī', 'Śumbha’s messenger',
    'Dhūmralocana', 'Caṇḍa and Muṇḍa', 'Raktabīja', 'Niśumbha', 'Śumbha',
    'Nārāyaṇī Stuti', 'Devī’s promise', 'Boons for Suratha and Samādhi'];
  const divisions = {1:'Prathama carita · Mahākālī', 2:'Madhyama carita · Mahālakṣmī', 5:'Uttama carita · Mahāsarasvatī'};
  const storageKey = 'devi-reading-1';
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch {}
  const place = saved.place || {};
  const marks = new Set(Array.isArray(saved.marks) ? saved.marks : []);
  const speeds = [0.65,0.8,1,1.25,1.5];
  let rate = speeds.includes(saved.rate) ? saved.rate : 1;
  let active = saved.active;
  let last = Number.isInteger(saved.last) && names[saved.last] ? saved.last : null;
  let chapters, tracks, route, settings, request, chapter = null, index = 0, repeat = false;
  let mode = saved.mode === 'all' ? 'all' : 'one';
  let revision = 0, scrollTimer;
  const rows = () => chapters[chapter];
  const track = () => tracks[chapter];
  const coverage = i => {
    const count = tracks[i]?.cues.length - 1;
    if (!count) return '';
    return count === chapters[i].length ? 'Śruti audio' : 'Śruti audio · 1–' + number(chapters[i][count-1]);
  };
  const hasAudio = () => track() && index < track().cues.length - 1;
  const key = () => chapter + '/' + rows()[index].n.split('-')[0];
  const number = row => row.n.replace('-', '–');
  const label = () => chapter ? 'Mantra' : 'Verse';
  const clock = time => Math.floor(time / 60) + ':' + String(Math.floor(time % 60)).padStart(2,'0');

  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify({ active, place, marks:[...marks], last, rate, mode })); }
    catch { $('storageBanner').hidden = false; }
  }

  function remember() {
    if (chapter === null) return;
    active = 'durga';
    last = chapter;
    place[chapter] = index;
    save();
  }

  function home() {
    const link = $('continue');
    const resume = last !== null && active === 'durga';
    link.href = resume ? '#durga/' + last : active === 'practice' ? '#practice' : '#chant';
    link.textContent = resume ? last ? 'Resume Durgā · Chapter ' + last : 'Resume Saptaślokī'
      : active === 'practice' ? 'Resume Lalitā practice' : settings.hasChanted ? 'Resume Lalitā' : 'Begin with Dhyānam';
    $('durgaDetail').textContent = last ? 'Continue chapter ' + last + ' · ' + names[last] : '13 chapters · 700 mantras';
  }

  function chapterList() {
    const links = names.map((title,i) => {
      const row = chapters[i][place[i]];
      const sub = row ? 'Resume ' + (i ? 'mantra ' : 'verse ') + number(row)
        : (i ? chapters[i].at(-1).n + ' mantras' : 'Seven verses');
      return (divisions[i] ? '<h2 class="division">' + divisions[i] + '</h2>' : '') +
        '<a href="#durga/' + i + '" class="sitting"><span class="ordinal">' + (i || icon('lotus')) + '</span>' +
        '<span>' + title + '<small>' + sub + (tracks[i] ? ' · ' + coverage(i) : '') + '</small></span>' + icon('arrow') + '</a>';
    });
    root.innerHTML = '<div class="shrine chapters"><div class="frontispiece"><img class="painting" src="./durga.webp" alt="Durgā seated on a lion beneath a vermilion halo">' +
      '<p class="invocation script-dev" lang="sa">या देवी सर्वभूतेषु</p><h1>Durgā Saptaśatī</h1>' +
      '<p class="credit">Devī Māhātmya · 13 chapters · 700 mantras</p>' +
      (last ? '<a class="button button-primary continue" href="#durga/' + last + '">Resume chapter ' + last + '</a>' : '') +
      '</div><div class="chapter-list">' + links.shift() +
      (marks.size ? '<details class="saved-devi"><summary>Saved passages (' + marks.size + ')</summary>' +
        [...marks].map(id => {
          const [c,n] = id.split('/');
          return '<a class="sitting" href="#durga/' + escape(id) + '">' + icon('bookmark') +
            '<span>' + escape(names[c]) + '<small>' + (c === '0' ? 'Verse ' : 'Mantra ') + escape(n) + '</small></span>' + icon('arrow') + '</a>';
        }).join('') + '</details>' : '') + links.join('') + '</div></div>';
  }

  function verse(row, i) {
    const ref = row.ref?.split('.');
    const companion = settings.dualScript && settings.script !== 'iast';
    return '<article class="stanza" id="mantra-' + i + '">' +
      (mode === 'all' ? '<button data-pick="' + i + '" class="mantra-number">' + label() + ' ' + number(row) + '</button>' : '') +
      row.scripts[settings.script].split('\n').map((line,j) => '<div class="verse-line">' + indic(line) +
        (companion ? indic(row.scripts.iast.split('\n')[j], 'iast', 'span', 'companion') : '') + '</div>').join('') +
      (ref ? '<a class="text-link source-ref" href="#durga/' + ref[0] + '/' + parseInt(ref[1],10) +
        '">Saptaśatī ' + row.ref + ' ' + icon('arrow') + '</a>' : '') + '</article>';
  }

  function renderText(scroll) {
    const container = $('deviText');
    if (mode === 'one') container.innerHTML = verse(rows()[index],index);
    else if (!container.children.length) container.innerHTML = rows().map(verse).join('');
    container.querySelector('.current')?.classList.remove('current');
    const article = $('mantra-' + index);
    article.classList.add('current');
    $('mantraSelect').value = index;
    $('markDevi').setAttribute('aria-pressed',String(marks.has(key())));
    $('previousDevi').disabled = index === 0;
    $('nextDevi').disabled = index === rows().length-1;
    if (scroll && mode === 'all') article.scrollIntoView({ block:'center' });
    if (scroll && mode === 'one') window.scrollTo(0,0);
  }

  function select(i, seek = true, scroll = true) {
    if (!rows()[i]) return;
    index = i;
    if (seek && track()) {
      if (hasAudio()) audio.currentTime = track().cues[index];
      else audio.pause();
      $('deviError').textContent = '';
      playback();
    }
    remember();
    renderText(scroll);
  }

  function drawReader() {
    const info = track();
    const excerpt = info && info.cues.length <= rows().length;
    root.innerHTML = '<div class="devi-page"><div class="devi-heading"><a class="text-link" href="#durga">' +
      icon('back') + ' Chapters</a><div class="filter-group"><button data-view="one" aria-pressed="' + (mode === 'one') +
      '">One</button><button data-view="all" aria-pressed="' + (mode === 'all') + '">Continuous</button></div></div>' +
      '<p class="eyebrow">' + (chapter ? 'Durgā Saptaśatī · Chapter ' + chapter : 'Seven verses') + '</p>' +
      '<h1>' + names[chapter] + '</h1><div class="devi-pickers"><select id="mantraSelect" aria-label="Jump to passage">' +
      rows().map((row,i) => '<option value="' + i + '">' + label() + ' ' + number(row) + '</option>').join('') +
      '</select><select data-setting="script" aria-label="Reading script">' + $('settingsDialog').querySelector('[data-setting="script"]').innerHTML +
      '</select><button id="markDevi" class="icon-button bookmark-button" aria-label="Save passage">' + icon('bookmark') +
      '</button></div><div id="deviText" class="' + mode + '"></div>' +
      '<div class="devi-controls">' + (excerpt ? '<p class="credit">' + coverage(chapter) + '</p>' : '') + (info ? '<div class="devi-track"><input type="range" id="deviTime" min="0" step=".01" max="' +
        info.cues.at(-1) + '" aria-label="Recitation position"><span id="deviClock"></span></div>' : '') +
      '<div class="devi-buttons"><button id="previousDevi" aria-label="Previous passage">' + icon('back') +
      '</button>' + (info ? '<button id="repeatDevi" aria-label="Repeat passage" aria-pressed="' + repeat + '">' + icon('repeat') +
        '</button><button id="playDevi"></button><select id="deviRate" aria-label="Playback speed">' +
        speeds.map(v => '<option value="' + v + '">' + v + '×</option>').join('') + '</select>' :
        '<span>' + (chapter ? 'Chapter ' + chapter : 'Saptaślokī') + '</span>') +
      '<button id="nextDevi" aria-label="Next passage">' + icon('arrow') + '</button></div><p role="status" id="deviError"></p></div>' +
      '<div class="chapter-end">' + (chapter && chapter < 13 ? '<a class="text-link" href="#durga/' + (chapter+1) + '">Next chapter ' + icon('arrow') + '</a>' : '') +
      '<a href="#guide" class="text-link">' + (info ? 'Vāgdhenu · Synthesized with Śruti' : 'Text sources') + '</a></div></div>';
    root.querySelector('[data-setting]').value = settings.script;
    if (info) {
      $('deviRate').value = rate;
      playback();
      updateTime();
    }
    renderText(true);
  }

  function playback() {
    if (!$('playDevi')) return;
    $('repeatDevi').disabled = !hasAudio();
    if (!hasAudio()) {
      $('playDevi').innerHTML = icon('play') + ' Opening';
      $('playDevi').setAttribute('aria-label','Play chapter opening');
      return;
    }
    $('playDevi').innerHTML = icon(audio.paused ? 'play' : 'pause');
    $('playDevi').setAttribute('aria-label',audio.paused ? 'Play recitation' : 'Pause recitation');
  }
  function updateTime() {
    if (!$('deviTime')) return;
    const seconds = audio.currentTime;
    $('deviTime').value = seconds;
    $('deviTime').setAttribute('aria-valuetext',clock(seconds));
    $('deviClock').textContent = clock(seconds) + ' / ' + clock(track().cues.at(-1));
  }
  function start() {
    stopRecitation();
    $('deviError').textContent = '';
    audio.playbackRate = rate;
    audio.play().catch(error => {
      if ($('deviError') && error.name !== 'AbortError') $('deviError').textContent = 'Could not play the recitation. Try again when connected.';
    });
  }
  audio.onplay = audio.onpause = playback;
  audio.ontimeupdate = () => {
    if (chapter === null || !track() || audio.seeking || !hasAudio()) return;
    updateTime();
    if (audio.paused) return;
    const cues = track().cues;
    if (repeat && audio.currentTime >= cues[index+1]) audio.currentTime = cues[index];
    else {
      const current = Math.min(cues.length-2, cues.findLastIndex(c => c <= audio.currentTime));
      if (index !== current) select(current,false);
    }
  };
  audio.onended = () => {
    if (chapter === null || !hasAudio()) return;
    if (repeat) { audio.currentTime = track().cues[index]; start(); }
    else if ($('deviError')) $('deviError').textContent = track().cues.length <= rows().length ? 'End of excerpt' : 'Recitation complete';
  };
  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.id === 'retryDevi') { show(route,settings); return; }
    if (button.dataset.view) {
      mode = button.dataset.view;
      save();
      drawReader();
    }
    if (button.dataset.pick) select(Number(button.dataset.pick));
    if (button.id === 'previousDevi') select(index-1);
    if (button.id === 'nextDevi') select(index+1);
    if (button.id === 'playDevi') {
      if (!audio.paused) audio.pause();
      else { if (audio.ended || !hasAudio()) select(0); start(); }
    }
    if (button.id === 'repeatDevi') {
      repeat = !repeat;
      button.setAttribute('aria-pressed', String(repeat));
    }
    if (button.id === 'markDevi') {
      if (marks.has(key())) marks.delete(key()); else marks.add(key());
      button.setAttribute('aria-pressed',String(marks.has(key())));
      save();
    }
  });
  root.addEventListener('input', event => {
    if (event.target.id !== 'deviTime') return;
    const seconds = event.target.valueAsNumber;
    const next = Math.min(track().cues.length-2, track().cues.findLastIndex(c => c <= seconds));
    audio.currentTime = seconds;
    if (index !== next) select(next,false);
    updateTime();
  });
  root.addEventListener('change', event => {
    if (event.target.id === 'mantraSelect') select(Number(event.target.value));
    if (event.target.id === 'deviRate') {
      audio.playbackRate = rate = Number(event.target.value);
      save();
    }
  });
  window.addEventListener('scroll', () => {
    clearTimeout(scrollTimer);
    if (mode !== 'all' || chapter === null || !audio.paused) return;
    scrollTimer = setTimeout(() => {
      if (chapter === null || !audio.paused || mode !== 'all') return;
      const current = [...root.querySelectorAll('.stanza')].findLastIndex(el => el.getBoundingClientRect().top < innerHeight * .42);
      if (current >= 0 && current !== index) select(current,true,false);
    },160);
  }, {passive:true});

  async function show(next,state) {
    const token = ++revision;
    const changed = next !== route;
    route = next;
    settings = state;
    if (changed) {
      clearTimeout(scrollTimer);
      audio.pause();
      chapter = null;
      repeat = false;
    }
    if (next.page === 'chant' || next.page === 'practice') { active = next.page; save(); }
    if (next.page === 'home') home();
    if (next.page !== 'durga') return;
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
    if (token !== revision) return;
    if (route.chapter === null) { chapterList(); return; }
    if (chapter !== next.chapter) {
      chapter = next.chapter;
      const target = rows().findIndex(row => {
        const [lo,hi=lo] = row.n.split('-').map(Number);
        return next.mantra >= lo && next.mantra <= hi;
      });
      index = target >= 0 ? target : rows()[place[chapter]] ? place[chapter] : 0;
      if (track()) {
        audio.src = './audio/devi-' + chapter + '.mp3';
        audio.currentTime = track().cues[index] || 0;
      }
      remember();
    }
    drawReader();
  }
  return {show, pause: () => audio.pause()};
}
