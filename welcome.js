/* The first visit: a bell at a closed temple door, the doors open on the Devī, then three short choices.
   Every step can be skipped, and everything chosen here can be changed later. */
window.Welcome = (() => {
  'use strict';

  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FIRST = ['door', 'script', 'days', 'begin'], ON_TV = ['door', 'remote', 'script', 'days', 'begin'], VISIT = ['door', 'inside'];
  let behind = false; // the shrine itself waits behind the doors
  let STEPS = FIRST, dialog = null, step = 0, timers = [], hooks = null, opening = false;

  // Teak leaves: carved squares, each with a lotus boss in brass.
  const leaf = side => '<div class="door-leaf door-' + side + '"><svg width="100%" height="100%" aria-hidden="true"><defs>' +
    '<linearGradient id="wood-' + side + '" x1="0" x2="1"><stop stop-color="#4a2a17"/><stop offset=".5" stop-color="#5c3620"/><stop offset="1" stop-color="#40230f"/></linearGradient>' +
    '<radialGradient id="boss-' + side + '" cx=".38" cy=".32"><stop stop-color="#ffe1a0"/><stop offset=".45" stop-color="#cf9640"/><stop offset="1" stop-color="#6b4214"/></radialGradient>' +
    '<pattern id="panel-' + side + '" width="112" height="112" patternUnits="userSpaceOnUse"' + (side === 'left' ? ' patternTransform="translate(-6 0)"' : '') + '>' +
      '<rect width="112" height="112" fill="url(#wood-' + side + ')"/><path d="M0 0H112V112" fill="none" stroke="#25130a" stroke-width="3"/>' +
      '<rect x="11" y="11" width="90" height="90" rx="3" fill="#3a200f" stroke="#1f0f07" stroke-width="2"/><path d="M13 100V13H100" fill="none" stroke="#7d5030" stroke-width="1.5"/>' +
      '<rect x="20" y="20" width="72" height="72" rx="2" fill="none" stroke="#8a5a30" stroke-width="1" opacity=".7"/>' +
      '<g transform="translate(56 56)" fill="#54311b" stroke="#8f6033" stroke-width="1">' + Array.from({ length: 8 }, (_, i) => '<path transform="rotate(' + i * 45 + ')" d="M0 -9C-9 -17 -7 -26 0 -32C7 -26 9 -17 0 -9Z"/>').join('') + '</g>' +
      '<circle cx="56" cy="56" r="11" fill="url(#boss-' + side + ')" stroke="#2a1410" stroke-width="1.5"/>' +
      [[0, 0], [112, 0], [0, 112], [112, 112]].map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="6" fill="url(#boss-' + side + ')" stroke="#2a1410"/>').join('') +
    '</pattern></defs><rect width="100%" height="100%" fill="url(#panel-' + side + ')"/></svg><i class="door-ring"></i></div>';

  const bell = name => ('<svg class="door-bell-art" viewBox="-70 -210 140 340" aria-hidden="true"><defs>' +
    '<linearGradient id="NAME" x1="0" x2="1"><stop stop-color="#6e4513"/><stop offset=".22" stop-color="#d79b43"/><stop offset=".38" stop-color="#ffe6ac"/><stop offset=".6" stop-color="#cf9139"/><stop offset="1" stop-color="#5d380e"/></linearGradient></defs>' +
    Array.from({ length: 9 }, (_, i) => '<ellipse cx="0" cy="' + (-200 + i * 21) + '" rx="' + (i % 2 ? 2.6 : 6) + '" ry="12" fill="none" stroke="#b98236" stroke-width="3.4"/>').join('') +
    '<path d="M-5 78L5 78L6 98Q12 104 9 112Q0 121 -9 112Q-12 104 -6 98Z" fill="#8d5b1d" stroke="#2a1410" stroke-width="2"/>' +
    '<g fill="url(#NAME)" stroke="#2a1410" stroke-width="2.5" stroke-linejoin="round"><path d="M-11 -24Q-12 -38 0 -40Q12 -38 11 -24Z"/><path d="M-22 -10Q-20 -25 0 -26Q20 -25 22 -10Z"/>' +
    '<path d="M-30 -8Q0 -16 30 -8C38 18 37 44 57 74Q61 82 55 86Q0 100 -55 86Q-61 82 -57 74C-37 44 -38 18 -30 -8Z"/></g>' +
    '<g fill="none" stroke="#6e4513" stroke-width="2.2" opacity=".75"><path d="M-32 5Q0 -3 32 5M-34 13Q0 5 34 13M-46 57Q0 69 46 57M-51 66Q0 79 51 66"/></g></svg>').replaceAll('NAME', name);

  const SCRIPTS = () => hooks.scripts.map(([id, name, note]) =>
    '<button type="button" role="radio" class="script-choice" data-pick="' + id + '" aria-checked="' + (hooks.script() === id) + '">' + hooks.sample(id) + '<span><b>' + name + '</b><small>' + note + '</small></span></button>').join('');

  const panels = {
    door: () => (STEPS === VISIT ? '' : '<h2>Devī Pārāyaṇa</h2><p>Lalitā Sahasranāmam and Durgā Saptaśatī, to hear, read and chant.</p>') +
      '<button type="button" class="button button-primary" data-go="ring">Ring the bell to enter</button>',
    remote: () => '<h2>Your remote</h2><div class="remote-box">' + Tour.remoteHtml() + '</div><button type="button" class="button button-outline" data-go="next">Skip this</button>',
    script: () => '<h2>Which script do you read?</h2><p>You can change it on any screen.</p>' +
      '<div class="script-choices" role="radiogroup" aria-label="Script">' + SCRIPTS() + '</div><button type="button" class="button button-primary" data-go="next">Continue</button>',
    days() {
      const kind = Practice.kind();
      return '<h2>A lamp for each day</h2><div class="week" aria-hidden="true">' + Practice.lamps() + '</div>' +
        '<p>When you chant, that day’s lamp is lit. If you chant from memory or a book, you can light it yourself.</p>' +
        (kind === 'tv' ? '' : '<label class="when"><span>Remind me at</span>' + Practice.reminderHtml().match(/<select[\s\S]*?<\/select>/)[0] + '</label>') +
        (kind === 'app' || kind === 'push' ? '<button type="button" class="button button-primary" data-go="remind">Remind me each day</button><button type="button" class="button button-outline" data-go="next">Not now</button>'
          : kind === 'web' ? '<a class="button button-primary" data-go="calendar" data-reminder="calendar" target="_blank" rel="noopener" href="' + Practice.calendarLink() + '">Add to my calendar</a><button type="button" class="button button-outline" data-go="next">Continue without it</button>'
            : '<button type="button" class="button button-primary" data-go="next">Continue</button>') + '<p class="welcome-problem" role="alert"></p>';
    },
    // Coming back only to ring the bell and see the doors open: no questions.
    inside: () => '<h2>The doors are open</h2>' + (hooks.shrine() ? '<a class="button button-primary" href="#listen/lalita" data-enter-shrine data-go="leave">Enter the shrine</a>' : '') +
      '<button type="button" class="button button-outline" data-go="close">Close the doors and ring again</button><button type="button" class="button button-outline" data-go="leave">Back to Home</button>',
    begin: () => '<h2>Where shall we begin?</h2><div class="works">' + [
      ['#listen/lalita', 's-lalita', 'Lalitā Sahasranāmam', hooks.shrine() ? 'In the shrine, a lamp for each name' : 'The thousand names', hooks.shrine()],
      ['#listen/durga/0', 's-durga-stuti', 'Saptaślokī Durgā', 'Seven verses, about a minute'],
      ['#durga', 's-durga', 'Durgā Saptaśatī', 'Thirteen chapters, a part at a time'],
    ].map(([href, art, name, note, shrine]) => '<a class="work" href="' + href + '" data-go="leave"' + (shrine ? ' data-enter-shrine' : '') + '><img src="./art/' + art + '.jpg" alt="" width="64" height="64"><span><b>' + name + '</b><small>' + note + '</small></span></a>').join('') +
      '</div><button type="button" class="button button-outline" data-go="tour">Show me around first</button>',
  };

  const later = (what, after) => timers.push(setTimeout(what, after));
  const quiet = () => { timers.forEach(clearTimeout); timers = []; };

  function paint(focus = true) {
    const name = STEPS[step];
    dialog.dataset.step = name;
    dialog.querySelector('.welcome-panel').innerHTML = '<div class="welcome-in">' + panels[name]() + '</div>';
    dialog.querySelector('.welcome-panel').scrollTop = 0;
    dialog.querySelector('[data-go="back"]').hidden = step < 2;
    dialog.querySelector('.welcome-steps').innerHTML = step && STEPS !== VISIT ? STEPS.slice(1).map((_, i) => '<i' + (i < step ? ' class="on"' : '') + '></i>').join('') : '';
    if (name === 'remote') {
      Tour.remote(dialog.querySelector('.remote-box'), () => {
        const on = dialog.querySelector('.welcome-panel [data-go="next"]');
        on.className = 'button button-primary';
        on.textContent = 'Continue';
        on.focus();
      });
      return;
    }
    if (focus) (dialog.querySelector('.welcome-panel [aria-checked="true"], .welcome-panel .button-primary') || dialog.querySelector('.welcome-panel a'))?.focus({ preventScroll: true });
  }

  function ring() {
    if (opening) return;
    opening = true;
    Bell.toll();
    navigator.vibrate?.([18, 900, 14, 900, 10]);
    dialog.classList.add('rung');
    later(() => dialog.classList.add('parted'), calm() ? 0 : 800);
    later(() => { opening = false; if (behind) { leave(true); return; } if (STEPS === FIRST && document.documentElement.classList.contains('tv')) STEPS = ON_TV; step = 1; paint(); }, calm() ? 500 : 3300);
  }

  /** The doors swing shut and the bell comes back down, ready to be rung. */
  function close() {
    Bell.strike();
    dialog.classList.remove('rung', 'parted');
    step = 0;
    paint();
  }

  /** entered: through the open doors. Otherwise the shrine waiting behind them is left as well. */
  function leave(entered = false) {
    quiet();
    if (behind && !entered) { hooks.stayOut(); if (location.hash.startsWith('#listen')) history.back(); }
    behind = false;
    opening = false;
    Practice.welcome();
    dialog?.close();
    dialog?.remove();
    dialog = null;
    hooks.left();
  }

  /** Android Back and Escape: one step back, and out from the door. */
  function back() {
    if (step > 1) { step--; paint(); } else leave();
    return true;
  }

  /** again: opened from settings. visit: opened from Home, for the doors alone. */
  function open(given, { again = false, visit = false } = {}) {
    if (dialog) return;
    hooks = given;
    STEPS = visit ? VISIT : FIRST;
    step = 0;
    dialog = document.createElement('dialog');
    dialog.id = 'welcome';
    dialog.className = 'welcome' + (visit && hooks.shrine() ? ' onto-shrine' : '');
    dialog.setAttribute('aria-label', 'Welcome');
    dialog.innerHTML = '<div class="sky" data-hour="' + Scene.hour() + '">' + Scene.stars + Scene.moon() + Scene.river() +
        '<p class="invocation" data-opening="lalita"></p><img class="painting" src="./lalita.webp" alt="Lalitā seated on a lotus beneath a crescent moon, flanked by parrots" width="1200" height="800">' +
        Scene.ghat(34, 114, 252, 332) + '</div>' +
      '<div class="doors" aria-hidden="true">' + leaf('left') + leaf('right') + '<i class="door-light"></i></div>' +
      '<button type="button" class="door-bell" data-go="ring" tabindex="-1" aria-hidden="true">' + bell('door-brass') + '<i></i><i></i><i></i></button>' +
      '<header><button type="button" class="icon-button" data-go="back" aria-label="Back" hidden><svg class="icon"><use href="#i-back"></use></svg></button><span class="welcome-steps" aria-hidden="true"></span>' +
      '<button type="button" class="welcome-skip" data-go="leave">' + (again || visit ? 'Close' : 'Skip') + '</button></header><div class="welcome-panel"></div>';
    document.body.append(dialog);
    dialog.addEventListener('cancel', event => { event.preventDefault(); back(); });
    dialog.addEventListener('click', async event => {
      const target = event.target.closest('button, a');
      if (!target) return;
      const { go, pick } = target.dataset;
      if (pick) {
        hooks.setScript(pick);
        Bell.strike();
        for (const choice of dialog.querySelectorAll('[data-pick]')) choice.setAttribute('aria-checked', choice.dataset.pick === pick);
      }
      if (go === 'ring') ring();
      if (go === 'back') back();
      if (go === 'close') close();
      if (go === 'next') { Bell.strike(); step++; paint(); }
      if (go === 'calendar') later(() => { if (STEPS[step] === 'days') { step++; paint(); } }, 900);
      if (go === 'remind') {
        target.disabled = true;
        const problem = await Practice.remind(true);
        target.disabled = false;
        if (!dialog) return;
        if (problem) { dialog.querySelector('.welcome-problem').textContent = problem; return; }
        Bell.ring();
        step++;
        paint();
      }
      if (go === 'leave') leave();
      if (go === 'tour') { leave(); hooks.tour(); }
    });
    // The calendar file carries the time, so the link follows the choice.
    dialog.addEventListener('change', () => setTimeout(() => dialog?.querySelector('[data-go="calendar"]')?.setAttribute('href', Practice.calendarLink())));
    dialog.showModal();
    hooks.paintOpenings();
    paint();
    if (visit && hooks.shrine()) {
      // Loaded while the reader looks at the bell, so the doors open onto the shrine itself.
      behind = true;
      later(() => { location.hash = 'listen/lalita'; }, 350);
    }
  }

  return { bell: bell('home-brass'), doors: () => '<div class="doors" aria-hidden="true">' + leaf('left') + leaf('right') + '<i class="door-light"></i></div>', open, back, isOpen: () => Boolean(dialog) };
})();
