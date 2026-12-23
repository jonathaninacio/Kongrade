/**
 * The worlds of the game (its 20 layers, from the first to the last, then DK Island), read from the user's game each
 * time:
 *
 *   - "Level.alsarc.zs" → "Product.ss__Level.bgyml", field "Level": the ordered list of the layers' sheets
 *     ("Work/LevelInfo/<Key>.ss__LevelInfo.gyml"). DK Island ("DKIsland", map "IslandLevelStage") has a sheet but is
 *     not in that list: it comes after the layers;
 *   - "LevelInfo.alsarc.zs" → "<Key>.ss__LevelInfo.bgyml": "MainStage" (the world's own map, not its challenges or
 *     battles) and "MainMissionList", the steps of the layer's story, where a step may open a scenario
 *     ("OpenScenarioNo");
 *   - "Stage/StageParam/<map>.al__StageParam.bgyml": "Scenario", one entry per scenario of the map;
 *   - the same layers' sheets name the maps that are not a layer (`readOtherMaps`): "ChallengeCourseList" (challenges),
 *     "TrialStage" and "TutorialStage" (a Bananza's trial, and where it is learnt), "BattleStageList" (battles, with
 *     "BattleRushStage" and "BossRushStage"), "BonusStage" and "BonusStageIslandList" (bonus rooms), "IntervalInfo"
 *     (the way from a layer to the next). A map no sheet names (the credits…) is not offered.
 *
 * Nothing of this is kept in the project: it is read from the game when the window asks for the list.
 */

import { readByml } from "../formats/byml/bymlReader.ts";
import { isBymlArray, isBymlHash, isBymlScalar, type BymlHash, type BymlValue } from "../formats/byml/bymlTypes.ts";
import { readSarc } from "../formats/sarc.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import type { GameWorld, MapKind } from "./gameWorldTypes.ts";

export type { GameWorld, MapKind, WorldScenario } from "./gameWorldTypes.ts";

/** "Work/LevelInfo/Lake.ss__LevelInfo.gyml" → Lake. */
const REFERENCE_NAME = /([^/]+?)\.[A-Za-z_]+\.gyml$/;

function rootOf(data: Uint8Array | undefined): BymlValue | undefined {
  return data === undefined ? undefined : (readByml(data).root ?? undefined);
}

function nameOf(reference: BymlValue | undefined): string | null {
  return typeof reference === "string" ? (REFERENCE_NAME.exec(reference)?.[1] ?? null) : null;
}

/** The worlds with a sheet that the layers' list leaves out, after the layers. */
const WORLDS_AFTER_THE_LAYERS = ["DKIsland"] as const;

function integerOf(value: BymlValue | undefined): number | null {
  if (!isBymlScalar(value) || value.bytes.length < 4) {
    return null;
  }
  return new DataView(value.bytes.buffer, value.bytes.byteOffset, 4).getInt32(0, true);
}

/** The sheet of each layer, in the game's order, then those of `WORLDS_AFTER_THE_LAYERS`. */
function readLayerSheets(source: GameFileSource): { readonly key: string; readonly sheet: BymlHash }[] {
  const levels = readSarc(source.readFile("Level.alsarc.zs")).files;
  const product = rootOf(levels.get("Product.ss__Level.bgyml"));
  const list = isBymlHash(product) ? product.entries.get("Level") : undefined;
  const sheets = readSarc(source.readFile("LevelInfo.alsarc.zs")).files;
  const keys = (isBymlArray(list) ? list.items : []).map(nameOf);
  return [...keys, ...WORLDS_AFTER_THE_LAYERS.filter((extra) => !keys.includes(extra))].flatMap((key) => {
    const sheet = key === null ? undefined : rootOf(sheets.get(`${key}.ss__LevelInfo.bgyml`));
    return key === null || !isBymlHash(sheet) ? [] : [{ key, sheet }];
  });
}

