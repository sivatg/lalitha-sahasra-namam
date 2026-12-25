/* A tanpura to chant with where there is no recording. It is the drone under the recordings
   (add_sruti.py), made on the device, so it works offline and at any pitch. */
window.Tanpura = (() => {
  'use strict';

  // Sa for each pitch, named the Western way and by kaṭṭai. The recordings sit close to F.
  const PITCHES = { C: 130.81, D: 146.83, E: 164.81, F: 174.61, G: 196, A: 220 };
  const RATE = 24000, SPACING = 1.15, RING = 3.6, ROUNDS = 4, LEVEL = .3;
  const Context = window.AudioContext || window.webkitAudioContext;
  let context = null, playing = null;

  function pluck(hz, seed) {
    const wave = new Float32Array(Math.floor(RING * RATE));
    for (let k = 1; k <= 40 && hz * k < RATE / 2; k++) {
      const level = 1 / k * (1 + 1.8 * Math.exp(-((k - 9) ** 2) / 50));
      const step = 2 * Math.PI * hz * k * (1 + .0003 * k) / RATE;
      // Each sample follows from the two before it, which is far quicker than calling sin for every one.
      const turn = 2 * Math.cos(step), phase = (seed * k * 2.39996) % (2 * Math.PI);
      let before = Math.sin(phase - step), now = Math.sin(phase);
      for (let i = 0; i < wave.length; i++) {
        wave[i] += level * now;
        const next = turn * now - before;
        before = now; now = next;
      }
    }
    const rise = .006 * RATE, tail = .4 * RATE;
    for (let i = 0; i < wave.length; i++) {
      wave[i] *= Math.exp(-i / RATE / (RING * .4)) * Math.min(1, i / rise, (wave.length - i) / tail);
    }
    return wave;
  }

  /** Pa, Sa, Sa and low Sa, four rounds. What rings past the end wraps to the start, so the loop has no seam. */
  function rounds(sa) {
    const strings = [pluck(.75 * sa, 1), pluck(sa, 2), pluck(sa, 3), pluck(.5 * sa, 4)];
    const loop = new Float32Array(Math.round(SPACING * 4 * ROUNDS * RATE));
    for (let n = 0; n < 4 * ROUNDS; n++) {
      const start = Math.round(n * SPACING * RATE), touch = .88 + .12 * Math.sin(n * 2.4);
      const string = strings[n % 4];
      for (let i = 0; i < string.length; i++) loop[(start + i) % loop.length] += string[i] * touch;
    }
    const peak = loop.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    return loop.map(value => value / peak);
  }

  function start(pitch) {
    stop();
    try {
      context ||= new Context();
      context.resume();
      const loop = rounds(PITCHES[pitch] || PITCHES.F);
      const buffer = context.createBuffer(1, loop.length, RATE);
      buffer.copyToChannel(loop, 0);
      const source = context.createBufferSource(), gain = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      gain.gain.setValueAtTime(0, context.currentTime);
      gain.gain.linearRampToValueAtTime(LEVEL, context.currentTime + 1.2);
      source.connect(gain).connect(context.destination);
      source.start();
      playing = { source, gain };
      return true;
    } catch { return false; }
  }

  function stop() {
    if (!playing) return;
    const { source, gain } = playing, now = context.currentTime;
    playing = null;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + .7);
    source.stop(now + .75);
  }

  return { available: Boolean(Context), PITCHES, start, stop, isOn: () => Boolean(playing), rounds };
})();
