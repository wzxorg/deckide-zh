import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pdfjsRoot = path.join(root, 'node_modules', 'pdfjs-dist');
const targetRoot = path.join(root, 'web', 'public', 'pdfjs');
const sources = [
  { from: path.join(pdfjsRoot, 'cmaps'), to: path.join(targetRoot, 'cmaps') },
  { from: path.join(pdfjsRoot, 'standard_fonts'), to: path.join(targetRoot, 'standard_fonts') },
  { from: path.join(pdfjsRoot, 'wasm'), to: path.join(targetRoot, 'wasm') }
];

for (const { from, to } of sources) {
  if (!fs.existsSync(from)) {
    console.error(`[pdfjs] missing ${from}; run npm install first`);
    process.exit(1);
  }
  fs.rmSync(to, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.cpSync(from, to, { recursive: true });
}

console.log('[pdfjs] copied cmaps, standard fonts and wasm into web/public/pdfjs');
