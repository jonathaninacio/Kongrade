/**
 * Lists the maps of the game, from the files of the user's game. The project has none of these names.
 *
 * The game has 20 layers, then DK Island. Each one has a sheet, which names its main map, the steps of its story, and
 * the other maps it leads to. A map that no sheet names, such as the one of the credits, is not in the list.
 */

import { fieldOf, itemsOf } from "../formats/byml/bymlEdits.ts";
import { int32Of } from "../formats/byml/bymlNumbers.ts";
import { readByml } from "../formats/byml/bymlReader.ts";
import { type BymlHash, type BymlValue, isBymlArray, isBymlHash } from "../formats/byml/bymlTypes.ts";
import { referencedName } from "../formats/byml/gameReferences.ts";
import { readSarc } from "../formats/sarc.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import type { GameWorld, MapKind, WorldScenario } from "./gameWorldTypes.ts";

export type { GameWorld, MapKind, WorldScenario } from "./gameWorldTypes.ts";

/** The worlds that have a sheet but are not in the list of the layers. They come after it. */
const WORLDS_AFTER_THE_LAYERS = ["DKIsland"] as const;

/** The fields of a sheet that name other maps, and the kind of these maps. */
const FIELDS_WITH_MAPS: readonly (readonly [string, MapKind])[] = [
  ["ChallengeCourseList", "challenges"],
  ["TutorialStage", "trials"],
  ["TrialStage", "trials"],
  ["BattleStageList", "battles"],
  ["BattleRushStage", "battles"],
  ["BossRushStage", "battles"],
  ["BonusStage", "bonus"],
  ["BonusStageIslandList", "bonus"],
  ["IntervalInfo", "between"],
];

interface LayerSheet {
  /** The short name of the layer, such as "Lake". */
  readonly key: string;
  readonly sheet: BymlHash;
}

function rootOf(data: Uint8Array | undefined): BymlValue | undefined {
  return data === undefined ? undefined : (readByml(data).root ?? undefined);
}

/** All the maps: the main maps of the layers, then the others. */
export function readGameMaps(source: GameFileSource): GameWorld[] {
  const sheets = readLayerSheets(source);
  return [...mainMaps(source, sheets), ...otherMaps(source, sheets)];
}

/** The sheets, in the order of the game. */
function readLayerSheets(source: GameFileSource): LayerSheet[] {
  const product = rootOf(readSarc(source.readFile("Level.alsarc.zs")).files.get("Product.ss__Level.bgyml"));
  const keys = itemsOf(fieldOf(product, "Level")).map(referencedName).filter((key) => key !== null);
  const sheets = readSarc(source.readFile("LevelInfo.alsarc.zs")).files;
  return [...new Set([...keys, ...WORLDS_AFTER_THE_LAYERS])].flatMap((key) => {
    const sheet = rootOf(sheets.get(`${key}.ss__LevelInfo.bgyml`));
    return isBymlHash(sheet) ? [{ key, sheet }] : [];
  });
}

/** How many scenarios a map has. Null: the game has no such map. */
function scenarioCountOf(source: GameFileSource, stage: string): number | null {
  const path = `Stage/StageParam/${stage}.al__StageParam.bgyml`;
  if (!source.has(path)) {
    return null;
  }
  const scenarios = fieldOf(rootOf(source.readFile(path)), "Scenario");
  return isBymlArray(scenarios) ? scenarios.items.length : 1;
}

/** The scenarios of a map. `steps` is the story of its layer. */
function scenariosOf(count: number, steps: readonly BymlValue[]): WorldScenario[] {
  return Array.from({ length: count }, (_, index) => {
    const number = index + 1;
    const step = steps.findIndex((value) => int32Of(fieldOf(value, "OpenScenarioNo")) === number && typeof fieldOf(value, "Label") === "string");
    const label = fieldOf(steps[step], "Label");
    return typeof label === "string" ? { number, openedBy: label, step: step + 1 } : { number, openedBy: null, step: null };
  });
}

function mainMaps(source: GameFileSource, sheets: readonly LayerSheet[]): GameWorld[] {
  return sheets.flatMap(({ key, sheet }): GameWorld[] => {
    const stage = referencedName(sheet.entries.get("MainStage"));
    const count = stage === null ? null : scenarioCountOf(source, stage);
    if (stage === null || count === null) {
      return [];
    }
    const steps = itemsOf(sheet.entries.get("MainMissionList"));
    return [{ kind: "layers", key, stage, layers: [], steps: steps.length, scenarios: scenariosOf(count, steps) }];
  });
}

/** The maps that a sheet names, except its main map. */
function mapsNamedBy({ key, sheet }: LayerSheet): { readonly layer: string; readonly kind: MapKind; readonly stage: string }[] {
  return FIELDS_WITH_MAPS.flatMap(([field, kind]) => {
    const value = sheet.entries.get(field);
    // Some fields have a list of maps, and others have only one. A map is named directly, or in a field "Stage".
    const maps = isBymlArray(value) ? value.items : [value];
    const stages = maps.map((map) => referencedName(isBymlHash(map) ? map.entries.get("Stage") : map));
    return stages.filter((stage) => stage !== null).map((stage) => ({ layer: key, kind, stage }));
  });
}

/**
 * The maps that are not the main map of a layer. Several layers can lead to the same map, which is then only once in
 * the list.
 */
function otherMaps(source: GameFileSource, sheets: readonly LayerSheet[]): GameWorld[] {
  const byStage = Map.groupBy(sheets.flatMap(mapsNamedBy), ({ stage }) => stage);
  return [...byStage].flatMap(([stage, named]): GameWorld[] => {
    const count = scenarioCountOf(source, stage);
    const [first] = named;
    if (count === null || first === undefined) {
      return [];
    }
    const layers = [...new Set(named.map(({ layer }) => layer))];
    return [{ kind: first.kind, key: stage.replace(/Stage$/, ""), stage, layers, steps: 0, scenarios: scenariosOf(count, []) }];
  });
}
