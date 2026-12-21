/* =====================================================================
   EVERY STAGE OF EVERY LAB HAS A MACHINE ON IT

   "benches mount" in verify.mjs walks each lab until it finds ONE bench
   and stops, which proves a lab has 3D in it somewhere and says nothing
   about the stage a student is actually on. This drives EVERY stage of
   EVERY lab, at project length (every tier), on each of the six named
   jobs a student is offered on the way in, and asks four things of each:

     1. SOMETHING TO LOOK AT. A live canvas on the stage: its own bench,
        or the lab's resting machine in the dock. Thirteen stages were
        once text and nothing else, and this check carried them as a
        NO_MACHINE exemption list; the resting machine (bench-room.js)
        emptied it. The list stays, EMPTY, so a stage going without a
        machine has to be a decision somebody writes down with a reason.

     2. A BENCH THAT MOUNTS. A stage's own bench must put up a canvas. A
        bench that fails to load prints a sentence instead of a dead grey
        box, which is right for a student and invisible to a test unless
        the test looks for the canvas.

     3. CONTROLS. A bench with no named parts at all gives a student who
        reads with their ears nothing. Allowed only on the benches listed
        in UNMARKED, each with the reason its own code gives.

     4. NO STALE EXEMPTION. An UNMARKED entry whose bench now has
        controls, or whose stage is never reached, fails: an exemption
        nobody needs is a hole a regression can drive through unseen.

   --calibrate plants one defect at a time, at the wire (the files are
   changed as they are served, nothing on disk moves), and requires each
   to fail with the arm it was aimed at:
     - the resting machine cut out of runner.js          -> arm 1
     - the 3D engine handing back no picture, as a browser
       that refuses WebGL does                            -> arm 2
     - every bench's named parts drawn under another name -> arm 3
     - an exemption added for a bench that has controls   -> arm 4
   A plant run drives the first named job of each lab and stops at the
   first failure of the arm it is aimed at.

   usage: node verify/stage-machines.mjs [--calibrate] [--jobs=N]
   ===================================================================== */
let chromium;
try { ({ chromium } = await import("playwright")); }
catch (e) {
  try { ({ chromium } = await import("/opt/node22/lib/node_modules/playwright/index.mjs")); }
  catch (e2) { console.error("Playwright not found."); process.exit(2); }
}
import { createServer } from "http";
import { readFileSync, existsSync } from "fs";
import { extname, join, dirname } from "path";
import { fileURLToPath } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CAL = process.argv.includes("--calibrate");
const JOBS = Number((process.argv.find((a) => a.startsWith("--jobs=")) || "--jobs=6").slice(7));

/* Arm 1's list: a stage with nothing to look at. Empty since the resting
   machine went in. An entry needs a reason of its own, or it fails. */
const NO_MACHINE = {};

/* Arm 3's list: benches that name no parts, ON PURPOSE. Each reason is
   the bench's own, from the comment or the status line in its lab. */
const UNMARKED = {
  /* Naming the part IS the question: a bench that labelled its layers
     would answer it. */
  "display/diagnose": "Nothing here is marked. What is wrong is in the picture, and naming it is " +
    "the question below (lab-display.js).",
  "mobile/digitizer": "It marks nothing, because naming the layer is the question, the same " +
    "decision as panelpart next door (lab-mobile.js).",
  "mobile/panelpart": "Both layers, always, and never the one the answer is on: the model does not " +
    "know which part has failed and neither does the front desk (lab-mobile.js).",
  "mobile/firststep": "Nothing is marked. What decides it is in what they told you; a swollen cell " +
    "lifts the stack, which is the one thing to SEE (lab-mobile.js).",
  /* The bench shows what the STUDENT has done, and must not say whether
     it was right: controls there would be a second, ungraded answer box. */
  "build/twobuilds": "The board shows WHAT you have fitted, not whether it was the right choice; " +
    "that is the Commit button's job (lab-build.js).",
  "build/swap": "The board shows the configuration you are holding. It does not say whether it " +
    "meets the brief (lab-build.js).",
  "power/chain": "It shows WHERE things have been put and never whether that was right; where the " +
    "protectors' leads go is the first question, and nothing on the bench answers it (lab-power.js).",
  /* The part drawn to be RULED OUT by looking. */
  "mobile/power": "The cell that is not the problem: drawn with its real health so the student can " +
    "rule it out by looking rather than by being told (lab-mobile.js)."
};

const PLANTS = {
  resting: { arm: 1, what: "the resting machine cut out",
    file: "/assets/runner.js", from: "      dockShow(restingPanel(R, key));",
    to: "      /* CALIBRATION: the resting machine removed */" },
  /* What a browser that will not give out a WebGL context does: the
     engine hands back nothing, and the bench shows its no-3D note. */
  engine: { arm: 2, what: "the 3D engine handing back no picture",
    file: "/assets/scene.js", from: "export function mountScene(",
    to: "export function mountScene(){ return null; }\nfunction mountSceneWas(" },
  controls: { arm: 3, what: "every bench's named parts drawn under another name",
    file: "/assets/bench.js", from: "el(\"button\", \"bench-part-name\")",
    to: "el(\"button\", \"bench-part-planted\")" },
  stale: { arm: 4, what: "an exemption added for a bench that has controls" }
};

