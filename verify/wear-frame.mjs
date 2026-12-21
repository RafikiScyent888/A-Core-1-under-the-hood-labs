/* =====================================================================
   EVERY WEAR SHAPE, AT EVERY RUNG, FITS ITS FRAME AT EVERY WIDTH

   The wear stage puts two copies of one part side by side, a good one on
   the left and the one out of the machine on the right, and asks which is
   which. A copy that runs off the edge of the frame is half the question
   missing, and on a phone it is the first thing to go.

   WHAT IS DRIVEN: every shape the wear bench can draw (read from its own
   SHAPE_KEYS, so a shape added tomorrow is checked tomorrow), at every
   rung the right-hand copy can show (early, worn, failed, perished; fresh
   is the reference on the left and is drawn on every view anyway), and
   the roller with rubber bands wound round it at worn and failed, which
   is the bodge the stage shows. The bands add geometry, so the bodged
   roller is a view of its own.

   WIDTHS are canvas widths the running lab hands out: 319 inside a 390px
   phone, 480, 697 inside a 768px tablet, 889 inside a 1280px laptop. All
   four, every time: a bench can clip in the MIDDLE (the office site bench
   was clean at 319, 480 and 889 and lost a part at 697).

   HEIGHT IS 460, the demanding case: a taller canvas at the same width
   has a smaller aspect and shows less width, so fit at 460 and the 340
   the stage mounts at is covered.

   ONE SHAPE AND ONE WIDTH PER PAGE LOAD. Its four to six rungs share the
   page (six WebGL contexts, well under the browser's cap of about
   sixteen); all of them on one page would lose contexts and stop.

   READ `.out`, NEVER `.length`. frustumOK returns { out, parts }; length
   read off the wrapper is undefined, which is falsy, which is a clean pass
   on every view for ever.

   A VIEW THAT CANNOT BE MEASURED FAILS. A shape that throws, a page that
   never finishes, a row with no number: none of those is a pass.

   --calibrate takes the fit away (a fitWidth of 1, as `bench framing`
   does), and the views must go back to clipping, or the check cannot
   fail. (The fault this check found the day it was first written, a
   fitWidth equal to the board's width, was tried first and no longer
   clips anything: since then the fit has won over the orbit limit and the
   board has grown to cover its widest part. A plant that cannot fire
   proves nothing, so it is not the one used.)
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
import { fileURLToPath, pathToFileURL } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CAL = process.argv.includes("--calibrate");
const WIDTHS = [319, 480, 697, 889];
const RUNGS = ["early", "worn", "failed", "perished"];
const { SHAPE_KEYS } = await import(pathToFileURL(join(ROOT, "assets/bench-wear.js")).href);

/* The harness page, served from this file so the check is one file. It
   mounts one shape's views at one width and prints a row per view. */
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>wear frame</title></head>
<body><div id="host"></div><pre id="out"></pre><script type="module">
import * as S from "../assets/scene.js";
import { wearBench } from "../assets/bench-wear.js";
const Q = new URLSearchParams(location.search);
const shape = Q.get("shape"), w = Number(Q.get("w")), cal = Q.get("cal") === "1";
const views = JSON.parse(Q.get("views"));
const L = [];
for (const v of views) {
  let n;
  try {
    const spec = wearBench({ shape: shape, rung: v.rung, bodged: !!v.bodged,
      label: "The part", look: "Worn" });
    if (cal) spec.camera.fitWidth = 1;
    const d = document.createElement("div");
    d.style.width = w + "px";
    document.getElementById("host").appendChild(d);
    n = S.mountScene(d, spec, { height: 460 }).frustumOK().out.length;
  } catch (e) { n = "ERR " + String(e && e.message || e).slice(0, 60); }
  L.push(v.rung + (v.bodged ? "+bands" : "") + " " + n);
}
document.getElementById("out").textContent = L.join("\\n");
window.__READY = true;
</script></body></html>`;

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const srv = createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split("?")[0]);
  if (rel === "/verify/__wear-frame.html") {
    res.writeHead(200, { "content-type": "text/html" });
    return res.end(PAGE);
  }
  const p = join(ROOT, rel);
  if (!p.startsWith(ROOT) || !existsSync(p)) { res.writeHead(404); return res.end("no"); }
  res.writeHead(200, { "content-type": TYPES[extname(p)] || "text/plain" });
  res.end(readFileSync(p));
});
await new Promise((r) => srv.listen(0, r));
const PORT = srv.address().port;

const b = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/pw-browsers/chromium",
  args: ["--headless=new", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"]
});

const clipped = [], unresolved = [];
let measured = 0;
for (const shape of SHAPE_KEYS) {
  const views = RUNGS.map((rung) => ({ rung }));
  if (shape === "roller") views.push({ rung: "worn", bodged: true }, { rung: "failed", bodged: true });
  for (const w of WIDTHS) {
    const p = await b.newPage({ viewport: { width: 1240, height: 900 } });
    const q = `?shape=${shape}&w=${w}&views=${encodeURIComponent(JSON.stringify(views))}` +
      (CAL ? "&cal=1" : "");
    await p.goto(`http://127.0.0.1:${PORT}/verify/__wear-frame.html${q}`);
    await p.waitForFunction(() => window.__READY, { timeout: 40000 }).catch(() => {});
    const t = (await p.$eval("#out", (e) => e.textContent).catch(() => "")).trim();
    await p.close();
    const rows = t ? t.split("\n") : [];
    if (rows.length !== views.length) {
      unresolved.push(`${shape}@${w}: ${rows.length} of ${views.length} views came back`);
      continue;
    }
    for (const row of rows) {
      const m = row.match(/^(\S+) (\d+)$/);
      if (!m) { unresolved.push(`${shape} ${row}@${w}`); continue; }
      measured++;
      if (Number(m[2]) > 0) clipped.push(`${shape} ${m[1]}@${w}px loses ${m[2]}`);
    }
  }
}
await b.close(); srv.close();

const total = SHAPE_KEYS.length * WIDTHS.length * RUNGS.length + 2 * WIDTHS.length;
if (unresolved.length) {
  console.log(unresolved.slice(0, 6).join(" | "));
  console.log(`${unresolved.length} wear views could not be measured`);
  process.exit(1);
}
if (CAL) {
  const ok = clipped.length >= 8;
  console.log(ok
    ? `calibration: the fit taken away and ${clipped.length} of ${measured} ` +
      `wear views went back to clipping, so the check can fail`
    : `calibration FAILED: the fit taken away and only ${clipped.length} views clipped. ` +
      `This check cannot be made to fail, which means it is not protecting anything.`);
  process.exit(ok ? 0 : 1);
}
if (clipped.length) {
  console.log(clipped.slice(0, 8).join(" | "));
  console.log(`${clipped.length} of ${measured} wear views lose parts off the frame`);
  process.exit(1);
}
console.log(`every wear view fits its frame at ${WIDTHS.join(", ")}px: ${SHAPE_KEYS.length} shapes, ` +
  `${measured} of ${total} views`);
process.exit(0);
