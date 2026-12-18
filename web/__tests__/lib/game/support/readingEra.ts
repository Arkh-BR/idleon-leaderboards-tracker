// The Damage readings (2026-11-03) were taken before the Mining Expansion (2026-12-13), which changed EquipmentHats123 (Prehistoric
// Battlehair: stats 140 -> 210, Weapon_Power 32 -> 50, UQ1 "%_ALL_AFK_GAIN" 25 -> "%_DROP_RATE" 70, UQ2 30 -> 50, Defence 450 -> 600), and
// every character of those saves wears it. The tests check the formulas against what the game showed then, so they put the hat back as the
// game had it (a support module: vitest only collects *.test.ts; each test file runs in its own module scope, so this stays in the file).
import { afterAll, beforeAll } from "vitest";
import { block, type Ctx } from "@/lib/game/ctx";
import { ITEMS } from "@/lib/game/data";

const HAT_BEFORE_2026_12_13: Readonly<Record<string, unknown>> = {
  Weapon_Power: 32, STR: 140, AGI: 140, WIS: 140, LUK: 140, Defence: 450, UQ1txt: "%_ALL_AFK_GAIN", UQ1val: 25, UQ2val: 30,
};

/** For the whole test file: EquipmentHats123 as it was when the 2026-11-03 readings were taken. */
export function hatAsOnTheReadings(): void {
  const hat = (ITEMS as unknown as Record<string, Record<string, unknown>>).EquipmentHats123;
  const now = Object.fromEntries(Object.keys(HAT_BEFORE_2026_12_13).map((k) => [k, hat[k]]));
  beforeAll(() => void Object.assign(hat, HAT_BEFORE_2026_12_13));
  afterAll(() => void Object.assign(hat, now));
}

// The same update changed two mechanics the readings' game did not have: DamageDealed("Max") x max(1, CritDamage() / 5) (a crit damage past
// 500% multiplies the damage), and the Cape Vine's stats (each cape set the stats to the Hatrack's total plus its own, PremHatBonTOT read
// where its own map was meant; now they add). Inside mechanicsAsOnTheReadings' describe, CritDamage reads 5 (a factor of 1) and the Cape
// Vine gives its old stats. The test file mocks both modules:
//   vi.mock("@/lib/game/njs/CritDamage", async (orig) => (await import("../support/readingEra")).critMock(orig as never));
//   vi.mock("@/lib/game/njs/Gallery", async (orig) => (await import("../support/readingEra")).galleryMock(orig as never));
const era = { readings: false };
type CritModule = typeof import("@/lib/game/njs/CritDamage");
type GalleryModule = typeof import("@/lib/game/njs/Gallery");
const STAT_LIST = "Weapon_Power,STR,AGI,WIS,LUK,Defence".split(",");

export async function critMock(orig: () => Promise<CritModule>): Promise<CritModule> {
  const real = await orig();
  return { ...real, CritDamage: block("CritDamage", (ctx: Ctx) => (era.readings ? 5 : real.CritDamage(ctx))) };
}

export async function galleryMock(orig: () => Promise<GalleryModule>): Promise<GalleryModule> {
  const real = await orig();
  const { listAt } = await import("@/lib/game/lists");
  const { attr, asNumber } = await import("@/lib/game/attr");
  const { hString } = await import("@/lib/game/hstring");
  const GalleryBonTOT: GalleryModule["GalleryBonTOT"] = (ctx, which) => {
    const now = real.GalleryBonTOT(ctx, which);
    const capes = which === "CapeVine" && era.readings ? listAt(ctx, "Spelunk", 54) : [];
    if (capes.length === 0) return now;
    // before 2026-12-13 the last cape's stats step stood: the Hatrack's total plus its own
    const hats = real.GalleryBonTOT(ctx, "PremHat");
    const e = capes.length - 1;
    const item = (ITEMS as unknown as Record<string, Record<string, unknown>>)[hString(attr(ctx, "Spelunk", 54, e))]; // TotalStats.itemDef: importing it here is circular
    const multi = real.Gallery(ctx, "CapevineBonusMulti", e, 0);
    const old = new Map(now);
    for (const st of STAT_LIST) old.set(st, asNumber(hats.get(st)) + multi * asNumber(item[st]));
    return old;
  };
  return { ...real, GalleryBonTOT };
}

/** For a describe of the 2026-11-03 readings: the crit factor and the Cape Vine's stats as the game had them then. */
export function mechanicsAsOnTheReadings(): void {
  beforeAll(() => void (era.readings = true));
  afterAll(() => void (era.readings = false));
}
