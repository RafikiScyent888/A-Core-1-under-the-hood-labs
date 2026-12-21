/* =====================================================================
   SIX OPTIONS: ONE RIGHT, FIVE WRONG, ON EVERY SINGLE-CHOICE QUESTION

   The owner's hard numbers. Six rather than the nine first asked for,
   because rung 3 of the hint ladder strikes wrong options WITH A REASON
   EACH and must leave two alive: on six it strikes four and leaves two.

   WHAT IS A SINGLE-CHOICE QUESTION. Every `choice` question, and the
   `choice` a `probe` asks once the readings are taken (it holds its
   options under `then`, and reading only `q.options` missed those once
   before: the hint test could not tell right from wrong). `multi` asks
   for several answers, and `pick`, `fit`, `assign`, `order` and the
   rest are answered on the machine or by arranging things, so they are
   not held to six.

   WHAT EACH ONE MUST HAVE:
     - exactly six options;
     - exactly one marked correct;
     - six different keys and six different labels, because two options
       that read the same are one option shown twice;
     - a reason (`why`) on every wrong one, because rung 3 strikes only
       options that carry their reason (hints.js filters on `o.why`), so
       a wrong option without one can never be ruled out for a student.

   WRITTEN AND REACHABLE. The questions are BUILT, not read: every lab's
   generator runs over many seeds and over the six named jobs a student
   is offered first, and every stage is built from each scenario. A
   question that only goes short on some scenarios is found here and
   nowhere else, because a list mapped over the subject (the parts of a
   machine, the kit on a shelf) is whatever length the subject is.

   THE ANSWER MUST NOT HAVE A HOME. sixOptions places the right answer by
   its own score, because an earlier cut let it land last in 41% of
   seeds, which a student learns instead of the content. Two rules: no
   question built from 12 or more scenarios may keep its right answer in
   one slot more than half the time, and across every question built
   here no slot may hold more than a third of the right answers (a fair
   die gives a sixth). The day this was rewritten, 29 of the 98 questions
   had the right answer first on every scenario: they were written that
   way, and placeAnswers in options.js now moves it.

   usage: node verify/six-options.mjs [seeds]          (the suite passes 80)
          node verify/six-options.mjs --calibrate       (each plant must fail)

   --calibrate copies the assets to a scratch folder, plants one defect at
   a time, and requires this check to fail on each: a seventh option, a
   second correct answer, a reason taken off a wrong option, a question
   cut to five, and the right answer always placed first. A check that
   cannot be made to fail is not protecting anything.
   ===================================================================== */
import { readFileSync, writeFileSync, mkdtempSync, cpSync, rmSync } from "fs";
import { join, dirname } from "path";
import { tmpdir } from "os";
import { fileURLToPath, pathToFileURL } from "url";
import { spawnSync } from "child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CAL = process.argv.includes("--calibrate");
const SEEDS = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) || 80);
/* Where to read the lab from: this repo, or a planted copy (calibration). */
const AT = process.env.SIX_OPTIONS_ROOT || ROOT;

if (CAL) {
  /* Each plant is an exact text replacement in one file, and each one is
     required to MATCH: a plant that silently fails to apply would leave
     the copy clean, the check would pass, and the calibration would read
     as "the check missed it" when it was never planted. */
  const PLANTS = [
    ["a seventh option", "assets/options.js",
      "export const WANT = 6;", "export const WANT = 7;"],
    ["a second correct answer", "assets/options.js",
      "  out.splice(score(correct) % WANT, 0, correct);\n  return out;",
      "  out.splice(score(correct) % WANT, 0, correct);\n" +
      "  if (out.length > 1) out[(score(correct) + 1) % out.length] = " +
      "Object.assign({}, out[(score(correct) + 1) % out.length], { correct: true });\n  return out;"],
    ["a wrong option with no reason", "assets/options.js",
      "  out.splice(score(correct) % WANT, 0, correct);\n  return out;",
      "  out.splice(score(correct) % WANT, 0, correct);\n" +
      "  return out.map(function (o) { return o.correct ? o : Object.assign({}, o, { why: \"\" }); });"],
    ["a question cut to five", "assets/options.js",
      "  out.splice(score(correct) % WANT, 0, correct);\n  return out;",
      "  out.splice(score(correct) % WANT, 0, correct);\n" +
      "  return out.filter(function (o, i) { return o.correct || i !== (out[0].correct ? 1 : 0); });"],
    ["the right answer always first", "assets/options.js",
      "  list.splice(scoreFor(salt)(right) % (list.length + 1), 0, right);",
      "  list.splice(0, 0, right);"],
    /* One question kept off the placement, the way it was written: the
       per-question rule has to see one question with a home slot, not
       only a whole build gone wrong. */
    ["one question with its answer typed first", "assets/options.js",
      "    if (q.kind === \"choice\" && q.options) q.options",
      "    if (q.kind === \"choice\" && q.options && q.key !== \"parity-what\") q.options"]
  ];
  let caught = 0;
  const lines = [];
  for (const [name, file, from, to] of PLANTS) {
    const dir = mkdtempSync(join(tmpdir(), "six-options-"));
    cpSync(join(ROOT, "assets"), join(dir, "assets"), { recursive: true });
    const p = join(dir, file);
    const src = readFileSync(p, "utf8");
    if (!src.includes(from)) {
      lines.push(`  ${name}: COULD NOT PLANT (the text it replaces is gone from ${file})`);
      rmSync(dir, { recursive: true, force: true });
      continue;
    }
    writeFileSync(p, src.replace(from, to));
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), String(SEEDS)],
      { env: Object.assign({}, process.env, { SIX_OPTIONS_ROOT: dir }), encoding: "utf8" });
    rmSync(dir, { recursive: true, force: true });
    const last = (r.stdout || "").trim().split("\n").pop();
    if (r.status === 1) { caught++; lines.push(`  ${name}: caught (${last})`); }
    else lines.push(`  ${name}: MISSED (exit ${r.status}: ${last})`);
  }
  lines.forEach((l) => console.log(l));
  const ok = caught === PLANTS.length;
  console.log(ok
    ? `calibration: ${caught} of ${PLANTS.length} planted defects caught, so the check can fail`
    : `calibration FAILED: only ${caught} of ${PLANTS.length} planted defects caught`);
  process.exit(ok ? 0 : 1);
}

