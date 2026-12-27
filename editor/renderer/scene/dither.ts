/**
 * See-through surfaces drawn as a fine grid of points, and surfaces hatched to say that they cut.
 */

import * as THREE from "three";
import { clusteredDitherMatrix } from "../../viewer/settings/clusteredDither.ts";
import { userSettings } from "../window/userSettings.ts";
import { screenPixelRatio } from "./scene3d.ts";

function ditherFragment(size: number): string {
  const matrix = clusteredDitherMatrix(size);
  return `
uniform float ditherOpacity;
const float clusteredDither[${matrix.length}] = float[${matrix.length}](${matrix.map((value) => `${value}.0`).join(", ")});
`;
}

/**
 * Says which pixels are drawn. `inverted` takes the other pixels: "Mod highlight" uses the ones that the dithered
 * ground leaves free, so that neither hides the other.
 */
function ditherTest(size: number, inverted = false): string {
  const threshold = inverted
    ? `(${size * size - 1}.0 - clusteredDither[cell.x + cell.y * ${size}])`
    : `clusteredDither[cell.x + cell.y * ${size}]`;
  return `
  if (ditherOpacity < 1.0) {
    ivec2 cell = ivec2(mod(gl_FragCoord.xy, ${size}.0));
    if ((${threshold} + 0.5) / ${size * size}.0 > ditherOpacity) discard;
  }
`;
}

/** How much of a material is drawn, from 0 to 1. The drawing reads it again at each picture. */
interface Dither {
  value: number;
}

/** The dither of a material that `withDither` made. */
export function ditherOf(material: THREE.Material): Dither | undefined {
  return dithers.get(material);
}

const dithers = new WeakMap<THREE.Material, Dither>();

/** The width of each stripe, in pixels of the screen. */
const HATCH_WIDTH = 20;
/** The two greys of the stripes: red, green and blue from 0 to 1, in linear colours. */
const LIGHT_STRIPE = "vec3(0.507, 0.522, 0.552)";
const DARK_STRIPE = "vec3(0.133, 0.141, 0.155)";

/** The inside of what the slice cuts is drawn with stripes, as on the drawing of a building. */
function cutHatch(everywhere: boolean): string {
  return `
  if (${everywhere ? "true" : "!gl_FrontFacing"}) {
    float stripe = mod(floor((gl_FragCoord.x + gl_FragCoord.y) / ${(HATCH_WIDTH * Math.SQRT2 * screenPixelRatio()).toFixed(2)}), 2.0);
    // The colours are changed for the output, so the greys are the same with the outline and without it.
    gl_FragColor = linearToOutputTexel(vec4(mix(${LIGHT_STRIPE}, ${DARK_STRIPE}, stripe), 1.0));
  }
`;
}

/** Draws a material as a fine grid of points. `ditherOf(material).value` then says how much of it is drawn. */
export function withDither<M extends THREE.Material>(material: M, hatchEverywhere = false, inverted = false): M {
  const dither = { value: 1 };
  dithers.set(material, dither);
  material.onBeforeCompile = (shader) => {
    shader.uniforms["ditherOpacity"] = dither;
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `${ditherFragment(userSettings.ditherSize)}\nvoid main() {`)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\n${ditherTest(userSettings.ditherSize, inverted)}`)
      .replace("#include <dithering_fragment>", `#include <dithering_fragment>\n${cutHatch(hatchEverywhere)}`);
  };
  material.customProgramCacheKey = () => `clustered-dither-${userSettings.ditherSize}${hatchEverywhere ? "-hatched" : ""}${inverted ? "-inverted" : ""}`;
  return material;
}
