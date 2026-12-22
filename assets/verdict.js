/* =====================================================================
   SAY THE VERDICT ONCE

   The runner prints its verdict in bold before every reason: "Right."
   when the answer is right, "Not yet." when it is not. Some reasons were
   written to stand alone and begin with the same word ("Right. RAID 5
   needs three drives..."), so a student read "Right. Right. RAID 5..."
   on 21 questions, and "Not yet. Not yet." on two.

   This takes the reason's own opening verdict off, so the bold one is
   the only one. It matches only a verdict followed by a full stop, a
   colon, an exclamation mark or a spaced dash: "Right capacity, but
   slower" and "Right-click the printer" are sentences, not verdicts,
   and are left alone. What is left starts with a capital.

   Its own module so the check can import it in Node
   (verify/one-verdict.mjs) without the page's DOM.
   ===================================================================== */
const LEAD = {
  ok: /^\s*Right\s*(?:[.:!]|\s[\u2014\u2013-])\s*/,
  no: /^\s*Not yet\s*(?:[.:!]|\s[\u2014\u2013-])\s*/
};

export function sayOnce(ok, why) {
  if (why == null || why === "") return why;
  const s = String(why);
  const m = s.match(ok ? LEAD.ok : LEAD.no);
  if (!m) return s;
  const rest = s.slice(m[0].length);
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}
