/**
 * A material of the game described for a person or an AI choosing it (its dominant colour, its
 * colour once broken, whether it breaks, is slippery, is eaten… "all the details that let the AI decide"):
 * the same words in the material window's sheet (editor/renderer/materialPicker.ts) and for the AI. Pure: it takes what
 * the game says of the material (core/voxel/voxelMaterials.ts) and its colour texture, decoded.
 *
 * Its colour is measured on its colour texture, times its tint, as the material window's picture draws it: the game's
 * own "AverageTextureValues" is often far from what is seen (most grasses near black).
 */

import { shownNumber } from "../../core/formats/numbers.ts";
import type { VoxelMaterialLook, VoxelMaterialPresets, VoxelMaterialSheet } from "../../core/voxel/voxelMaterialTypes.ts";
import type { DecodedTexture } from "./sceneData.ts";

/** A colour, sRGB, each channel 0 to 1. */
export type Rgb = readonly [number, number, number];

/**
 * A material's colour as it is seen: the mean of its colour texture times its tint; without a texture the game reads,
 * its "AverageTextureValues" times its tint; null when the game gives neither.
 */
export function materialColour(look: VoxelMaterialLook, texture: DecodedTexture | null): Rgb | null {
  const tint = look.tint ?? [1, 1, 1];
  if (texture !== null && texture.width * texture.height > 0) {
    const sum = [0, 0, 0];
    const count = texture.width * texture.height;
    for (let pixel = 0; pixel < count; pixel += 1) {
      for (let channel = 0; channel < 3; channel += 1) {
        sum[channel] = (sum[channel] ?? 0) + (texture.rgba[pixel * 4 + channel] ?? 0) / 255;
      }
    }
    return [((sum[0] ?? 0) / count) * tint[0], ((sum[1] ?? 0) / count) * tint[1], ((sum[2] ?? 0) / count) * tint[2]];
  }
  return look.average === null ? null : [look.average[0] * tint[0], look.average[1] * tint[1], look.average[2] * tint[2]];
}

/**
 * A colour is a grey when the spread between its strongest and weakest channel is below this share of the strongest
 * (relative, so that a very dark green is still green), or below `GREY_SPREAD_LEAST`.
 */
const GREY_SHARE = 0.18;
const GREY_SPREAD_LEAST = 0.015;

/** A colour in words: "Bright orange", "Very dark blue-green", "Grey"… (its hue, then how light and how vivid it is). */
export function colourName(rgb: Rgb): string {
  const [red, green, blue] = rgb.map((value) => Math.min(1, Math.max(0, value))) as [number, number, number];
  const high = Math.max(red, green, blue);
  const low = Math.min(red, green, blue);
  const spread = high - low;
  const lightness = (high + low) / 2;
  if (spread < GREY_SPREAD_LEAST || spread < GREY_SHARE * high) {
    return lightness < 0.12 ? "Black" : lightness < 0.3 ? "Dark grey" : lightness < 0.62 ? "Grey" : lightness < 0.85 ? "Light grey" : "White";
  }
  const saturation = spread / (1 - Math.abs(2 * lightness - 1));
  const hue = high === red ? (60 * ((green - blue) / spread) + 360) % 360 : high === green ? 60 * ((blue - red) / spread) + 120 : 60 * ((red - green) / spread) + 240;
  const warm = hue >= 15 && hue < 65;
  // The warm hues have names of their own when dark (brown) or pale (beige).
  if (warm && lightness < 0.4) {
    return lightness < 0.15 ? "Very dark brown" : lightness < 0.28 ? "Dark brown" : "Brown";
  }
  if (warm && lightness > 0.7 && saturation < 0.85) {
    return lightness > 0.85 ? "Light beige" : "Beige";
  }
  const name =
    hue < 15 || hue >= 335 ? "red" : hue < 40 ? "orange" : hue < 65 ? "yellow" : hue < 160 ? "green" : hue < 195 ? "blue-green" : hue < 255 ? "blue" : hue < 290 ? "purple" : lightness > 0.55 ? "pink" : "magenta";
  const shade =
    lightness < 0.15 ? "Very dark " : lightness < 0.3 ? "Dark " : lightness > 0.8 ? "Pale " : lightness > 0.65 ? "Light " : saturation > 0.7 && lightness > 0.4 ? "Bright " : "";
  const said = `${shade}${name}`;
  return said.charAt(0).toUpperCase() + said.slice(1);
}

