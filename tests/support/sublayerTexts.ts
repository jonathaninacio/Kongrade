/**
 * The patches of the sublayers invented for the tests.
 */

import type { ModToApply } from "../../core/bnzon/applyPatches.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { JsonObject, JsonValue } from "../../core/formats/json.ts";

export const TUNNELS = {
  arrival: { position: { X: 0, Y: 0, Z: 0 }, direction: 0, radius: 15 },
  exit: { position: { X: 40, Y: -60, Z: 10 }, direction: 90, radius: 15 },
};

export function sublayerText(operations: readonly JsonValue[], changes: JsonObject = {}): string {
  return JSON.stringify({
    format: "bnzon",
    formatVersion: 1,
    recompVersion: "0.5.1+44ba6b1",
    game: "Donkey Kong Bananza",
    gameVersion: "3.2.0",
    tool: "Kongrade Editor",
    name: "Cave",
    author: "Tester",
    idNamespace: "test/cave",
    kind: "sublayer",
    ...TUNNELS,
    operations,
    ...changes,
  });
}

export const COPY = { operation: "copyObject", fromMap: "RaceLevelStage", fromList: "ObjectList", objectId: "a", idSeed: "p1/a", moveTo: { X: 1, Y: 2, Z: 3 } };

export const MODATORY_EXIT = { position: { X: 265.8, Y: -27.2, Z: 174 }, direction: 0, radius: 15 };

export const modatoryText = (): string =>
  sublayerText([], {
    kind: undefined,
    arrival: undefined,
    exit: MODATORY_EXIT,
    map: "RaceLevelStage",
    scenario: 3,
    name: "Exit",
    idNamespace: "test/exit",
    risky: true,
  });

/**
 * The modatory mod with its exit turned as in the game: it faces 17.8 degrees, so the sublayers under it are turned
 * too.
 */
export const turnedModatory = (): string => modatoryText().replace('"direction":0', '"direction":17.8');

/** Mods made of these patches alone, without any file of their own. */
export function asMods(...texts: readonly string[]): ModToApply[] {
  return texts.map((text) => {
    const patch = parseBnzon(text);
    return { name: patch.name, patch, assets: new Map<string, Uint8Array>() };
  });
}
