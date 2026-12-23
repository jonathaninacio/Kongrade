/**
 * Solids: the Write, Erase and Dig blocks of Kongrade Editor's Create (a cube, a sphere, an upright cylinder, a cone, a
 * pyramid, a wedge or a ring, placed, turned and stretched), turned into the voxel cells of one piece on the player's
 * computer.
 *
 * As `shapes.ts`, each grid sample gets its signed distance to the solids (negative inside). The Write solids of a
 * material are joined (the smallest distance); then every Erase or Dig solid takes its matter away from all materials
 * (the largest of the distance and minus the distance to the cut). An Erase solid takes every material away; a Dig
 * solid only its own material (`material`), leaving the others whole. These are Kongrade's own
 * blocks: the game's Dig shapes (which may spare BaseRock) are not used.
 *
 * The distances of stretched spheres and cylinders, and those outside a cone, a pyramid or a wedge, are close
 * approximations (exact for a round sphere or cylinder): they only decide where the surface goes between two samples.
 *
 * A cube, cylinder or ring may have round edges (`rounding`), a cylinder may be a prism of 3 to 12 sides (`sides`), and
 * any solid but a model may have bumps on its surface (`relief`, core/voxel/solidNoise.ts),
 * to build a whole decor of Write blocks that does not look like a heap of geometric shapes.
 *
 * The cone, pyramid, wedge and ring stand on their base: the cone's and the pyramid's tips are up; the wedge is a ramp that climbs towards
 * its own -Z, full height at its back and none at its front; the ring lies flat, its hole along its own Y.
 *
 * A "model" solid is one of the author's imported models: its triangles (`mesh`, in metres in
 * its own frame, at its imported size) are stretched by `size` (1: its own size), turned and moved into the piece's
 * frame, then measured on the whole grid as an imported model is (core/voxel/meshPiece.ts; it must be closed). A Write
 * model keeps each element's material; an Erase or Dig model cuts with all its elements.
 */

import { cellsFromSignedDistance, type VoxelCells } from "../formats/vgeob.ts";
import { affineOf, applyAffine, invertAffine, type Affine } from "./carve.ts";
import { meshBounds, signedDistances, type MeshElement } from "./meshPiece.ts";
import { sampleRange, type ShapedPiece } from "./shapes.ts";
import { RELIEF_NOISES, reliefNoise, type ReliefNoise } from "./solidNoise.ts";
import { cellCountOf, checkGridSize, makeGridAround, mapVector, samplePosition, type Vector3, type VoxelGrid } from "./voxelGrid.ts";

export const SOLID_FORMS = ["cube", "sphere", "cylinder", "model", "cone", "pyramid", "wedge", "ring"] as const;
export type SolidForm = (typeof SOLID_FORMS)[number];
/** The forms whose edges can be round (`rounding`). */
export const ROUNDED_FORMS: readonly SolidForm[] = ["cube", "cylinder", "ring"];
/** A ring's hole, against its whole width. */
export const RING_HOLE = 0.6;
export const SOLID_EFFECTS = ["write", "erase", "dig"] as const;
export type SolidEffect = (typeof SOLID_EFFECTS)[number];

/**
 * A solid in the piece's own frame: its centre, its size along its own axes (metres; for a model, how much its own size
 * is stretched on each axis), its turn (degrees, Z·Y·X).
 */
export interface Solid {
  readonly form: SolidForm;
  readonly effect: SolidEffect;
  readonly center: Vector3;
  readonly size: Vector3;
  readonly rotation: Vector3;
  /** A Write solid's material slot ("Rock_Type_00"); the one a Dig solid takes away; ignored by an Erase solid. */
  readonly material: string;
  /** A "model" solid's elements (each its triangles and material slot); absent for the other forms. */
  readonly mesh?: readonly MeshElement[];
  /** A cylinder's number of sides (3 to 12: a prism, a vertex towards its own +Z); absent: round. */
  readonly sides?: number;
  /** How round its edges are (metres; a cube's, a cylinder's and a ring's): absent or 0, sharp. */
  readonly rounding?: number;
  /** Bumps on its surface (absent: smooth): see `SolidRelief`. */
  readonly relief?: SolidRelief;
}

