/* The bells, made by the device, so there is nothing to load. Their main tone is an octave of the recordings' Sa, so they
   sit with the tanpura. The partials come from Sandhyavandanam's bell. */
window.Bell = (() => {
  'use strict';

  const SA = 171;
  // [multiple of the main tone, loudness, seconds to fade]: a bell's overtones are not whole multiples
  const TONES = [[.5, .25, 1.6], [1, 1, 2.2], [1.183, .45, 1.5], [1.506, .35, 1.1], [2, .5, 1.2], [2.67, .3, .7], [4.1, .18, .35]];
  const HAND = [0, .26, .52, .78, 1.04];
  let context, on = true;

  function sound({ strokes, pitch, gain, length }) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    try {
      context ||= new Context();
      context.resume();
      const out = context.createGain(), from = context.currentTime + .02;
      out.gain.value = gain;
      out.connect(context.destination);
      strokes.forEach((at, n) => TONES.forEach(([times, loud, fade]) => {
        const t = from + at, tone = context.createOscillator(), level = context.createGain();
        tone.frequency.value = SA * pitch * times * (n % 2 ? 1.001 : 1);
        level.gain.setValueAtTime(0, t);
        level.gain.linearRampToValueAtTime(loud * (n % 2 ? .8 : 1), t + .004);
        level.gain.exponentialRampToValueAtTime(.0001, t + fade * length);
        tone.connect(level).connect(out);
        tone.start(t);
        tone.stop(t + fade * length + .05);
      }));
    } catch {}
  }

  return {
    /** The small brass hand bell. The bell button in the shrine always sounds; everything else follows the setting. */
    ring(always = false) { if (on || always) sound({ strokes: HAND, pitch: 8, gain: .05, length: 1 }); },
    /** One light stroke, for a choice made. */
    strike() { if (on) sound({ strokes: [0], pitch: 8, gain: .03, length: .8 }); },
    /** The large bell that hangs at a temple door. */
    toll() { if (on) sound({ strokes: [0, .95, 1.9], pitch: 4, gain: .085, length: 2.2 }); },
    /** One low, soft stroke that marks a place in the recitation without covering the voice. */
    mark() { if (on) sound({ strokes: [0], pitch: 4, gain: .06, length: 2 }); },
    allow(value) { on = value; },
  };
})();
