/* =====================================================================
   THE INSTRUCTOR PIN STILL OPENS INSTRUCTOR MODE.

   Since 21 December 2026 this public repo keeps only a hash of the PIN
   (instructor.js, `PIN_HASH` and `pinOk`), so the one thing that must
   be proved is that the real PIN still gets in and nothing else does.
   The contrast sweep in verify.mjs types the PIN too, but it only waits
   for the job sheet and measures whatever is on screen if it never
   comes, so it would pass with instructor mode broken. This check fails.

   Driven in a real browser, on a fresh page each time:
     1. a wrong PIN is refused, in words, and nothing turns on;
     2. the PIN (from CWP_PIN; it is not in this repo) opens instructor
        mode: the page is marked, the prompt closes, and the job sheet
        lists every lab;
     3. inside a running lab the answer panel shows the stage's answers;
     4. the PIN typed with spaces round it still gets in;
     5. a reload turns instructor mode off (it must not persist).

   --calibrate serves instructor.js with each of two faults planted and
   requires the check to fail on each, on the arm aimed at it: the hash
   changed (the real PIN no longer gets in) and the test made to let
   anything in (a wrong PIN gets in). A plant that cannot be applied
   stops the calibration rather than passing it.

   Run:  CWP_PIN=<the PIN> node verify/instructor-pin.mjs [--calibrate]
   ===================================================================== */
let chromium;
try { ({ chromium } = await import("playwright")); }
catch (e) { ({ chromium } = await import("/opt/node22/lib/node_modules/playwright/index.mjs")); }
import { createServer } from "http";
import { readFileSync, existsSync } from "fs";
import { extname, join, dirname } from "path";
import { fileURLToPath } from "url";
import { spawnSync } from "child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PIN = process.env.CWP_PIN;
if (!PIN) { console.error("Set CWP_PIN to the instructor PIN to run this check (it is kept out of this public repo)."); process.exit(2); }

const PLANTS = {
  hash: { arm: "the PIN opens instructor mode", from: "const PIN_HASH = 1166938428;", to: "const PIN_HASH = 1;" },
  open: { arm: "a wrong PIN is refused", from: "  return h === PIN_HASH;", to: "  return true;" }
};

if (process.argv.includes("--calibrate")) {
  let caught = 0;
  const lines = [];
  for (const name of Object.keys(PLANTS)) {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url)],
      { encoding: "utf8", env: Object.assign({}, process.env, { INSTRUCTOR_PIN_PLANT: name }) });
    const out = ((r.stdout || "") + (r.stderr || "")).trim();
    if (/CANNOT PLANT/.test(out)) { console.log(out); process.exit(1); }
    const hit = r.status !== 0 && out.indexOf("FAIL " + PLANTS[name].arm) !== -1;
    if (hit) caught++;
    lines.push(`${hit ? "caught" : "MISSED"}  ${name}: ${hit ? "failed on \"" + PLANTS[name].arm + "\"" : out.split("\n").pop()}`);
  }
  lines.forEach((l) => console.log(l));
  const n = Object.keys(PLANTS).length;
  console.log(caught === n
    ? `calibration: ${caught} of ${n} planted faults caught, each by the arm aimed at it, so the check can fail`
    : `CALIBRATION FAILED: ${caught} of ${n} planted faults caught`);
  process.exit(caught === n ? 0 : 1);
}

const PLANT = PLANTS[process.env.INSTRUCTOR_PIN_PLANT || ""] || null;
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg",
  ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json" };
const srv = createServer((q, r) => {
  let rel = decodeURIComponent(q.url.split("?")[0]);
  if (rel === "/") rel = "/index.html";
  const p = join(ROOT, rel);
  if (!existsSync(p)) { r.writeHead(404); return r.end("no"); }
  let body = readFileSync(p);
  if (PLANT && rel === "/assets/instructor.js") {
    const src = String(body);
    if (src.indexOf(PLANT.from) === -1) { console.log("CANNOT PLANT: " + JSON.stringify(PLANT.from) + " is not in instructor.js"); process.exit(1); }
    body = Buffer.from(src.replace(PLANT.from, PLANT.to));
  }
  r.writeHead(200, { "content-type": T[extname(p)] || "application/octet-stream" });
  r.end(body);
});
await new Promise((r) => srv.listen(0, r));
const URL0 = `http://127.0.0.1:${srv.address().port}/`;

