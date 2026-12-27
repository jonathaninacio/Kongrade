/**
 * The geometries of the drawings: how they are made, and which ones a drawing frees when it goes away.
 */

import * as THREE from "three";
import type { ObjectModelPart, PieceMeshData } from "../../viewer/gameModels/modelTypes.ts";

/** Points and triangles, as the main program gives them. */
interface Surface {
  readonly positions: Float32Array;
  readonly indices: Uint32Array;
}

/** One material of a piece. */
export interface PiecePart {
  readonly name: string;
  readonly geometry: THREE.BufferGeometry;
}

/** Used by several drawings. View frees every other geometry when it closes a map. */
const sharedGeometries = new WeakSet<THREE.BufferGeometry>();
/** Used by a single drawing. Create frees only these when it draws the mod again. */
const ownGeometries = new WeakSet<THREE.BufferGeometry>();

export function shareGeometry<G extends THREE.BufferGeometry>(geometry: G): G {
  sharedGeometries.add(geometry);
  return geometry;
}

export function isSharedGeometry(geometry: THREE.BufferGeometry): boolean {
  return sharedGeometries.has(geometry);
}

export function ownGeometry<G extends THREE.BufferGeometry>(geometry: G): G {
  ownGeometries.add(geometry);
  return geometry;
}

export function isOwnGeometry(geometry: THREE.BufferGeometry): boolean {
  return ownGeometries.has(geometry);
}

export function surfaceGeometry({ positions, indices }: Surface): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/** The geometry of each material of a piece. */
export function pieceParts({ materials }: PieceMeshData, isShared: boolean): readonly PiecePart[] {
  return materials.map((material) => {
    const geometry = surfaceGeometry(material);
    return { name: material.name, geometry: isShared ? shareGeometry(geometry) : geometry };
  });
}

export function modelPartGeometry(part: ObjectModelPart): THREE.BufferGeometry {
  const geometry = surfaceGeometry(part);
  if (part.normals !== null) {
    geometry.setAttribute("normal", new THREE.BufferAttribute(part.normals, 3));
  }
  if (part.textureCoordinates !== null) {
    geometry.setAttribute("uv", new THREE.BufferAttribute(part.textureCoordinates, 2));
  }
  return geometry;
}
