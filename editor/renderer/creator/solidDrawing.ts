/**
 * The drawing of the blocks that write, erase or dig matter. They are see-through, each kind in its own colour.
 */

import * as THREE from "three";
import { voxelSolidOf } from "../../viewer/blocks/voxelSolid.ts";
import type { ImportedModel } from "../../viewer/document/importedModel.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { THEME_3D } from "../theme.ts";
import { solidShape } from "./solidShapes.ts";

/** A block that adds matter is less see-through than a block that takes it away, which also shows its inside. */
const ADDS = { opacity: 0.45, side: THREE.FrontSide } as const;
const TAKES = { opacity: 0.3, side: THREE.DoubleSide } as const;

interface SolidColour {
  readonly faces: THREE.Material;
  readonly edges: THREE.Material;
}

export class SolidLook {
  readonly #colours = {
    write: solidColour(THEME_3D.shapeAdd, ADDS),
    erase: solidColour(THEME_3D.shapeDig, TAKES),
    dig: solidColour(THEME_3D.solidDig, TAKES),
    /** Write blocks that were baked together. */
    baked: solidColour(THEME_3D.solidBaked, ADDS),
  } as const;

  /** The shape is shared by all the blocks that have it. */
  draw(placement: ModPlacement, models: readonly ImportedModel[]): THREE.Mesh {
    const solid = voxelSolidOf(placement);
    const { geometry, edges } = solidShape(solid, models);
    const colour = this.#colours[placement.baked === true ? "baked" : solid.effect];
    const mesh = new THREE.Mesh(geometry, colour.faces);
    mesh.add(new THREE.LineSegments(edges, colour.edges));
    return mesh;
  }
}

function solidColour(color: number, look: typeof ADDS | typeof TAKES): SolidColour {
  return {
    faces: new THREE.MeshStandardMaterial({ color, roughness: 0.7, transparent: true, depthWrite: false, ...look }),
    edges: new THREE.LineBasicMaterial({ color }),
  };
}
