/**
 * What the settings of a material of the game mean, in words. Most of the meanings were checked in the game. The others
 * come from the names of the settings.
 */

/** The meaning of the values of a setting. An empty text: this value has nothing to tell. */
export interface SettingWords {
  readonly setting: string;
  readonly words: ReadonlyMap<string, string>;
  /** What to say when the material does not have the setting. */
  readonly otherwise: string;
}

function words(setting: string, meanings: Readonly<Record<string, string>>, otherwise = ""): SettingWords {
  return { setting, words: new Map(Object.entries(meanings)), otherwise };
}

export const BREAKING_WORDS: readonly SettingWords[] = [
  words(
    "HardnessType",
    {
      Unbreakable: "Unbreakable, even by explosions",
      Softest: "Breaks at a touch, without slowing DK",
      HardnessLv1: "Breaks very easily",
      HardnessLv2: "Breaks with DK's hits",
      HardnessLv3: "Too hard for DK's hands: breaks in Bananza form or with an explosion (gold thrown on it)",
      ConditionalBreakable: "Breaks only in some conditions",
    },
    "Breaks into chunks when hit",
  ),
  words("ShovelType", { Disable: "DK cannot pull a chunk out of it" }),
  words("FloorCollapseType", { Collapse: "Gives way under DK; zebra DK runs across it before it breaks" }),
  words("ExplodeType", { Explode: "Explodes and breaks many materials around it (DK is safe)" }),
  words("MeltType", { Slug: "Melts away; its chunks destroy slime" }),
  words("FragmentType", { DisableForce: "Leaves no chunks" }),
];

/** What DK can do on the material. */
export const MOVE_WORDS: readonly SettingWords[] = [
  words("SlipType", { Slip: "", SlipHard: "Slides down its walls: cannot climb them", NoSlip: "", InvalidCling: "Cannot cling to it" }),
  words("FloorSlipType", { Slip: "Slippery top", Mud: "Its top slows DK down a lot", NoSlip: "" }),
  words("CeilingClimbType", { Valid: "Can hang under it and move along" }),
  words("PhysicsLayerFilter", { Overlap: "Goes through it" }),
  words("BounceType", { Bounce: "Bounces on it, even when grabbing it" }),
];

/** What happens to the chunks that DK throws. */
export const CHUNK_WORDS = words(
  "StickType",
  {
    Stick: "Its chunks stick where they are thrown",
    StickBoth: "Everything thrown sticks on it, even chunks that stick nowhere else",
    NoStick: "Its chunks do not stick",
    NoStickBoth: "Its chunks do not stick",
    NoStickBurst: "Its chunks burst when thrown",
    NoStickBothAndBurst: "Its chunks burst when thrown",
  },
  "Its chunks do not stick",
);

export const HEAT_WORDS = words("HeatType", {
  Normal: "",
  Cold: "Cold: its chunks turn lava into obsidian",
  Heat: "Hot: a cold chunk (snow) turns it into obsidian",
  InvalidHeat: "Heat does nothing to it",
});
export const ELECTRICITY_WORDS = words("ElectroType", { Conductor: "Carries electricity", Insulator: "Stops electricity", Generator: "Gives electricity" });

export const DANGER_WORDS = words("NeedleType", {
  Needle: "Spiky: hurts DK when he hits or touches it",
  Poison: "Poisonous",
  Death: "Deadly: kills DK at once, whatever his health",
});

export const GOLD_WORDS: readonly SettingWords[] = [
  words("ExplodeType", { ExplodeGold: "Its chunks burst into gold when they hit something" }),
  words("MoneyType", { Many: "Gives a lot of gold", Few: "Gives a little gold" }),
];

const ALL_WORDS: readonly SettingWords[] = [...BREAKING_WORDS, ...MOVE_WORDS, CHUNK_WORDS, HEAT_WORDS, ELECTRICITY_WORDS, DANGER_WORDS, ...GOLD_WORDS];

/**
 * The settings that are never told as they are. The first ones only change how the material looks, or are for the game
 * alone. `materialDescription.ts` tells the
 * last three in its own way.
 */
const NOT_TOLD: ReadonlySet<string> = new Set([
  "FlattenType",
  "DualContouringType",
  "EdgeType",
  "IsUnique",
  "IsEnableSuction",
  "FloatingType",
  "DefaultCrackTexture",
  "DulationCount",
  "HealPoint",
  "DynamicsMaterialName",
]);

/** Whether the value of a setting has no words here. */
export function hasNoWords(setting: string, value: string | number | boolean): boolean {
  return !NOT_TOLD.has(setting) && !ALL_WORDS.some((each) => each.setting === setting && each.words.has(String(value)));
}
