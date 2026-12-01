// STAR SNATCH — entrypoint validator for the make.fun bounty
// "The agent builds a game from one prompt".
//
// Reads POST.json next to this file, checks that its "url" value is a
// valid X post address (https://x.com/.../status/<digits>), and writes
// a validation report (validation.json) into the output folder.
// Run with Node 22:  node main.ts
// Uses only the Node standard library.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const postPath = join(here, 'POST.json');

let raw: string;
try {
  raw = readFileSync(postPath, 'utf8');
} catch {
  console.error('error: could not read POST.json next to main.ts');
  process.exit(1);
}

let data: unknown;
try {
  data = JSON.parse(raw);
} catch {
  console.error('error: POST.json is not valid JSON');
  process.exit(1);
}

const url =
  data !== null && typeof data === 'object'
    ? (data as Record<string, unknown>)['url']
    : undefined;

if (url === undefined) {
  console.error('error: POST.json has no "url" key');
  process.exit(1);
}

if (typeof url !== 'string') {
  console.error('error: POST.json "url" must be a string');
  process.exit(1);
}

const match = /^https:\/\/x\.com\/([^/]+)\/status\/(\d+)$/.exec(url);
if (!match) {
  console.error(
    'error: POST.json "url" must be an X post address like https://x.com/<handle>/status/<digits>',
  );
  process.exit(1);
}

if (match[2].length < 10) {
  console.error('error: POST.json "url" status id looks too short to be a real X post');
  process.exit(1);
}

const outDir = process.env['OUTPUT_DIR'] || join(process.cwd(), 'output');
mkdirSync(outDir, { recursive: true });

const report = {
  ok: true,
  url,
  platform: 'x',
  checked_at: new Date().toISOString(),
};
writeFileSync(join(outDir, 'validation.json'), JSON.stringify(report, null, 2) + '\n');

console.log(`validated post: ${url}`);
