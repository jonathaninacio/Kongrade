/**
 * The drawing of the surface of a Water block: a plane with waves, on the top of its box.
 */

import * as THREE from "three";
import { AREA_METRES } from "../../../core/geometry/areaUnit.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { THEME_3D } from "../theme.ts";

const PICTURE_SIZE = 256;
const WAVE_COUNT = 6;
/** How far down each wave is from the one before it, in pixels, and where the first one is. */
const WAVE_GAP = 42;
const FIRST_WAVE = 22;
const WAVE_HEIGHT = 9;

export class WaterLook {
  readonly #geometry = new THREE.PlaneGeometry(AREA_METRES, AREA_METRES).rotateX(-Math.PI / 2).translate(0, AREA_METRES / 2, 0);
  #material: THREE.Material | null = null;

  surface(): THREE.Mesh {
    // The picture of the waves is made for the first Water block.
    this.#material ??= waveMaterial();
    return new THREE.Mesh(this.#geometry, this.#material);
  }
}

function waveMaterial(): THREE.Material {
  const canvas = makeElement("canvas");
  canvas.width = PICTURE_SIZE;
  canvas.height = PICTURE_SIZE;
  const pen = canvas.getContext("2d");
  if (pen !== null) {
    pen.strokeStyle = "#ffffff";
    pen.lineWidth = 6;
    pen.lineCap = "round";
    for (let row = 0; row < WAVE_COUNT; row += 1) {
      drawWave(pen, row);
    }
  }
  const waves = new THREE.CanvasTexture(canvas);
  waves.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ color: THEME_3D.mod, map: waves, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
}

/** Two whole waves across the picture. Each row starts a little further than the one before it. */
function drawWave(pen: CanvasRenderingContext2D, row: number): void {
  pen.beginPath();
  for (let x = 0; x <= PICTURE_SIZE; x += 4) {
    pen.lineTo(x, FIRST_WAVE + row * WAVE_GAP + WAVE_HEIGHT * Math.sin((x / PICTURE_SIZE) * Math.PI * 4 + row * 1.3));
  }
  pen.stroke();
}
