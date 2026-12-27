/**
 * The ground that the game computed in advance (core/voxel/ground/groundMesh.ts), from the game of the user. The viewer
 * makes it simpler, and its thin parts must not disappear.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { ViewerSession } from "../../editor/viewer/session/ViewerSession.ts";
import { testsOnGame } from "../support/gameFiles.ts";

testsOnGame("the precomputed terrain's thin parts, read from the game", ({ romfs }) => {
  test("averaged in blocks of 4, Core's first sublayer keeps its thin parts and every material of blocks of 2", () => {
    const materialsAt = (maxSamples: number): { reduction: number; materials: Set<string> } => {
      const session = new ViewerSession(romfs, null);
      session.setMaxSamples(maxSamples);
      session.openMap("CoreLevelStage", 1, null);
      const sublayer = session.library.sublayersOf("CoreLevelStage", 1)[0];
      assert.ok(sublayer !== undefined);
      const fields = session.voxelFields({ bottom: sublayer.bottom, top: sublayer.top });
      return {
        reduction: Math.max(...fields.map((field) => field.reduction)),
        materials: new Set(fields.flatMap((field) => field.parts.map((part) => part.material))),
      };
    };
    const coarse = materialsAt(4_000_000);
    const fine = materialsAt(32_000_000);
    assert.equal(coarse.reduction, 4);
    assert.equal(fine.reduction, 2);
    // Soil065 is a thin part. Blocks of 4 cells lose it, unless the thin parts are kept.
    assert.deepEqual([...fine.materials].filter((material) => !coarse.materials.has(material)), []);
  });
});