const url = (f) => pathToFileURL(join(AT, f)).href;
const { LABS } = await import(url("assets/labs.js"));
const SCEN = await import(url("assets/scenarios.js"));

const bad = [];
const badKinds = {};
let questions = 0, scenarios = 0;
const slot = [0, 0, 0, 0, 0, 0];
const perLab = {};
const perQ = {};

function judge(where, q, opts) {
  questions++;
  const why = [];
  if (!Array.isArray(opts)) why.push("no options at all");
  else {
    if (opts.length !== 6) why.push(`${opts.length} options`);
    const right = opts.filter((o) => o.correct).length;
    if (right !== 1) why.push(`${right} marked correct`);
    const keys = new Set(opts.map((o) => o.key));
    if (keys.size !== opts.length) why.push("two options share a key");
    const labels = new Set(opts.map((o) => String(o.label || "").trim().toLowerCase()));
    if (labels.size !== opts.length) why.push("two options read the same");
    if (opts.some((o) => !String(o.label || "").trim())) why.push("an option with no words");
    const silent = opts.filter((o) => !o.correct && !String(o.why || "").trim());
    if (silent.length) why.push(`${silent.length} wrong option${silent.length > 1 ? "s" : ""} with no reason`);
    const at = opts.findIndex((o) => o.correct);
    if (opts.length === 6 && right === 1) {
      slot[at]++;
      const id = where.lab + "/" + where.stage + "/" + q.key;
      (perQ[id] = perQ[id] || [0, 0, 0, 0, 0, 0])[at]++;
    }
  }
  if (why.length) {
    const k = where.lab + "/" + where.stage + "/" + q.key + ": " + why.join(", ");
    badKinds[k] = (badKinds[k] || 0) + 1;
    if (badKinds[k] === 1) bad.push(k + " (seed " + where.seed + ")");
  }
}

for (const L of LABS) {
  const m = await import(url("assets/lab-" + L.key + ".js"));
  /* The named jobs first: they are what a student is offered on the way
     in, so they are the scenarios most students will ever see. */
  let named = [];
  try { named = SCEN.listFor(m, L).map((j) => j.seed); } catch (e) { named = []; }
  const seeds = named.concat(Array.from({ length: SEEDS }, (_, i) => 1 + i * 7919));
  perLab[L.key] = 0;
  for (const seed of seeds) {
    const sc = m.generate(seed);
    scenarios++;
    for (const st of L.stages) {
      const d = m.buildStage(st.key, sc);
      for (const q of (d && d.questions) || []) {
        const where = { lab: L.key, stage: st.key, seed };
        if (q.kind === "choice") { judge(where, q, q.options); perLab[L.key]++; }
        else if (q.kind === "probe" && q.then && q.then.kind === "choice") {
          judge(where, q.then.key ? q.then : Object.assign({ key: q.key + "/then" }, q.then), q.then.options);
          perLab[L.key]++;
        }
      }
    }
  }
}

for (const [id, s] of Object.entries(perQ)) {
  const n = s.reduce((a, b) => a + b, 0);
  const top = Math.max(...s);
  if (n >= 12 && top / n > 0.5) {
    bad.push(`${id}: the right answer is option ${s.indexOf(top) + 1} on ${top} of ${n} scenarios`);
  }
}
const placed = slot.reduce((a, b) => a + b, 0);
const most = Math.max(...slot);
if (placed && most / placed > 1 / 3) {
  bad.push(`the right answer sits in slot ${slot.indexOf(most) + 1} on ${Math.round(100 * most / placed)}% ` +
    `of questions (${slot.join("/")}): a student can learn where it usually is`);
}

if (bad.length) {
  bad.slice(0, 8).forEach((b) => console.log("  " + b));
  if (bad.length > 8) console.log(`  ... and ${bad.length - 8} more`);
  console.log(`${bad.length} problem${bad.length > 1 ? "s" : ""} with the six-option rule ` +
    `(${questions} single-choice questions built from ${scenarios} scenarios)`);
  process.exit(1);
}
console.log(`${questions} single-choice questions built from ${scenarios} scenarios across ` +
  `${LABS.length} labs: every one six options, one correct, a reason on each wrong one; ` +
  `right answer by slot ${slot.join("/")}`);
process.exit(0);