const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/pw-browsers/chromium",
  args: ["--headless=new", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"]
});
const results = [];
function record(name, ok, note) { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${note}`); }

async function fresh() {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto(URL0, { waitUntil: "load" });
  await p.waitForSelector("#instructorBtn", { timeout: 15000 });
  return { ctx, p, errs };
}
async function enter(p, value) {
  if (!(await p.$(".pin-box"))) { await p.click("#instructorBtn"); await p.waitForSelector(".pin-box", { timeout: 5000 }); }
  await p.fill("#pin-in", value);
  await p.click(".pin-acts .btn.primary");
  await p.waitForTimeout(150);
}
const state = (p) => p.evaluate(() => ({
  on: document.documentElement.hasAttribute("data-instructor"),
  prompt: !!document.querySelector(".pin-box"),
  err: (function () { const e = document.querySelector(".pin-err"); return e && !e.hidden ? e.textContent : ""; })(),
  jobs: document.querySelectorAll("#insSheet .ins-jobs").length
}));

/* 1. a wrong PIN is refused, in words, and nothing turns on */
{
  const { ctx, p } = await fresh();
  const wrong = PIN === "0000" ? "1111" : "0000";
  await enter(p, wrong);
  const s = await state(p);
  record("a wrong PIN is refused", !s.on && s.prompt && /not the PIN/.test(s.err),
    !s.on && s.prompt && /not the PIN/.test(s.err) ? `"${s.err}", and instructor mode stays off`
      : `on=${s.on} prompt=${s.prompt} words=${JSON.stringify(s.err)}`);
  await ctx.close();
}

/* 2 and 3. the PIN opens instructor mode; the job sheet; the answer panel in a running lab */
{
  const { ctx, p, errs } = await fresh();
  await enter(p, PIN);
  await p.waitForFunction(() => document.querySelectorAll("#insSheet .ins-jobs").length >= 8, { timeout: 90000 }).catch(() => {});
  const s = await state(p);
  const ok = s.on && !s.prompt && s.jobs >= 8;
  record("the PIN opens instructor mode", ok,
    ok ? `the page is marked, the prompt closed, the job sheet lists ${s.jobs} labs`
      : `on=${s.on} prompt still open=${s.prompt} job sheet labs=${s.jobs} ${s.err ? "words=" + JSON.stringify(s.err) : ""}`);
  if (ok) {
    await p.click("#tab-raid");
    await p.selectOption("#length", "quick");
    await p.click(".btn.start");
    await p.waitForFunction(() => window.__UTHL && window.__UTHL.running(), { timeout: 20000 });
    await p.waitForSelector(".truth .truth-a", { timeout: 8000 }).catch(() => {});
    const a = await p.$$eval(".truth .truth-a", (xs) => xs.filter((x) => x.offsetParent).map((x) => x.textContent.trim()));
    record("the answers show inside a running lab", a.length > 0,
      a.length ? `${a.length} answer(s) on the RAID lab's first stage, e.g. "${a[0].slice(0, 60)}"` : "no answer panel in the running lab");
  } else {
    record("the answers show inside a running lab", false, "not reached: the PIN did not open instructor mode");
  }
  if (errs.length) record("no page errors", false, errs.slice(0, 2).join(" | "));
  await ctx.close();
}

/* 4. spaces round the PIN are forgiven, as before the hash */
{
  const { ctx, p } = await fresh();
  await enter(p, "  " + PIN + " ");
  const s = await state(p);
  record("the PIN with spaces round it gets in", s.on && !s.prompt, s.on ? "it does" : `on=${s.on} words=${JSON.stringify(s.err)}`);
  /* 5. a reload turns it off */
  await p.reload({ waitUntil: "load" });
  await p.waitForSelector("#instructorBtn", { timeout: 15000 });
  const t = await state(p);
  record("a reload turns instructor mode off", !t.on && t.jobs === 0, !t.on ? "off after reload, no job sheet" : "still on after reload");
  await ctx.close();
}

await browser.close();
srv.close();
const bad = results.filter((r) => !r.ok).length;
console.log(bad ? `${bad} of ${results.length} instructor PIN checks FAILED`
  : `the instructor PIN opens instructor mode (job sheet and answers), a wrong one is refused, and it is off after a reload: ${results.length} of ${results.length}`);
process.exit(bad ? 1 : 0);
