import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const wwwDir = path.join(rootDir, 'www');

const tracks = {};
const chapters = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/devi.json')));
// Recordings of later chapters stay out of the app until this number is raised.
const durgaUpTo = Number(fs.readFileSync(path.join(rootDir, 'scripts/durga-up-to.txt')));
for (const [i, rows] of chapters.entries()) {
  if (i > durgaUpTo) continue;
  const metadata = path.join(rootDir, 'audio', 'devi-' + i + '.json');
  if (!fs.existsSync(metadata)) continue;
  const { cues, digest, sa, voice } = JSON.parse(fs.readFileSync(metadata));
  // Python json.dumps uses one space after each field and item separator.
  const serialized = JSON.stringify(rows.slice(0,cues.length-1)).replace(/"(?:[^"\\]|\\.)*"|[:,]/g, token =>
    token.length === 1 ? token + ' ' : token);
  if (createHash('sha256').update(serialized).digest('hex') !== digest ||
      cues.length < 2 || cues.length > rows.length + 1 || (i === 0 && cues.length !== 8) || cues[0] !== 0 ||
      cues.some((t,j) => !Number.isFinite(t) || (j && t <= cues[j-1]))) {
    throw Error('Invalid recitation or text mismatch in chapter ' + i);
  }
  // The version and size let the app keep a recording offline and notice when it is replaced.
  const recording = fs.readFileSync(path.join(rootDir, 'audio', 'devi-' + i + '.mp3'));
  // Where each line starts inside its passage, when scripts/line_cues.py has read this very recording.
  const lineFile = path.join(rootDir, 'audio', 'devi-' + i + '.lines.json');
  const lines = fs.existsSync(lineFile) && JSON.parse(fs.readFileSync(lineFile));
  const fits = lines && lines.digest === digest && lines.starts.length === cues.length - 1 &&
    lines.starts.every((starts, j) => starts.every(t => t > 0 && t < cues[j + 1] - cues[j]));
  // Only a recording of the voice alone carries its Sa: the app then plays the tanpura beside it.
  tracks[i] = { cues, ...(voice ? { sa: Number(sa.toFixed(2)) } : {}), ...(fits ? { starts: lines.starts } : {}), v: createHash('sha256').update(recording).digest('hex').slice(0, 10), bytes: recording.length };
}
if (!tracks[0]) throw Error('Missing Saptaślokī');
fs.writeFileSync(path.join(rootDir,'data/tracks.json'), JSON.stringify(tracks));

// Every verse of the Pūrva and Uttara Bhāga is timed, one after the other.
const timed = {};
new Function('window', fs.readFileSync(path.join(rootDir, 'bhaga-cues.js'), 'utf8'))(timed);
for (const name of ['purva', 'uttara']) {
  const rows = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/bhaga.json'))).filter(row => row.category === name), cues = timed.bhagaCues[name];
  if (rows.map(row => row.id).join() !== Object.keys(cues).join() || rows.some((row, i) => cues[row.id][0] !== (i ? cues[rows[i - 1].id].at(-1) : 0) ||
      cues[row.id].length !== row.scripts.dev.split('\n').length + 1 || cues[row.id].some((t, j, all) => j && t <= all[j - 1]))) throw Error('bhaga-cues.js does not fit the text of ' + name);
}

const paintings = fs.readdirSync(path.join(rootDir, 'art')).filter(name => /\.(webp|jpg)$/.test(name)).map(name => 'art/' + name);

const news = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/whats-new.json')));
if (!news.length || new Set(news.map(entry => entry.id)).size !== news.length ||
    news.some(entry => !entry.title || !/^\d{4}-\d\d-\d\d$/.test(entry.date) || !entry.items?.length)) throw Error('data/whats-new.json: each entry needs its own id, a date, a title and items');

const RUNTIME_FILES = [
  'shrine.js', 'shrine-view.js', 'shrine.css', 'shrine/lalita.webp', 'shrine/durga.webp', 'shrine/card.webp', 'data/voice-light.json',
  'scene.js', 'ambience.js', 'tanpura.js', 'tanpura.mp3', 'bell.js', 'practice.js', 'updates.js', 'data/whats-new.json', 'welcome.js', 'tour.js', 'tour.css', 'welcome.css', 'finish.js', 'finish.css', 'recordings.js', 'listen.js', 'listen.css', ...paintings,
  'devi.js', 'data/bhaga.json', 'data/devi.json', 'data/devi-en.json', 'data/tracks.json', 'durga.webp', 'lalita.webp',
  ...Object.keys(tracks).map(i => 'audio/devi-' + i + '.mp3'),
  'index.html',
  ...fs.readdirSync(path.join(rootDir, 'fonts')).map(name => 'fonts/' + name),
  'design.css', 'folio.css', 'border.svg', 'words.js',
  'reader.js',
  'recitation-cues.js', 'bhaga-cues.js',
  'audio/lalita.mp3', 'audio/purva.mp3', 'audio/uttara.mp3',
  'manifest.json',
  'sw.js',
  'icon.svg',
  'icon-32.png',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'apple-touch-icon.png',
  'data/verses.json'
];

fs.rmSync(wwwDir, { recursive: true, force: true });
fs.mkdirSync(wwwDir, { recursive: true });

for (const relPath of RUNTIME_FILES) {
  const src = path.join(rootDir, relPath);
  const dest = path.join(wwwDir, relPath);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required runtime asset: ${relPath}`);
  }
  const stat = fs.statSync(src);
  if (!stat.isFile() || stat.size === 0) {
    throw new Error(`Empty or invalid runtime asset: ${relPath}`);
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  // The texts are indented for reading in the project. Readers get them without the spaces, a megabyte less.
  if (relPath.endsWith('.json')) fs.writeFileSync(dest, JSON.stringify(JSON.parse(fs.readFileSync(src, 'utf8'))));
  else fs.copyFileSync(src, dest);
}
// The same version and size for Lalitā, beside its timings.
const about = name => {
  const recording = fs.readFileSync(path.join(rootDir, 'audio', name + '.mp3'));
  return { v: createHash('sha256').update(recording).digest('hex').slice(0, 10), bytes: recording.length };
};
fs.appendFileSync(path.join(wwwDir, 'recitation-cues.js'), 'window.lalitaRecording = Object.freeze(' + JSON.stringify(about('lalita')) + ');\n');
fs.appendFileSync(path.join(wwwDir, 'bhaga-cues.js'), 'window.bhagaRecordings = Object.freeze(' + JSON.stringify({ purva: about('purva'), uttara: about('uttara') }) + ');\n');

const sw = path.join(wwwDir, 'sw.js');
const hash = createHash('sha256');
for (const file of RUNTIME_FILES) hash.update(fs.readFileSync(path.join(wwwDir,file)));
fs.writeFileSync(sw, fs.readFileSync(sw,'utf8')
  .replace('v14-dev', hash.digest('hex').slice(0,16))
  .replace('/* digests */', RUNTIME_FILES.filter(file => file !== 'sw.js' && !file.startsWith('audio/')).map(file =>
    "'./" + (file === 'index.html' ? '' : file) + "':'" + createHash('sha256').update(fs.readFileSync(path.join(wwwDir, file))).digest('hex') + "'").join(','))
  .replace('/* paintings */', paintings.map(file => "'./" + file + "',").join('\n  ')));
fs.copyFileSync(path.join(rootDir,'_headers'),path.join(wwwDir,'_headers'));
console.log(`Built www/ with ${RUNTIME_FILES.length} verified runtime files.`);
