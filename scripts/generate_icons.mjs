import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

const root = new URL('../', import.meta.url);
const source = readFileSync(new URL('icon.svg', root), 'utf8');
const tile = source.match(/<rect id="tile"[^>]+\/>/)?.[0];
const tileColor = tile?.match(/fill="(#[0-9A-F]{6})"/i)?.[1];

if (!tile || !tileColor || !source.includes('<g id="mark"')) {
  throw new Error('icon.svg must define a tile with a solid fill and a mark group.');
}

const fullBleed = source.replace(tile, tile.replace(/ rx="[^"]*"/, ''));
const circular = source.replace(tile, '<circle cx="256" cy="256" r="256" fill="' + tileColor + '"/>');
const foreground = source.replace(tile, '').replace('<g id="mark"',
  '<g id="mark" transform="translate(256 256) scale(.65) translate(-256 -256)"');

function png(file, svg, size) {
  const image = new Resvg(svg, { fitTo: { mode: 'width', value: size }, font: { loadSystemFonts: false } }).render();
  writeFileSync(new URL(file, root), image.asPng());
}

png('icon-32.png', source, 32);
png('icon-192.png', source, 192);
png('icon-512.png', source, 512);
png('icon-maskable-512.png', fullBleed, 512);
png('apple-touch-icon.png', fullBleed, 180);

const androidRes = 'android/app/src/main/res/';
for (const [density, size, adaptiveSize] of [
  ['mdpi', 48, 108], ['hdpi', 72, 162], ['xhdpi', 96, 216], ['xxhdpi', 144, 324], ['xxxhdpi', 192, 432],
]) {
  const folder = androidRes + 'mipmap-' + density + '/';
  png(folder + 'ic_launcher.png', source, size);
  png(folder + 'ic_launcher_round.png', circular, size);
  png(folder + 'ic_launcher_foreground.png', foreground, adaptiveSize);
}

// The opening screen: the mark above the painted border, on the app's night colour (drawable/opening.xml sets it in the middle).
const inner = file => readFileSync(new URL(file, root), 'utf8').replace(/^[\s\S]*?<svg[^>]*>/, '').replace('</svg>', '');
const opening = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">' +
  '<g transform="translate(32 0) scale(.34375)">' + inner('icon.svg').replace(tile, '') + '</g>' +
  [0, 1, 2].map(i => '<g transform="translate(' + (24 + i * 64) + ' 196)">' + inner('border.svg') + '</g>').join('') + '</svg>';
for (const [density, size] of [['mdpi', 240], ['xhdpi', 480], ['xxhdpi', 720], ['xxxhdpi', 960]]) {
  mkdirSync(new URL(androidRes + 'drawable-' + density + '/', root), { recursive: true });
  png(androidRes + 'drawable-' + density + '/opening_mark.png', opening, size);
}

writeFileSync(new URL(androidRes + 'values/ic_launcher_background.xml', root),
  '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n' +
  '    <color name="ic_launcher_background">' + tileColor + '</color>\n</resources>\n');
console.log('Generated favicon, install icons, Android launcher resources and the opening screen from icon.svg.');
