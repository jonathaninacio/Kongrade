/**
 * The few words that say the most about a material: whether DK eats it, whether it hurts him, how it breaks. A card
 * shows them. `materialDescription.ts` has all the facts, in sentences.
 */

import type { VoxelMaterialSheet } from "../../../core/voxel/materials/materialTypes.ts";

type Behaviour = VoxelMaterialSheet["behaviour"];

/** "good" helps DK, "bad" hurts him. */
export type TagTone = "good" | "bad" | "plain";

interface TagRule {
  readonly tone: TagTone;
  /** The setting of the game, and the values that give the tag. */
  readonly setting: string;
  readonly values: readonly string[];
}

/** A material that says no hardness breaks when DK hits it. */
const USUAL_BEHAVIOUR: Behaviour = { HardnessType: "HardnessLv2" };

/** The order of the tags on a card: what DK gets, what hurts him, how it feels, then how it breaks. */
const RULES = {
  gold: { tone: "plain", setting: "MoneyType", values: ["Many", "Few"] },
  burns: { tone: "bad", setting: "HeatType", values: ["Heat"] },
  spiky: { tone: "bad", setting: "NeedleType", values: ["Needle"] },
  poisonous: { tone: "bad", setting: "NeedleType", values: ["Poison"] },
  deadly: { tone: "bad", setting: "NeedleType", values: ["Death"] },
  shocks: { tone: "bad", setting: "ElectroType", values: ["Generator"] },
  cold: { tone: "plain", setting: "HeatType", values: ["Cold"] },
  sticky: { tone: "plain", setting: "StickType", values: ["Stick", "StickBoth"] },
  slippery: { tone: "plain", setting: "FloorSlipType", values: ["Slip"] },
  slowsDown: { tone: "plain", setting: "FloorSlipType", values: ["Mud"] },
  bouncy: { tone: "plain", setting: "BounceType", values: ["Bounce"] },
  explodes: { tone: "plain", setting: "ExplodeType", values: ["Explode"] },
  givesWay: { tone: "plain", setting: "FloorCollapseType", values: ["Collapse"] },
  unbreakable: { tone: "plain", setting: "HardnessType", values: ["Unbreakable"] },
  veryHard: { tone: "plain", setting: "HardnessType", values: ["HardnessLv3"] },
  breaksWithHits: { tone: "plain", setting: "HardnessType", values: ["HardnessLv2"] },
  breaksEasily: { tone: "plain", setting: "HardnessType", values: ["HardnessLv1", "Softest"] },
} as const satisfies Readonly<Record<string, TagRule>>;

export type MaterialTagName = keyof typeof RULES | "edible";

export interface MaterialTag {
  readonly name: MaterialTagName;
  readonly tone: TagTone;
}

const NAMES = Object.keys(RULES).filter((name): name is keyof typeof RULES => name in RULES);

export function materialTags({ edible, behaviour }: Pick<VoxelMaterialSheet, "edible" | "behaviour">): MaterialTag[] {
  return [...(edible ? [{ name: "edible", tone: "good" } as const] : []), ...NAMES.filter((name) => applies(RULES[name], behaviour)).map(tagOf)];
}

function tagOf(name: keyof typeof RULES): MaterialTag {
  return { name, tone: RULES[name].tone };
}

function applies({ setting, values }: TagRule, behaviour: Behaviour): boolean {
  const value = behaviour[setting] ?? USUAL_BEHAVIOUR[setting];
  return value !== undefined && values.includes(String(value));
}
