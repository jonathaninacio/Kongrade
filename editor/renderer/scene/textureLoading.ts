/**
 * The textures of the game. Each one is read once.
 */

import * as THREE from "three";
import type { CompressedTexture, DecodedTexture } from "../../viewer/gameModels/modelTypes.ts";
import { api } from "../window/viewerApi.ts";
import { renderer } from "./scene3d.ts";

/** Null when the game does not give the texture. */
type LoadedTexture = Promise<THREE.Texture | null>;

/** A white point. It stands for a texture while the texture is loading. */
export const blankTexture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
blankTexture.needsUpdate = true;

const colorTextures = new Map<string, LoadedTexture>();
const opacityTextures = new Map<string, LoadedTexture>();
const packedTextures = new Map<string, LoadedTexture>();

export function loadTexture(name: string): LoadedTexture {
  return loadOnce(colorTextures, name, async () => {
    const decoded = await api.colorTexture(name);
    if (decoded === null) {
      return null;
    }
    const texture = plainTexture(decoded, THREE.SRGBColorSpace);
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
  });
}

/** A texture that says how opaque a surface is. Its numbers are not colours, so they are never converted. */
export function loadOpacityTexture(name: string): LoadedTexture {
  return loadOnce(opacityTextures, name, async () => {
    const decoded = await api.colorTexture(name);
    return decoded === null ? null : plainTexture(decoded, THREE.NoColorSpace);
  });
}

/** A texture that says how rough a material is. It stays compressed, so it needs a graphics card that reads BC7. */
export function loadPackedTexture(name: string): LoadedTexture {
  return loadOnce(packedTextures, name, async () => {
    const packed = renderer.extensions.has("EXT_texture_compression_bptc") ? await api.voxelPackedTexture(name) : null;
    return packed === null ? null : compressedTexture(packed);
  });
}

function loadOnce(textures: Map<string, LoadedTexture>, name: string, load: () => LoadedTexture): LoadedTexture {
  const loading = textures.get(name) ?? load();
  textures.set(name, loading);
  return loading;
}

function plainTexture({ rgba, width, height }: DecodedTexture, colorSpace: THREE.ColorSpace): THREE.Texture {
  const texture = new THREE.DataTexture(rgba, width, height, THREE.RGBAFormat);
  texture.colorSpace = colorSpace;
  texture.generateMipmaps = true;
  return repeated(texture);
}

function compressedTexture({ levels, width, height }: CompressedTexture): THREE.Texture {
  // Each level is half the size of the one before.
  const mipmaps = levels.map((data, level) => ({ data, width: Math.max(1, width >> level), height: Math.max(1, height >> level) }));
  const texture = new THREE.CompressedTexture(mipmaps, width, height, THREE.RGBA_BPTC_Format);
  texture.generateMipmaps = false;
  return repeated(texture);
}

function repeated(texture: THREE.Texture): THREE.Texture {
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
}
