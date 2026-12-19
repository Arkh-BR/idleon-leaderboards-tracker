// Golden harness orchestrator: fetch reference saves, summarize each engine,
// validate against each save's EMBEDDED reference (extraData from a Copy-for-
// Support save, or parsedData from the IT profiles API — same fields), and run
// the synthetic cases.
//   npx tsx scripts/updater/golden/run.ts
// Tome ground-truth: the engine's INDEPENDENT per-task computation (the IT
// override is stripped in engines.ts) vs the save's reference tomePoints,
// within ±1 to absorb rounding boundaries → FATAL on larger gaps. DR is a loose
// cross-check only: summarize() takes max-over-chars at mapIdx=0, which
// structurally differs from IT's active-char/active-map dropRate, so large gaps
// are EXPECTED and NOT validated here (a real DR golden on the active char and
// map is future work) → INFORMATIONAL. Synthetic cases → FATAL.
// Every engine here is lib/game's (engines.ts), and so are the synthetic cases.
// Regression-vs-baseline is intentionally omitted (fetched saves change as
// players play).
// The embedded reference is computed by idleontoolbox.com's parser at the
// moment the PLAYER uploads, so it is exactly as fresh as the profile: a
// profile last uploaded before a game update carries the old task layout and
// the old companion values, and cannot validate anything newer. Such profiles
// are reported as "stale reference" and skipped instead of counting as fatal.
// (The live IT parser reads companion stage 2 — `upgradedBonus` — so fresh
// references DO exercise stage-2 values.)
import { referenceProfiles, getSave } from "./saves";
import { summarize } from "./engines";
import { compareGroundTruth } from "./checks";
import { runCases } from "./cases";
import { TOME_TASKS } from "../../../lib/tome/tasks";
import { RANDOlist } from "../../../lib/game/data";

// DoOnceREAL 401 (the Mining Expansion, 2026-12-13) takes RANDOlist[103]'s items out of the found list (Cards1) when the game loads a save
// below it; lib/game replays it, IT's parser does not. On such a save holding one of them, the reference's Items Found predates the game's own count.
const ITEMS_FOUND = TOME_TASKS.indexOf("Items Found");
const itemsFoundPredates401 = (data: Record<string, unknown> | undefined): boolean =>
  Number(data?.DoOnceREAL) < 401 && Array.isArray(data?.Cards1) && (RANDOlist[103] as readonly string[]).some((n) => (data!.Cards1 as unknown[]).includes(n));
// DoOnceREAL 412 (the Giftmas update, 2026-12-19) empties the RoyalMaps lists of the seven mining maps (their outposts go); same story for the
// Outposts Built task on a save below it with an outpost (3 fields or more) on one of them.
const OUTPOSTS = TOME_TASKS.indexOf("Royal Guardian Outposts Built");
const outpostsPredate412 = (data: Record<string, unknown> | undefined): boolean => {
  const maps = typeof data?.RoyalMaps === "string" ? JSON.parse(data.RoyalMaps) : data?.RoyalMaps;
  return Number(data?.DoOnceREAL) < 412 && Array.isArray(maps) && [3, 25, 33, 34, 35, 44, 45].some((m) => (maps[m]?.length ?? 0) >= 3);
};

// Date of the latest game update that changed a Tome task. A reference parsed
// by idleontoolbox.com before it was computed against the OLD rules (e.g.
// 2026-09-18 raised Unique Sushi's max from 63 to 64, so every pre-update
// profile shows 800 pts where the live game now gives 788) — bump this on
// every update that touches a task and let the players re-upload.
//   2026-08-25 Royal Guardian: 121 tasks (3 inserted at 106–108), companion stage 2
//   2026-09-18 Jelly Operator: 122 tasks (121 appended), Unique Sushi max 64
//   2026-10-16/22 Lumi Menagerie + Halloween: 124 tasks (122–123 appended);
//     IdleonToolbox shipped 2.3.550 parsing on 10-22, so only uploads from
//     10-23 on carry a reference parsed with the current rules.
const REF_CUTOFF_MS = Date.UTC(2026, 9, 23);

/** When idleontoolbox.com parsed this profile (ms). `lastUpdated` has shipped in
 *  both seconds and milliseconds — normalise on magnitude. */
function referenceParsedAt(save: any): number {
  const t = Number(save?.lastUpdated) || 0;
  return t > 1e12 ? t : t * 1000;
}

