import { block, runtime } from "../ctx";
import { ArbitraryCode } from "./ArbitraryCode";
import { ArcaneType } from "./ArcaneType";
import { CardBonusREAL } from "./CardBonusREAL";
import { DNSM_AlchBubbles } from "./DNSM";
import { Dungon } from "./Dungon";
import { EtcBonuses } from "./EtcBonuses";
import { GetBuffBonuses } from "./GetBuffBonuses";
import { GetTalentNumber } from "./GetTalentNumber";
import { prayersReal } from "./prayersReal";
import { StampBonusOfTypeX } from "./StampBonusOfTypeX";
import { Summoning } from "./Summoning";
import { TotalStats } from "./TotalStats";
import { Windwalker } from "./Windwalker";
import type { Ported } from "../ported";

/**
 * N.js `_customBlock_CritDamage()` @4156192: the character's critical damage multiplier (the "Crit Damage" line, 1.2 = 120%). A dungeon answers
 * with the run's DungeonStat("CRITDMG"), the masterclass forms with their own Grimoire_ / Compass_ / Arcane_CRITDMG, the Royal Guardian arena
 * (map 43) with 1.65; the dungeon and the forms are not counted (the Damage page's product decision, as in DamageDealed): runtime leaves. Else
 * STR gives DNSM.CritDmgSTR, ((STR + 1)^.37 - 1) / 40 under 1000 and .5 (STR - 1000) / (STR + 2500) + .255 from it, and the total is
 * 1.2 + (talent 87, statue 5, talent 447, the CritDmg stamps, 100 CritDmgSTR / 1.8, the critDMG bubble, card 19, minus the curse of prayer 11,
 * talent 76, gear 22, buff 167) / 100. DamageDealed("Max") multiplies by max(1, CritDamage() / 5) since the Mining Expansion (2026-12-13).
 */
export const CritDamage = block("CritDamage", (ctx) => {
  if (-1 != Dungon(ctx)) return runtime(ctx, "DungeonStat(CRITDMG)", "dungeon stat, not counted");
  if (1 == Summoning(ctx, "GrimoireWraith", 0, 0)) throw new Error("unreachable");
  if (1 == Windwalker(ctx, "CompassTempest", 0, 0)) throw new Error("unreachable");
  if (1 == ArcaneType(ctx, "TesseractArcanist", 0, 0)) throw new Error("unreachable");
  if (43 == ctx.map) return 1.65;
  const str = TotalStats(ctx, "STR");
  const critDmgSTR = 1e3 > str ? (Math.pow(str + 1, 0.37) - 1) / 40 : 0.5 * ((str - 1e3) / (str + 2500)) + 0.255;
  return (
    1.2 +
    (GetTalentNumber(ctx, 1, 87) +
      ArbitraryCode(ctx, "StatueBonusGiven5") +
      (GetTalentNumber(ctx, 2, 447) +
        (StampBonusOfTypeX(ctx, "CritDmg") +
          ((100 * critDmgSTR) / 1.8 +
            (DNSM_AlchBubbles(ctx, "critDMG") +
              (CardBonusREAL(ctx, 19) - prayersReal(ctx, 11, 1) + (GetTalentNumber(ctx, 1, 76) + (EtcBonuses(ctx, "22") + GetBuffBonuses(ctx, 167, 1))))))))) /
      100
  );
});

/** What this module covers (lib/game/ported.ts). */
export const PORTED: Ported = "generic";
