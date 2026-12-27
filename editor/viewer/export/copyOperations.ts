/**
 * The copies of the objects of the game: every element of a copy, where Create shows it.
 */

import { copyOfGameObject } from "../../../core/bnzon/writtenCopies.ts";
import type { WrittenAddBanana, WrittenCopyObject, WrittenOperation } from "../../../core/bnzon/writtenOperations.ts";
import type { CapturedElement } from "../catalogue/capturedAsset.ts";
import { elementTransform } from "../document/placementAsset.ts";
import { rainOf } from "../rain/rainOrder.ts";
import { isBananaUnit } from "../texts/bananaName.ts";
import { DIALOGUE_EVENT_FILES } from "../texts/dialogue/dialogueKinds.ts";
import { copiedElements, type GameCopy, leftOutLinks, ownElements } from "./copiesOfMod.ts";
import { copySeed, shownName } from "./exportNames.ts";
import type { PatchDraft } from "./patchDraft.ts";
import { derivedPiece, isVoxelPiece } from "./pieceOperations.ts";
import { talkingCharacter, talkOfCharacter } from "./talkOperations.ts";
import { isWaterVoxelPiece } from "./waterOperations.ts";
import { changedFields, chosenSettings, isSameVector, rotateFields, scaleFields } from "./writtenPlaces.ts";

/** Everything that a copy of something of the game adds to the map. */
export function gameCopy(draft: PatchDraft, copy: GameCopy): WrittenOperation[] {
  const { placement, asset } = copy;
  const talk = talkOfCharacter(draft, placement);
  const special: WrittenOperation[] = [];
  const copied: CapturedElement[] = [];
  copiedElements(asset).forEach((element, index) => {
    const isOwn = index < ownElements(asset).length;
    if (isOwn && rainOf(element, asset.element, placement) !== null) {
      // The game never paints the pieces of a mod: the rain is painted on them when they are made (pieceOperations.ts).
      return;
    }
    if (isOwn && isVoxelPiece(element)) {
      special.push(derivedPiece(draft, copy, element, index));
    } else if (element === asset.element && talk !== null && placement.dialogue !== undefined) {
      special.push(...talkingCharacter(draft, copy, placement.dialogue, talk));
    } else {
      copied.push(element);
    }
  });
  draft.needsLoaded(asset.resources?.preloadPaths ?? []);
  return [...special, ...plainCopies(draft, copy, copied)];
}

/** The copies of the elements that are only moved, turned and sized. */
function plainCopies(draft: PatchDraft, copy: GameCopy, elements: readonly CapturedElement[]): WrittenOperation[] {
  const { asset } = copy;
  const copiedIds = new Set(elements.map((element) => element.id));
  const isNewBanana = draft.isSublayer && asset.element.list === "ObjectList" && isBananaUnit(asset.element.unitName);
  return copyOrder(elements).map((element) => {
    const linkIdSeeds = linkSeeds(copy, element, copiedIds);
    return isNewBanana && element === asset.element ? bananaCopy(draft, copy, linkIdSeeds) : objectCopy(draft, copy, element, linkIdSeeds);
  });
}

/**
 * The elements in the order that the patcher needs: an element after the ones its links lead to. The game keeps the
 * target of a link inside the link, so the target must be copied first. Elements that lead to each other keep their
 * order.
 */
function copyOrder(elements: readonly CapturedElement[]): CapturedElement[] {
  const byId = new Map(elements.map((element) => [element.id, element]));
  const ordered = new Set<CapturedElement>();
  const visited = new Set<string>();
  const visit = (element: CapturedElement): void => {
    if (visited.has(element.id)) {
      return;
    }
    visited.add(element.id);
    for (const { targetId } of element.links) {
      const target = byId.get(targetId);
      if (target !== undefined) {
        visit(target);
      }
    }
    ordered.add(element);
  };
  elements.forEach(visit);
  return [...ordered];
}

/** The links of an element that lead to other elements of the copy: they must lead to their copies. */
function linkSeeds({ placement }: GameCopy, element: CapturedElement, copiedIds: ReadonlySet<string>): Readonly<Record<string, string>> | undefined {
  const seeds = new Map<string, string>();
  const countOfName = new Map<string, number>();
  for (const { name, targetId } of element.links) {
    const index = countOfName.get(name) ?? 0;
    countOfName.set(name, index + 1);
    if (copiedIds.has(targetId)) {
      seeds.set(`Links.${name}.${index}`, copySeed(placement, targetId));
    }
  }
  return seeds.size === 0 ? undefined : Object.fromEntries(seeds);
}

/** A banana of the game becomes a new banana of the floor, with a name of its own. */
function bananaCopy(draft: PatchDraft, { placement, asset }: GameCopy, linkIdSeeds: WrittenAddBanana["linkIdSeeds"]): WrittenAddBanana {
  const { element, stage } = asset;
  const shown = elementTransform(placement, element, element);
  return {
    operation: "addBanana",
    fromMap: stage,
    copyOf: element.id,
    idSeed: copySeed(placement, element.id),
    linkIdSeeds,
    moveTo: draft.point(shown.position),
    ...shownName(placement, placement.bananaName?.texts ?? {}, "Banana"),
    saveData: true,
    set: {
      // The turn is always written: the patcher turns the banana with its sublayer.
      ...rotateFields(shown.rotation),
      ...(isSameVector(shown.scale, element.scale) ? {} : scaleFields(shown.scale)),
      ...chosenSettings(placement),
    },
  };
}

function objectCopy(draft: PatchDraft, copy: GameCopy, element: CapturedElement, linkIdSeeds: WrittenCopyObject["linkIdSeeds"]): WrittenCopyObject {
  const { placement, asset } = copy;
  const isFirst = element === asset.element;
  const shown = elementTransform(placement, asset.element, element);
  const original = { map: asset.stage, scenario: asset.scenario, list: element.list, id: element.id };
  const fields = {
    ...(isSameVector(shown.rotation, element.rotation) ? {} : rotateFields(shown.rotation)),
    ...(isSameVector(shown.scale, element.scale) ? {} : scaleFields(shown.scale)),
    ...(isFirst ? chosenSettings(placement) : {}),
    ...(isFirst && playsGameStory(copy) ? { EventFileParamPath: DIALOGUE_EVENT_FILES.balloon ?? undefined } : {}),
  };
  return {
    ...copyOfGameObject(original, draft.toMap, copySeed(placement, element.id), draft.point(shown.position), {}),
    remove: leftOutLinks(asset, element),
    linkIdSeeds,
    set: changedFields(fields),
    // A water piece keeps the palette of its map: the other palettes have no water.
    palette: isWaterVoxelPiece(element) ? (placement.palette ?? draft.paletteOf(asset, element)) : undefined,
    checkpointName: isFirst && placement.checkpointName !== undefined ? shownName(placement, placement.checkpointName.texts, "Checkpoint") : undefined,
  };
}

/**
 * Whether a copy would play a scene of the game's own story. This only happens with a character of the "NPCs" category,
 * which goes without the links of the game. Without lines of its own, it gets the simplest dialogue instead.
 */
function playsGameStory({ asset }: GameCopy): boolean {
  return asset.leftOutLinks !== undefined && asset.element.fields["EventFileParamPath"] !== DIALOGUE_EVENT_FILES.balloon;
}
