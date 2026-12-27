/**
 * Describes a material of the game in words, for the person or the AI who chooses it: its colour, how it breaks, what
 * DK can do on it, and what hurts him.
 */

import { shownNumber } from "../../../core/formats/numbers.ts";
import type { VoxelMaterialLook, VoxelMaterialSheet } from "../../../core/voxel/materials/materialTypes.ts";
import type { DecodedTexture } from "../gameModels/modelTypes.ts";
import { materialColour, type NamedColour, namedColour, type Rgb } from "./materialColour.ts";
import {
  BREAKING_WORDS,
  CHUNK_WORDS,
  DANGER_WORDS,
  ELECTRICITY_WORDS,
  GOLD_WORDS,
  hasNoWords,
  HEAT_WORDS,
  MOVE_WORDS,
  type SettingWords,
} from "./materialWords.ts";

/** Each line is one fact. */
export interface MaterialDescription {
  readonly material: string;
  /** Such as "Rock". Null: the game gives none. */
  readonly type: string | null;
  readonly colour: NamedColour | null;
  /** The material that shows where DK digs, or a sentence. */
  readonly whenDug: { readonly material: string; readonly colour: NamedColour | null } | string;
  readonly edible: boolean;
  readonly breaking: readonly string[];
  /** What DK can do on it, and what its chunks do when he throws them. */
  readonly dk: readonly string[];
  /** What it is made of, and what it does with heat and electricity. */
  readonly feel: readonly string[];
  /** What hurts DK. Empty: nothing. */
  readonly danger: readonly string[];
  /** Its gold, and each setting that has no words yet: "Name: value". */
  readonly other: readonly string[];
}

type Settings = VoxelMaterialSheet["behaviour"];

/** `inner` is the colour of the material under this one. */
export function describeMaterial(sheet: VoxelMaterialSheet, colour: Rgb | null, inner: Rgb | null): MaterialDescription {
  const { material, type, edible, behaviour } = sheet;
  return {
    material,
    type,
    colour: namedColour(colour),
    whenDug: whenDug(sheet, inner),
    edible,
    breaking: breakingLines(behaviour),
    dk: playerLines(sheet),
    feel: feelLines(sheet),
    danger: dangerLines(behaviour),
    other: otherLines(behaviour),
  };
}

function linesOf(settings: Settings, words: readonly SettingWords[]): string[] {
  return words.flatMap(({ setting, words: meanings, otherwise }) => {
    const value = settings[setting];
    const line = value === undefined ? otherwise : (meanings.get(String(value)) ?? "");
    return line === "" ? [] : [line];
  });
}

/** `line` alone when it is true, or nothing. */
function lineWhen(isTrue: boolean, line: string): string[] {
  return isTrue ? [line] : [];
}

function isUnbreakable(settings: Settings): boolean {
  return settings["HardnessType"] === "Unbreakable";
}

/** Whether DK can never take or throw a chunk of the material. */
function hasNoChunks(settings: Settings): boolean {
  return isUnbreakable(settings) || settings["ShovelType"] === "Disable" || settings["FragmentType"] === "DisableForce";
}

function whenDug({ innerMaterial, behaviour }: VoxelMaterialSheet, inner: Rgb | null): MaterialDescription["whenDug"] {
  if (isUnbreakable(behaviour)) {
    return "Cannot be broken";
  }
  return innerMaterial === null ? "No other material under it" : { material: innerMaterial, colour: namedColour(inner) };
}

function breakingLines(settings: Settings): string[] {
  const hits = settings["DulationCount"];
  const isCounted = typeof hits === "number" && !hasNoChunks(settings);
  return [...linesOf(settings, BREAKING_WORDS), ...lineWhen(isCounted, `Its chunks last ${hits} hit${hits === 1 ? "" : "s"}`)];
}

