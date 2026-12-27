/**
 * The see-through volumes that show an area, or a tool that changes the ground.
 */

import * as THREE from "three";
import type { EditMode } from "../../viewer/gameMap/editModes.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import type { SimpleShape } from "../../viewer/gameMap/simpleShape.ts";
import { placeCopy } from "../creator/placeCopy.ts";
import { addVolumeLabel } from "../labels/addLabel.ts";
import { placedDrawings, toolGroups } from "../map/mapDrawings.ts";
import { windowState } from "../window/windowState.ts";
import { pickTargets } from "./drawnElements.ts";
import { MARKER_COLORS, terrainShapeColor } from "./elementColors.ts";
import { shareGeometry } from "./geometries.ts";
import { ADDED_COLOR } from "./lookOpacity.ts";
import { track } from "./looks.ts";
import { veilOf } from "./modColors.ts";
import { modeGroups } from "./scene3d.ts";

/** Two faces that meet at less than this angle have no edge between them, in degrees. */
const EDGE_ANGLE = 20;

interface ShapeGeometries {
  readonly fill: THREE.BufferGeometry;
  readonly edges: THREE.BufferGeometry;
}

/** Each shape is made once. The size of an element stretches it. */
const shapes = new Map<string, ShapeGeometries>();
/** The veils of the volumes. They are hidden with the boxes. */
const volumeVeils = new Set<THREE.Object3D>();

/** Draws a volume of the open map, with its label. */
export function addShape(object: SceneObject, mode: EditMode, shape: SimpleShape): void {
  const color = object.addedByPatch ? ADDED_COLOR : volumeColor(object, mode);
  const { fill, edges } = volumeParts(shape, color, mode);
  const veil = veilOf(fill.geometry, mode, object);
  veil.visible = windowState.boxesShown;
  volumeVeils.add(veil);
  const volume = new THREE.Group().add(fill, edges, veil);
  placeCopy(volume, object);
  placedDrawings.set(object, volume);
  modeGroups[mode].add(volume);
  pickTargets.set(fill, object);
  if (mode !== "area") {
    toolGroups.set(object, volume);
  }
  addVolumeLabel(object, volume, mode);
}

export function volumeColor(object: SceneObject, mode: EditMode): number {
  return mode === "area" ? MARKER_COLORS.area : terrainShapeColor(object);
}

/** The faces and the edges of a volume. `isKept` is for a drawing that is still used after the map is closed. */
export function volumeParts(
  shape: SimpleShape,
  color: number,
  mode: EditMode,
  isKept = false,
): { readonly fill: THREE.Mesh; readonly edges: THREE.LineSegments } {
  const geometries = geometriesOf(shape);
  const traits = { isBox: true, isKept };
  return {
    // Only the outside is drawn, so nothing hides the view from the inside of a large volume.
    fill: new THREE.Mesh(geometries.fill, track(new THREE.MeshBasicMaterial({ color }), "boxFill", mode, traits)),
    edges: new THREE.LineSegments(geometries.edges, track(new THREE.LineBasicMaterial({ color }), "boxEdge", mode, traits)),
  };
}

export function setVolumeVeilsShown(isShown: boolean): void {
  volumeVeils.forEach((veil) => {
    veil.visible = isShown;
  });
}

export function forgetVolumes(): void {
  volumeVeils.clear();
}

function geometriesOf(shape: SimpleShape): ShapeGeometries {
  const key = [shape.kind, shape.size, shape.origin].join("|");
  const known = shapes.get(key);
  if (known !== undefined) {
    return known;
  }
  const fill = shareGeometry(fillOf(shape));
  const made = { fill, edges: shareGeometry(new THREE.EdgesGeometry(fill, EDGE_ANGLE)) };
  shapes.set(key, made);
  return made;
}

function fillOf({ kind, size, origin }: SimpleShape): THREE.BufferGeometry {
  const half = size / 2;
  const height = { bottom: half, top: -half, center: 0 }[origin];
  return centredFill(kind, size).translate(0, height, 0);
}

function centredFill(kind: SimpleShape["kind"], size: number): THREE.BufferGeometry {
  if (kind === "sphere") {
    return new THREE.SphereGeometry(size / 2, 24, 16);
  }
  return kind === "cylinder" ? new THREE.CylinderGeometry(size / 2, size / 2, size, 28, 1) : new THREE.BoxGeometry(size, size, size);
}
