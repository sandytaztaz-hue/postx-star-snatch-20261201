import * as fs from "node:fs";
import * as path from "node:path";
import * as vm from "node:vm";

function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

const repoDir = path.dirname(process.argv[1] ?? "main.ts");

// 1. Read and validate POST.json.
const postPath = path.join(repoDir, "POST.json");
let postText: string;
try {
  postText = fs.readFileSync(postPath, "utf8");
} catch {
  fail("POST.json is missing from the repository directory.");
}
let post: unknown;
try {
  post = JSON.parse(postText);
} catch {
  fail("POST.json is not valid JSON.");
}
if (typeof post !== "object" || post === null) {
  fail("POST.json must be a JSON object with a string \"url\" field.");
}
const url = (post as { url?: unknown }).url;
if (typeof url !== "string") {
  fail("POST.json must contain a string \"url\" field.");
}
const postUrlPattern = /^https:\/\/x\.com\/[^/]+\/status\/[0-9]+$/;
if (!postUrlPattern.test(url)) {
  fail(`POST.json url is not a valid X post address: ${url}`);
}

// 2. Decide the output directory from the environment.
const outputDir =
  process.env.MAKEFUN_OUTPUT_DIR ??
  process.env.OUTPUT_DIR ??
  path.join(process.cwd(), "output");
try {
  fs.mkdirSync(outputDir, { recursive: true });
} catch {
  fail("could not create the output directory.");
}

// 3. Verify the game.
const gameDir = path.join(repoDir, "game");
const htmlPath = path.join(gameDir, "index.html");
const scriptPath = path.join(gameDir, "game.js");
let htmlText: string;
let scriptText: string;
try {
  htmlText = fs.readFileSync(htmlPath, "utf8");
} catch {
  fail("game/index.html is missing.");
}
try {
  scriptText = fs.readFileSync(scriptPath, "utf8");
} catch {
  fail("game/game.js is missing.");
}
if (htmlText.trim().length === 0) {
  fail("game/index.html is empty.");
}
if (scriptText.trim().length === 0) {
  fail("game/game.js is empty.");
}
try {
  new vm.Script(scriptText, { filename: "game.js" });
} catch (error) {
  const detail = error instanceof Error ? error.message : String(error);
  fail(`game/game.js does not compile as JavaScript: ${detail}`);
}
if (!htmlText.includes("game.js")) {
  fail("game/index.html does not reference game.js.");
}
const scriptTagPattern = /<script[^>]*src\s*=\s*["'][^"']*game\.js["'][^>]*>/i;
if (!scriptTagPattern.test(htmlText)) {
  fail("game/index.html does not load game.js through a script tag.");
}

// 4. Write deterministic validation.json into the output directory.
const validation = {
  valid: true,
  postUrl: url,
  platform: "x",
  game: {
    files: ["index.html", "game.js"],
    scriptCompiles: true,
  },
};
const validationText = JSON.stringify(validation, null, 2) + "\n";
try {
  fs.writeFileSync(path.join(outputDir, "validation.json"), validationText, "utf8");
} catch {
  fail("could not write validation.json into the output directory.");
}

// 5. Confirm on standard output.
console.log(`validated post: ${url}`);
