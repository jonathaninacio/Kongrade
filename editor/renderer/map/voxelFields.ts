/**
 * The ground that the game keeps ready in its own files, for the maps where it does not make it from the pieces.
 */

import * as THREE from "three";
import { DEGREES } from "../../../core/geometry/angles.ts";
import type { VoxelFieldMesh } from "../../../core/voxel/ground/groundMeshTypes.ts";
import { surfaceGeometry } from "../scene/geometries.ts";
import { pieceMaterial } from "../scene/modColors.ts";
import { dressPiece, pieceMeshes } from "../scene/pieceLooks.ts";
import { modeGroups } from "../scene/scene3d.ts";
import { stencilCopiesOf } from "../slice/slicePlane.ts";
import { api } from "../window/viewerApi.ts";
import { shownSublayer } from "./loadedSublayer.ts";
import { mapState } from "./mapState.ts";

export async function loadVoxelFields(loadNumber: number): Promise<void> {
  const sublayer = shownSublayer();
  const fields = await api.voxelFields(sublayer === undefined ? null : { bottom: sublayer.bottom, top: sublayer.top });
  if (loadNumber === mapState.loadNumber) {
    fields.forEach((field) => modeGroups.scene.add(drawField(field)));
  }
}

/** A click goes through this ground, because it is not an element of the map. */
function drawField({ position, rotation, size, parts }: VoxelFieldMesh): THREE.Group {
  const field = new THREE.Group();
  field.position.set(...position);
  field.rotation.set(rotation[0] * DEGREES, rotation[1] * DEGREES, rotation[2] * DEGREES, "ZYX");
  // The file counts from a corner of the field, and the game places the middle.
  const fromCorner = new THREE.Group();
  fromCorner.position.set(-size[0] / 2, -size[1] / 2, -size[2] / 2);
  field.add(fromCorner);
  for (const part of parts) {
    const geometry = surfaceGeometry(part);
    const mesh = new THREE.Mesh(geometry);
    dressPiece(mesh, { slot: part.material, isAdded: false, mode: "scene", colorMaterial: pieceMaterial(part.material, false), gameMaterial: part.material });
    pieceMeshes.push(mesh);
    fromCorner.add(mesh, ...stencilCopiesOf(geometry));
  }
  return field;
}
