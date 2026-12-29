/**
 * The mod as its scripts see it: the elements they can name, the bananas they count, and the place where they happen.
 */

import { type AxisIndex, vectorFrom } from "../../../core/geometry/vector3.ts";
import { bakedGroupOf } from "../bake/bakedGroups.ts";
import { isTriggerArea, triggerAreaSeed } from "../blocks/triggerArea.ts";
import { isVoxelSolid, voxelSolidOf } from "../blocks/voxelSolid.ts";
import type { CatalogueAsset } from "../catalogue/capturedAsset.ts";
import { isModelPlacement } from "../document/importedModel.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { playsSceneOnce, sceneForGame, scriptsOfTalk, shotOfScript, talkStarting } from "../scripts/sceneOfScript.ts";
import { isScriptBlock, scriptOf } from "../scripts/scriptBlock.ts";
import { scriptSeconds } from "../scripts/scriptTimes.ts";
import { isBananaUnit } from "../texts/bananaName.ts";
import { copySeed, givenBananaSeed, solidSeed } from "./exportNames.ts";
import type { AssetOfPlacement } from "./exportTypes.ts";
import { comesBackOnceBeaten, kindOfClass } from "./scripts/objectClasses.ts";
import type { PlayedScene, ScriptBlockInput, ScriptedMod, ScriptWorld } from "./scripts/scriptRun.ts";
import { countsAsBanana, type ScriptTarget, type ScriptTargetKind } from "./scripts/scriptTarget.ts";

/** How far around its elements the player can go, in metres. */
const WORLD_MARGIN = 200;

/** The link that holds the banana of a character. */
const GIVEN_BANANA_LINK = "BananamondSub";

type Elements = Pick<ModDocument, "placements">;

export function scriptedModOf(document: ModDocument, assetOf: AssetOfPlacement): ScriptedMod {
  return {
    blocks: document.placements.filter(isScriptBlock).map((block) => withCamera(document, block)),
    targetOf: (id) => scriptTargetOf(document, assetOf, id),
    bananas: bananasOf(document, assetOf),
    scenes: scenesOf(document),
    world: worldOf(document),
  };
}

/** What an element is for the scripts. Null when no script can use it. */
export function scriptTargetOf(document: Elements, assetOf: AssetOfPlacement, id: string): ScriptTarget | null {
  const placement = document.placements.find((candidate) => candidate.id === id);
  if (placement === undefined) {
    return null;
  }
  if (isVoxelSolid(placement)) {
    return solidTarget(document, placement);
  }
  if (isTriggerArea(placement)) {
    return { seed: triggerAreaSeed(placement), kind: "area", label: placement.label };
  }
  const isCopyOfGame = !placement.assetKey.startsWith("builtin:") && !isModelPlacement(placement);
  const asset = isCopyOfGame ? assetOf(placement) : undefined;
  return asset === undefined ? null : copyTarget(placement, asset);
}

/** A Write block. When it is baked with others, they are all one piece, and that piece is the target. */
function solidTarget({ placements }: Elements, block: ModPlacement): ScriptTarget | null {
  if (voxelSolidOf(block).effect !== "write") {
    return null;
  }
  const group = bakedGroupOf(placements, block.id);
  return { seed: solidSeed(group?.members[0]?.id ?? block.id), kind: "solid", label: group?.name ?? block.label };
}

function copyTarget(placement: ModPlacement, asset: CatalogueAsset): ScriptTarget {
  const { element, leftOutLinks = [] } = asset;
  const kind = copyKind(placement, asset);
  // A character that still holds a banana of the game gives that one, and no script can count it.
  const holdsGameBanana = element.links.some(({ name }) => name === GIVEN_BANANA_LINK) && !leftOutLinks.includes(GIVEN_BANANA_LINK);
  return {
    seed: copySeed(placement, element.id),
    kind,
    label: placement.label,
    at: placement.position,
    camera: element.list === "AreaList" && element.unitName.includes("Camera") ? true : undefined,
    gives: kind === "giver" && !holdsGameBanana ? givenBananaSeed(placement) : undefined,
    comesBack: (kind === "enemy" || kind === "placedEnemy") && comesBackOnceBeaten(element.className) ? true : undefined,
  };
}

function copyKind({ dialogue }: ModPlacement, { element }: CatalogueAsset): ScriptTargetKind {
  if (dialogue !== undefined) {
    return dialogue.kind === "banana" ? "giver" : "npc";
  }
  if (element.list !== "ObjectList") {
    return "copy";
  }
  return isBananaUnit(element.unitName) ? "banana" : kindOfClass(element.className);
}

/** The ids of the bananas of the mod that a script can count. */
export function bananasOf(document: Elements, assetOf: AssetOfPlacement): string[] {
  return document.placements.filter(({ id }) => countsAsBanana(scriptTargetOf(document, assetOf, id))).map(({ id }) => id);
}

/** The scenes that play once. The save remembers the ones whose scripts it remembers. */
function scenesOf(document: ModDocument): PlayedScene[] {
  const characters = document.placements.filter((placement) => playsSceneOnce(document, placement));
  return characters.map(({ id }) => ({ character: id, remembered: scriptsOfTalk(document, id).every((block) => scriptOf(block).remembered) }));
}

/** A Script block with its camera. When the conversation of a character shows that camera, the script does not. */
function withCamera(document: ModDocument, block: ModPlacement): ScriptBlockInput {
  const script = scriptOf(block);
  const isShownByTalk = talkStarting(document, script) !== undefined;
  const shows = isShownByTalk ? null : sceneForGame(document, shotOfScript(document, block.id), scriptSeconds(script));
  return shows === null ? block : { ...block, shows };
}

/** A box that the player never leaves. */
function worldOf(document: ModDocument): ScriptWorld {
  const places = document.placements.map(({ position }) => position);
  if (document.kind === "sublayer") {
    places.push(document.arrival.position);
  }
  const alongAxis = (axis: AxisIndex): readonly number[] => places.map((place) => place[axis]);
  const low = vectorFrom((axis) => Math.min(...alongAxis(axis)) - WORLD_MARGIN);
  const high = vectorFrom((axis) => Math.max(...alongAxis(axis)) + WORLD_MARGIN);
  return {
    center: vectorFrom((axis) => (low[axis] + high[axis]) / 2),
    size: vectorFrom((axis) => Math.round(high[axis] - low[axis])),
  };
}
