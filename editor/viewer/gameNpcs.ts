/**
 * A character of the catalogue's "NPCs" category (editor/viewer/gameNpcList.ts) read from the user's game, as a captured
 * asset: its own data without the game's links (its copies go without them: `leftOutLinks`), and its preload lines.
 */

import { encodeTaggedValue } from "../../core/bnzon/taggedValue.ts";
import { isBymlArray, isBymlHash, type BymlHash } from "../../core/formats/byml/bymlTypes.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { openStageMap, type GameFileSource } from "../../core/maps/stageMapFile.ts";
import type { CatalogueAsset } from "./assetCatalogue.ts";
import { actorPackNames, fieldNames, preloadLines, preloadLinesOf } from "./captureResources.ts";
import { GAME_NPCS, gameNpcKey, type GameNpc, type GameNpcPlacement, type NpcBody } from "./gameNpcList.ts";
import type { Vec3 } from "./sceneData.ts";
import { isVoxelNpcPack, voxelNpcBody } from "./voxelNpcModel.ts";

function textOf(object: BymlHash, key: string): string {
  const value = object.entries.get(key);
  return typeof value === "string" ? value : "";
}

function vectorOf(object: BymlHash, key: string, fallback: Vec3): Vec3 {
  const value = object.entries.get(key);
  if (!isBymlHash(value)) {
    return fallback;
  }
  const axis = (name: string): number => {
    const item = value.entries.get(name);
    const tagged = item === undefined ? 0 : encodeTaggedValue(item);
    return Number(typeof tagged === "object" && tagged !== null ? Object.values(tagged)[0] : tagged) || 0;
  };
  return [axis("X"), axis("Y"), axis("Z")];
}

/** The placement of an Id in a scenario of a map, and the list that holds it. */
function placedIn(source: GameFileSource, npc: GameNpcPlacement): { list: string; object: BymlHash } | null {
  const scenario = openStageMap(source, npc.map).scenarios[npc.scenario - 1];
  for (const [list, items] of scenario?.entries ?? []) {
    for (const item of isBymlArray(items) ? items.items : []) {
      if (isBymlHash(item) && item.entries.get("Id") === npc.id) {
        return { list, object: item };
      }
    }
  }
  return null;
}

/** A voxel NPC's body, or null for an actor that is not one. */
function bodyOf(source: GameFileSource, npc: GameNpcPlacement): NpcBody | null {
  const files = readSarc(source.readFile(`Pack/Actor/${npc.unit}.pack.zs`)).files;
  return isVoxelNpcPack(files) ? voxelNpcBody(source, files, npc.map) : null;
}

/**
 * Reads the game NPC of this actor; null when the user's game has no such character (DK Island is in the game's add-on
 * content). `modelOf` gives the model of an actor, as View finds it.
 */
export function readGameNpc(source: GameFileSource, unit: string, modelOf: (actor: string) => string | null): GameNpc | null {
  const npc = GAME_NPCS.find((candidate) => candidate.unit === unit);
  if (npc === undefined) {
    throw new Error(`"${unit}" is not a character of the NPCs category.`);
  }
  if (!source.has(`StageData/${npc.map}.alsarc.zs`) || !source.has(`Pack/Actor/${unit}.pack.zs`)) {
    return null;
  }
  const placed = placedIn(source, npc);
  if (placed === null || textOf(placed.object, "UnitConfigName") !== unit) {
    return null;
  }
  const { list, object } = placed;
  const links = object.entries.get("Links");
  const fields = Object.fromEntries([...object.entries].filter(([key]) => key !== "Links").map(([key, value]) => [key, encodeTaggedValue(value)]));
  const listMap = npc.preloadMap ?? npc.map;
  const names = [unit, ...actorPackNames(source, unit), ...fieldNames(object)];
  // A preload list can name a file the game does not have: the patcher refuses such a line.
  const preloadPaths = preloadLinesOf(preloadLines(source, listMap, npc.scenario), names, listMap).filter((path) => source.has(path) || source.has(`${path}.zs`));
  const asset: CatalogueAsset = {
    key: gameNpcKey(unit),
    stage: npc.map,
    scenario: npc.scenario,
    element: {
      id: npc.id,
      list,
      className: textOf(object, "ParameterClassName"),
      unitName: unit,
      label: npc.name,
      position: vectorOf(object, "Translate", [0, 0, 0]),
      rotation: vectorOf(object, "Rotate", [0, 0, 0]),
      scale: vectorOf(object, "Scale", [1, 1, 1]),
      modelName: modelOf(unit),
      links: [],
      fields,
    },
    parts: [],
    withDependencies: false,
    dependencies: [],
    linkedTargets: [],
    switches: [],
    missingTargets: [],
    picture: null,
    resources: { cameraTickets: [], preloadPaths, texts: [], bananaRows: [] },
    objects: null,
    capturedAt: "",
    category: null,
    leftOutLinks: isBymlHash(links) ? [...links.entries.keys()] : [],
  };
  return { asset, body: bodyOf(source, npc) };
}
