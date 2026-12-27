/**
 * The look of the ground: the textures of the game, or one plain colour for each material.
 */

import * as THREE from "three";
import { slotNameOf } from "../../../core/voxel/materials/materialChange.ts";
import type { VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";
import type { EditMode } from "../../viewer/gameMap/editModes.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { chooseVoxelMaterial, materialInPaletteOf } from "../../viewer/materials/voxelMaterialChoice.ts";
import { mapState } from "../map/mapState.ts";
import { windowState } from "../window/windowState.ts";
import { type PieceFacts, pieceFactsOf, type PieceSource, setPieceFacts } from "./drawingFacts.ts";
import { modeOfObject, pickTargets } from "./drawnElements.ts";
import { pieceMaterial } from "./modColors.ts";
import { texturedMaterial } from "./texturedMaterials.ts";

/** The meshes of the ground of the open map. */
export const pieceMeshes: THREE.Mesh[] = [];

/**
 * Some pieces change of material in the game. This is the change to show for each of them, by the Id of the element.
 */
export const changeOutputs = new Map<string, number>();

/** The material that a part of an element shows. A piece that changes of material shows the change that was chosen. */
export function shownSlotOf(object: SceneObject, slot: string): string {
  const change = object.materialChange;
  const output = change?.outputs[changeOutputs.get(object.id) ?? 0] ?? change?.outputs[0];
  return output === undefined ? slot : slotNameOf(output);
}

/** Gives its look to a mesh of the ground, now and each time that "Render" changes. */
export function dressPiece(mesh: THREE.Mesh, facts: PieceFacts): void {
  setPieceFacts(mesh, facts);
  refreshPiece(mesh);
}

/** Shows the textures of the game or the plain colours, as "Render" says. */
export function refreshPiece(mesh: THREE.Mesh): void {
  const facts = pieceFactsOf(mesh);
  if (facts !== undefined) {
    mesh.material = windowState.gameRenderShown ? texturedMaterialOf(facts) : facts.colorMaterial;
  }
}

export function texturedMaterialOf({ gameMaterial, isAdded, mode, colorMaterial }: PieceFacts): THREE.Material {
  return gameMaterial === null ? colorMaterial : texturedMaterial(gameMaterial, isAdded, mode);
}

/** Gives its look to a mesh of an element of the open map. */
export function dressPieceOfMap(mesh: THREE.Mesh, object: SceneObject, slot: string): void {
  const mode = pieceModeOf(object);
  dressPiece(mesh, {
    slot,
    isAdded: object.addedByPatch,
    mode,
    colorMaterial: pieceMaterial(shownSlotOf(object, slot), object.addedByPatch, mode),
    gameMaterial: gameMaterialOf(object, slot, mapState.materialPresets),
  });
}

/** Gives its look to a mesh of an element of the mod. */
export function dressPieceOfMod(mesh: THREE.Mesh, source: PieceSource, slot: string): void {
  const { object, presets } = source;
  dressPiece(mesh, {
    slot,
    isAdded: false,
    mode: "scene",
    colorMaterial: pieceMaterial(shownSlotOf(object, slot), false, "scene"),
    gameMaterial: gameMaterialOf(object, slot, presets),
    source,
  });
}

function gameMaterialOf(object: SceneObject, slot: string, presets: VoxelMaterialPresets): string | null {
  return object.materialChange === null
    ? chooseVoxelMaterial(presets, object.fields, slot)
    : materialInPaletteOf(presets, object.fields, shownSlotOf(object, slot));
}

/** Shows an element of the map with another of its changes of material. */
export function showChangeOutput(object: SceneObject, index: number): void {
  changeOutputs.set(object.id, index);
  for (const mesh of pieceMeshes) {
    const facts = pieceFactsOf(mesh);
    if (facts !== undefined && pickTargets.get(mesh) === object) {
      dressPieceOfMap(mesh, object, facts.slot);
    }
  }
}

/**
 * The ground is in the Scene mode. The pieces that dig, and the ones that the game does not read, are in the Source
 * mode.
 */
export function pieceModeOf(object: SceneObject): EditMode {
  return modeOfObject.get(object) === "source" ? "source" : "scene";
}
