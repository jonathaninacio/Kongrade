/**
 * The drawing of an element whose materials the user changed.
 */

import * as THREE from "three";
import type { VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";
import { cloneDrawing, type PieceFacts, pieceFactsOf } from "../scene/drawingFacts.ts";
import { pieceMaterial } from "../scene/modColors.ts";
import { dressPiece } from "../scene/pieceLooks.ts";
import { showCreatorScene } from "../window/actions.ts";
import { readGamePalettes } from "./modPalettes.ts";
import { modState } from "./modState.ts";

/** What a part of an element becomes. */
interface PartMaterial {
  /** The name that gives the plain colour. */
  readonly slot: string;
  readonly gameMaterial: string | null;
}

/**
 * Copies a drawing with other materials. `materialOf` says what each part becomes. Null: the part stays as it is.
 *
 * With a palette, the palettes of the game are needed. They are null while they are being read, and the mod is drawn
 * again once they are there.
 */
export function withMaterials(
  drawing: THREE.Object3D,
  palette: string | null,
  materialOf: (slot: string, palettes: VoxelMaterialPresets | null, facts: PieceFacts) => PartMaterial | null,
): THREE.Object3D {
  const { gamePalettes } = modState;
  if (palette !== null && gamePalettes === null) {
    // Without the game's files, the plain colours stay.
    void readGamePalettes().then(showCreatorScene, () => undefined);
  }
  const copy = cloneDrawing(drawing);
  copy.traverse((node) => {
    const facts = pieceFactsOf(node);
    const material = facts === undefined ? null : materialOf(facts.slot, gamePalettes, facts);
    if (node instanceof THREE.Mesh && facts !== undefined && material !== null) {
      dressPiece(node, { ...facts, colorMaterial: pieceMaterial(material.slot, false), gameMaterial: material.gameMaterial });
    }
  });
  return copy;
}
