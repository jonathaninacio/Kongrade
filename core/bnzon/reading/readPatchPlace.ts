/**
 * Reads where a mod goes: in a map of the game, or in a new floor that Kongrade Patcher makes.
 */

import { isJsonList, type JsonObject } from "../../formats/json.ts";
import type { ScenarioSelection } from "../bnzonTypes.ts";
import { type PatchPlace, SUBLAYER_MAP } from "../patchTypes.ts";
import { ifGiven, isScenarioNumber, requireStageName } from "./readField.ts";
import { readFloorBoxes, readPatchTunnel, readSublayerSettings } from "./readSublayer.ts";

const SCENARIO_MAX = 99;
/** The fields that only a sublayer can have. */
const SUBLAYER_FIELDS = ["environment", "envEffect", "introCamera", "returnCamera"];

/** Where the mod goes, and the scenarios of its operations that name none. */
export interface ReadPlace {
  readonly place: PatchPlace;
  readonly defaultScenarios: ScenarioSelection;
}

export function readPatchPlace(json: JsonObject): ReadPlace {
  switch (json["kind"] ?? "map") {
    case "map":
      return readPlaceInMap(json);
    case "sublayer":
      return readPlaceOfSublayer(json);
    default:
      throw new Error('patch.kind must be "map" (the patch changes a game map) or "sublayer" (a new floor the patcher places).');
  }
}

function readPlaceOfSublayer(json: JsonObject): ReadPlace {
  if (json["map"] !== undefined || json["scenario"] !== undefined) {
    throw new Error("A sublayer patch names no map and no scenario: the patcher places the sublayer under the last floor.");
  }
  const arrival = readPatchTunnel(json["arrival"], "patch.arrival");
  if (arrival.position.some((value) => value !== 0)) {
    throw new Error("patch.arrival.position must be 0, 0, 0: a sublayer's places are relative to its arrival tunnel.");
  }
  return {
    place: {
      kind: "sublayer",
      map: SUBLAYER_MAP,
      scenario: 1,
      scenarios: [1],
      tunnels: { arrival, exit: readPatchTunnel(json["exit"], "patch.exit") },
      floorBoxes: readFloorBoxes(json),
      ...readSublayerSettings(json),
    },
    defaultScenarios: "all",
  };
}

function readPlaceInMap(json: JsonObject): ReadPlace {
  const sublayerField = SUBLAYER_FIELDS.find((key) => json[key] !== undefined);
  if (sublayerField !== undefined) {
    throw new Error(`patch.${sublayerField} is a sublayer's: a map patch has no floor of its own.`);
  }
  if (json["map"] === undefined) {
    throw new Error('patch.map must name the one map this patch changes, such as "RaceLevelStage".');
  }
  const { scenario, scenarios, defaultScenarios } = readScenarioField(json);
  return {
    place: {
      kind: "map",
      map: requireStageName(json, "map", "patch"),
      scenario,
      scenarios,
      tunnels: {
        arrival: ifGiven(json, "arrival", (tunnel) => readPatchTunnel(tunnel, "patch.arrival")) ?? null,
        exit: ifGiven(json, "exit", (tunnel) => readPatchTunnel(tunnel, "patch.exit")) ?? null,
      },
      floorBoxes: null,
    },
    defaultScenarios,
  };
}

/** The field "scenario": one number, or a list of them (`PatchPlace.scenarios`). */
function readScenarioField(json: JsonObject): Pick<PatchPlace, "scenario" | "scenarios"> & Pick<ReadPlace, "defaultScenarios"> {
  const value = json["scenario"];
  const listed = isJsonList(value) ? value : [value];
  const numbers = listed.filter(isScenarioNumber).filter((number) => number <= SCENARIO_MAX);
  const [opened] = numbers;
  if (opened === undefined || new Set(numbers).size !== listed.length) {
    throw new Error(
      `patch.scenario must be a scenario's number (from 1 to ${SCENARIO_MAX}), or a list of them: the first is the one the editor opens.`,
    );
  }
  const scenarios = [...numbers].sort((first, second) => first - second);
  return { scenario: opened, scenarios, defaultScenarios: isJsonList(value) ? scenarios : "all" };
}