function playerLines({ type, edible, behaviour }: VoxelMaterialSheet): string[] {
  const { SlipType: slip, StickType: stick } = behaviour;
  const canClimb = slip !== "SlipHard" && slip !== "InvalidCling" && behaviour["HardnessType"] !== "Softest";
  // "StickBoth" is about the chunks of the other materials, so it counts even when this one has none.
  const tellsChunks = !hasNoChunks(behaviour) || stick === "StickBoth";
  return [
    ...lineWhen(canClimb, "Can climb it"),
    ...linesOf(behaviour, MOVE_WORDS),
    ...lineWhen(edible, eatingLine(type)),
    ...lineWhen(type === "Water", "Opaque; DK shakes himself dry after going through; he swims only in a swim zone"),
    ...lineWhen(type === "Light", "Its chunks melt away in DK's hands"),
    ...(tellsChunks ? linesOf(behaviour, [CHUNK_WORDS]) : []),
    ...lineWhen(slip === "SlipHard" && behaviour["DynamicsMaterialName"] === "Metal", "Chunks thrown on it break"),
  ];
}

function eatingLine(type: string | null): string {
  switch (type) {
    case "Energy":
      return "Eats it: refills the Bananza gauge";
    case "Healing":
      return "Eats it: gets health back";
    default:
      return "Eats its chunks";
  }
}

function feelLines({ type, behaviour }: VoxelMaterialSheet): string[] {
  const madeOf = behaviour["DynamicsMaterialName"];
  const isColdWithoutChunks = behaviour["HeatType"] === "Cold" && hasNoChunks(behaviour);
  return [
    ...(typeof madeOf === "string" ? [madeOf] : []),
    ...(isColdWithoutChunks ? ["Cold"] : linesOf(behaviour, [HEAT_WORDS])),
    ...lineWhen(type === "Ice", "DK's bare feet feel the cold"),
    ...linesOf(behaviour, [ELECTRICITY_WORDS]),
  ];
}

function dangerLines(settings: Settings): string[] {
  return [
    ...lineWhen(settings["HeatType"] === "Heat", "Burns DK when he hits or touches it"),
    ...lineWhen(settings["ElectroType"] === "Generator", "Shocks DK; drains his health fast while he stands on it"),
    ...linesOf(settings, [DANGER_WORDS]),
  ];
}

function otherLines(settings: Settings): string[] {
  const unknown = Object.entries(settings).filter(([setting, value]) => hasNoWords(setting, value));
  return [
    ...linesOf(settings, GOLD_WORDS),
    ...unknown.map(([setting, value]) => `${setting}: ${typeof value === "number" ? shownNumber(value) : String(value)}`),
  ];
}

// ---------- From the files of the game ----------

/** Reads what the game says of a material. */
export interface MaterialFiles {
  look(material: string): Promise<VoxelMaterialLook>;
  sheet(material: string): Promise<VoxelMaterialSheet>;
  texture(name: string): Promise<DecodedTexture | null>;
}

/** The colours that were already measured, by material. Null: the game does not give the colour. */
export type MeasuredColours = Map<string, Promise<Rgb | null>>;

/** The sheet of a material, and its description. A material without a sheet is refused. */
export async function describedMaterial(
  files: MaterialFiles,
  material: string,
  colours: MeasuredColours,
): Promise<{ readonly sheet: VoxelMaterialSheet; readonly description: MaterialDescription }> {
  const [sheet, colour] = await Promise.all([files.sheet(material), measuredColour(files, material, colours)]);
  const inner = sheet.innerMaterial === null ? null : await measuredColour(files, sheet.innerMaterial, colours);
  return { sheet, description: describeMaterial(sheet, colour, inner) };
}

function measuredColour(files: MaterialFiles, material: string, colours: MeasuredColours): Promise<Rgb | null> {
  const known = colours.get(material);
  if (known !== undefined) {
    return known;
  }
  const measured = measureColour(files, material).catch(() => null);
  colours.set(material, measured);
  return measured;
}

async function measureColour(files: MaterialFiles, material: string): Promise<Rgb | null> {
  const look = await files.look(material);
  return materialColour(look, look.texture === null ? null : await files.texture(look.texture));
}
