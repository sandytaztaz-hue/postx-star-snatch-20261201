// Validates the X post for the "agent builds a game" entry and delivers
// the game into the output directory. Node.js standard library only.

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

function fail(message) {
  console.error("error: " + message);
  process.exit(1);
}

// The repository directory is the directory holding this script.
const repoDir = path.dirname(path.resolve(process.argv[1]));

// 1. Read and validate POST.json.
const postPath = path.join(repoDir, "POST.json");
let postRaw;
try {
  postRaw = fs.readFileSync(postPath, "utf8");
} catch (err) {
  fail("cannot read POST.json: " + err.message);
}
let post;
try {
  post = JSON.parse(postRaw);
} catch (err) {
  fail("POST.json is not valid JSON: " + err.message);
}
if (!post || typeof post !== "object" || Array.isArray(post)) {
  fail('POST.json must be a JSON object with a string "url" field');
}
if (typeof post.url !== "string") {
  fail('POST.json must be a JSON object with a string "url" field');
}
const match = /^https:\/\/x\.com\/([^\/]+)\/status\/(\d+)$/.exec(post.url);
if (!match) {
  fail(
    "post URL must have the form https://x.com/<account>/status/<digits>, got: " +
      post.url
  );
}
const postUrl = post.url;
const account = match[1];

// 2. Decide the output directory.
const outputDir =
  process.env.MAKEFUN_OUTPUT_DIR ||
  process.env.OUTPUT_DIR ||
  path.join(process.cwd(), "output");
try {
  fs.mkdirSync(outputDir, { recursive: true });
} catch (err) {
  fail("cannot create output directory: " + err.message);
}

// 3. Verify the game.
const gameDir = path.join(repoDir, "game");
const htmlPath = path.join(gameDir, "index.html");
const jsPath = path.join(gameDir, "game.js");
let html;
let js;
try {
  html = fs.readFileSync(htmlPath, "utf8");
} catch (err) {
  fail("cannot read game/index.html: " + err.message);
}
try {
  js = fs.readFileSync(jsPath, "utf8");
} catch (err) {
  fail("cannot read game/game.js: " + err.message);
}
if (html.trim().length === 0) {
  fail("game/index.html is empty");
}
if (js.trim().length === 0) {
  fail("game/game.js is empty");
}
try {
  new vm.Script(js);
} catch (err) {
  fail("game/game.js does not compile: " + err.message);
}
if (!/<script[^>]*src\s*=\s*["'][^"']*game\.js["']/i.test(html)) {
  fail("game/index.html does not load game.js through a script tag");
}

// 4. Deliver the game into the output directory.
const outGameDir = path.join(outputDir, "game");
try {
  fs.mkdirSync(outGameDir, { recursive: true });
  fs.writeFileSync(path.join(outGameDir, "index.html"), html, "utf8");
  fs.writeFileSync(path.join(outGameDir, "game.js"), js, "utf8");
  fs.chmodSync(path.join(outGameDir, "index.html"), 0o644);
  fs.chmodSync(path.join(outGameDir, "game.js"), 0o644);
  // Read the copies back and confirm they match the sources exactly.
  const deliveredHtml = fs.readFileSync(
    path.join(outGameDir, "index.html"),
    "utf8"
  );
  const deliveredJs = fs.readFileSync(path.join(outGameDir, "game.js"), "utf8");
  if (deliveredHtml !== html) {
    fail("delivered game/index.html does not match the repository copy");
  }
  if (deliveredJs !== js) {
    fail("delivered game/game.js does not match the repository copy");
  }
} catch (err) {
  fail("cannot deliver game into output directory: " + err.message);
}

// 5. Write deterministic validation.json at the top of the output directory.
const validation = {
  ok: true,
  valid: true,
  url: postUrl,
  postUrl: postUrl,
  account: account,
  platform: "x",
  game: {
    files: ["index.html", "game.js"],
    scriptCompiles: true,
    htmlLoadsScript: true,
    delivered: true,
    directory: "game",
  },
};
try {
  fs.writeFileSync(
    path.join(outputDir, "validation.json"),
    JSON.stringify(validation, null, 2) + "\n",
    "utf8"
  );
  // Read it back and confirm it parses and still reports success.
  const written = JSON.parse(
    fs.readFileSync(path.join(outputDir, "validation.json"), "utf8")
  );
  if (written.ok !== true || written.valid !== true) {
    fail("validation.json read-back did not report success");
  }
} catch (err) {
  fail("cannot write validation.json: " + err.message);
}

// 6. Confirm on standard output.
console.log("Validated post: " + postUrl);
