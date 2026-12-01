// main.ts — entrypoint for the STAR SNATCH make.fun entry.
//
// What it does, and nothing else:
//   1. Reads POST.json from this repository's root.
//   2. Checks it parses as a JSON object whose "url" is an X post address
//      of the form https://x.com/<handle>/status/<digits>.
//   3. Copies POST.json byte-for-byte into the output directory
//      (MAKEFUN_OUTPUT_DIR, or ./output when that is unset).
// Exits 0 silently on success, 1 with a message on stderr on failure.

import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = dirname(fileURLToPath(import.meta.url));
const postPath = join(repoRoot, "POST.json");
const outDir = process.env.MAKEFUN_OUTPUT_DIR || join(repoRoot, "output");

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

let raw: Buffer;
try {
  raw = readFileSync(postPath);
} catch {
  fail(`cannot read ${postPath}`);
}

let parsed: unknown;
try {
  parsed = JSON.parse(raw.toString("utf8"));
} catch {
  fail("POST.json is not valid JSON");
}

if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
  fail("POST.json must be a JSON object");
}

const url = (parsed as Record<string, unknown>).url;
if (typeof url !== "string") {
  fail('POST.json must have a "url" field that is a string');
}

if (!/^https:\/\/x\.com\/[A-Za-z0-9_]+\/status\/[0-9]+$/.test(url)) {
  fail(`"url" is not an X post address (https://x.com/<handle>/status/<digits>): ${url}`);
}

mkdirSync(outDir, { recursive: true });
copyFileSync(postPath, join(outDir, "POST.json"));
