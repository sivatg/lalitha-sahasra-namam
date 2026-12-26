/* What the app can do, shown on the app itself. A list of everything, a short walk for newcomers, and on TV a place to try the
   remote. A spotlight rests on the real control and the reader presses it. Trying things here is a rehearsal: it lights no
   lamp and moves no saved place (see tour() in listen.js). */
window.Tour = (() => {
  'use strict';

  const KEY = 'devi-tour-1';
  const $ = id => document.getElementById(id);
  const isTv = () => document.documentElement.classList.contains('tv');
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  const LAMP = '<svg class="tour-lamp" viewBox="-30 -46 60 62" aria-hidden="true"><path class="day-flame" d="M-4 -2Q-10 -14 0 -30Q10 -14 4 -2Z"/><path class="day-cup" d="M-20 -4Q0 3 20 -4Q14 12 0 12Q-14 12 -20 -4Z"/></svg>';

  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  saved.seen ||= {}; saved.tips ||= {};
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} };

  const LALITA = '#listen/lalita', SAPTA = '#listen/durga/0', HOME = '#home';
  const onStage = name => '#stage [data-el="' + name + '"]';
  /* title and note stand in the list. ask is said beside the control, done once it has been pressed. {Tap} is "Press OK on" on TV. */
  const STOPS = {
    remote: { icon: 'above', title: 'Using the remote', note: 'Try each button once', tv: true },
    play: { at: LALITA, find: onStage('play'), icon: 'play', look: true, title: 'Hear it sung', note: 'The line being sung lights up', ask: '{Tap} [Play].', done: 'Follow the light as it moves.', touch: ' Swipe the verse to turn the page.' },
    way: { at: LALITA, find: onStage('way'), icon: 'lotus', title: 'See how far you have come', note: 'An arch fills as you go through Lalitā', ask: 'The flame climbs as you chant. {Tap} the arch to go to another śloka.', done: 'Each dot on the arch begins a hundred names.', blind: 'As you chant Lalitā, a flame climbs an arch. Hold the phone upright to see it.' },
    pace: { at: LALITA, find: onStage('more'), icon: 'chant', title: 'Set the pace', note: 'Slower to learn, and the tanpura as soft as you like', ask: '{Tap} [More], then choose [Pace].', done: 'Pace sets how fast the voice goes, and how loud the tanpura is. The pitch stays the same.' },
    repeat: { at: SAPTA, find: onStage('more'), icon: 'repeat', title: 'Repeat to learn', note: 'One passage, again and again', ask: '{Tap} [More], then choose [Repeat].', done: 'Repeat, under More, plays one passage until you know it. Choose it again to stop.' },
    hide: { at: SAPTA, find: onStage('more'), icon: 'eye', title: 'Chant from memory', note: 'Hide the words and check yourself', ask: '{Tap} [More], then choose [Hide the words].', done: 'Hide the words, under More, is for chanting from memory. The same button brings them back.' },
    durga: { at: '#durga', find: '#durga .sitting, #durga .chapter', icon: 'durga', title: 'Durgā Saptaśatī', note: 'Thirteen chapters, with English from 1904', ask: 'All thirteen chapters are here, to read a part at a time. The first ones can be heard.' },
    meaning: { at: LALITA, find: onStage('more'), icon: 'book', look: true, title: 'Read the meaning', note: 'R. Ananthakrishna Sastry’s English, from 1925', ask: '{Tap} [More], then choose [Meaning].', done: 'Meaning, under More, puts the English with the verse. The same button puts it away.' },
    names: { at: '#learn', find: '#library .search-field', icon: 'search', title: 'Look up a name', note: 'By name, meaning or number', on: 'input', ask: isTv() ? 'Press OK to type, and search all thousand names. Try 1000, or lotus.' : 'Search all thousand names here. Try 1000, or lotus.', done: 'Choose any name to read about it.' },
    save: { at: LALITA, find: onStage('more'), icon: 'bookmark', title: 'Save a verse', note: 'Keep the ones you love together', ask: '{Tap} [More], then choose [Save].', done: 'Verses you save are in Names, under Saved. The same button takes one off.' },
    script: { at: LALITA, find: '#stage .script-button', icon: 'list', title: 'Change the script', note: 'Tamil, Devanagari, Telugu or English letters', ask: '{Tap} here to choose the script you read.', done: 'This button is at the top of every screen.' },
    bhaga: { open: 'bhagaDialog', icon: 'flowers', title: 'Pūrva and Uttara Bhāga', note: 'Chant Lalitā with both, or go straight to the names' },
    look: { at: HOME, find: '.header-actions [data-dialog="settingsDialog"]', icon: 'sun', title: 'Easier on your eyes', note: 'Text size, night or paper, and the bells', ask: '{Tap} Aa for text size, night or paper, and the temple bells.', done: 'Everything you set is kept on this device.' },
    keep: { at: LALITA, find: onStage('more'), icon: 'download', title: 'Chant without a signal', note: 'Keep the Lalitā recording on this device', ask: '{Tap} [More], then choose [Keep offline].', done: 'The words are always here. “Keep offline”, at the end of More, also saves the recording, for a temple or a journey.' },
    shrine: { at: HOME, find: '#openDoors', icon: 'bell', title: 'Enter the Pūjāgṛha', note: 'Bell, lamp, recitation and ārati', ask: 'Ring the bell here and the doors open on the Pūjāgṛha, the room of worship. Light the lamp, chant, and close with the ārati.' },
    days: { at: HOME, find: '#todayOpen', icon: 'lamp', title: 'A lamp for each day', note: 'Your days of chanting, and a daily reminder', tvNote: 'Your days of chanting', ask: 'A lamp is lit for each day you chant. {Tap} here for the whole month.', touch: ' The daily reminder is there too.', done: 'If you chant from memory, light the day yourself.' },
  };
  const GROUPS = [['Hear and follow', ['remote', 'play', 'way', 'pace', 'durga']], ['Understand and learn', ['meaning', 'names', 'repeat', 'hide', 'save']],
    ['Make it yours', ['script', 'bhaga', 'look', 'keep']], ['Every day', ['shrine', 'days']]];
  // Everything on one screen first, and the Pūjāgṛha to end on.
  const WALK = ['play', 'meaning', 'script', 'way', 'pace', 'shrine'];

  const usable = id => id === 'remote' ? isTv() : id === 'keep' ? Boolean(window.Recordings?.available) : true;
  const all = () => GROUPS.flatMap(group => group[1]).filter(usable);
  const words = text => T(text || '').replace(/\[(.+?)\]/g, (all, name) => '“' + T(name) + '”').replace('{tap}', isTv() ? 'தேர்ந்தெடுத்து OK அழுத்துங்கள்' : 'தட்டுங்கள்').replace('{Tap}', isTv() ? 'Press OK on' : 'Tap').replace('Press OK on here', 'Press OK here');

  let hooks = null, stop = null, id = '', line = null, from = '', target = null, layer = null, card = null, finished = false, aside = false, frame = 0, began = 0, last = '';

  function see(name) { if (saved.seen[name]) return; saved.seen[name] = 1; store(); }

  /* ---------- the list ---------- */
  function open() {
    if (document.querySelector('dialog[open]')) return;
    const dialog = $('tourDialog');
    $('tourList').innerHTML = GROUPS.map(([name, ids]) => '<section><h3>' + T(name) + '</h3><div>' + ids.filter(usable).map(item => {
      const { title, note, tvNote, icon: glyph } = STOPS[item], seen = saved.seen[item];
      return '<button type="button" class="tour-row' + (seen ? ' lit' : '') + '" data-tour="' + item + '"><span class="tour-mark">' + (seen ? LAMP : icon(glyph)) + '</span><span><b>' + T(title) + '</b><small>' + T(isTv() && tvNote || note) + '</small>' +
        (seen ? '<span class="sr-only">' + T('Tried') + '</span>' : '') + '</span></button>';
    }).join('') + '</div></section>').join('');
    dialog.showModal();
    dialog.scrollTop = 0;
    $('tourWalk').focus({ preventScroll: true });
  }

  /* ---------- the spotlight ---------- */
  function begin(ids, walk) {
    from = location.hash || HOME;
    line = { ids, walk, i: 0 };
    layer = document.createElement('div');
    layer.className = 'tour';
    layer.innerHTML = '<div class="tour-ring"></div><section class="tour-card" role="dialog" aria-labelledby="tourTitle" tabindex="-1"></section>';
    document.body.append(layer);
    // The days and the Pūjāgṛha wait until someone has chanted once. The guide shows them all the same.
    document.body.classList.add('showing');
    card = layer.lastChild;
    card.addEventListener('click', pressed);
    enter();
    frame = requestAnimationFrame(follow);
  }

  function enter() {
    id = line.ids[line.i];
    stop = STOPS[id];
    target = null; finished = aside = false; last = ''; began = performance.now();
    layer.className = 'tour looking';
    const staged = stop.at.startsWith('#listen');
    if (staged) hooks.stage.tour(true);
    const now = location.hash || HOME;
    if (staged ? !now.startsWith(stop.at) || !document.body.classList.contains('stage-open') : now !== stop.at) location.hash = stop.at;
    say();
  }

  function say() {
    const { ids, i, walk } = line, final = i === ids.length - 1;
    const text = finished ? stop.done : stop.ask, extra = (finished || !stop.done || id === 'days') && !isTv() && !(finished && id === 'days') ? stop.touch || '' : '';
    card.classList.toggle('lit', finished);
    layer.classList.toggle('clear', Boolean(finished && stop.look));
    card.innerHTML = (walk ? '<p class="tour-steps" aria-label="' + (i + 1) + ' of ' + ids.length + '">' + ids.map((_, n) => '<i' + (n <= i ? ' class="on"' : '') + '></i>').join('') + '</p>' : '') +
      '<h2 id="tourTitle">' + (finished ? LAMP : '') + T(stop.title) + '</h2><p aria-live="polite">' + words(text) + (extra && ' ' + T(extra.trim())) + '</p><div class="tour-do">' +
      '<button type="button" class="button button-outline" data-tour-do="end">' + T(walk ? 'Stop here' : 'Close') + '</button>' +
      '<button type="button" class="button ' + (finished || !stop.done ? 'button-primary' : 'button-outline') + '" data-tour-do="next">' + T(!walk ? 'Back to the list' : final ? 'Finish' : 'Next') + '</button></div>';
  }

  const shown = el => el && el.getClientRects().length && el.getBoundingClientRect().width > 1;
  /** Runs while the spotlight is up: finds the control, follows it as the page settles, and stands aside for a sheet. */
  function follow(now) {
    if (!layer) return;
    frame = requestAnimationFrame(follow);
    const sheet = Boolean(document.querySelector('dialog[open]'));
    if (sheet !== aside) {
      aside = sheet;
      layer.hidden = sheet;
      if (!sheet && target) complete();
    }
    if (sheet) return;
    if (!target?.isConnected || !shown(target)) {
      const found = document.querySelectorAll(stop.find);
      target = [...found].find(el => shown(el) && !el.closest('[inert]')) || null;
      // Some buttons come and go: the words then stand without a spotlight.
      if (!target) { if (now - began > (stop.wait || stop.blind ? 1500 : 5000)) place(null); return; }
      target.scrollIntoView({ block: document.body.classList.contains('stage-open') ? 'nearest' : 'center', inline: 'center' });
      layer.classList.remove('looking');
      settle();
    }
    place(target.getBoundingClientRect());
  }

  function settle() {
    if (isTv()) (finished ? card.querySelector('[data-tour-do="next"]') : target.matches('button, a, input') ? target : target.querySelector('input') || card.querySelector('[data-tour-do="next"]')).focus({ preventScroll: true });
    else if (!card.contains(document.activeElement)) card.focus({ preventScroll: true });
  }

  function place(box) {
    const key = box ? [box.left, box.top, box.width, box.height, innerWidth, innerHeight, card.offsetHeight].map(Math.round).join() : 'none' + innerHeight + card.offsetHeight;
    if (key === last) return;
    last = key;
    layer.classList.toggle('blind', !box);
    if (!box) {
      if (layer.classList.contains('looking')) { layer.classList.remove('looking'); if (stop.blind) { card.querySelector('[aria-live]').textContent = T(stop.blind); last = ''; } if (isTv()) card.querySelector('[data-tour-do="next"]').focus(); else card.focus(); }
      card.style.translate = Math.round((innerWidth - card.offsetWidth) / 2) + 'px ' + Math.round((innerHeight - card.offsetHeight) / 2) + 'px';
      return;
    }
    const ring = layer.firstChild, pad = 6, edge = isTv() ? 27 : 12, gap = 18;
    ring.style.cssText = 'left:' + (box.left - pad) + 'px;top:' + (box.top - pad) + 'px;width:' + (box.width + pad * 2) + 'px;height:' + (box.height + pad * 2) + 'px;border-radius:' + 8 + 'px';
    const w = card.offsetWidth, h = card.offsetHeight, fit = (value, room) => Math.max(edge, Math.min(room - edge, value));
    let x = fit(box.left + box.width / 2 - w / 2, innerWidth - w), y;
    if (box.top - gap - h >= edge) y = box.top - gap - h;
    else if (box.bottom + gap + h <= innerHeight - edge) y = box.bottom + gap;
    else {
      // No room above or below: beside it.
      y = fit(box.top + box.height / 2 - h / 2, innerHeight - h);
      x = box.left > innerWidth - box.right ? Math.max(edge, box.left - gap - w) : Math.min(innerWidth - w - edge, box.right + gap);
    }
    // Now there is something to see in the text: the card moves off it, onto the painting.
    if (finished && stop.look) {
      const wide = innerWidth > innerHeight;
      x = wide ? edge * 2 : fit(innerWidth / 2 - w / 2, innerWidth - w);
      y = wide ? (innerHeight - h) / 2 : edge + 8;
    }
    card.style.translate = Math.round(x) + 'px ' + Math.round(y) + 'px';
  }

  function complete() {
    if (!layer || finished) return;
    see(id);
    if (!stop.done) { next(); return; }
    finished = true;
    say();
    last = '';
    window.Bell?.strike();
    card.querySelector('[data-tour-do="next"]').focus({ preventScroll: true });
  }

  function next() {
    see(id);
    if (!line.walk) { end(true); return; }
    if (line.i === line.ids.length - 1) { end(); return; }
    line.i++;
    enter();
  }

  /** Back to where the reader was, with nothing of theirs moved. */
  function end(list = false) {
    if (!layer) return;
    cancelAnimationFrame(frame);
    layer.remove();
    layer = card = target = null;
    document.body.classList.remove('showing');
    const now = location.hash || HOME, back = line.walk && !from.startsWith('#listen') ? HOME : from;
    const leaving = !back.startsWith('#listen');
    line = null;
    hooks.stage.tour(false, leaving);
    if (now !== back) location.hash = back;
    setTimeout(() => { if (list) open(); else hooks.stage.focusFirst(); }, now !== back ? 420 : 0);
  }

  function pressed(event) {
    const action = event.target.closest('[data-tour-do]')?.dataset.tourDo;
    if (action === 'end') end();
    if (action === 'next') next();
  }

  const busy = () => Boolean(layer) && !document.querySelector('dialog[open]');

  // Only the lit control and the card can be pressed while the spotlight is up.
  window.addEventListener('click', event => {
    if (!busy() || card.contains(event.target)) return;
    if (!target?.contains(event.target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!calm()) card.animate([{ marginLeft: 0 }, { marginLeft: '-7px' }, { marginLeft: '6px' }, { marginLeft: 0 }], { duration: 260 });
      return;
    }
    if (stop.on) return;
    if (id === 'shrine') {
      // The doors open for real: the guide ends here, and the reader goes in.
      see(id);
      cancelAnimationFrame(frame);
      layer.remove();
      layer = card = target = line = null;
      document.body.classList.remove('showing');
      hooks.stage.tour(false);
      return;
    }
    if (!stop.done) { event.preventDefault(); event.stopImmediatePropagation(); next(); return; }
    // A sheet that opens finishes the step when it closes.
    setTimeout(() => { if (busy()) complete(); }, 450);
  }, true);
  window.addEventListener('input', event => { if (busy() && stop.on === 'input' && target?.contains(event.target)) complete(); }, true);

  window.addEventListener('keydown', event => {
    if (trying(event) || !busy()) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); end(); return; }
    if (event.key === 'Tab') return;
    const typing = event.target.matches?.('input');
    if (!event.key.startsWith('Arrow')) { if (!typing) event.stopPropagation(); return; }
    if (typing && !isTv()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const stops = [target?.matches('button, a') ? target : target?.querySelector('input'), ...card.querySelectorAll('button')].filter(Boolean);
    const step = /Right|Down/.test(event.key) ? 1 : -1, at = stops.indexOf(document.activeElement);
    stops[at < 0 ? 0 : Math.max(0, Math.min(stops.length - 1, at + step))].focus({ preventScroll: true });
  }, true);

  /* ---------- the remote, tried on the spot ---------- */
  const PRESSES = [['ArrowRight', 'Press right', 'Right goes to the next verse.'], ['ArrowLeft', 'Press left', 'Left goes back a verse.'], ['Enter', 'Press OK', 'OK plays and pauses.']];
  let practice = null;
  const remoteHtml = () => '<button type="button" class="remote" aria-describedby="remoteSay"><svg viewBox="0 0 150 190" aria-hidden="true"><rect x="18" y="4" width="114" height="182" rx="34" class="remote-body"/><circle cx="75" cy="76" r="47" class="remote-pad"/>' +
      '<path data-key="ArrowUp" d="M75 36l8 11H67Z"/><path data-key="ArrowDown" d="M75 116l8 -11H67Z"/><path data-key="ArrowLeft" d="M35 76l11 -8v16Z"/><path data-key="ArrowRight" d="M115 76l-11 -8v16Z"/><circle data-key="Enter" cx="75" cy="76" r="20"/><text x="75" y="81">OK</text>' +
      '<g class="remote-small"><circle cx="50" cy="150" r="13"/><path d="M56 150H45m5 -5l-5 5l5 5"/></g></svg>' +
    '<span class="remote-verse"><small>' + T('Śloka {n}').replace('{n}', '').trim() + '</small><b data-remote="n">1</b><i data-remote="p">' + icon('play') + '</i></span></button><p class="remote-say" id="remoteSay" role="status"></p>';

  /** Starts the trial inside box. ready() is called when all three have been pressed. */
  function remote(box, ready) {
    practice = { box, ready, step: 0 };
    tell('');
    box.querySelector('.remote').focus({ preventScroll: true });
  }
  // On the first visit no script has been chosen, so the lesson is said in both languages.
  const lesson = text => T(text) === text || !practice.box.closest('.welcome') ? T(text) : T(text) + ' <small>' + text + '</small>';
  function tell(before) {
    const { box, step } = practice, now = PRESSES[step];
    box.querySelector('.remote-say').innerHTML = (before && now ? lesson(before) + ' ' : '') + (now ? '<b>' + lesson(now[1]) + '.</b>' : lesson('Up shows the controls. Back takes you out.'));
    for (const key of box.querySelectorAll('[data-key]')) key.classList.toggle('want', key.dataset.key === now?.[0]);
  }
  function trying(event) {
    if (!practice) return false;
    const { box, ready } = practice;
    if (!box.isConnected || !box.closest('dialog')?.open) { practice = null; return false; }
    const { key } = event;
    const pad = box.querySelector('.remote'), held = document.activeElement === pad;
    // Up has nowhere to go from the remote. Left and Right count from any button here, and bring the remote back.
    if (held && key === 'ArrowUp') { event.preventDefault(); event.stopImmediatePropagation(); return true; }
    if (!(/^Arrow(Left|Right)$/.test(key) || (held && key === 'Enter')) || practice.step >= PRESSES.length) return false;
    if (!held) pad.focus({ preventScroll: true });
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return true;
    const mark = box.querySelector('[data-key="' + key + '"]');
    if (!calm()) mark.animate([{ opacity: .3 }, { opacity: 1 }], { duration: 320 });
    if (key !== PRESSES[practice.step][0]) return true;
    mark.classList.add('had');
    if (key === 'Enter') box.querySelector('[data-remote="p"]').innerHTML = icon('pause');
    else box.querySelector('[data-remote="n"]').textContent = key === 'ArrowRight' ? 2 : 1;
    practice.step++;
    tell(PRESSES[practice.step - 1][2]);
    if (practice.step === PRESSES.length) { see('remote'); practice = null; window.Bell?.strike(); ready(); }
    return true;
  }

  function openRemote() {
    const dialog = $('remoteDialog');
    dialog.querySelector('.remote-box').innerHTML = remoteHtml();
    dialog.querySelector('.button').className = 'button button-outline';
    dialog.querySelector('.button').textContent = T('Close');
    dialog.showModal();
    remote(dialog.querySelector('.remote-box'), () => { const done = dialog.querySelector('.button'); done.className = 'button button-primary'; done.textContent = T('Done'); done.focus(); });
  }

  /* ---------- one word at the moment it helps, once ---------- */
  function tip(name, text) {
    if (saved.tips[name] || layer || document.querySelector('dialog[open]')) return;
    saved.tips[name] = 1;
    store();
    const box = document.createElement('p');
    box.className = 'tour-tip';
    box.setAttribute('role', 'status');
    box.textContent = T(text);
    document.body.append(box);
    setTimeout(() => box.remove(), 7000);
  }

  function start(given) {
    hooks = given;
    document.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.matches('[data-open-tour]')) {
        document.querySelector('dialog[open]')?.close('jump');
        open();
      }
      if (button.id === 'tourWalk') { $('tourDialog').close('jump'); walk(); }
      const name = button.dataset.tour;
      if (!name) return;
      $('tourDialog').close('jump');
      if (name === 'remote') openRemote();
      else if (STOPS[name].open) { see(name); $(STOPS[name].open).showModal(); }
      else begin([name], false);
    });
  }
  const walk = () => { if (!layer) begin(WALK, true); };

  return { start, open, walk, tip, remote, remoteHtml, isOpen: () => Boolean(layer), end };
})();
