/**
 * The shine of the game's materials, and how glass is drawn.
 */

import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { VoxelMaterialShine } from "../../../core/voxel/materials/materialTypes.ts";
import { userSettings } from "../window/userSettings.ts";
import { requestRender } from "./renderLoop.ts";
import { renderer } from "./scene3d.ts";
import type { TriplanarUniforms } from "./triplanar.ts";

/**
 * How three.js bends the light through a glass block. The shader of the game is not used.
 *
 * While some glass is in the view, three.js draws everything behind it a second time.
 */
export const GLASS = { ior: 1.5, thickness: 1.5, roughness: 0.05 } as const;
/** With "Glass" off, the glass is only see-through, and nothing is drawn twice. */
const PLAIN_GLASS_OPACITY = 0.3;
/** How rough a material is while "Shiny materials" is off. */
const DULL_ROUGHNESS = 0.9;
/** How blurred the reflections of the room are. */
const REFLECTION_BLUR = 0.04;

interface MaterialShine {
  readonly uniforms: TriplanarUniforms;
  /** Null until it is read in the game. */
  readonly shine: VoxelMaterialShine | null;
  readonly hasPackedTexture: boolean;
}

const shines = new Map<THREE.MeshStandardMaterial, MaterialShine>();
let reflections: THREE.Texture | null = null;

export function setShine(material: THREE.MeshStandardMaterial, shine: MaterialShine): void {
  shines.set(material, shine);
}

export function forgetShine(material: THREE.MeshStandardMaterial): void {
  shines.delete(material);
}

/** Draws every glass again, after a change of the "Glass" setting. */
export function applyGlassToAll(): void {
  [...shines.keys()].filter((material) => material instanceof THREE.MeshPhysicalMaterial).forEach(applyGlass);
  requestRender();
}

/** Gives every material its shine again, after a change of the "Shiny materials" setting. */
export function applyShineToAll(): void {
  [...shines.keys()].forEach(applyShine);
}

export function applyGlass(material: THREE.MeshPhysicalMaterial): void {
  const { glassShown } = userSettings;
  material.transmission = glassShown ? 1 : 0;
  material.transparent = !glassShown;
  material.opacity = glassShown ? 1 : PLAIN_GLASS_OPACITY;
  material.depthWrite = glassShown;
  material.needsUpdate = true;
  applyShine(material);
}

export function applyShine(material: THREE.MeshStandardMaterial): void {
  const found = shines.get(material);
  if (found === undefined) {
    return;
  }
  const { uniforms, shine, hasPackedTexture } = found;
  // Only glass is made with this kind of material.
  if (material instanceof THREE.MeshPhysicalMaterial) {
    shineAsGlass(material, uniforms);
    return;
  }
  if (shine === null || !userSettings.shinyMaterials) {
    material.metalness = 0;
    material.roughness = DULL_ROUGHNESS;
    uniforms.usePackedRoughness.value = 0;
    uniforms.rimStrength.value = 0;
    setReflections(material, false);
    return;
  }
  const { metalness, roughness, rim } = shine;
  material.metalness = metalness;
  material.roughness = roughness ?? 1;
  uniforms.usePackedRoughness.value = roughness === null && hasPackedTexture ? 1 : 0;
  uniforms.rimStrength.value = rim?.strength ?? 0;
  if (rim !== null) {
    uniforms.rimColor.value.setRGB(...rim.color, THREE.SRGBColorSpace);
    uniforms.rimPower.value = rim.power;
  }
  setReflections(material, metalness > 0);
}

/** Glass is smooth and is never a metal, because no light goes through a metal. */
function shineAsGlass(material: THREE.MeshPhysicalMaterial, uniforms: TriplanarUniforms): void {
  material.metalness = 0;
  material.roughness = GLASS.roughness;
  uniforms.usePackedRoughness.value = 0;
  uniforms.rimStrength.value = 0;
  setReflections(material, true);
}

function setReflections(material: THREE.MeshStandardMaterial, isReflecting: boolean): void {
  const wanted = isReflecting ? roomReflections() : null;
  if (material.envMap !== wanted) {
    material.envMap = wanted;
    material.needsUpdate = true;
  }
}

/** What the metals and the glass reflect: a plain lit room. It is made once. */
function roomReflections(): THREE.Texture {
  if (reflections === null) {
    const generator = new THREE.PMREMGenerator(renderer);
    reflections = generator.fromScene(new RoomEnvironment(), REFLECTION_BLUR).texture;
    generator.dispose();
  }
  return reflections;
}
