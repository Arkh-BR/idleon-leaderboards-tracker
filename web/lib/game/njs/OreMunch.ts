import { asNum, asNumber } from "../attr";
import { block, type Ctx } from "../ctx";
import { OreMunch as ORE_MUNCH } from "../data";
import { NotPorted } from "../errors";
import type { Ported } from "../ported";

/**
 * N.js `_customBlock_OreMunch(d, b, e)` @5259675, the Ore Munchers of the Mining Expansion (2026-12-13). Ported: `UpgBonus` @5261378,
 * upgrade e of muncher b: its value per level, CustomLists.OreMunch[b][e][3], times its level, Research[20][round(5b + e)]
 * (the load pads Research to 21 lists, migrations.ts).
 */
export const OreMunch: (ctx: Ctx, d: string, b: number, e: number) => number = block("OreMunch", (ctx, d: string, b: number, e: number) => {
  if ("UpgBonus" == d) return asNumber((ORE_MUNCH as unknown as readonly (readonly (readonly unknown[])[])[])[b | 0][e | 0][3]) * asNum(ctx, "Research", 20, Math.round(5 * b + e));
  throw new NotPorted("OreMunch", d);
});

/** What this module covers (lib/game/ported.ts). */
export const PORTED: Ported = { UpgBonus: true };
