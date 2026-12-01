import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ownDir: string = dirname(fileURLToPath(import.meta.url));
const postPath: string = join(ownDir, "POST.json");

let raw: string;
try {
  raw = readFileSync(postPath, "utf8");
} catch {
  console.error("error: POST.json not found");
  process.exit(1);
}

let data: unknown;
try {
  data = JSON.parse(raw);
} catch {
  console.error("error: POST.json is not valid JSON");
  process.exit(1);
}

const url: unknown =
  typeof data === "object" && data !== null
    ? (data as Record<string, unknown>)["url"]
    : undefined;

if (typeof url !== "string") {
  console.error("error: POST.json must contain a string \"url\" field");
  process.exit(1);
}

if (!/^https:\/\/x\.com\/.*\/status\/\d+$/.test(url)) {
  console.error(
    "error: url must be an x.com post URL of the form https://x.com/<user>/status/<digits>"
  );
  process.exit(1);
}

const outDir: string =
  process.env["OUTPUT_DIR"] ?? join(process.cwd(), "output");
mkdirSync(outDir, { recursive: true });

const validation: { ok: boolean; url: string; platform: string } = {
  ok: true,
  url,
  platform: "x",
};

writeFileSync(
  join(outDir, "validation.json"),
  JSON.stringify(validation, null, 2) + "\n",
  "utf8"
);

console.log(`Validated X post: ${url}`);
