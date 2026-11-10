import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'node_modules', 'monaco-editor', 'min', 'vs');
const targetRoot = path.join(root, 'web', 'public', 'assets', 'monaco');
const target = path.join(targetRoot, 'vs');

if (!fs.existsSync(source)) {
  console.error(`[monaco] missing ${source}; run npm install first`);
  process.exit(1);
}

fs.rmSync(targetRoot, { recursive: true, force: true });
fs.mkdirSync(targetRoot, { recursive: true });
fs.cpSync(source, target, { recursive: true });

console.log('[monaco] copied local editor assets into web/public/assets/monaco/vs');
