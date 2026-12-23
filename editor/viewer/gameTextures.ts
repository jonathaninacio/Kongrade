/**
 * The game's colour textures (of the terrain and of the models), decoded from the user's game files for the viewer
 * ("Tex/<name>.bntx.zs", in the Switch's block linear order: ASTC of any block size, BC1 or BC4). Nothing is stored in the
 * project; the app may keep decoded copies in the user's own cache folder (editor/textureCache.ts).
 */

import { decodeAstc } from "../../core/formats/astc.ts";
import { decodeBc1 } from "../../core/formats/bc1.ts";
import { decodeBc4 } from "../../core/formats/bc4.ts";
import { readBntx } from "../../core/formats/bntx.ts";
import { deswizzle, levelBlockHeight } from "../../core/formats/tegraSwizzle.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import type { CompressedTexture, DecodedTexture } from "./sceneData.ts";

/**
 * A texture's name, as materials give it ("Rock189_Alb", "DonkeyKongBody_Alb.0"): letters, digits, "_" and single
 * dots, never at the start, so that it stays one file of "Tex/".
 */
export const TEXTURE_NAME_PATTERN = /^(?!.*\.\.)[A-Za-z0-9_][A-Za-z0-9_.]{0,95}$/;

/**
 * A BC7 texture (the terrain's "_Pnrm"), from level `fromLevel` down to the smallest, each level put back in row
 * order but kept compressed: the graphics card reads BC7 itself. Throws when the texture is not BC7.
 */
export function readBc7Texture(source: GameFileSource, name: string, fromLevel: number): CompressedTexture {
  if (!TEXTURE_NAME_PATTERN.test(name)) {
    throw new Error(`"${name}" is not a texture name.`);
  }
  const texture = readBntx(source.readFile(`Tex/${name}.bntx.zs`));
  if (texture.format.kind !== "bc7") {
    throw new Error(`The texture "${name}" is in ${texture.format.kind}, not BC7.`);
  }
  const first = Math.min(Math.max(0, fromLevel), texture.levels.length - 1);
  const levels: Uint8Array[] = [];
  for (let level = first; level < texture.levels.length; level++) {
    const width = Math.max(1, texture.width >> level);
    const height = Math.max(1, texture.height >> level);
    const wide = Math.ceil(width / 4);
    const tall = Math.ceil(height / 4);
    levels.push(deswizzle(texture.levels[level] ?? new Uint8Array(), wide, tall, 16, levelBlockHeight(tall, texture.blockHeightLog2)));
  }
  return { name, width: Math.max(1, texture.width >> first), height: Math.max(1, texture.height >> first), levels };
}

/**
 * The texture's level `level` (0 = full size, 1 = half…; past the smallest level, the smallest), decoded to RGBA.
 * Throws when the texture's format is not one the viewer reads: ASTC (all the terrain's colour textures, and almost
 * all the models'), BC1 (a few models' colours) or BC4 (a few opacity textures, one channel copied to red, green and
 * blue).
 */
export function decodeColorTexture(source: GameFileSource, name: string, level: number): DecodedTexture {
  if (!TEXTURE_NAME_PATTERN.test(name)) {
    throw new Error(`"${name}" is not a texture name.`);
  }
  const texture = readBntx(source.readFile(`Tex/${name}.bntx.zs`));
  const { format } = texture;
  if (format.kind !== "astc" && format.kind !== "bc1" && format.kind !== "bc4") {
    throw new Error(`The texture "${name}" is in ${format.kind}; the viewer reads only ASTC, BC1 and BC4 textures.`);
  }
  const chosen = Math.min(Math.max(0, level), texture.levels.length - 1);
  const width = Math.max(1, texture.width >> chosen);
  const height = Math.max(1, texture.height >> chosen);
  const wide = Math.ceil(width / format.blockWidth);
  const tall = Math.ceil(height / format.blockHeight);
  const stored = texture.levels[chosen] ?? new Uint8Array();
  const blocks = deswizzle(stored, wide, tall, format.bytesPerBlock, levelBlockHeight(tall, texture.blockHeightLog2));
  const rgba =
    format.kind === "bc1"
      ? decodeBc1(blocks, width, height)
      : format.kind === "bc4"
        ? decodeBc4(blocks, width, height)
        : decodeAstc(blocks, width, height, format.blockWidth, format.blockHeight, format.srgb);
  return { name, width, height, rgba };
}
