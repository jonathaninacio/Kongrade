/** The operations that add a voxel piece to the Rhinodrome, and the files of the game after their install. */

import assert from "node:assert/strict";
import type { PatchResult } from "../../core/bnzon/apply/patchRun.ts";
import type { BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import type { JsonObject } from "../../core/formats/json.ts";
import { itemsAt } from "./bymlQuery.ts";
import { samePoint } from "./inventedPatch.ts";
import { madeRaceMap } from "./madeFiles.ts";

/** The scenario that the pieces of these tests are in, counted from 0 in the map. */
const PIECE_SCENARIO = 2;

/** The operation that adds a piece, without what the piece is made of. */
export function pieceNamed(name: string, given: JsonObject): JsonObject {
  return {
    operation: "addVoxelPiece",
    map: "RaceLevelStage",
    scenarios: [PIECE_SCENARIO + 1],
    name,
    partsType: "MapObjDefault",
    position: samePoint(0),
    idSeed: name,
    ...given,
  };
}

/** The operation that adds a box of rock, 8 m wide. */
export function boxOfRock(name: string, given: JsonObject): JsonObject {
  return pieceNamed(name, {
    shapes: [{ shape: "box", minimum: samePoint(1), maximum: samePoint(9), material: "Rock_Type_00" }],
    ...given,
  });
}

/** The last object of a list of the map that the patcher made: the piece that the test added. */
export function lastPieceIn(made: Pick<PatchResult, "files">, list: "ObjectList" | "VoxelObjList"): BymlValue {
  const last = itemsAt(madeRaceMap(made), `${PIECE_SCENARIO}.${list}`).at(-1);
  assert.ok(last !== undefined);
  return last;
}