function makeServer(plant) {
  const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
                  ".json": "application/json", ".svg": "image/svg+xml" };
  const applied = { n: 0 };
  const srv = createServer((req, res) => {
    let rel = decodeURIComponent(req.url.split("?")[0]);
    if (rel === "/") rel = "/index.html";
    const p = join(ROOT, rel);
    if (!p.startsWith(ROOT) || !existsSync(p)) { res.writeHead(404); return res.end("no"); }
    let body = readFileSync(p);
    if (plant && plant.file === rel) {
      const s = String(body);
      if (s.includes(plant.from)) { body = Buffer.from(s.replace(plant.from, plant.to)); applied.n++; }
    }
    res.writeHead(200, { "content-type": TYPES[extname(p)] || "text/plain" });
    res.end(body);
  });
  return new Promise((r) => srv.listen(0, () => r({ srv, applied })));
}

/* Drive one named job of one lab; return a row per stage. */
async function driveJob(b, port, lab, seed) {
  const p = await b.newPage({ viewport: { width: 1200, height: 950 } });
  const errs = [];
  p.on("pageerror", (e) => errs.push(String(e).slice(0, 120)));
  await p.goto(`http://127.0.0.1:${port}/`);
  await p.waitForTimeout(200);
  await p.click("#tab-" + lab);
  await p.selectOption("#length", "project");
  await p.waitForTimeout(60);
  await p.check(`input[name="job-${lab}"][value="${seed}"]`);
  const plan = await p.evaluate(() => window.__UTHL.plan());
  await p.click(".btn.start");
  await p.waitForFunction(() => window.__UTHL.running(), { timeout: 20000 });
  const n = await p.evaluate(() => window.__UTHL.running().stageCount());
  const rows = [];
  for (let i = 0; i < n; i++) {
    await p.evaluate((k) => window.__UTHL.running().go(k), i);
    /* Wait for the condition, not a guess at how long it takes: every
       bench on the stage has a canvas or has said it could not load. */
    await p.waitForFunction(() => {
      const all = [...document.querySelectorAll(".panel-bench")];
      /* Not the text "3D view is off": every bench carries that note,
         HIDDEN, and textContent reads hidden text. Only a shown note
         counts. */
      return all.length > 0 && all.every((x) => x.querySelector("canvas") ||
        x.querySelector(".bench-nogl:not([hidden])") || /could not be loaded/i.test(x.textContent));
    }, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(120);
    const benches = await p.evaluate(() => [...document.querySelectorAll(".panel-bench")].map((x) => ({
      dock: x.dataset.dock === "1", resting: x.dataset.resting === "1",
      canvas: !!x.querySelector("canvas"),
      controls: x.querySelectorAll(".bench-part-name").length,
      fell: !!x.querySelector(".bench-nogl:not([hidden])") || /could not be loaded/i.test(x.textContent) })));
    rows.push({ lab, seed, stage: plan[i], benches });
  }
  await p.close();
  return { rows, errs };
}

/* The four arms, over the rows. Returns failures as { arm, text }. */
function judge(rows, unmarked, noMachine, everyStageReached) {
  const out = [];
  const seenUnmarked = {};
  for (const r of rows) {
    const id = r.lab + "/" + r.stage;
    const live = r.benches.filter((x) => x.canvas && !x.fell);
    if (!live.length && !noMachine[id]) out.push({ arm: 1, text: `${id} (job ${r.seed}): nothing to look at` });
    for (const x of r.benches.filter((x) => !x.resting)) {
      if (!x.canvas || x.fell) out.push({ arm: 2, text: `${id} (job ${r.seed}): its bench mounted no canvas` });
      if (x.controls === 0) {
        if (unmarked[id]) seenUnmarked[id] = (seenUnmarked[id] || 0) + 1;
        else out.push({ arm: 3, text: `${id} (job ${r.seed}): a bench with no named parts, and no reason listed` });
      } else if (unmarked[id]) {
        out.push({ arm: 4, text: `${id} (job ${r.seed}): listed as unmarked, but its bench names ${x.controls} parts` });
      }
    }
    for (const x of r.benches.filter((x) => x.resting)) {
      if (x.canvas && x.controls === 0) out.push({ arm: 3, text: `${id} (job ${r.seed}): the resting machine names no parts` });
    }
  }
  if (everyStageReached) {
    for (const id of Object.keys(unmarked)) {
      if (!rows.some((r) => r.lab + "/" + r.stage === id)) out.push({ arm: 4, text: `${id}: listed as unmarked and never reached` });
    }
  }
  for (const [list, name] of [[unmarked, "UNMARKED"], [noMachine, "NO_MACHINE"]]) {
    for (const [id, why] of Object.entries(list)) {
      if (String(why || "").trim().length < 20) out.push({ arm: 4, text: `${name} ${id} gives no reason` });
    }
  }
  return out;
}

const b = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/pw-browsers/chromium",
  args: ["--headless=new", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"]
});

