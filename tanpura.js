/* The tanpura, kept with the app, so it works offline, at any pitch and at the volume chosen in Aa.
   It plays where there is no recording, and beside a recording at that recording's own Sa. */
window.Tanpura = (() => {
  'use strict';

  // Sa for each pitch, named the Western way and by kaṭṭai. The recordings sit close to F.
  const PITCHES = { C: 130.81, D: 146.83, E: 164.81, F: 174.61, G: 196, A: 220 };
  // tanpura.mp3 is one loop at the recordings' own Sa, with a little of itself on both sides (scripts/tanpura_loop.py).
  const SA = 171.5, MARGIN = .25, LENGTH = 21;
  // The loudest setting is the level that was found too strong beside the voice on a TV.
  const FULL = 0.4;
  const Context = window.AudioContext || window.webkitAudioContext;
  let context = null, playing = null, volume = .5, loop = null;

  const start = pitch => sound(PITCHES[pitch] || PITCHES.F, false);

  function sound(sa, beside) {
    stop();
    if (!volume || !Context) return false;
    try {
      context ||= new Context();
      context.resume();
      const mine = playing = { sa, beside, source: null, gain: null, heard: null };
      loop ||= fetch('./tanpura.mp3').then(response => {
        if (!response.ok) throw Error(response.status);
        return response.arrayBuffer();
      }).then(bytes => context.decodeAudioData(bytes));
      mine.heard = loop.then(buffer => {
        if (playing !== mine) return;
        const source = mine.source = context.createBufferSource(), gain = mine.gain = context.createGain();
        source.buffer = buffer;
        source.loop = true;
        source.loopStart = MARGIN;
        source.loopEnd = MARGIN + LENGTH;
        source.playbackRate.value = sa / SA;
        gain.gain.setValueAtTime(0, context.currentTime);
        gain.gain.linearRampToValueAtTime(volume * FULL, context.currentTime + 1.2);
        source.connect(gain).connect(context.destination);
        source.start(0, MARGIN);
      }).catch(() => { loop = null; if (playing === mine) playing = null; });
      return true;
    } catch { return false; }
  }

  /** Keeps the tanpura beside a recording while it plays. Without a Sa, or once the voice stops, it fades. */
  function accompany(sa) {
    if (!sa) { if (playing?.beside) stop(); return; }
    if (!playing?.beside || playing.sa !== sa) sound(sa, true);
  }

  /** From 0, silent, to 1. */
  function setVolume(value) {
    volume = value;
    if (!volume) { stop(); return; }
    if (!playing?.gain) return;
    const now = context.currentTime, { gain } = playing;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(volume * FULL, now + .3);
  }

  function stop() {
    if (!playing) return;
    const { source, gain } = playing, now = context.currentTime;
    playing = null;
    if (!source) return; // it was still loading
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + .7);
    source.stop(now + .75);
  }

  return { available: Boolean(Context), PITCHES, start, stop, accompany, setVolume, isSilent: () => !volume,
    /** Settles once the tanpura asked for last has begun to sound, or could not. */
    heard: () => playing?.heard || Promise.resolve(), isOn: () => Boolean(playing && !playing.beside) };
})();
