import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const wwwDir = path.join(rootDir, 'www');

const RUNTIME_FILES = [
  'index.html',
  'sripura-cover.webp',
  'design.css',
  'reader.js',
  'recitation-cues.js',
  'audio/opening-verses.mp3',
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
  fs.copyFileSync(src, dest);
}

console.log(`Built www/ with ${RUNTIME_FILES.length} verified runtime files.`);