/**
 * Bumps on a solid's surface: the surface moved in or out by up to `strength` metres by a noise of
 * features about `size` metres across (core/voxel/solidNoise.ts), `seed` choosing the pattern. The noise is in the
 * solid's own frame: it moves and turns with it. Not for a model solid.
 */
export interface SolidRelief {
  /** Which noise: Value (soft bumps), Perlin (waves) or Worley (cells, like cut stone). */
  readonly noise: ReliefNoise;
  readonly strength: number;
  readonly size: number;
  readonly seed: number;
  /**
   * Only on its lower half (along its own Y), growing from none at its middle to all at its bottom: a smooth top and a
   * rough bottom. Absent: everywhere.
   */
  readonly lowerHalf?: true;
}

/**
 * Reads a relief written in a mod's document or patch: { noise?, strength, size, seed, lowerHalf? } (absent noise: Perlin). A
 * "layers" written before the layers were fixed at 4 is ignored.
 */
export function readSolidRelief(value: unknown, where: string): SolidRelief {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${where} must be an object { "noise", "strength", "size", "seed" }.`);
  }
  const record = value as Record<string, unknown>;
  const noise = record["noise"] ?? "perlin";
  if (typeof noise !== "string" || !(RELIEF_NOISES as readonly string[]).includes(noise)) {
    throw new Error(`${where}.noise must be one of ${RELIEF_NOISES.join(", ")}.`);
  }
  const read = (key: keyof typeof SOLID_RELIEF_LIMITS): number => {
    const found = record[key];
    const [low, high] = SOLID_RELIEF_LIMITS[key];
    const whole = key === "seed";
    if (typeof found !== "number" || !Number.isFinite(found) || found < low || found > high || (whole && !Number.isInteger(found))) {
      throw new Error(`${where}.${key} must be ${whole ? "a whole number" : "a number"} from ${low} to ${high}.`);
    }
    return found;
  };
  const lowerHalf = record["lowerHalf"];
  if (lowerHalf !== undefined && typeof lowerHalf !== "boolean") {
    throw new Error(`${where}.lowerHalf must be true or false.`);
  }
  return { noise: noise as ReliefNoise, strength: read("strength"), size: read("size"), seed: read("seed"), ...(lowerHalf === true ? { lowerHalf } : {}) };
}

/** The limits of a solid's sides, rounding and relief. */
export const SOLID_SIDES_LIMITS = [3, 12] as const;
export const SOLID_ROUNDING_LIMITS = [0, 50] as const;
export const SOLID_RELIEF_LIMITS = { strength: [0, 50], size: [0.5, 200], seed: [0, 9999] } as const;

/** A model solid's elements, checked. */
function meshOf(solid: Solid): readonly MeshElement[] {
  if (solid.mesh === undefined || solid.mesh.length === 0) {
    throw new Error("A model solid needs its model's triangles.");
  }
  return solid.mesh;
}

/** The solid's box in its own frame (centred, but the stretched model's box). */
function localBox(solid: Solid): { minimum: Vector3; maximum: Vector3 } {
  if (solid.form === "model") {
    const { minimum, maximum } = meshBounds(meshOf(solid));
    const low = mapVector(minimum, (value, axis) => value * solid.size[axis]);
    const high = mapVector(maximum, (value, axis) => value * solid.size[axis]);
    return { minimum: mapVector(low, (value, axis) => Math.min(value, high[axis])), maximum: mapVector(low, (value, axis) => Math.max(value, high[axis])) };
  }
  // The relief may push the surface out by its strength.
  const grow = solid.relief?.strength ?? 0;
  const half = mapVector(solid.size, (value) => value / 2 + grow);
  return { minimum: mapVector(half, (value) => -value), maximum: half };
}

/** The transform from the piece's frame into the solid's own frame (its centre at 0, unturned). */
function toLocal(solid: Solid): Affine {
  return invertAffine(affineOf({ position: solid.center, rotation: solid.rotation, scale: [1, 1, 1] }));
}

/** The box (along the piece's axes) that holds a solid. */
export function solidBounds(solid: Solid): { minimum: Vector3; maximum: Vector3 } {
  const toPiece = affineOf({ position: solid.center, rotation: solid.rotation, scale: [1, 1, 1] });
  const box = localBox(solid);
  const minimum: [number, number, number] = [Infinity, Infinity, Infinity];
  const maximum: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let corner = 0; corner < 8; corner++) {
    const local: Vector3 = [
      corner & 1 ? box.maximum[0] : box.minimum[0],
      corner & 2 ? box.maximum[1] : box.minimum[1],
      corner & 4 ? box.maximum[2] : box.minimum[2],
    ];
    const point = applyAffine(toPiece, local);
    for (let axis = 0; axis < 3; axis++) {
      minimum[axis] = Math.min(minimum[axis] ?? Infinity, point[axis] ?? 0);
      maximum[axis] = Math.max(maximum[axis] ?? -Infinity, point[axis] ?? 0);
    }
  }
  return { minimum, maximum };
}

/** The signed distance from a point of the solid's own frame to the solid (negative inside), its relief included. */
function localDistance(solid: Pick<Solid, "form" | "sides" | "rounding" | "relief">, point: Vector3, half: Vector3): number {
  const smooth = smoothDistance(solid, point, half);
  const relief = solid.relief;
  // The noise (0 to 1) centred on the base shape's surface (added outside only, it made the shape
  // thicker): its lower half digs in, its upper half goes out, by up to `strength` metres each way.
  if (relief === undefined || relief.strength <= 0) {
    return smooth;
  }
  const noise = reliefNoise(relief.noise, point, relief.size, relief.seed);
  return smooth - relief.strength * reliefWeight(relief, point[1], half[1]) * (2 * noise - 1);
}

/**
 * How much of the relief a height of the solid's own frame gets: all of it; with `lowerHalf`, none from the middle up,
 * then more and more down to all of it at the bottom (smoothly: no step in the surface).
 */
export function reliefWeight(relief: Pick<SolidRelief, "lowerHalf">, y: number, halfHeight: number): number {
  if (relief.lowerHalf !== true) {
    return 1;
  }
  const t = Math.min(1, Math.max(0, -y / halfHeight));
  return t * t * (3 - 2 * t);
}

/** The signed distance to the smooth solid (no relief). */
function smoothDistance({ form, sides, rounding }: Pick<Solid, "form" | "sides" | "rounding">, point: Vector3, half: Vector3): number {
  const [x, y, z] = point;
  const [hx, hy, hz] = half;
  if (form === "cube") {
    // Rounded: the box shrunk by the radius, then grown back round (at most half its smallest size).
    const radius = Math.min(rounding ?? 0, hx, hy, hz);
    const offsets = [Math.abs(x) - hx + radius, Math.abs(y) - hy + radius, Math.abs(z) - hz + radius];
    const outside = Math.hypot(...offsets.map((value) => Math.max(value, 0)));
    return outside + Math.min(Math.max(...offsets), 0) - radius;
  }
  if (form === "sphere") {
    // An ellipsoid: k0 (k0 − 1) / k1, exact for a sphere.
    const k0 = Math.hypot(x / hx, y / hy, z / hz);
    const k1 = Math.hypot(x / (hx * hx), y / (hy * hy), z / (hz * hz));
    return k1 === 0 ? -Math.min(hx, hy, hz) : (k0 * (k0 - 1)) / k1;
  }
  if (form === "cone") {
    // Its slant, in the plane of its axis: from the base's edge (at the bottom) to the tip (at the top).
    const width = Math.min(hx, hz);
    const out = Math.hypot(x / hx, z / hz) * width;
    return Math.max((2 * hy * out + width * (y - hy)) / Math.hypot(2 * hy, width), -y - hy);
  }
  if (form === "pyramid") {
    // Its four faces (two and two alike), and its base.
    const face = (out: number, width: number): number => (2 * hy * Math.abs(out) + width * (y - hy)) / Math.hypot(2 * hy, width);
    return Math.max(face(x, hx), face(z, hz), -y - hy);
  }
  if (form === "wedge") {
    // Its slope goes through its middle, from the top of its back (-Z) to the bottom of its front (+Z).
    return Math.max((hz * y + hy * z) / Math.hypot(hy, hz), Math.abs(x) - hx, -y - hy, -z - hz);
  }
  if (form === "ring") {
    // Its cross-section, on one side of the hole, is a box: rounded as the cube.
    const width = Math.min(hx, hz);
    const wall = ((1 - RING_HOLE) / 2) * width;
    const radius = Math.min(rounding ?? 0, wall, hy);
    const across = Math.abs(Math.hypot(x / hx, z / hz) * width - ((1 + RING_HOLE) / 2) * width) - wall + radius;
    const height = Math.abs(y) - hy + radius;
    return Math.hypot(Math.max(across, 0), Math.max(height, 0)) + Math.min(Math.max(across, height), 0) - radius;
  }
  // An upright cylinder (along its own Y), its cross-section an ellipse of half sizes hx, hz; with `sides`, the
  // regular polygon in that ellipse (its vertices on it, one towards +Z, as three.js draws a cylinder of that many
  // segments). Rounded as the cube.
  const radius = Math.min(rounding ?? 0, hx, hy, hz);
  const [nx, nz] = [x / hx, z / hz];
  const across = Math.hypot(nx, nz);
  let flat = across;
  if (sides !== undefined) {
    const sector = (2 * Math.PI) / sides;
    const angle = Math.atan2(nx, nz);
    const local = angle - sector * Math.floor(angle / sector) - sector / 2;
    // How far out along its edge's normal, against the edge's distance (cos π/n), made 1 at the edge.
    flat = (across * Math.cos(local)) / Math.cos(Math.PI / sides);
  }
  const radial = (flat - 1) * Math.min(hx, hz) + radius;
  const vertical = Math.abs(y) - hy + radius;
  return Math.hypot(Math.max(radial, 0), Math.max(vertical, 0)) + Math.min(Math.max(radial, vertical), 0) - radius;
}

/** The signed distance from a point of the piece's frame to a solid (but a model, measured on a grid). */
export function distanceToSolid(point: Vector3, solid: Solid, local: Affine = toLocal(solid)): number {
  if (solid.form === "model") {
    throw new Error("A model solid is measured on the piece's grid (modelDistances).");
  }
  return localDistance(solid, applyAffine(local, point), mapVector(solid.size, (value) => value / 2));
}

/**
 * A model solid's signed distances on the whole grid, by material (its elements of one material joined): its triangles
 * stretched, turned and moved into the piece's frame.
 */
function modelDistances(solid: Solid, grid: VoxelGrid): Map<string, Float64Array> {
  const toPiece = affineOf({ position: solid.center, rotation: solid.rotation, scale: solid.size });
  const origin = samplePosition(grid, 0, 0, 0);
  const byMaterial = new Map<string, Float64Array>();
  for (const element of meshOf(solid)) {
    const moved = new Float32Array(element.triangles.length);
    for (let index = 0; index < moved.length; index += 3) {
      const point = applyAffine(toPiece, [element.triangles[index] ?? 0, element.triangles[index + 1] ?? 0, element.triangles[index + 2] ?? 0]);
      moved[index] = point[0];
      moved[index + 1] = point[1];
      moved[index + 2] = point[2];
    }
    const distances = signedDistances(moved, origin, grid.cellSize, grid.size);
    const joined = byMaterial.get(element.material);
    if (joined === undefined) {
      byMaterial.set(element.material, distances);
    } else {
      for (let index = 0; index < joined.length; index++) {
        joined[index] = Math.min(joined[index] ?? Infinity, distances[index] ?? Infinity);
      }
    }
  }
  return byMaterial;
}

/** A model solid's distances to all its elements (an Erase or Dig model cuts with every element). */
function joinedDistances(byMaterial: ReadonlyMap<string, Float64Array>): Float64Array | undefined {
  let joined: Float64Array | undefined;
  for (const distances of byMaterial.values()) {
    if (joined === undefined) {
      joined = Float64Array.from(distances);
    } else {
      for (let index = 0; index < joined.length; index++) {
        joined[index] = Math.min(joined[index] ?? Infinity, distances[index] ?? Infinity);
      }
    }
  }
  return joined;
}

/** The materials a Write solid adds: its own, or its model's elements'. */
function writtenMaterials(solid: Solid): string[] {
  return solid.form === "model" ? meshOf(solid).map((element) => element.material) : [solid.material];
}

/**
 * Builds the cells of a piece made of solids, on a grid of `cellSize` that holds its Write solids (a cut outside them
 * changes nothing). Each solid is only measured near its own box, as in `buildShapedPiece`.
 */
export function buildSolidPiece(solids: readonly Solid[], cellSize: number): ShapedPiece {
  const writes = solids.filter((solid) => solid.effect === "write");
  const cuts = solids.filter((solid) => solid.effect !== "write");
  if (writes.length === 0) {
    throw new Error("A piece made of solids needs at least one Write solid.");
  }
  const writeBounds = writes.map(solidBounds);
  const origin: Vector3 = [0, 0, 0];
  const minimum = mapVector(origin, (_, axis) => Math.min(...writeBounds.map((box) => box.minimum[axis])));
  const maximum = mapVector(origin, (_, axis) => Math.max(...writeBounds.map((box) => box.maximum[axis])));
  const grid = makeGridAround(minimum, maximum, cellSize);
  checkGridSize(grid, new Set(writes.flatMap(writtenMaterials)).size);
  const [sizeX, sizeY] = grid.size;
  // Calls `visit` with each sample index and position that can be within one cell of `box`.
  const near = (box: { minimum: Vector3; maximum: Vector3 }, visit: (index: number, point: Vector3) => void): void => {
    const [firstX, lastX] = sampleRange(grid, 0, box.minimum[0], box.maximum[0]);
    const [firstY, lastY] = sampleRange(grid, 1, box.minimum[1], box.maximum[1]);
    const [firstZ, lastZ] = sampleRange(grid, 2, box.minimum[2], box.maximum[2]);
    for (let z = firstZ; z <= lastZ; z++) {
      for (let y = firstY; y <= lastY; y++) {
        for (let x = firstX; x <= lastX; x++) {
          visit(x + sizeX * (y + sizeY * z), samplePosition(grid, x, y, z));
        }
      }
    }
  };
  // The models are measured once, on the whole grid.
  const models = new Map<Solid, Map<string, Float64Array>>();
  for (const solid of solids) {
    if (solid.form === "model") {
      models.set(solid, modelDistances(solid, grid));
    }
  }
  const cutModels = new Map<Solid, Float64Array | undefined>();
  for (const cut of cuts) {
    const byMaterial = models.get(cut);
    if (byMaterial !== undefined) {
      cutModels.set(cut, joinedDistances(byMaterial));
    }
  }
  const cellsByMaterial = new Map<string, VoxelCells>();
  for (const material of [...new Set(writes.flatMap(writtenMaterials))].sort()) {
    const distances = new Float64Array(cellCountOf(grid)).fill(Number.POSITIVE_INFINITY);
    writes.forEach((solid, index) => {
      const box = writeBounds[index];
      if (box === undefined) {
        return;
      }
      const model = models.get(solid)?.get(material);
      if (model !== undefined) {
        for (let sample = 0; sample < distances.length; sample++) {
          distances[sample] = Math.min(distances[sample] ?? Number.POSITIVE_INFINITY, model[sample] ?? Number.POSITIVE_INFINITY);
        }
        return;
      }
      if (solid.form === "model" || solid.material !== material) {
        return;
      }
      const local = toLocal(solid);
      near(box, (sample, point) => {
        distances[sample] = Math.min(distances[sample] ?? Number.POSITIVE_INFINITY, distanceToSolid(point, solid, local));
      });
    });
    for (const cut of cuts) {
      if (cut.effect === "dig" && cut.material !== material) {
        continue;
      }
      if (cut.form === "model") {
        const model = cutModels.get(cut);
        for (let sample = 0; model !== undefined && sample < distances.length; sample++) {
          distances[sample] = Math.max(distances[sample] ?? Number.POSITIVE_INFINITY, -(model[sample] ?? Number.POSITIVE_INFINITY));
        }
        continue;
      }
      const local = toLocal(cut);
      near(solidBounds(cut), (sample, point) => {
        distances[sample] = Math.max(distances[sample] ?? Number.POSITIVE_INFINITY, -distanceToSolid(point, cut, local));
      });
    }
    cellsByMaterial.set(material, cellsFromSignedDistance(distances, cellSize));
  }
  return { grid, cellsByMaterial };
}
