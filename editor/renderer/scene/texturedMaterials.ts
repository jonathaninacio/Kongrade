/**
 * The materials of the game's ground, with their textures and their shine.
 *
 * Each one is made once and is kept from one map to the next. It is white until its texture is read.
 */

import * as THREE from "three";
import type { VoxelMaterialLook } from "../../../core/voxel/materials/materialTypes.ts";
import type { EditMode } from "../../viewer/gameMap/editModes.ts";
import { userSettings } from "../window/userSettings.ts";
import { api } from "../window/viewerApi.ts";
import { withDither } from "./dither.ts";
import { ADDED_COLOR, ADDED_GLOW, type Look } from "./lookOpacity.ts";
import { forgetMaterial, track } from "./looks.ts";
import { requestRender } from "./renderLoop.ts";
import { scene } from "./scene3d.ts";
import { applyGlass, applyShine, forgetShine, GLASS, setShine } from "./shine.ts";
import { blankTexture, loadPackedTexture, loadTexture } from "./textureLoading.ts";
import { type TriplanarUniforms, withTriplanar } from "./triplanar.ts";

/** What makes a textured material different from another. */
interface MaterialChoice {
  readonly gameMaterial: string;
  readonly isAdded: boolean;
  readonly mode: EditMode;
  readonly look: Look;
}

const materials = new Map<string, THREE.MeshStandardMaterial>();
/** Done once a material has its texture and its shine. */
const dressed = new WeakMap<THREE.Material, Promise<void>>();
/** For each material: how many times its texture repeats, compared with the "Texture size" setting. */
const repeats = new Map<TriplanarUniforms, readonly [number, number]>();

/** Follows the "Texture size" setting. */
export function updateTextureScales(): void {
  for (const [{ triplanarScale }, [x, y]] of repeats) {
    triplanarScale.value.set(x / userSettings.textureSize, y / userSettings.textureSize);
  }
}

/** Gives a material of the ground. An object that takes such a material asks for it with the look "marker". */
export function texturedMaterial(gameMaterial: string, isAdded: boolean, mode: EditMode = "scene", look: Look = "piece"): THREE.MeshStandardMaterial {
  const key = [gameMaterial, isAdded, mode, look].join("|");
  const known = materials.get(key);
  if (known !== undefined) {
    return known;
  }
  const choice = { gameMaterial, isAdded, mode, look };
  const uniforms = newUniforms();
  const material = makeMaterial(choice, uniforms, false);
  materials.set(key, material);
  dressed.set(material, dressMaterial(key, choice, uniforms, material));
  return material;
}

/** Waits until a material has its texture and its shine. A picture is drawn only once, so it needs them at once. */
export async function whenDressed(material: THREE.Material): Promise<void> {
  await dressed.get(material);
}

function newUniforms(): TriplanarUniforms {
  const scale = 1 / userSettings.textureSize;
  const uniforms: TriplanarUniforms = {
    triplanarMap: { value: blankTexture },
    triplanarScale: { value: new THREE.Vector2(scale, scale) },
    packedMap: { value: blankTexture },
    usePackedRoughness: { value: 0 },
    rimColor: { value: new THREE.Color(0x000000) },
    rimStrength: { value: 0 },
    rimPower: { value: 1 },
  };
  repeats.set(uniforms, [1, 1]);
  return uniforms;
}

function makeMaterial({ isAdded, mode, look }: MaterialChoice, uniforms: TriplanarUniforms, isGlass: boolean): THREE.MeshStandardMaterial {
  const plain = isGlass ? new THREE.MeshPhysicalMaterial(GLASS) : new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const material = withTriplanar(withDither(plain), uniforms);
  setShine(material, { uniforms, shine: null, hasPackedTexture: false });
  if (isAdded) {
    material.emissive = new THREE.Color(ADDED_COLOR);
    material.emissiveIntensity = ADDED_GLOW;
  }
  return track(material, look, mode, { isKept: true });
}

/** Gives a material its colour, its texture and its shine, once they are read in the game. */
async function dressMaterial(key: string, choice: MaterialChoice, uniforms: TriplanarUniforms, material: THREE.MeshStandardMaterial): Promise<void> {
  const gameLook = await api.voxelMaterialLook(choice.gameMaterial);
  await colorMaterial(material, uniforms, gameLook);
  const packedTexture = gameLook.packedTexture === null ? null : await loadPackedTexture(gameLook.packedTexture);
  if (packedTexture !== null) {
    uniforms.packedMap.value = packedTexture;
  }
  const shown = gameLook.glass ? replaceWithGlass(key, choice, uniforms, material) : material;
  setShine(shown, { uniforms, shine: gameLook.shine, hasPackedTexture: packedTexture !== null });
  applyShine(shown);
  requestRender();
}

async function colorMaterial(
  material: THREE.MeshStandardMaterial,
  uniforms: TriplanarUniforms,
  { texture, average, tint, uvScale }: VoxelMaterialLook,
): Promise<void> {
  const loaded = texture === null ? null : await loadTexture(texture);
  if (loaded !== null) {
    uniforms.triplanarMap.value = loaded;
    repeats.set(uniforms, uvScale);
    updateTextureScales();
  }
  const base = loaded !== null ? [1, 1, 1] : average;
  if (base !== null) {
    // The game multiplies the texture by the tint.
    const [red = 1, green = 1, blue = 1] = base.map((part, index) => part * (tint?.[index] ?? 1));
    material.color.setRGB(red, green, blue, THREE.SRGBColorSpace);
  }
}

/** Glass is another kind of material, and only the game's files tell that a material is glass. */
function replaceWithGlass(key: string, choice: MaterialChoice, uniforms: TriplanarUniforms, material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const glass = makeMaterial(choice, uniforms, true);
  glass.color.copy(material.color);
  if (glass instanceof THREE.MeshPhysicalMaterial) {
    applyGlass(glass);
  }
  scene.traverse((node) => {
    if (node instanceof THREE.Mesh && node.material === material) {
      node.material = glass;
    }
  });
  materials.set(key, glass);
  forgetShine(material);
  forgetMaterial(material);
  return glass;
}
