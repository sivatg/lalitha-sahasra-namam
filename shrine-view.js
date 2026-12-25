/* Joins the 3D shrine (shrine.js, loaded only when it is opened) to the recitation screen: which lamps are lit, the
   voice, the first lamp, the bell and the flowers. */
window.ShrineView = (() => {
  'use strict';

  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SECONDS = 1.7; // for each name or mantra when there is no recording

  let supported = null, script = null, levels = null;
  function available() {
    if (supported === null) {
      const gl = document.createElement('canvas').getContext('webgl2');
      supported = Boolean(gl);
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    }
    return supported;
  }
  const load = () => script ||= new Promise((done, fail) => {
    const tag = document.createElement('script');
    tag.src = './shrine.js';
    tag.onload = done;
    tag.onerror = () => { script = null; tag.remove(); fail(Error('shrine.js')); };
    document.head.append(tag);
  });
  // How loud the voice is, ten values a second, measured by scripts/voice_light.py.
  const loadLevels = () => levels ||= fetch('./data/voice-light.json').then(r => r.ok ? r.json() : {}).catch(() => ({})).then(all => {
    const out = {};
    for (const [name, text] of Object.entries(all)) out[name] = Uint8Array.from(atob(text), c => c.charCodeAt(0));
    return out;
  });

  /* A small brass hand bell made by the device. Its main tone is an octave of the recordings' Sa, so it sits with the tanpura.
     The partials come from Sandhyavandanam's bell. */
  let context;
  const TONES = [[.5, .25, 1.6], [1, 1, 2.2], [1.183, .45, 1.5], [1.506, .35, 1.1], [2, .5, 1.2], [2.67, .3, .7], [4.1, .18, .35]];
  function chime(strokes = [0, .26, .52, .78, 1.04]) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    try {
      context ||= new Context();
      context.resume();
      const out = context.createGain(), from = context.currentTime + .02;
      out.gain.value = .05;
      out.connect(context.destination);
      strokes.forEach((at, n) => TONES.forEach(([times, loud, fade]) => {
        const t = from + at, tone = context.createOscillator(), level = context.createGain();
        tone.frequency.value = 171 * 8 * times * (n % 2 ? 1.001 : 1);
        level.gain.setValueAtTime(0, t);
        level.gain.linearRampToValueAtTime(loud * (n % 2 ? .8 : 1), t + .004);
        level.gain.exponentialRampToValueAtTime(.0001, t + fade);
        tone.connect(level).connect(out);
        tone.start(t);
        tone.stop(t + fade + .05);
      }));
    } catch {}
  }

  /** ask() gives { deck, index, position, playing, rate, slot, sounding } as they are now. */
  function create({ stage, icon, tv, ask, name, turned, fail }) {
    let scene = null, work = null, host = null, wanted = false, kindled = false, since = 0, at = -1, stamp = 0, heard = 0, shown = '', above = false, volume = {}, turn = 0, resting = 0, ended = false;

    const workOf = deck => deck.work === 'lalita' ? 'lalita' : deck.chapter ? 'durga' : 'sapta';

    /** The lamps of one passage: how many were lit before it, and the names or mantras in it with their share of its length. */
    function span(deck, index) {
      const passage = deck.passages[index];
      if (deck.work === 'lalita') {
        if (passage.verse.category === 'dhyanam') return { from: 0, parts: [] };
        const namas = passage.verse.namas;
        return { from: namas[0].n - 1, parts: namas.map(n => n.scripts.iast.length), namas };
      }
      const [first, last = first] = passage.n.split('-').map(Number);
      const before = deck.chapter ? Scene.MANTRAS.slice(0, deck.chapter - 1).reduce((a, b) => a + b, 0) : 0;
      return { from: before + first - 1, parts: Array(last - first + 1).fill(1) };
    }

    function read() {
      const now = ask(), t = performance.now();
      if (!now.deck) return { front: 0, voice: 0 };
      if (now.index !== at) {
        at = now.index;
        since = t;
        if (ended) { ended = false; raise(false); }
      }
      if (now.position !== heard) { heard = now.position; stamp = t; }
      const { from, parts, namas } = span(now.deck, now.index);
      const position = now.position + (now.playing ? Math.min(.6, (t - stamp) / 1000 * now.rate) : 0);
      let count = 0;
      if (parts.length) {
        if (now.slot >= 0 && (now.playing || now.position > now.deck.audio.cues[now.slot] + .05)) {
          // Where a name falls inside its verse is judged from its length. The recording has no mark for each name.
          const start = now.deck.audio.cues[now.slot], end = now.deck.audio.cues[now.slot + 1] - .5, whole = parts.reduce((a, b) => a + b, 0);
          let share = (position - start) / (end - start) * whole;
          while (count < parts.length && share >= 0) share -= parts[count++];
        } else if (now.slot >= 0) count = 0;
        else count = Math.min(parts.length, 1 + Math.floor((t - since) / 1000 / SECONDS));
      }
      if (kindled) {
        const current = namas && count ? namas[count - 1] : null, key = current ? String(current.n) : '';
        if (key !== shown) { shown = key; name(current); }
      }
      // The last lamp: a moment later every lamp swells, flowers fall, and the whole lotus is seen.
      if (kindled && scene && !ended && from + count >= scene.total && t - since > 1500) {
        ended = true;
        clearTimeout(resting);
        resting = setTimeout(() => { if (scene && ended) { raise(true); scene.praise(); } }, 4200);
      }
      const curve = volume[now.deck.audio?.src.replace(/^.*\/|\.mp3.*$/g, '')];
      const voice = now.playing ? curve ? (curve[Math.max(0, Math.floor(position * 10))] ?? 0) / 255 : .6 + .2 * Math.sin(t / 700) : now.sounding ? .35 + .1 * Math.sin(t / 1500) : .15;
      return { front: from + count, voice };
    }

    function raise(on = !above) { above = on; scene?.raise(on); turned(on); }

    async function open(deck) {
      wanted = true;
      const next = workOf(deck);
      at = -1;
      if (scene && next === work) { if (!document.hidden) scene.start(); return; }
      const mine = ++turn;
      scene?.dispose();
      scene = null;
      try {
        [, volume] = await Promise.all([load(), loadLevels()]);
        if (!wanted || mine !== turn) return;
        host = stage.querySelector('.stage-shrine');
        scene = DeviShrine.create(host, { work: next, tv, calm: calm(), read, lost: () => fail() });
        work = next;
        if (kindled) scene.kindle(false);
        scene.raise(above);
        if (!document.hidden) scene.start();
        host.classList.add('ready');
      } catch (error) { if (mine === turn) { console.error(error); host?.querySelector('.shrine-canvas')?.remove(); fail(); } }
    }

    function close() {
      wanted = false;
      turn++;
      scene?.dispose();
      scene = null; work = null; at = -1; shown = ''; above = ended = false;
      clearTimeout(resting);
      host?.classList.remove('ready');
      name(null);
      if (stage.firstChild) turned(false);
    }

    document.addEventListener('visibilitychange', () => { if (document.hidden) scene?.stop(); else if (wanted) scene?.start(); });

    return {
      open, close,
      get kindled() { return kindled; },
      /** The first lamp. The room comes up out of the dark and the lamps are lit as far as the place in the text. */
      kindle() { kindled = true; since = performance.now(); scene?.kindle(false); },
      forget() { kindled = false; },
      ring() { chime(); scene?.ring(); },
      offer() { scene?.offer(5); },
      raise,
      state: () => scene?.state(),
    };
  }

  return { available, create };
})();
