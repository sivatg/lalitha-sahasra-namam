/* Drawn scenery shared by every screen: the river at the hour, the ribbon and the lamp. See docs/DESIGN-LANGUAGE.md.
   Never mirror a drawing or painting that shows a person. */
window.Scene = (() => {
  'use strict';

  // Mantras in each Saptaśatī chapter. They total 700.
  const MANTRAS = [104, 69, 44, 42, 129, 24, 27, 63, 41, 32, 55, 41, 29];
  const CARITA = [1, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3];

  // Three layers of stars, each fading as a whole, thinner toward the horizon.
  const stars = '<div class="stars" aria-hidden="true">' + [0, 1, 2].map(layer =>
    '<svg width="100%" height="100%">' + Array.from({ length: 26 }, (_, i) => {
      const n = layer * 26 + i + 1;
      const y = ((n * 56.9841) % 100) ** 1.35 / 100 ** .35 * .72;
      return '<circle cx="' + ((n * 75.4877) % 100).toFixed(2) + '%" cy="' + y.toFixed(2) + '%" r="' +
        (n % 11 === 0 ? 1.5 : n % 4 === 0 ? 1.05 : .7) + '"/>';
    }).join('') + '</svg>').join('') + '</div>';

  const waves = Array.from({ length: 114 }, (_, i) =>
    'M' + (-1290 + (i >> 1) * 52 + (i % 2) * 26) + ' ' + (80 + (i % 2) * 18) + 'q10 -9 20 -2q5 5 -1 7').join('');

  const lotus = (x, y, size) => '<g transform="translate(' + x + ' ' + y + ') scale(' + size + ')" class="lotus">' +
    '<path d="M0 0Q-22 2 -26 -9Q-15 -11 -9 -6Q-16 -14 -13 -20Q-5 -16 -3 -9Q-5 -19 0 -25Q5 -19 3 -9Q5 -16 13 -20Q16 -14 9 -6Q15 -11 26 -9Q22 2 0 0Z"/></g>';

  let drawn = 0; // gradient names must be unique: one inside a hidden page would not paint
  const lamp = (x, name) => '<circle class="lamp-glow" fill="url(#' + name + ')" cx="' + (x + 12) + '" cy="84" r="72"/>' +
    '<g transform="translate(' + x + ' 102)" class="lamp"><path d="M-22 -3Q0 -10 26 -8Q20 12 0 12Q-16 11 -22 -3Z"/>' +
    '<path class="flame" d="M18 -8Q11 -18 20 -32Q29 -18 23 -8Z"/></g>';

  const frame = (name, inner) => '<svg class="river river-' + name + '" viewBox="0 0 390 150" preserveAspectRatio="xMidYMax meet" aria-hidden="true">' + inner + '</svg>';

  // A leaf cup with a flame, set afloat on the river.
  const diya = '<span class="diya"><svg viewBox="-30 -46 60 66" width="34" height="37"><ellipse class="diya-shine" cx="0" cy="13" rx="20" ry="4"/>' +
    '<path class="diya-cup" d="M-17 -2Q0 5 17 -2Q12 11 0 11Q-12 11 -17 -2Z"/><path class="flame" d="M-4 0Q-9 -10 0 -23Q9 -10 4 0Z"/></svg></span>';

  /** The moon as it stands tonight, from the mean month. Scenery, not a pañcāṅga. */
  function moon(date = new Date()) {
    const month = 29.530588853;
    const age = (((date - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % month + month) % month / month;
    const bulge = (Math.cos(age * 2 * Math.PI) * 30).toFixed(2), waxing = age < .5;
    // The lit half is one side of the disc; the inner edge swells or thins it.
    const lit = 'M0 -30A30 30 0 0 ' + (waxing ? 1 : 0) + ' 0 30A' + Math.abs(bulge) + ' 30 0 0 ' + ((bulge > 0) === waxing ? 0 : 1) + ' 0 -30Z';
    return '<svg class="moon" viewBox="-60 -60 120 120" aria-hidden="true"><circle class="moon-dark" r="30"/><path class="moon-lit" d="' + lit + '"/></svg>';
  }

  /** Hills, water and lotuses: goes behind the painting. */
  const river = () => frame('back',
    '<path class="hills" d="M-1300 70V46Q-1150 26 -1000 46T-700 42T-400 50Q-300 30 -200 48T0 44Q60 24 110 44T220 40T320 48T420 38T600 46T800 40T1100 46T1400 38T1700 46V160H-1300Z"/>' +
    '<rect class="water" x="-1300" y="66" width="3000" height="130"/>') +
    '<div class="mist" aria-hidden="true"></div>' +
    frame('waves', '<path class="waves" d="' + waves + '"/>') +
    '<div class="diyas" aria-hidden="true">' + diya + diya + diya + '</div>' +
    frame('lotus', lotus(22, 98, .62) + lotus(368, 92, .5) + lotus(-120, 96, .7) + lotus(520, 98, .7));

  /** The stone step with its lamps: goes in front. */
  const ghat = (...lamps) => {
    const name = 'lamp-glow-' + ++drawn;
    return frame('front', '<defs><radialGradient id="' + name + '"><stop stop-color="#ffc765" stop-opacity=".55"/><stop offset="1" stop-color="#ff9b3d" stop-opacity="0"/></radialGradient></defs>' +
      '<path class="stone" d="M-1300 112H1700V240H-1300Z"/>' + lamps.map(x => lamp(x, name)).join(''));
  };

  // The top of each sky, for the system status bar.
  const SKY = { dawn: '#0d1631', day: '#2f6580', dusk: '#0b1229', night: '#0a1020' };

  function hour(date = new Date()) {
    const h = date.getHours() + date.getMinutes() / 60;
    return h >= 5 && h < 8 ? 'dawn' : h >= 8 && h < 17 ? 'day' : h >= 17 && h < 19.5 ? 'dusk' : 'night';
  }

  /* The ribbon shows how a text is divided, to scale, and where you are in it. It never shows what is "done". */
  // Lalitā: the four Dhyānam verses, then the passages that open each hundred of the thousand names.
  const HUNDREDS = [38, 14, 16, 17, 15, 17, 16, 15, 15, 16];
  const PARTS = { lalita: [4, ...HUNDREDS], durga: MANTRAS, sapta: [1, 1, 1, 1, 1, 1, 1] };

  /** Position within a work, 0 to 1. For Durgā, passage is the mantra number. */
  function position(work, { chapter = 0, index = 0, passage = 1 } = {}) {
    if (work === 'durga') return (MANTRAS.slice(0, chapter - 1).reduce((a, b) => a + b, 0) + passage - .5) / 700;
    return (index + .5) / PARTS[work].reduce((a, b) => a + b, 0);
  }

  function ribbon(work, at = null) {
    const parts = PARTS[work], total = parts.reduce((a, b) => a + b, 0);
    let start = 0;
    return '<span class="ribbon" aria-hidden="true">' + parts.map((size, i) => {
      const left = start / total, width = size / total;
      start += size;
      const here = at !== null && at >= left && at < left + width;
      return '<i class="g' + (work === 'durga' ? CARITA[i] : i ? 1 : 2) + (here ? ' here' : '') + '" style="left:' +
        (left * 100).toFixed(3) + '%;width:calc(' + (width * 100).toFixed(3) + '% - 2px)"></i>';
    }).join('') + (at === null ? '' : '<b style="left:' + (at * 100).toFixed(2) + '%"></b>') + '</span>';
  }

  return { MANTRAS, SKY, stars, moon, river, ghat, hour, ribbon, position };
})();
