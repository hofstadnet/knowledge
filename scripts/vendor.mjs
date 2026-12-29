// Kopierer GIF-koderen fra node_modules til public/vendor/, så siden laster alt fra egen opprinnelse. Versjonen er låst
// i package.json og package-lock.json. public/vendor/ ligger ikke i git og lages før publisering (ci.yml) og før
// «npm run dev». Skriftene kommer fra fellespakken i Konto.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'vendor');

rmSync(out, { recursive: true, force: true });
for (const [to, from] of Object.entries({
  // Bilde og GIF av tegningene (public/snap.js)
  'gifenc/gifenc.js': 'gifenc/dist/gifenc.esm.js',
})) {
  mkdirSync(dirname(join(out, to)), { recursive: true });
  cpSync(join(root, 'node_modules', from), join(out, to));
}
console.log('vendor: kopierte GIF-koderen til public/vendor/');
