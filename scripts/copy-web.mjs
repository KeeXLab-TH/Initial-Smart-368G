import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.resolve(rootDir, '..', 'studio');
const destDir = path.resolve(rootDir, 'www');

if (!fs.existsSync(srcDir)) {
  if (fs.existsSync(path.join(destDir, 'index.html'))) {
    console.log('[sync:web] ../studio not found; using existing www/ directory.');
    process.exit(0);
  }
  console.error('[sync:web] Source folder not found:', srcDir);
  process.exit(1);
}

fs.rmSync(destDir, { recursive: true, force: true });
fs.mkdirSync(destDir, { recursive: true });
fs.cpSync(srcDir, destDir, { recursive: true });
console.log(`[sync:web] Copied ${srcDir} -> ${destDir}`);