/** How many scenarios a map has; null when the game has no such map. */
function scenarioCountOf(source: GameFileSource, stage: string): number | null {
  const stagePath = `Stage/StageParam/${stage}.al__StageParam.bgyml`;
  if (!source.has(stagePath)) {
    return null;
  }
  const stageParam = rootOf(source.readFile(stagePath));
  const scenarioList = isBymlHash(stageParam) ? stageParam.entries.get("Scenario") : undefined;
  return isBymlArray(scenarioList) ? scenarioList.items.length : 1;
}

/** Every map the game's sheets name: the layers' own maps first, then the others (`readOtherMaps`). */
export function readGameMaps(source: GameFileSource): GameWorld[] {
  return [...readGameWorlds(source), ...readOtherMaps(source)];
}

/** The maps a layer's sheet names besides its own, with their kind. */
function namedMaps(sheet: BymlHash): { readonly kind: MapKind; readonly stage: string }[] {
  const listed = (field: string): readonly BymlValue[] => {
    const value = sheet.entries.get(field);
    return isBymlArray(value) ? value.items : value === undefined ? [] : [value];
  };
  const of = (kind: MapKind, ...fields: readonly string[]): { kind: MapKind; stage: string }[] =>
    fields.flatMap(listed).flatMap((value) => {
      const stage = nameOf(isBymlHash(value) ? value.entries.get("Stage") : value);
      return stage === null ? [] : [{ kind, stage }];
    });
  return [
    ...of("challenges", "ChallengeCourseList"),
    ...of("trials", "TutorialStage", "TrialStage"),
    ...of("battles", "BattleStageList", "BattleRushStage", "BossRushStage"),
    ...of("bonus", "BonusStage", "BonusStageIslandList"),
    ...of("between", "IntervalInfo"),
  ];
}

/** The maps that are not a layer's own, in the order of the layers that name them (each once, with all its layers). */
function readOtherMaps(source: GameFileSource): GameWorld[] {
  const maps = new Map<string, { kind: MapKind; layers: string[]; scenarios: number }>();
  for (const { key, sheet } of readLayerSheets(source)) {
    for (const { kind, stage } of namedMaps(sheet)) {
      const known = maps.get(stage);
      if (known !== undefined) {
        if (!known.layers.includes(key)) {
          known.layers.push(key);
        }
        continue;
      }
      const scenarios = scenarioCountOf(source, stage);
      if (scenarios !== null) {
        maps.set(stage, { kind, layers: [key], scenarios });
      }
    }
  }
  return [...maps].map(([stage, { kind, layers, scenarios }]) => ({
    kind,
    key: stage.replace(/Stage$/, ""),
    stage,
    layers,
    steps: 0,
    scenarios: Array.from({ length: scenarios }, (_unused, index) => ({ number: index + 1, openedBy: null, step: null })),
  }));
}

/** The worlds: each layer's own map, then DK Island's. */
export function readGameWorlds(source: GameFileSource): GameWorld[] {
  const worlds: GameWorld[] = [];
  for (const { key, sheet } of readLayerSheets(source)) {
    const stage = nameOf(sheet.entries.get("MainStage"));
    const scenarioCount = stage === null ? null : scenarioCountOf(source, stage);
    if (stage === null || scenarioCount === null) {
      continue;
    }
    const missions = sheet.entries.get("MainMissionList");
    const steps = isBymlArray(missions) ? missions.items : [];
    const openers = new Map<number, { label: string; step: number }>();
    steps.forEach((mission, position) => {
      if (!isBymlHash(mission)) {
        return;
      }
      const opens = integerOf(mission.entries.get("OpenScenarioNo"));
      const label = mission.entries.get("Label");
      if (opens !== null && opens >= 1 && typeof label === "string" && !openers.has(opens)) {
        openers.set(opens, { label, step: position + 1 });
      }
    });
    worlds.push({
      kind: "layers",
      key,
      stage,
      layers: [],
      steps: steps.length,
      scenarios: Array.from({ length: scenarioCount }, (_unused, index) => {
        const opener = openers.get(index + 1);
        return { number: index + 1, openedBy: opener?.label ?? null, step: opener?.step ?? null };
      }),
    });
  }
  return worlds;
}