async function main(): Promise<void> {
  let fatal = 0;
  let checked = 0;
  for (const name of await referenceProfiles()) {
    const save = await getSave(name);
    if (!save) { console.warn(`· ${name}: no save, skipped`); continue; }
    checked++;
    const got = summarize(save);
    const gt = save.extraData ?? save.parsedData ?? {};
    const hasTomeRef = Array.isArray(gt.tomePoints) && gt.tomePoints.length > 0;
    const parsedAt = referenceParsedAt(save);
    // 2026-09-18 appended one task (Successful Jelly Operations) at the END of
    // the list, so a 121-entry reference still lines up with the first 121
    // rows — compareGroundTruth walks min(length) and simply skips the new
    // row. Anything shorter comes from the pre-2026-08-25 layout.
    const staleRef =
      hasTomeRef && (gt.tomePoints.length < TOME_TASKS.length - 1 || parsedAt < REF_CUTOFF_MS);
    const pre401 = hasTomeRef && itemsFoundPredates401(save.data);
    const pre412 = hasTomeRef && outpostsPredate412(save.data);
    const skip = new Set([...(pre401 ? [ITEMS_FOUND] : []), ...(pre412 ? [OUTPOSTS] : [])]);
    const tomeRef = staleRef ? undefined : gt.tomePoints.map((v: number, i: number) => (skip.has(i) ? got.tomeByTask[i] : v));
    if (pre401) console.log(`· ${name}: Items Found not compared (saved below DoOnceREAL 401; ours ${got.tomeByTask[ITEMS_FOUND]}, IT ${gt.tomePoints[ITEMS_FOUND]})`);
    if (pre412) console.log(`· ${name}: Outposts Built not compared (mining-map outposts, saved below DoOnceREAL 412; ours ${got.tomeByTask[OUTPOSTS]}, IT ${gt.tomePoints[OUTPOSTS]})`);
    const ms = compareGroundTruth(
      name,
      got,
      { tomePoints: tomeRef, dropRate: gt.dropRate },
      // tomeTol=1 absorbs rounding off-by-ones. drTolPct only gates whether the
      // DR line prints; DR is informational + methodology-mismatched (see
      // header), so the exact threshold isn't meaningful — kept loose at 8.
      { tomeTol: 1, drTolPct: 8 },
    );
    const tome = ms.filter((m) => m.kind === "tome");
    const dr = ms.filter((m) => m.kind === "dr");
    if (!hasTomeRef) {
      // No embedded reference (some profiles ship no tomePoints) — we cannot
      // validate Tome for this save. Say so plainly instead of a vacuous "✅".
      console.log(`· ${name}: ⊘ Tome ${got.tomeTotal} (no reference in save — not validated)`);
    } else if (staleRef) {
      const when = parsedAt ? new Date(parsedAt).toISOString().slice(0, 10) : "unknown date";
      const why =
        gt.tomePoints.length < TOME_TASKS.length - 1
          ? `${gt.tomePoints.length}-task layout from a pre-update IT parser`
          : "parsed before the 2026-09-18 update (Unique Sushi max 64)";
      console.log(
        `· ${name}: ⊘ Tome ${got.tomeTotal} (stale reference: ${why}; uploaded ${when} — not validated until the player re-uploads)`,
      );
    } else if (tome.length) {
      fatal += tome.length;
      console.log(`· ${name}: ❌ ${tome.length} Tome per-task mismatch(es)`);
      for (const m of tome.slice(0, 5)) console.log(`    ${m.key}: got ${m.actual}, ref ${m.expected}`);
    } else {
      console.log(`· ${name}: ✅ Tome ${got.tomeTotal} (per-task within ±1 of ref)`);
    }
    for (const m of dr) {
      console.log(`    ⚠️ DR ${name}: got ${Math.round(m.actual)} vs ref ${Math.round(m.expected)} (methodology mismatch — informational, not validated)`);
    }
  }

  const cases = runCases();
  const failedCases = cases.filter((c) => !c.ok);
  for (const c of failedCases) { fatal++; console.log(`· synthetic ❌ ${c.name}`); }
  if (!failedCases.length) console.log(`· synthetic: ✅ ${cases.length} case(s)`);

  console.log(
    fatal
      ? `\n[golden] ❌ ${fatal} fatal issue(s) over ${checked} save(s)`
      : `\n[golden] ✅ all ground-truth + synthetic checks pass (${checked} save(s))`,
  );
  if (fatal) process.exitCode = 1;
}

main().catch((e) => { console.error("[golden] ERRO:", e); process.exit(1); });
