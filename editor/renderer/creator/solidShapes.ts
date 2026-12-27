/**
 * The shapes of the Write, Erase and Dig blocks, each with its edges.
 */

import * as THREE from "three";
import { RING_HOLE } from "../../../core/voxel/solids/solidTypes.ts";
import { VOXEL_SOLID_UNIT, type VoxelSolid } from "../../viewer/blocks/voxelSolid.ts";
import type { ImportedModel } from "../../viewer/document/importedModel.ts";
import { decodeTriangles } from "../../viewer/document/modelTriangles.ts";

export interface SolidShape {
  readonly geometry: THREE.BufferGeometry;
  readonly edges: THREE.BufferGeometry;
}

const SIDE = VOXEL_SOLID_UNIT;
const HALF = SIDE / 2;
/** An edge is drawn where two faces meet at more than this angle, in degrees. A round shape then has few edges. */
const EDGE_ANGLE = 20;
const MODEL_EDGE_ANGLE = 30;

/** The shapes of one unit, centred. A block stretches its shape. */
const PLAIN_SHAPES = {
  cube: withEdges(new THREE.BoxGeometry(SIDE, SIDE, SIDE), 1),
  // The edges of a rounder sphere would hide it.
  sphere: { geometry: new THREE.SphereGeometry(HALF, 32, 16), edges: new THREE.EdgesGeometry(new THREE.SphereGeometry(HALF, 12, 6), EDGE_ANGLE) },
  cylinder: withEdges(new THREE.CylinderGeometry(HALF, HALF, SIDE, 32, 1), EDGE_ANGLE),
  cone: withEdges(new THREE.ConeGeometry(HALF, SIDE, 32, 1), EDGE_ANGLE),
  // A pyramid is a cone with four sides, turned so that its faces look along X and Z.
  pyramid: withEdges(new THREE.ConeGeometry(SIDE * Math.SQRT1_2, SIDE, 4, 1).rotateY(Math.PI / 4).toNonIndexed(), EDGE_ANGLE),
  wedge: withEdges(wedgeGeometry(), EDGE_ANGLE),
  ring: withEdges(ringGeometry(), EDGE_ANGLE),
} as const satisfies Record<string, SolidShape>;

/** The cylinders of 3 to 12 sides already made, by their number of sides. */
const prisms = new Map<number, SolidShape>();
const modelShapes = new WeakMap<ImportedModel, SolidShape>();

/** The shape of a block. A block whose model was deleted shows as a cube. */
export function solidShape({ form, sides, model: modelId }: VoxelSolid, models: readonly ImportedModel[]): SolidShape {
  if (form === "model") {
    const model = models.find(({ id }) => id === modelId);
    return model === undefined ? PLAIN_SHAPES.cube : modelShape(model);
  }
  return form === "cylinder" && sides !== undefined ? prismShape(sides) : PLAIN_SHAPES[form];
}

function withEdges(geometry: THREE.BufferGeometry, angle: number): SolidShape {
  return { geometry, edges: new THREE.EdgesGeometry(geometry, angle) };
}

/** A cylinder with few sides. One of its corners is towards +Z, as in the game. */
function prismShape(sides: number): SolidShape {
  const known = prisms.get(sides);
  if (known !== undefined) {
    return known;
  }
  const shape = withEdges(new THREE.CylinderGeometry(HALF, HALF, SIDE, sides, 1), 1);
  prisms.set(sides, shape);
  return shape;
}

/** The triangles of all the parts of an imported model, at its own size. */
function modelShape(model: ImportedModel): SolidShape {
  const known = modelShapes.get(model);
  if (known !== undefined) {
    return known;
  }
  const parts = model.elements.map(({ triangles }) => decodeTriangles(triangles));
  const positions = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
  let start = 0;
  for (const part of parts) {
    positions.set(part, start);
    start += part.length;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  const shape = withEdges(geometry, MODEL_EDGE_ANGLE);
  modelShapes.set(model, shape);
  return shape;
}

/** A ramp: at its full height at its back (-Z), and at nothing at its front. */
function wedgeGeometry(): THREE.BufferGeometry {
  const corner = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x * HALF, y * HALF, z * HALF);
  const [leftFront, leftBack, leftTop] = [corner(-1, -1, 1), corner(-1, -1, -1), corner(-1, 1, -1)];
  const [rightFront, rightBack, rightTop] = [corner(1, -1, 1), corner(1, -1, -1), corner(1, 1, -1)];
  const faces = [
    [leftFront, leftTop, leftBack],
    [rightFront, rightBack, rightTop],
    [leftBack, rightBack, rightFront],
    [leftBack, rightFront, leftFront],
    [leftBack, leftTop, rightTop],
    [leftBack, rightTop, rightBack],
    [leftFront, rightFront, rightTop],
    [leftFront, rightTop, leftTop],
  ];
  const geometry = new THREE.BufferGeometry().setFromPoints(faces.flat());
  geometry.computeVertexNormals();
  return geometry;
}

/** A flat ring. Its hole goes from its top to its bottom. */
function ringGeometry(): THREE.BufferGeometry {
  const hole = HALF * RING_HOLE;
  const outline = [
    new THREE.Vector2(hole, -HALF),
    new THREE.Vector2(HALF, -HALF),
    new THREE.Vector2(HALF, HALF),
    new THREE.Vector2(hole, HALF),
    new THREE.Vector2(hole, -HALF),
  ];
  const geometry = new THREE.LatheGeometry(outline, 32).toNonIndexed();
  geometry.computeVertexNormals();
  return geometry;
}