/** A colour and its name. */
export interface NamedColour {
  readonly rgb: Rgb;
  readonly name: string;
}

export function namedColour(rgb: Rgb | null): NamedColour | null {
  return rgb === null ? null : { rgb, name: colourName(rgb) };
}

/** A material described: each line a fact in words, grouped by what it is about. */
export interface MaterialDescription {
  readonly material: string;
  /** Its type ("Rock", "Soil"…), or null. */
  readonly type: string | null;
  readonly colour: NamedColour | null;
  /** What shows where it is dug: the material under it (its name and colour), else a sentence. */
  readonly whenDug: { readonly material: string; readonly colour: NamedColour | null } | string;
  readonly edible: boolean;
  /** Whether and how it breaks, and what its chunks do. */
  readonly breaking: readonly string[];
  /** What DK can do on it (climb, slide, eat) and what thrown chunks do. */
  readonly dk: readonly string[];
  /** What it is made of and what it does with heat and electricity. */
  readonly feel: readonly string[];
  /** What hurts DK; empty: nothing. */
  readonly danger: readonly string[];
  /** The rest the game says (gold, and any setting not put in words yet: "Key: value"). */
  readonly other: readonly string[];
}

/** The type's settings that are not a behaviour: its look (smoothing, edges) and the game's own bookkeeping. */
const NOT_A_BEHAVIOUR = ["FlattenType", "DualContouringType", "EdgeType", "IsUnique", "IsEnableSuction", "FloatingType", "DefaultCrackTexture"];

/**
 * A material described, from its sheet, its colour and the colour of the material under it. Most meanings were seen in
 * game; the rest come from the settings' names.
 */
