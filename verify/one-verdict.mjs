/* =====================================================================
   THE VERDICT IS SAID ONCE

   The runner prints "Right." or "Not yet." in bold before every reason.
   Reasons written to stand alone began with the same word, so 22
   questions read "Right. Right. ..." and the printer's wear question
   read "Not yet. Not yet. ..." (found 21 December 2026, fixed the next
   day: assets/verdict.js takes the reason's own verdict off).

   Two arms, because written and reachable are different claims:

   NODE. Every lab's generator runs over its six named jobs and 80 more
   seeds, every stage is built, and every reason a student can be shown
   after the bold verdict (each option's `why`, the question's `explain`)
   goes through sayOnce. None may still open with the verdict ("Right"
   on a right answer, "Not yet" on a wrong one). It also holds sayOnce's
   own contract: "Right capacity, but slower" and "Right-click" are
   sentences and are left alone, and what is left starts with a capital.
   It prints how many questions it had to correct, which must not be
   nought: a check over text that never had the fault proves nothing.

   PAGE. For each lab with such a question in a named job, the real page
   is driven to that question at Project length and the option is
   clicked: the feedback must read "Right. " (or "Not yet. ") once, with
   the reason after it not opening with the verdict again. Only `choice`
   questions are clicked; a probe's choice needs its readings first.

   usage: node verify/one-verdict.mjs [--node|--page]
          node verify/one-verdict.mjs --calibrate   (each plant must fail)

   --calibrate serves or copies the assets with one fault at a time:
   sayOnce doing nothing (both arms fail), the runner not calling it (the
   page arm fails), and sayOnce taking "Right" off any sentence (the
   contract fails).
   ===================================================================== */
import { createServer } from "http";
import { readFileSync, writeFileSync, existsSync, mkdtempSync, cpSync, rmSync } from "fs";
import { extname, join, dirname } from "path";
import { tmpdir } from "os";
import { fileURLToPath, pathToFileURL } from "url";
import { spawnSync } from "child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const AT = process.env.ONE_VERDICT_ROOT || ROOT;
const ARGS = process.argv.slice(2);
const ONLY = ARGS.includes("--node") ? "node" : ARGS.includes("--page") ? "page" : null;

if (ARGS.includes("--calibrate")) {
  const PLANTS = [
    ["sayOnce does nothing", "assets/verdict.js",
      "  if (!m) return s;", "  if (!m || true) return s;", ["node", "page"]],
    ["the runner does not call sayOnce", "assets/runner.js",
      "    why = sayOnce(ok, why);\n", "\n", ["page"]],
    ["sayOnce takes \"Right\" off any sentence", "assets/verdict.js",
      "  ok: /^\\s*Right\\s*(?:[.:!]|\\s[\\u2014\\u2013-])\\s*/,", "  ok: /^\\s*Right\\W*/,", ["node"]]
  ];
  let caught = 0, want = 0;
  for (const [name, file, from, to, arms] of PLANTS) {
    const dir = mkdtempSync(join(tmpdir(), "one-verdict-"));
    cpSync(join(ROOT, "assets"), join(dir, "assets"), { recursive: true });
    cpSync(join(ROOT, "index.html"), join(dir, "index.html"));
    const p = join(dir, file);
    const src = readFileSync(p, "utf8");
    if (!src.includes(from)) {
      console.log(`  ${name}: COULD NOT PLANT (the text it replaces is gone from ${file})`);
      rmSync(dir, { recursive: true, force: true });
      want += arms.length;
      continue;
    }
    writeFileSync(p, src.replace(from, to));
    for (const arm of arms) {
      want++;
      const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--" + arm],
        { env: Object.assign({}, process.env, { ONE_VERDICT_ROOT: dir }), encoding: "utf8", timeout: 900000 });
      const last = (r.stdout || "").trim().split("\n").pop();
      if (r.status === 1) { caught++; console.log(`  ${name} (${arm} arm): caught (${last})`); }
      else console.log(`  ${name} (${arm} arm): MISSED (exit ${r.status}: ${last})`);
    }
    rmSync(dir, { recursive: true, force: true });
  }
  const ok = caught === want;
  console.log(ok ? `calibration: ${caught} of ${want} planted faults caught, so the check can fail`
    : `calibration FAILED: only ${caught} of ${want} planted faults caught`);
  process.exit(ok ? 0 : 1);
}

