/**
 * The text of a small patch that the tests invent.
 */

import type { WrittenAddVoxelPiece, WrittenOperation, WrittenSolid } from "../../core/bnzon/writtenOperations.ts";
import { patchText, type WrittenPatch } from "../../core/bnzon/writtenPatch.ts";
import type { WrittenPoint } from "../../core/bnzon/writtenValues.ts";

export const TEST_MAP = "RaceLevelStage";

export function inventedPatch(operations: readonly WrittenOperation[], given: Partial<WrittenPatch> = {}): string {
  return patchText({
    format: "bnzon",
    formatVersion: 1,
    recompVersion: "0.5.1+44ba6b1",
    game: "Donkey Kong Bananza",
    gameVersion: "3.2.0",
    tool: "Kongrade Editor",
    name: "Invented",
    author: "Me",
    idNamespace: "test/invented",
    map: TEST_MAP,
    scenario: 1,
    layerCount: 1,
    operations,
    ...given,
  });
}

/** The same number on the three axes. */
export function samePoint(value: number): WrittenPoint {
  return { X: value, Y: value, Z: value };
}

/** A ball of rock, unless the test says otherwise. `center` and `size` are the same on the three axes. */
export function inventedSolid(effect: WrittenSolid["effect"], size: number, center: number, given: Partial<WrittenSolid> = {}): WrittenSolid {
  return { form: "sphere", effect, center: samePoint(center), size: samePoint(size), rotation: samePoint(0), material: "Rock_Type_00", ...given };
}

/** The piece that the editor writes for a Write block and the blocks that cut it. */
export function inventedBlock(id: string, label: string, solids: readonly WrittenSolid[], cellSize = 0.5): WrittenAddVoxelPiece {
  const cuts = solids.length - 1;
  return {
    operation: "addVoxelPiece",
    map: TEST_MAP,
    scenarios: [1],
    name: `Bnz${id}`,
    partsType: cellSize === 1 ? "MapObjDefault" : "MapObj50cm",
    position: samePoint(0),
    idSeed: `${id}/solid`,
    comment: `MOD: ${label}, a Write block${cuts === 0 ? "" : ` cut by ${cuts} block(s)`}`,
    solids: { solids, rotation: samePoint(0), scale: samePoint(1), cellSize, rainfalls: [] },
  };
}
