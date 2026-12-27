/**
 * What the editor knows of each drawing of the 3D view: the material of a piece, the model of an object, the area that
 * a volume shows.
 */

import type * as THREE from "three";
import type { VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";
import type { EditMode } from "../../viewer/gameMap/editModes.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";

/** A mesh of the ground, in one material. */
export interface PieceFacts {
  /** The name of the material in the file of the piece, such as "Rock_Type_00". */
  readonly slot: string;
  readonly isAdded: boolean;
  readonly mode: EditMode;
  /** Shown while "Render" is off: one plain colour for each material. */
  readonly colorMaterial: THREE.Material;
  /** Shown while "Render" is on. Null when the game has no material for this slot. */
  readonly gameMaterial: string | null;
  /** Only for a piece of the mod. */
  readonly source?: PieceSource;
}

/** The element that a piece of the mod comes from, and the materials of the map where this element was captured. */
export interface PieceSource {
  readonly object: SceneObject;
  readonly presets: VoxelMaterialPresets;
}

/** What decides the look of a part of a model. */
export interface ModelPartLook {
  readonly colorTexture: string | null;
  readonly opacityTexture: string | null;
  readonly isTranslucent: boolean;
  readonly side: THREE.Side;
  /** True when the part takes a material of the ground, chosen by its object. */
  readonly isOfGround: boolean;
  /** The material of the ground that the part takes, whatever its object says. */
  readonly gameMaterial: string | null;
}

export interface ModelFacts {
  readonly look: ModelPartLook;
  /** When one mesh draws several objects, they all have the same look. This is the first of them. */
  readonly object: SceneObject;
}

/** An area, or a tool that changes the ground. It shows in its own mode only. */
export interface VolumeFacts {
  readonly object: SceneObject;
  readonly mode: EditMode;
}

const pieces = new WeakMap<THREE.Object3D, PieceFacts>();
const models = new WeakMap<THREE.Object3D, ModelFacts>();
const volumes = new WeakMap<THREE.Object3D, VolumeFacts>();

export function pieceFactsOf(node: THREE.Object3D): PieceFacts | undefined {
  return pieces.get(node);
}

export function setPieceFacts(node: THREE.Object3D, facts: PieceFacts): void {
  pieces.set(node, facts);
}

export function modelFactsOf(node: THREE.Object3D): ModelFacts | undefined {
  return models.get(node);
}

export function setModelFacts(node: THREE.Object3D, facts: ModelFacts): void {
  models.set(node, facts);
}

export function volumeOf(node: THREE.Object3D): VolumeFacts | undefined {
  return volumes.get(node);
}

export function setVolume(node: THREE.Object3D, facts: VolumeFacts): void {
  volumes.set(node, facts);
}

/** Copies a drawing, with what is known of each of its parts. */
export function cloneDrawing(drawing: THREE.Object3D): THREE.Object3D {
  const copy = drawing.clone(true);
  const copiedParts = partsOf(copy);
  partsOf(drawing).forEach((part, index) => {
    const copied = copiedParts[index];
    if (copied !== undefined) {
      copyFacts(pieces, part, copied);
      copyFacts(models, part, copied);
      copyFacts(volumes, part, copied);
    }
  });
  return copy;
}

/** A drawing and everything in it. A copy gives its parts in the same order. */
function partsOf(drawing: THREE.Object3D): readonly THREE.Object3D[] {
  const parts: THREE.Object3D[] = [];
  drawing.traverse((part) => parts.push(part));
  return parts;
}

function copyFacts<Facts>(all: WeakMap<THREE.Object3D, Facts>, from: THREE.Object3D, to: THREE.Object3D): void {
  const facts = all.get(from);
  if (facts !== undefined) {
    all.set(to, facts);
  }
}