const url = (f) => pathToFileURL(join(AT, f)).href;
const { LABS } = await import(url("assets/labs.js"));
const SCEN = await import(url("assets/scenarios.js"));
const { sayOnce } = await import(url("assets/verdict.js"));

const fails = [];
const RIGHT = /^\s*Right\b/, NOTYET = /^\s*Not yet\b/;

/* sayOnce's own contract. */
const CONTRACT = [
  [true, "Right. RAID 5 needs three drives.", "RAID 5 needs three drives."],
  [true, "Right \u2014 the fuser melts the toner.", "The fuser melts the toner."],
  [true, "Right: the one that moved.", "The one that moved."],
  [false, "Not yet. It is still doing its job.", "It is still doing its job."],
  [false, "Right capacity, but slower than the rest.", "Right capacity, but slower than the rest."],
  [true, "Right-click the printer and open its queue.", "Right-click the printer and open its queue."],
  [true, "Rightly so.", "Rightly so."],
  [false, "Right. A wrong answer keeps its words.", "Right. A wrong answer keeps its words."]
];
for (const [ok, from, want] of CONTRACT) {
  const got = sayOnce(ok, from);
  if (got !== want) fails.push(`sayOnce(${ok}, "${from}") gave "${got}", wanted "${want}"`);
}

/* The Node arm, and the targets for the page arm. */
let corrected = 0;
const fixedQs = new Set();
const targets = {};
for (const L of LABS) {
  const m = await import(url("assets/lab-" + L.key + ".js"));
  let named = [];
  try { named = SCEN.listFor(m, L).map((j) => j.seed); } catch (e) { named = []; }
  const seeds = named.concat(Array.from({ length: 80 }, (_, i) => 1 + i * 7919));
  for (const seed of seeds) {
    const sc = m.generate(seed);
    for (const st of L.stages) {
      const d = m.buildStage(st.key, sc);
      for (const q of (d && d.questions) || []) {
        const opts = q.options || (q.then && q.then.options) || [];
        const shown = opts.map((o) => [!!o.correct, o.correct ? (o.why || q.explain || (q.then && q.then.explain)) : o.why, o.key]);
        if (q.explain) shown.push([true, q.explain, null]);
        for (const [ok, text, key] of shown) {
          if (!text) continue;
          const id = `${L.key}/${st.key}/${q.key}`;
          const had = ok ? RIGHT.test(text) : NOTYET.test(text);
          const out = sayOnce(ok, text);
          if (had && out !== text) { corrected++; fixedQs.add(id + (ok ? "" : " (wrong)")); }
          if (ok ? RIGHT.test(out) : NOTYET.test(out)) {
            fails.push(`${id} (seed ${seed}): still reads "${ok ? "Right." : "Not yet."} ${String(out).slice(0, 40)}..."`);
          }
          if (had && key && q.kind === "choice" && named.includes(seed) && !targets[L.key + (ok ? "" : "-no")]) {
            targets[L.key + (ok ? "" : "-no")] = { lab: L.key, seed, stage: st.key, qkey: q.key, opt: key, ok };
          }
        }
      }
    }
  }
}
const seen = new Set();
const uniq = fails.filter((f) => { const k = f.replace(/ \(seed \d+\)/, ""); if (seen.has(k)) return false; seen.add(k); return true; });

if (ONLY !== "page") {
  uniq.slice(0, 20).forEach((f) => console.log("  FAIL " + f));
  if (!fixedQs.size) { console.log("  FAIL no reason opened with its verdict: this check is measuring text that never had the fault"); }
  else console.log(`  node: ${fixedQs.size} questions' reasons opened with their own verdict (${corrected} texts over every seed); ` +
    `after sayOnce, ${uniq.length ? uniq.length + " still do" : "none do"}`);
  if (ONLY === "node") {
    const bad = uniq.length || !fixedQs.size;
    console.log(bad ? "one verdict (node): FAIL" : "one verdict (node): pass");
    process.exit(bad ? 1 : 0);
  }
}