/* The labs and their named jobs, read off the page: a lab registered
   tomorrow is driven tomorrow, and the jobs are the ones a student sees. */
async function jobsFor(port) {
  const p = await b.newPage();
  await p.goto(`http://127.0.0.1:${port}/`);
  await p.waitForTimeout(250);
  const labs = await p.evaluate(() => window.__UTHL.built());
  const out = [];
  for (const lab of labs) {
    await p.click("#tab-" + lab);
    await p.selectOption("#length", "project");
    await p.waitForTimeout(80);
    const seeds = await p.$$eval(`input[name="job-${lab}"]`, (l) => l.map((x) => x.value));
    if (!seeds.length) out.push({ lab, seed: null });
    seeds.forEach((seed) => out.push({ lab, seed }));
  }
  await p.close();
  return { labs, out };
}

if (CAL) {
  let caught = 0;
  const names = Object.keys(PLANTS);
  for (const key of names) {
    const P = PLANTS[key];
    const { srv, applied } = await makeServer(P.file ? P : null);
    const port = srv.address().port;
    const { labs, out } = await jobsFor(port);
    const first = labs.map((l) => out.find((j) => j.lab === l && j.seed)).filter(Boolean);
    const unmarked = Object.assign({}, UNMARKED);
    if (key === "stale") unmarked["raid/level"] = "PLANTED: an exemption for a bench that names its parts.";
    let hit = null;
    for (const j of first) {
      const { rows } = await driveJob(b, port, j.lab, j.seed);
      const fails = judge(rows, unmarked, NO_MACHINE, false).filter((f) => f.arm === P.arm);
      if (fails.length) { hit = fails[0].text; break; }
    }
    srv.close();
    if (P.file && !applied.n) console.log(`  ${P.what}: COULD NOT PLANT (the text it replaces is gone from ${P.file})`);
    else if (hit) { caught++; console.log(`  ${P.what}: caught by arm ${P.arm} (${hit})`); }
    else console.log(`  ${P.what}: MISSED, arm ${P.arm} never fired`);
  }
  await b.close();
  const ok = caught === names.length;
  console.log(ok ? `calibration: ${caught} of ${names.length} planted defects caught, each by the arm aimed at it`
    : `calibration FAILED: only ${caught} of ${names.length} planted defects caught`);
  process.exit(ok ? 0 : 1);
}

const { srv } = await makeServer(null);
const port = srv.address().port;
const { labs, out } = await jobsFor(port);
const missing = out.filter((j) => !j.seed).map((j) => j.lab);
const todo = [];
for (const lab of labs) out.filter((j) => j.lab === lab && j.seed).slice(0, JOBS).forEach((j) => todo.push(j));
/* Two pages at a time: about half the wall time, and well inside what a
   loaded machine can hold without a stage timing out. */
const rows = [], errs = [];
let next = 0;
async function lane() {
  while (next < todo.length) {
    const j = todo[next++];
    if (process.env.STAGE_MACHINES_TRACE) console.error(`  driving ${j.lab} job ${j.seed}`);
    const r = await driveJob(b, port, j.lab, j.seed);
    rows.push(...r.rows);
    r.errs.forEach((e) => errs.push(`${j.lab} job ${j.seed}: ${e}`));
  }
}
await Promise.all([lane(), lane()]);
await b.close(); srv.close();

const fails = judge(rows, UNMARKED, NO_MACHINE, true);
missing.forEach((l) => fails.push({ arm: 1, text: `${l}: no named jobs to drive` }));
errs.forEach((e) => fails.push({ arm: 0, text: "page error, " + e }));
/* The exemptions, printed every run: a list nobody reads is a list that
   only grows. */
console.log(`  unmarked on purpose (${Object.keys(UNMARKED).length}): ` + Object.keys(UNMARKED).join(", "));
const stages = new Set(rows.map((r) => r.lab + "/" + r.stage)).size;
if (fails.length) {
  const uniq = [...new Set(fails.map((f) => f.text))];
  uniq.slice(0, 8).forEach((t) => console.log("  " + t));
  console.log(`${uniq.length} problem${uniq.length > 1 ? "s" : ""} across ${stages} stages ` +
    `(${rows.length} stage visits, ${todo.length} named jobs)`);
  process.exit(1);
}
console.log(`every stage has a machine: ${stages} stages of ${labs.length} labs, ${rows.length} stage visits ` +
  `over ${todo.length} named jobs; every own bench mounts and names its parts, ` +
  `${Object.keys(UNMARKED).length} unmarked on purpose with their reasons`);
process.exit(0);
