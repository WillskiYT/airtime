// Builds the whole game into one file: cardshop/index.html
//   node build.mjs                      -> index.html
//   node build.mjs --demo NAME OUTFILE  -> demo/NAME.js bundled into OUTFILE
import {buildSync} from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
process.chdir(root);
const args = process.argv.slice(2);
const demo = args[0] === '--demo' ? args[1] : null;
const entry = demo ? `demo/${demo}.js` : 'src/main.js';
const out = demo ? args[2] : 'index.html';

const js = buildSync({
  entryPoints: [entry], bundle: true, minify: !demo, write: false,
  format: 'iife', target: 'es2021', loader: {'.css': 'text'},
}).outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

const face = (family, weight, file) =>
  `@font-face{font-family:"${family}";font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${
    fs.readFileSync(`node_modules/@fontsource/${file}`).toString('base64')}) format("woff2")}`;
const fonts = [
  face('Unbounded', 700, 'unbounded/files/unbounded-latin-700-normal.woff2'),
  face('Fredoka', 500, 'fredoka/files/fredoka-latin-500-normal.woff2'),
  face('Fredoka', 600, 'fredoka/files/fredoka-latin-600-normal.woff2'),
  face('Red Hat Text', 400, 'red-hat-text/files/red-hat-text-latin-400-normal.woff2'),
  face('Red Hat Text', 600, 'red-hat-text/files/red-hat-text-latin-600-normal.woff2'),
].join('\n');

const html = fs.readFileSync('src/index.html', 'utf8')
  .replace('/*FONTS*/', () => fonts)
  .replace('/*JS*/', () => js);
fs.writeFileSync(out, html);
console.log(`${out}: ${(fs.statSync(out).size / 1024) | 0} KB`);
