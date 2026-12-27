/**
 * What the metals and the glass reflect in the view of the Voxelize page.
 *
 * ⚠️ The materials of the game are shared with View and Create, but a reflection belongs to the graphics context that
 * made it. So this view lends its own reflections to the materials while it draws, then gives the others back.
 */

import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

/** How blurred the reflections are. It is the same as in View and Create. */
const REFLECTION_BLUR = 0.04;

export class ViewReflections {
  readonly #texture: THREE.Texture;

  constructor(renderer: THREE.WebGLRenderer) {
    const generator = new THREE.PMREMGenerator(renderer);
    this.#texture = generator.fromScene(new RoomEnvironment(), REFLECTION_BLUR).texture;
    generator.dispose();
  }

  /** Runs `draw` while the materials that reflect something reflect the room of this view. */
  lendWhile(draw: () => void, materials: readonly THREE.MeshStandardMaterial[]): void {
    const reflecting = new Map(materials.filter(({ envMap }) => envMap !== null).map((material) => [material, material.envMap]));
    for (const material of reflecting.keys()) {
      material.envMap = this.#texture;
    }
    try {
      draw();
    } finally {
      reflecting.forEach((before, material) => {
        material.envMap = before;
      });
    }
  }
}
