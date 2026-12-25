// Bundles shrine/scene.src.js and the parts of three.js it uses into shrine.js. Run it after changing the scene.
// three and esbuild come from the sibling Sandhyavandanam checkout, as wrangler does.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const modules = path.resolve(root, process.env.SHRINE_MODULES || '../sandhyavandanam/node_modules');
const { build } = createRequire(path.join(modules, 'x.js'))('esbuild');
const { version } = createRequire(import.meta.url)(path.join(modules, 'three/package.json'));
await build({
  entryPoints: [path.join(root, 'shrine/scene.src.js')], outfile: path.join(root, 'shrine.js'),
  bundle: true, minify: true, format: 'iife', globalName: 'DeviShrine', target: 'es2020', nodePaths: [modules], legalComments: 'none',
  banner: { js: `/* Built by scripts/build_shrine.mjs from shrine/scene.src.js. Contains three.js ${version}, MIT License, Copyright 2010-2026 three.js authors, https://threejs.org/license */` },
});
