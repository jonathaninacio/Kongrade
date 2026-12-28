/**
 * The parts of a model in the 3D view: their shapes, and their look in plain colours or with the textures of the game.
 */

import * as THREE from "three";
import { surfaceGeometry } from "../scene/geometries.ts";
import { materialColor } from "../scene/materialColors.ts";
import { texturedMaterial, whenDressed } from "../scene/texturedMaterials.ts";
import { windowState } from "../window/windowState.ts";

export interface ShownPart {
  /** Three numbers for each point. */
  readonly positions: Float32Array;
  /** Three points for each triangle. Null: the points are the triangles, one after the other. */
  readonly indices: Uint32Array | null;
  /** The slot of its material. It gives the plain colour. */
  readonly slot: string;
  /** The material of the game that gives the textures. Null: the part has its plain colour. */
  readonly gameMaterial: string | null;
}

type PartMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

const PLAIN_ROUGHNESS = 0.9;

export class ShownParts {
  readonly group = new THREE.Group();
  #meshes: readonly PartMesh[] = [];
  /** The shapes on the screen, by their points. A part that only takes another material keeps its shape. */
  #geometries = new Map<Float32Array, THREE.BufferGeometry>();
  /** The colours, by the slot. They belong to this view, and not to View or Create. */
  readonly #plain = new Map<string, THREE.MeshStandardMaterial>();
  /** Counts the changes, so that a texture that comes too late is not put on another part. */
  #change = 0;

  get meshes(): readonly PartMesh[] {
    return this.#meshes;
  }

  show(parts: readonly ShownPart[]): void {
    this.#change += 1;
    const before = this.#geometries;
    this.#geometries = new Map(parts.map((part) => [part.positions, before.get(part.positions) ?? geometryOf(part)]));
    before.forEach((geometry, positions) => {
      if (!this.#geometries.has(positions)) {
        geometry.dispose();
      }
    });
    this.#meshes = parts.map((part) => new THREE.Mesh(this.#geometries.get(part.positions), this.#plainMaterial(part.slot)));
    this.group.clear();
    this.#meshes.forEach((mesh, index) => {
      this.group.add(mesh);
      void this.#dress(mesh, parts[index]?.gameMaterial ?? null);
    });
  }

  /** The part keeps its plain colour until its textures are read. */
  async #dress(mesh: PartMesh, gameMaterial: string | null): Promise<void> {
    if (gameMaterial === null) {
      return;
    }
    const change = this.#change;
    // The materials of the other modes are paler, so the one of the current mode is taken.
    const askMaterial = (): THREE.MeshStandardMaterial => texturedMaterial(gameMaterial, false, windowState.currentMode, "marker");
    await whenDressed(askMaterial());
    if (change === this.#change) {
      // Glass takes another material when it is read, so the material is asked again.
      mesh.material = askMaterial();
    }
  }

  #plainMaterial(slot: string): THREE.MeshStandardMaterial {
    // The surface of a file can be the wrong way round, so both of its faces show.
    const known = this.#plain.get(slot) ?? new THREE.MeshStandardMaterial({ color: materialColor(slot), roughness: PLAIN_ROUGHNESS, side: THREE.DoubleSide });
    this.#plain.set(slot, known);
    return known;
  }
}

function geometryOf({ positions, indices }: ShownPart): THREE.BufferGeometry {
  if (indices !== null) {
    return surfaceGeometry({ positions, indices });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}
