/**
 * Reads the textures of the game for the 3D view: the ones of the ground, and the ones of the models.
 *
 * They always come from the game of the user: Kongrade has none of them. `editor/textureCache.ts` keeps the ones that
 * were already read in the folder of the user, so that a map opens faster the next time.
 */

import { decodeAstc } from "../../../core/formats/astc/astc.ts";
import { decodeBc1 } from "../../../core/formats/textures/decodeBc1.ts";
import { decodeBc4 } from "../../../core/formats/textures/decodeBc4.ts";
import { readBntx, type Texture } from "../../../core/formats/textures/readBntx.ts";
import type { TextureFormat, TextureFormatKind } from "../../../core/formats/textures/textureFormats.ts";
import { nearestLevel, readTextureLevel, type TextureLevel } from "../../../core/formats/textures/textureLevel.ts";
import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";
import type { CompressedTexture, DecodedTexture } from "../gameModels/modelTypes.ts";

/**
 * The name of a texture, as a material gives it: "Rock189_Alb", or "DonkeyKongBody_Alb.0". It becomes the name of a
 * file of the folder "Tex". So it cannot start with a dot, or have two dots side by side: it could then lead out of the
 * folder.
 */
export const TEXTURE_NAME_PATTERN = /^(?!.*\.\.)[A-Za-z0-9_][A-Za-z0-9_.]{0,95}$/;

/** Gives 4 bytes for each pixel (red, green, blue and opacity), row by row. */
type LevelDecoder = (level: TextureLevel, format: TextureFormat) => Uint8Array;

/** The formats that the 3D view can read. The graphics card reads the format BC7 by itself (`readBc7Texture`). */
const DECODERS: ReadonlyMap<TextureFormatKind, LevelDecoder> = new Map<TextureFormatKind, LevelDecoder>([
  ["astc", ({ blocks, width, height }, { blockWidth, blockHeight, srgb }) => decodeAstc(blocks, { width, height, blockWidth, blockHeight, srgb })],
  ["bc1", ({ blocks, width, height }) => decodeBc1(blocks, width, height)],
  ["bc4", ({ blocks, width, height }) => decodeBc4(blocks, width, height)],
]);

function readGameTexture(source: GameFileSource, name: string): Texture {
  if (!TEXTURE_NAME_PATTERN.test(name)) {
    throw new Error(`"${name}" is not a texture name.`);
  }
  return readBntx(source.readFile(`Tex/${name}.bntx.zs`));
}

/**
 * Reads a texture of the format BC7, such as the ones that give its relief to the ground. It stays compressed. It has
 * the level `fromLevel` and all the smaller ones.
 */
export function readBc7Texture(source: GameFileSource, name: string, fromLevel: number): CompressedTexture {
  const texture = readGameTexture(source, name);
  if (texture.format.kind !== "bc7") {
    throw new Error(`The texture "${name}" is in ${texture.format.kind}, not BC7.`);
  }
  const first = nearestLevel(texture, fromLevel);
  const levels = texture.levels.slice(first).map((_, index) => readTextureLevel(texture, first + index));
  return { name, width: levels[0]?.width ?? 0, height: levels[0]?.height ?? 0, levels: levels.map(({ blocks }) => blocks) };
}

/** Reads the colours of one level of a texture. Level 0 has the full size, and each next one is twice smaller. */
export function decodeColorTexture(source: GameFileSource, name: string, level: number): DecodedTexture {
  const texture = readGameTexture(source, name);
  const decode = DECODERS.get(texture.format.kind);
  if (decode === undefined) {
    throw new Error(`The texture "${name}" is in ${texture.format.kind}; the viewer reads only ASTC, BC1 and BC4 textures.`);
  }
  const chosen = readTextureLevel(texture, level);
  return { name, width: chosen.width, height: chosen.height, rgba: decode(chosen, texture.format) };
}
