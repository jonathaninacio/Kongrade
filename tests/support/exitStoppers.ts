/**
 * Installs a cave under the mandatory mod, and says which stoppers close the exit of the cave.
 *
 * An install takes a quarter of a minute, so each test that needs one has a file of its own: they then run together.
 */

import { applyBnzonPatches } from "../../core/bnzon/applyPatches.ts";
import type { JsonObject } from "../../core/formats/json.ts";
import { RomfsReader } from "../../core/game/RomfsReader.ts";
import { asMods, modatoryText, sublayerText } from "./sublayerTexts.ts";

/** Where the ground of the cave starts, along X. The exit of the cave is at 40. */
export const GROUND_UNDER_THE_EXIT = 25;
export const GROUND_AWAY_FROM_THE_EXIT = 90;

/** The files of the stoppers. `floorBelow` adds another floor under the cave, which opens the exit of the cave. */
export function installedStoppers(romfs: RomfsReader, groundX: number, { floorBelow }: { readonly floorBelow: boolean }): string[] {
  const cave = sublayerText([groundAt(groundX)]);
  const grotto = sublayerText([], { name: "Grotto", idNamespace: "test/grotto" });
  const mods = asMods(modatoryText(), cave, ...(floorBelow ? [grotto] : []));
  const { files } = applyBnzonPatches(mods, romfs);
  return [...files.keys()].filter((path) => path.startsWith("Voxel/Geometry/") && path.includes("Stopper"));
}

/** A slab of rock. Its top is at the height of the exit's ring. */
function groundAt(x: number): JsonObject {
  return {
    operation: "addVoxelPiece",
    name: "KgCave_slab",
    partsType: "MapObjDefault80cm",
    position: { X: x, Y: -64, Z: 0 },
    rotationY: 0,
    idSeed: "p5/slab",
    shapes: [{ shape: "box", minimum: { X: 0, Y: 0, Z: 0 }, maximum: { X: 30, Y: 4, Z: 30 }, material: "Rock_Type_00" }],
  };
}
