/**
 * The precomputed terrain (core/voxel/voxelConst.ts), read from the game (skipped without it): averaged into blocks, its
 * thin parts must not vanish.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { ViewerSession } from "../../editor/viewer/viewerSession.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  test("the precomputed terrain's thin parts, read from the game", { skip: configured.skipReason }, () => {});
} else {
  test("averaged in blocks of 4, Core's first sublayer keeps its thin parts and every material of blocks of 2", () => {
    const materialsAt = (maxSamples: number): { reduction: number; materials: Set<string> } => {
      const session = new ViewerSession(configured.romfs, null);
      session.setMaxSamples(maxSamples);
      session.openScene("CoreLevelStage", 1, null);
      const sublayer = session.sublayersOfScenario("CoreLevelStage", 1)[0];
      assert.ok(sublayer !== undefined);
      const fields = session.voxelFields({ bottom: sublayer.bottom, top: sublayer.top });
      return { reduction: Math.max(...fields.map((field) => field.reduction)), materials: new Set(fields.flatMap((field) => field.parts.map((part) => part.material))) };
    };
    const coarse = materialsAt(4_000_000);
    const fine = materialsAt(32_000_000);
    assert.equal(coarse.reduction, 4);
    assert.equal(fine.reduction, 2);
    // Soil065 (a thin part) vanished in blocks of 4 before thin parts were kept.
    assert.deepEqual([...fine.materials].filter((material) => !coarse.materials.has(material)), []);
  });
}
