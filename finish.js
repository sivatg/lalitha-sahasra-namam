/* The close of a recitation: a moment with every lamp burning, the ārati, a prayer for anything missed, today's lamp,
   and the temple doors swinging shut. Each step can be passed with one button, and nothing here counts days in a row.
   The order and its sources are in docs/research/finishing.md. */
window.Finish = (() => {
  'use strict';

  const ROUNDS = 3, SECONDS = 4.6, TURN = Math.PI * 2;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Devī kṣamā-prārthanā, the verse beginning mantrahīnam. Scripts made with scripts/extract_verses.py.
  const PRAYER = {
    dev: 'मन्त्रहीनं क्रियाहीनं भक्तिहीनं सुरेश्वरि ।\nयत्पूजितं मया देवि परिपूर्णं तदस्तु मे ॥',
    iast: 'mantrahīnaṃ kriyāhīnaṃ bhaktihīnaṃ sureśvari |\nyatpūjitaṃ mayā devi paripūrṇaṃ tadastu me ‖',
    tam: 'மந்த்ரஹீநம் க்ரியாஹீநம் ப⁴க்திஹீநம் ஸுரேஶ்வரி ।\nயத்பூஜிதம் மயா தே³வி பரிபூர்ணம் தத³ஸ்து மே ॥',
    tel: 'మన్త్రహీనం క్రియాహీనం భక్తిహీనం సురేశ్వరి ।\nయత్పూజితం మయా దేవి పరిపూర్ణం తదస్తు మే ॥',
  };
  // A brass ārati lamp with camphor burning in it.
  const LAMP = '<svg viewBox="-60 -86 120 130" aria-hidden="true"><defs><linearGradient id="arati-brass" x1="0" x2="1"><stop stop-color="#6e4513"/><stop offset=".3" stop-color="#ffe0a0"/><stop offset=".6" stop-color="#cf9139"/><stop offset="1" stop-color="#5d380e"/></linearGradient></defs>' +
    '<g class="arati-fire"><path d="M-17 2C-26 -22 -8 -36 0 -74C8 -36 26 -22 17 2Z" fill="#ff9a2e"/><path d="M-10 3C-15 -14 -5 -26 0 -48C5 -26 15 -14 10 3Z" fill="#ffd66e"/><path d="M-5 3C-7 -7 -2 -14 0 -25C2 -14 7 -7 5 3Z" fill="#fffbe6"/></g>' +
    '<path d="M-34 0Q0 9 34 0Q28 20 9 22L9 30Q24 32 26 40L-26 40Q-24 32 -9 30L-9 22Q-28 20 -34 0Z" fill="url(#arati-brass)" stroke="#2a1410" stroke-width="2" stroke-linejoin="round"/></svg>';

  let dialog = null, hooks = null, timers = [], frame = 0, phase = '';
  let angle = 0, turned = 0, held = null, touched = 0, last = 0, rung = 0;
  const later = (what, after) => timers.push(setTimeout(what, after));
  const $ = selector => dialog.querySelector(selector);

  function show(name, html) {
    phase = dialog.dataset.phase = name;
    $('.finish-words').innerHTML = html;
    ($('.finish-words .button-primary') || $('.finish-words button'))?.focus({ preventScroll: true });
  }

  /** Every lamp burns and flowers fall. Nothing is asked. */
  function still() {
    show('still', '<h2>' + hooks.escape(hooks.title) + '</h2><button type="button" class="finish-on" data-go="arati">' + T('Continue') + '</button>');
    if (hooks.scene) hooks.scene.farewell();
    later(arati, hooks.scene && !calm() ? 8500 : 3600);
  }

  function arati() {
    if (!dialog || phase === 'arati') return;
    clear();
    hooks.scene?.front();
    angle = Math.PI / 2; turned = 0; held = null; touched = 0; rung = 0;
    show('arati', '<h2>' + T('Offer the ārati') + '</h2><p>' + T(hooks.tv || calm() ? 'The flame is offered three times round Her.' : 'Circle the flame round Her three times, or watch it go.') +
      '</p><div class="finish-rounds" aria-hidden="true">' + '<i></i>'.repeat(ROUNDS) + '</div><button type="button" class="finish-on" data-go="prayer">' + T('Continue') + '</button>');
    last = performance.now();
    // The view first comes back down to stand before Her.
    begins = last + (hooks.scene && !calm() ? 2600 : 900);
    frame = requestAnimationFrame(carry);
  }
  let begins = 0;

  /** Where She is on the screen, and how wide the flame goes round Her. */
  function place() {
    const at = hooks.scene?.where();
    if (at) return at;
    const box = $('.finish-picture').getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2, r: Math.min(box.height * .5, box.width * .4) };
  }

  function carry(now) {
    if (!dialog || phase !== 'arati') return;
    frame = requestAnimationFrame(carry);
    const dt = Math.min(.1, (now - last) / 1000), { x, y, r } = place();
    last = now;
    if (now > begins && held === null && now - touched > 1400 && turned < ROUNDS * TURN && !calm()) { angle += dt / SECONDS * TURN; turned += dt / SECONDS * TURN; }
    if (calm() && now > begins + 2500) turned = ROUNDS * TURN;
    const flame = $('.finish-flame');
    flame.style.transform = 'translate(' + (x + Math.cos(angle) * r).toFixed(1) + 'px,' + (y + Math.sin(angle) * r).toFixed(1) + 'px)';
    flame.classList.toggle('lit', now > begins - 900);
    const rounds = Math.min(ROUNDS, Math.floor(turned / TURN + .004));
    $('.finish-rounds').querySelectorAll('i').forEach((mark, i) => mark.classList.toggle('on', i < rounds));
    // The hand bell rings all through the ārati.
    if (now > begins && now - rung > 1350) { rung = now; Bell.ring(); hooks.scene?.swing(); }
    if (rounds === ROUNDS) { phase = 'offered'; dialog.dataset.phase = 'offered'; navigator.vibrate?.(24); hooks.scene?.offer(); later(prayer, 1900); }
  }

  /** The finger carries the flame along its circle, either way round. */
  function touch(event) {
    if (phase !== 'arati' || calm() || event.target.closest('button')) return;
    const { x, y } = place(), to = Math.atan2(event.clientY - y, event.clientX - x);
    if (event.type === 'pointerdown') { held = to; begins = Math.min(begins, performance.now()); }
    if (held === null) return;
    const moved = Math.atan2(Math.sin(to - held), Math.cos(to - held));
    held = to; angle = to; touched = performance.now();
    if (event.type === 'pointermove') turned += Math.min(.6, Math.abs(moved));
    if (event.type === 'pointerup' || event.type === 'pointercancel') held = null;
  }

  function prayer() {
    if (!dialog || phase === 'prayer') return;
    clear();
    const script = hooks.script();
    show('prayer', '<p class="finish-k">' + T('For anything missed') + '</p><div class="finish-verse">' + PRAYER[script].split('\n').map(line => hooks.indic(line, script)).join('') +
      '</div><p class="finish-source">' + T('From the Devī kṣamā-prārthanā') + '</p><button type="button" class="button button-primary" data-go="lamp">' + T('Continue') + '</button>');
  }

  function lamp() {
    clear();
    const { minutes, times, lit } = Practice.finished(hooks.part ? null : hooks.key);
    show('lamp', '<div class="week' + (lit ? ' just-lit' : '') + '" aria-hidden="true">' + Practice.lamps() + '</div><h2>' + T('Today’s lamp is lit') + '</h2>' +
      '<p>' + [minutes ? T(minutes === 1 ? '1 minute of recitation today' : '{n} minutes of recitation today', { n: minutes }) : '', hooks.part ? T('Your place is kept: {place}', { place: hooks.escape(Words.place(hooks.part)) }) : times > 1 ? T('Completed on {n} days so far', { n: times }) : ''].filter(Boolean).join('<br>') + '</p>' +
      '<button type="button" class="button button-primary" data-go="shut">' + T('Close the doors') + '</button>' +
      '<div class="finish-more"><button type="button" data-go="sit">' + T('Sit quietly') + '</button><button type="button" data-go="again">' + T(hooks.part ? 'Go on chanting' : 'Chant again') + '</button></div>');
    Bell.strike();
  }

  /** Only Her, the lamps and the tanpura. A touch or any key brings the words back. */
  function sit() { show('sit', '<button type="button" class="finish-on" data-go="lamp-again">' + T('Return') + '</button>'); }

  function shut() {
    clear();
    show('shut', '');
    dialog.focus();
    dialog.classList.remove('parted');
    Bell.mark();
    later(() => { hooks.quiet(); navigator.vibrate?.(30); dialog.classList.add('closed'); }, calm() ? 300 : 2300);
    later(() => hooks.home(), calm() ? 1500 : 4700);
    later(() => dialog?.classList.add('leaving'), calm() ? 1900 : 5100);
    later(() => dialog?.close(), calm() ? 2300 : 6000);
  }

  function clear() { timers.forEach(clearTimeout); timers = []; cancelAnimationFrame(frame); }

  /* given: key, title, part (the place reached, when the text is not finished), tv, scene (null outside the shrine), script(), indic(), escape(), quiet(), home(), again(), left() */
  function open(given) {
    if (dialog) return;
    hooks = given;
    dialog = document.createElement('dialog');
    dialog.id = 'finish';
    dialog.tabIndex = -1;
    dialog.className = 'finish parted' + (hooks.scene ? ' over-shrine' : '');
    dialog.setAttribute('aria-label', hooks.part ? 'The close of today’s recitation' : 'The recitation is complete');
    dialog.innerHTML = (hooks.scene ? '' : '<div class="finish-night" aria-hidden="true">' + Scene.stars + '</div><img class="finish-picture" src="' + hooks.picture + '" alt="">') +
      '<div class="finish-flame" aria-hidden="true">' + LAMP + '</div><div class="finish-words"></div>' + Welcome.doors() +
      '<p class="finish-last invocation" data-opening="lalita"></p>';
    document.body.append(dialog);
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) dialog.addEventListener(type, touch);
    dialog.addEventListener('click', event => {
      const go = event.target.closest('button')?.dataset.go;
      if (phase === 'sit') { lamp(); return; }
      if (go) event.stopPropagation();
      if (go === 'arati') arati();
      if (go === 'prayer') prayer();
      if (go === 'lamp') lamp();
      if (go === 'sit') sit();
      if (go === 'shut') shut();
      if (go === 'again') { const { again } = hooks; dialog.close(); again(); }
    });
    dialog.addEventListener('close', () => {
      clear();
      const { left } = hooks;
      dialog.remove();
      dialog = null;
      phase = '';
      left();
    });
    dialog.showModal();
    hooks.paintOpenings();
    if (hooks.part) arati(); else still();
  }

  return { open, isOpen: () => Boolean(dialog) };
})();