export function describeMaterial(sheet: VoxelMaterialSheet, colour: Rgb | null, inner: Rgb | null): MaterialDescription {
  const settings = sheet.behaviour;
  const used = new Set<string>(NOT_A_BEHAVIOUR);
  const group = (said: string[], key: string, words: Readonly<Record<string, string>>, otherwise?: string): void => {
    used.add(key);
    const value = settings[key];
    const line = value === undefined ? otherwise : words[String(value)];
    if (line === undefined && value !== undefined) {
      used.delete(key);
    } else if (line !== undefined && line !== "") {
      said.push(line);
    }
  };
  const unbreakable = settings["HardnessType"] === "Unbreakable";
  // No chunk to take or throw: unbreakable, no chunk can be pulled out, or it leaves none.
  const noChunks = unbreakable || settings["ShovelType"] === "Disable" || settings["FragmentType"] === "DisableForce";
  const breaking: string[] = [];
  group(
    breaking,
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
  );
  group(breaking, "ShovelType", { Disable: "DK cannot pull a chunk out of it" });
  group(breaking, "FloorCollapseType", { Collapse: "Gives way under DK; zebra DK runs across it before it breaks" });
  group(breaking, "ExplodeType", { Explode: "Explodes and breaks many materials around it (DK is safe)" });
  group(breaking, "MeltType", { Slug: "Melts away; its chunks destroy slime" });
  group(breaking, "FragmentType", { DisableForce: "Leaves no chunks" });
  used.add("DulationCount");
  const hits = settings["DulationCount"];
  if (typeof hits === "number" && !noChunks) {
    breaking.push(`Its chunks last ${hits} hit${hits === 1 ? "" : "s"}`);
  }
  const dk: string[] = [];
  const slip = settings["SlipType"];
  if (slip !== "SlipHard" && slip !== "InvalidCling" && settings["HardnessType"] !== "Softest") {
    dk.push("Can climb it");
  }
  group(dk, "SlipType", { Slip: "", SlipHard: "Slides down its walls: cannot climb them", NoSlip: "", InvalidCling: "Cannot cling to it" });
  group(dk, "FloorSlipType", { Slip: "Slippery top", Mud: "Its top slows DK down a lot", NoSlip: "" });
  group(dk, "CeilingClimbType", { Valid: "Can hang under it and move along" });
  group(dk, "PhysicsLayerFilter", { Overlap: "Goes through it" });
  group(dk, "BounceType", { Bounce: "Bounces on it, even when grabbing it" });
  if (sheet.edible) {
    dk.push(sheet.type === "Energy" ? "Eats it: refills the Bananza gauge" : sheet.type === "Healing" ? "Eats it: gets health back" : "Eats its chunks");
  }
  used.add("HealPoint");
  if (sheet.type === "Water") {
    dk.push("Opaque; DK shakes himself dry after going through; he swims only in a swim zone");
  }
  if (sheet.type === "Light") {
    dk.push("Its chunks melt away in DK's hands");
  }
  // Thrown chunks: what the material's own chunks do, and what happens to chunks thrown on it.
  const chunks: string[] = [];
  group(
    chunks,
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
  for (const line of chunks) {
    if (!noChunks || line.startsWith("Everything")) {
      dk.push(line);
    }
  }
  if (slip === "SlipHard" && settings["DynamicsMaterialName"] === "Metal") {
    dk.push("Chunks thrown on it break");
  }
  const feel: string[] = [];
  used.add("DynamicsMaterialName");
  const made = settings["DynamicsMaterialName"];
  if (typeof made === "string") {
    feel.push(made);
  }
  group(feel, "HeatType", { Normal: "", Cold: noChunks ? "Cold" : "Cold: its chunks turn lava into obsidian", Heat: "Hot: a cold chunk (snow) turns it into obsidian", InvalidHeat: "Heat does nothing to it" });
  if (sheet.type === "Ice") {
    feel.push("DK's bare feet feel the cold");
  }
  group(feel, "ElectroType", { Conductor: "Carries electricity", Insulator: "Stops electricity", Generator: "Gives electricity" });
  const danger: string[] = [];
  if (settings["HeatType"] === "Heat") {
    danger.push("Burns DK when he hits or touches it");
  }
  if (settings["ElectroType"] === "Generator") {
    danger.push("Shocks DK; drains his health fast while he stands on it");
  }
  group(danger, "NeedleType", { Needle: "Spiky: hurts DK when he hits or touches it", Poison: "Poisonous", Death: "Deadly: kills DK at once, whatever his health" });
  const other: string[] = [];
  if (settings["ExplodeType"] === "ExplodeGold") {
    used.add("ExplodeType");
    other.push("Its chunks burst into gold when they hit something");
  }
  group(other, "MoneyType", { Many: "Gives a lot of gold", Few: "Gives a little gold" });
  for (const [key, value] of Object.entries(settings)) {
    if (!used.has(key)) {
      other.push(`${key}: ${typeof value === "number" ? shownNumber(value) : String(value)}`);
    }
  }
  return {
    material: sheet.material,
    type: sheet.type,
    colour: namedColour(colour),
    whenDug: unbreakable ? "Cannot be broken" : sheet.innerMaterial === null ? "No other material under it" : { material: sheet.innerMaterial, colour: namedColour(inner) },
    edible: sheet.edible,
    breaking,
    dk,
    feel,
    danger,
    other,
  };
}

/** The game's preset every palette falls back on for the types it does not list. */
const GAME_DEFAULT_PALETTE = "Default";

/** A palette's slots, with the types it does not list taken from the game's default preset. */
export function paletteSlots(palettes: VoxelMaterialPresets, palette: string): { slot: string; type: string; material: string }[] {
  const types = new Map(Object.entries(palettes[GAME_DEFAULT_PALETTE] ?? {}));
  for (const [type, list] of Object.entries(palettes[palette] ?? {})) {
    types.set(type, list);
  }
  return [...types]
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([type, list]) => list.map((material, index) => ({ slot: `${type}_Type_${String(index).padStart(2, "0")}`, type, material })));
}

/** The game material a slot is in a palette, or null. */
export function materialOfSlot(palettes: VoxelMaterialPresets, palette: string, slot: string): string | null {
  return paletteSlots(palettes, palette).find((entry) => entry.slot === slot)?.material ?? null;
}
