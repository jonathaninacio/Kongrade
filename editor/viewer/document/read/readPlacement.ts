/**
 * Reads an element of a mod.
 */

import type { JsonValue } from "../../../../core/formats/json.ts";
import { fieldsOf, filledTextUpTo, type JsonFields, numberIn, readThreeNumbers, tableOf, wholeNumberIn } from "../../../../core/formats/jsonReaders.ts";
import { withoutUndefined } from "../../../../core/objects.ts";
import { readBarrel } from "../../blocks/barrel/readBarrel.ts";
import { WORLD_RESET_KEY, WORLD_RESET_NAME } from "../../blocks/blockKeys.ts";
import { DIG_DEPTH_MAX, OLD_PIECE_CELL_SIZES, PIECE_CELL_SIZES, PRIORITY_RANGE } from "../../blocks/pieceCells.ts";
import { readRegion } from "../../blocks/region/readRegion.ts";
import { isOldWorldResetName, isWorldResetKey } from "../../mood/worldMood.ts";
import { readScript } from "../../scripts/readScript.ts";
import { readDialogue } from "../../texts/dialogue/readDialogue.ts";
import { readGameName } from "../../texts/gameName.ts";
import { ELEMENT_NAME_MAX, elementName } from "../elementNames.ts";
import type { ModPlacement } from "../modDocument.ts";
import { readId, readMaterials, readPalette, readTransform } from "./commonReaders.ts";
import { readCustomRain } from "./readCustomRain.ts";
import { readIntroCameras, readOldIntroFraming } from "./readIntroCameras.ts";
import { readVoxelSolid } from "./readVoxelSolid.ts";
import { readWater } from "./readWater.ts";
import { readWorldMood } from "./readWorldMood.ts";

const ASSET_KEY_MAX = 1000;
const LABEL_MAX = 500;
const SWITCH_SLOT_MAX = 200;
/** The highest place in a list of what a character does while it waits. The longest list of the game has 16 places. */
const WAIT_ANIM_MAX = 255;

export function readPlacement(value: JsonValue | undefined, where: string): ModPlacement {
  const fields = fieldsOf(value, where);
  const { read, readIfGiven } = fields;
  const group = readIfGiven("group", readGroupName);
  return withoutUndefined({
    id: read("id", readId),
    ...readKeyAndName(fields),
    position: read("position", readThreeNumbers),
    // The first sessions could not turn nor stretch an element.
    rotation: readIfGiven("rotation", readThreeNumbers) ?? [0, 0, 0],
    scale: readIfGiven("scale", readThreeNumbers) ?? [1, 1, 1],
    pinned: isTrue(fields, "pinned") ?? false,
    group,
    baked: group === undefined ? undefined : isTrue(fields, "baked"),
    switchLinks: readIfGiven("switchLinks", tableOf(filledTextUpTo(SWITCH_SLOT_MAX), readId, "an object (slot → switch id)")),
    ...readCopySettings(fields),
    ...readPieceSettings(fields),
    ...readBlockSettings(fields),
  });
}

/** The block of the mood had another key and another name in older sessions. */
function readKeyAndName({ read }: JsonFields): Pick<ModPlacement, "assetKey" | "label"> {
  const assetKey = read("assetKey", filledTextUpTo(ASSET_KEY_MAX));
  const label = read("label", filledTextUpTo(LABEL_MAX));
  return isWorldResetKey(assetKey) ? { assetKey: WORLD_RESET_KEY, label: isOldWorldResetName(label) ? WORLD_RESET_NAME : label } : { assetKey, label };
}

function readCopySettings({ readIfGiven }: JsonFields): Partial<ModPlacement> {
  return {
    element: readIfGiven("element", readId),
    dialogue: readIfGiven("dialogue", readDialogue),
    waitAnim: readIfGiven("waitAnim", wholeNumberIn([0, WAIT_ANIM_MAX])),
    bananaName: readIfGiven("bananaName", readGameName),
    checkpointName: readIfGiven("checkpointName", readGameName),
    priority: readIfGiven("priority", wholeNumberIn(PRIORITY_RANGE)),
    digDepths: readIfGiven("digDepths", tableOf(readId, readDigDepth, "an object (rain element Id → metres)")),
  };
}

function readPieceSettings(fields: JsonFields): Partial<ModPlacement> {
  const { readIfGiven } = fields;
  return {
    cellSize: readIfGiven("cellSize", readCellSize),
    materials: readIfGiven("materials", readMaterials),
    palette: readIfGiven("palette", readPalette),
    notAffectedByRain: isTrue(fields, "notAffectedByRain"),
  };
}

function readBlockSettings(fields: JsonFields): Partial<ModPlacement> {
  const { readIfGiven } = fields;
  return {
    solid: readIfGiven("solid", readVoxelSolid),
    customRain: readIfGiven("customRain", readCustomRain),
    water: readIfGiven("water", readWater),
    worldReset: readIfGiven("worldReset", readWorldMood),
    script: readIfGiven("script", readScript),
    region: readIfGiven("region", readRegion),
    barrel: readIfGiven("barrel", readBarrel),
    target: readIfGiven("target", readTransform),
    lookAt: readIfGiven("lookAt", readThreeNumbers),
    introCameras: readIfGiven("introCameras", readIntroCameras) ?? readIfGiven("introFraming", readOldIntroFraming),
    sameAsIntro: isTrue(fields, "sameAsIntro"),
  };
}

/** For a choice that a session only has when it is made. */
function isTrue({ read }: JsonFields, name: string): true | undefined {
  return read(name, (value) => (value === true ? true : undefined));
}

/** Older sessions can have sizes that Kongrade does not offer any more. */
export function readCellSize(value: JsonValue | undefined, where: string): number {
  const size = typeof value === "number" ? (OLD_PIECE_CELL_SIZES.get(value) ?? value) : undefined;
  if (size === undefined || !PIECE_CELL_SIZES.includes(size)) {
    throw new Error(`${where} must be one of ${PIECE_CELL_SIZES.join(", ")}.`);
  }
  return size;
}

function readDigDepth(value: JsonValue | undefined, where: string): number {
  const depth = numberIn([0, DIG_DEPTH_MAX])(value, where);
  if (depth === 0) {
    throw new Error(`${where} must be above 0.`);
  }
  return depth;
}

function readGroupName(value: JsonValue | undefined, where: string): string {
  if (typeof value !== "string" || elementName(value) !== value) {
    throw new Error(`${where} must be a group's name, such as "Group001", of ${ELEMENT_NAME_MAX} characters at most.`);
  }
  return value;
}
