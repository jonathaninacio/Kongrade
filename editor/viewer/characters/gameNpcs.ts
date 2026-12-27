/**
 * Reads a character of the category "NPCs" of the catalogue from the game of the user.
 *
 * Its card is like the one of a captured element, but the character has no links: a copy with the links of the original
 * could change the original.
 */

import { type GameFileSource, openStageMap, stageMapGamePath } from "../../../core/maps/stageMapFile.ts";
import { actorPackGamePath } from "../../../core/patcher/actors/gameActor.ts";
import type { CatalogueAsset } from "../catalogue/capturedAsset.ts";
import { NO_RESOURCES } from "../gameMap/captureResourceTypes.ts";
import { linkNamesOf, placementOf, textIn, writtenFieldsOf } from "../gameMap/objectFields.ts";
import { type PlacedObject, placedObjectsOf } from "../gameMap/sceneObjects.ts";
import { existingLines, linesWithNames, namesInFields, namesInPack, readPreloadList } from "../gameMap/usedNames.ts";
import { readActorPack } from "../gameModels/actorSettings.ts";
import { isVoxelNpcPack, voxelNpcBody } from "../gameModels/voxelNpcBody.ts";
import { GAME_NPCS, type GameNpc, gameNpcKey, type GameNpcPlacement, type NpcBody } from "./gameNpcList.ts";

/**
 * Null: the game of the user does not have this character. DK Island and its characters are sold apart. `modelOf` gives
 * the name of the 3D model of an actor.
 */
export function readGameNpc(source: GameFileSource, unit: string, modelOf: (actor: string) => string | null): GameNpc | null {
  const npc = GAME_NPCS.find((candidate) => candidate.unit === unit);
  if (npc === undefined) {
    throw new Error(`"${unit}" is not a character of the NPCs category.`);
  }
  const placed = source.has(stageMapGamePath(npc.map)) && source.has(actorPackGamePath(unit)) ? placedNpc(source, npc) : undefined;
  return placed === undefined ? null : { asset: assetOf(source, npc, placed, modelOf(unit)), body: bodyOf(source, npc) };
}

function placedNpc(source: GameFileSource, { map, scenario, id, unit }: GameNpcPlacement): PlacedObject | undefined {
  const data = openStageMap(source, map).scenarios[scenario - 1];
  return data === undefined ? undefined : placedObjectsOf(data).find((placed) => placed.id === id && textIn(placed.object, "UnitConfigName") === unit);
}

function assetOf(source: GameFileSource, npc: GameNpcPlacement, { id, list, object }: PlacedObject, modelName: string | null): CatalogueAsset {
  const { unit, name, map, scenario, preloadMap = map } = npc;
  const names = [unit, ...namesInPack(source, unit), ...namesInFields(object)];
  const lines = linesWithNames(readPreloadList(source, preloadMap, scenario), names, preloadMap);
  return {
    key: gameNpcKey(unit),
    stage: map,
    scenario,
    element: {
      id,
      list,
      className: textIn(object, "ParameterClassName") ?? "",
      unitName: unit,
      label: name,
      ...placementOf(object),
      modelName,
      links: [],
      fields: writtenFieldsOf(object),
    },
    parts: [],
    withDependencies: false,
    dependencies: [],
    linkedTargets: [],
    switches: [],
    missingTargets: [],
    picture: null,
    resources: { ...NO_RESOURCES, preloadPaths: existingLines(source, lines) },
    objects: null,
    capturedAt: "",
    category: null,
    leftOutLinks: linkNamesOf(object),
  };
}

/** Null: the character is not made of voxels. */
function bodyOf(source: GameFileSource, { unit, map }: GameNpcPlacement): NpcBody | null {
  const files = readActorPack(source, unit);
  return files !== null && isVoxelNpcPack(files) ? voxelNpcBody(source, files, map) : null;
}
