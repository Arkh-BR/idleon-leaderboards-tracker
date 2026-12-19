import { asNum, asNumber, attr } from "../attr";
import { listAt } from "../lists";
import { assumed, block, type Ctx } from "../ctx";
import { CardStuff, ResourceFund, ResourceFundInfo } from "../data";
import { NotPorted } from "../errors";
import { hString } from "../hstring";
import { Companions } from "./Companions";
import { Summoning } from "./Summoning";
import { Thingies } from "./Thingies";
import type { Ported } from "../ported";

/** N.js `_customBlock_Stuff2(d, b, e)` @11064882. Only the sub-cases the trackers reach (Artifact Find, Coin, Damage, EXP, Drop Rate). */
export const Stuff2 = block("Stuff2", (ctx, d: string, b: number, e: number) => {
  switch (d) {
    // @10989439: the Purple Chest Slugs are Event Shop item 48
    case "PurpleChestSlugsOwned":
      return Math.round(Summoning(ctx, "EventShopOwned", 48, 0));
    // @10990303: the golden cape vines, 1 + OptionsListAccount[669] + 3 with the Bundle ban_o
    case "GoldCapeVinesOwned":
      return Math.round(1 + (asNum(ctx, "OptionsListAccount", 669) + (3 * Thingies(ctx, "Have_ban_o", 0, 0) + Summoning(ctx, "EventShopOwned", 69, 0))));
    // @10989192: 1 + Companion 38 (Balloonfish)
    case "CoinDropMulti":
      return 1 + Companions(ctx, 38);
    case "CardsCollected":
      return cardsCollected(ctx);
    // @11072745: the Celestial Skulls (OptionsListAccount[670]): b 0 Class EXP, 1 Drop Rate (from 20 skulls), 2 Research EXP (from 40), else 1
    case "CelestialSkullBonus": {
      const skulls = asNum(ctx, "OptionsListAccount", 670);
      return 0 == b ? Math.max(1, 1 + (5 * skulls) / 100) : 1 == b ? Math.max(1, 1 + (skulls - 19) / 100) : 2 == b ? Math.max(1, 1 + (3 * (skulls - 39)) / 100) : 1;
    }
    // @11075111: the value of Resource Fund upgrade e of tab b
    case "ResFund_Bonuses":
      return asNumber(ResourceFund[b | 0][e | 0][4]);
    case "ResFund_BonTOT":
      return resFundBonTot(ctx, b, e);
    default:
      throw new NotPorted("Stuff2", d);
  }
});

/**
 * `CardsCollected` @10982933, `DNSM.UnqCardzCol`: the rows of CardStuff (not "Blank") the account has at least one of (Cards[0][name] >= 1). The game
 * counts it on the first call of the session and again only when the card codex opens (`Stuff2("CardsCollected", -1, 0)` @12534191); here it is counted
 * from the save, stated as an assumption.
 */
function cardsCollected(ctx: Ctx): number {
  let n = 0;
  for (const group of CardStuff as unknown as readonly (readonly (readonly unknown[])[])[]) {
    for (const row of group) {
      if ("Blank" == row[0] || attr(ctx, "Cards", 0, hString(row[0])) === undefined) continue; // Object.prototype.hasOwnProperty.call(Cards[0].h, name)
      if (1 <= asNum(ctx, "Cards", 0, hString(row[0]))) n = Math.round(n + 1);
    }
  }
  return assumed(ctx, "DNSM.UnqCardzCol", "cards collected, counted from the save (the game counts them once a session and when the card codex opens)", n, "Stuff2 CardsCollected @10982933 fills DNSM.UnqCardzCol on its first call, and on the codex's -1 call @12534191; a card found since is not in the game's count until then");
}

/**
 * `ResFund_BonTOT` @11075223, `DNSM.ResFund_TOT[b][e]`: bonus e of Resource Fund tab b, the sum of ResFund_Bonuses over the tab's upgrades bought
 * (ResFund[b][l] == 1) whose bonus slot (ResourceFund[b][l][3]) is e. The game builds the table on the first call of the session and again on a
 * `-1` call (which returns 0); a save holds no purchase the table could miss, so it is built from the save.
 */
function resFundBonTot(ctx: Ctx, b: number, e: number): number {
  if (-1 == b) return 0;
  const tot = (ResourceFundInfo as unknown as readonly (readonly unknown[])[]).slice(0, 5).map((info) => info.map(() => 0));
  for (let f = 0; f < 5; f++) {
    const bought = listAt(ctx, "ResFund", f);
    for (let l = 0; l < bought.length; l++) {
      if (1 != (bought[l] as number)) continue;
      const slot = asNumber((ResourceFund as unknown as readonly (readonly (readonly unknown[])[])[])[f][l][3]) | 0;
      tot[f][slot] = tot[f][slot] + Stuff2(ctx, "ResFund_Bonuses", f, l);
    }
  }
  return tot[b | 0][e | 0];
}

/** What this module covers (lib/game/ported.ts). */
export const PORTED: Ported = {
  PurpleChestSlugsOwned: true, GoldCapeVinesOwned: true, CoinDropMulti: true, CardsCollected: true, CelestialSkullBonus: true, ResFund_Bonuses: true,
  ResFund_BonTOT: true,
};
