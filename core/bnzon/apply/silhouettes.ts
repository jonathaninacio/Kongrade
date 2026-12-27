/**
 * The silhouette of a character: a body that the author made, instead of the one of the game.
 */

import { vectorOf } from "../../formats/byml/bymlNumbers.ts";
import type { BymlHash } from "../../formats/byml/bymlTypes.ts";
import type { Vector3 } from "../../geometry/vector3.ts";
import { materialTablePath, readMaterialTable } from "../../voxel/ground/materialTable.ts";
import { sceneOf } from "../../voxel/materials/palettes.ts";
import type { AddTalkingNpcOperation, NpcSilhouette } from "../characterTypes.ts";
import { setAtPath } from "../fieldPath.ts";
import { asHash } from "./bymlFields.ts";
import { selectedPositions } from "./mapObjects.ts";
import type { PatchRun } from "./patchRun.ts";

/** A silhouette, with the turn of its character. Its shape is made already turned. */
export interface PlacedSilhouette extends NpcSilhouette {
  /** In degrees, as in the "Rotate" of the character. */
  readonly rotation: Vector3;
}

/** How far a size can be from 1 because of the rounding of the numbers. */
const SIZE_TOLERANCE = 1e-4;

/** The silhouette that an operation asks for, ready to be made. `model` is the character of the game. */
export function silhouetteOf(run: PatchRun, operation: AddTalkingNpcOperation, model: BymlHash): PlacedSilhouette | null {
  const { silhouette, set } = operation;
  if (silhouette === null) {
    return null;
  }
  const isPlace = (field: string | number | undefined): boolean => field === "Rotate" || field === "Scale";
  const placed = set.filter(({ field }) => isPlace(field[0])).reduce((made, { field, value }) => asHash(setAtPath(made, field, value)), model);
  const scale = vectorOf(placed.entries.get("Scale")) ?? [1, 1, 1];
  if (scale.some((size) => Math.abs(size - 1) > SIZE_TOLERANCE)) {
    throw new Error("a character with a silhouette of the mod keeps its size (Scale 1): make its models larger or smaller instead.");
  }
  // The joint of a character turns with it. A shape that a joint holds is then the same for every turn.
  const rotation = silhouette.follow === "joint" ? undefined : vectorOf(placed.entries.get("Rotate"));
  return withSceneColours(run, operation, { ...silhouette, rotation: rotation ?? [0, 0, 0] });
}

/**
 * Makes the colours of a silhouette available in the scenes of its character. A scene only draws the materials of its
 * own table.
 *
 * The skin of the eyes and of the legs takes the number of the first colour in this table, unless the patch gives a
 * number.
 */
function withSceneColours(run: PatchRun, { map, scenarios }: AddTalkingNpcOperation, silhouette: PlacedSilhouette): PlacedSilhouette {
  const { models, materials, materialId } = silhouette;
  const colours = [...new Set(models.flatMap((file) => materials?.[file] ?? []))];
  const [first] = colours;
  if (first === undefined) {
    return silhouette;
  }
  const positions = [...selectedPositions(run, map, scenarios)].sort((a, b) => a - b);
  const numbers = new Set(positions.map((position) => addColours(run, map, position + 1, colours).get(first)));
  if (materialId !== undefined) {
    return silhouette;
  }
  if (numbers.size > 1) {
    throw new Error(
      `the colour "${first}" has a different number in the scenes of the character's scenarios (${[...numbers].join(", ")}): ` +
        `place it in fewer scenarios, or give its "materialId".`,
    );
  }
  return { ...silhouette, materialId: [...numbers][0] };
}

/** Adds the colours that the scene of a scenario does not have. Gives the number of each colour. */
function addColours(run: PatchRun, map: string, scenarioNumber: number, colours: readonly string[]): Map<string, number> {
  const scene = sceneOf(run.source, map, scenarioNumber);
  if (scene === null || !run.source.has(materialTablePath(scene))) {
    throw new Error(`scenario ${scenarioNumber} of "${map}" has no material table: a silhouette's colours cannot be drawn there.`);
  }
  const table = readMaterialTable(run.source, scene);
  const added = run.addedMaterials.get(scene) ?? [];
  added.push(...colours.filter((colour) => !table.includes(colour) && !added.includes(colour)));
  run.addedMaterials.set(scene, added);
  const all = [...table, ...added];
  return new Map(colours.map((colour) => [colour, all.indexOf(colour)]));
}