/* The page arm. */
let chromium;
try { ({ chromium } = await import("playwright")); }
catch (e) {
  try { ({ chromium } = await import("/opt/node22/lib/node_modules/playwright/index.mjs")); }
  catch (e2) { console.error("Playwright not found."); process.exit(2); }
}
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
                ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg" };
const srv = createServer((req, res) => {
  let rel = decodeURIComponent(req.url.split("?")[0]);
  if (rel === "/") rel = "/index.html";
  /* A calibration copy holds assets/ and index.html; anything else comes from the repo. */
  let p = join(AT, rel);
  if (!existsSync(p)) p = join(ROOT, rel);
  if (!existsSync(p)) { res.writeHead(404); return res.end("no"); }
  res.writeHead(200, { "content-type": TYPES[extname(p)] || "text/plain" });
  res.end(readFileSync(p));
});
await new Promise((r) => srv.listen(0, r));
const PORT = srv.address().port;
const b = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/pw-browsers/chromium",
  args: ["--headless=new", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });

const pageFails = [];
let driven = 0;
for (const t of Object.values(targets)) {
  const p = await b.newPage({ viewport: { width: 1200, height: 950 } });
  const errs = [];
  p.on("pageerror", (e) => errs.push(String(e).slice(0, 120)));
  try {
    await p.goto(`http://127.0.0.1:${PORT}/`);
    await p.waitForTimeout(200);
    await p.click("#tab-" + t.lab);
    await p.selectOption("#length", "project");
    await p.waitForTimeout(60);
    await p.check(`input[name="job-${t.lab}"][value="${t.seed}"]`);
    const plan = await p.evaluate(() => window.__UTHL.plan());
    const i = plan.indexOf(t.stage);
    if (i < 0) { pageFails.push(`${t.lab}/${t.stage}: not in the Project plan`); await p.close(); continue; }
    await p.click(".btn.start");
    await p.waitForFunction(() => window.__UTHL.running(), { timeout: 20000 });
    await p.evaluate((k) => window.__UTHL.running().go(k), i);
    const sel = `section.q[data-qkey="${t.qkey}"] [data-opt="${t.opt}"]`;
    await p.waitForSelector(sel, { timeout: 15000 });
    await p.click(sel);
    await p.waitForTimeout(150);
    const fb = await p.evaluate((k) => {
      const f = document.querySelector(`section.q[data-qkey="${k}"] .fb`);
      return f ? { text: f.textContent, cls: f.className } : null;
    }, t.qkey);
    driven++;
    const word = t.ok ? "Right. " : "Not yet. ";
    const where = `${t.lab} job ${t.seed}, ${t.stage}/${t.qkey}`;
    if (!fb) pageFails.push(`${where}: no feedback after the click`);
    else if (!fb.text.startsWith(word)) pageFails.push(`${where}: feedback does not start "${word.trim()}": "${fb.text.slice(0, 50)}"`);
    else {
      const rest = fb.text.slice(word.length);
      if (t.ok ? RIGHT.test(rest) : NOTYET.test(rest)) pageFails.push(`${where}: reads "${fb.text.slice(0, 40)}..."`);
      else console.log(`  page: ${where}: "${fb.text.slice(0, 60)}..."`);
    }
    errs.forEach((e) => pageFails.push(`${where}: page error ${e}`));
  } catch (e) {
    pageFails.push(`${t.lab}/${t.stage}/${t.qkey}: could not drive (${String(e.message || e).split("\n")[0].slice(0, 100)})`);
  }
  await p.close();
}
await b.close();
srv.close();
if (!driven) pageFails.push("no question was driven: nothing on the page was checked");
pageFails.forEach((f) => console.log("  FAIL " + f));
const bad = pageFails.length || (ONLY !== "page" && (uniq.length || !fixedQs.size));
console.log(bad ? `one verdict${ONLY ? " (" + ONLY + ")" : ""}: FAIL`
  : `one verdict: pass (${fixedQs.size} questions corrected in Node over every seed; ${driven} driven on the page, ` +
    `each saying its verdict once)`);
process.exit(bad ? 1 : 0);
