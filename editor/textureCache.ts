/**
 * Decoded copies of the game's terrain textures, kept on the user's own machine (in the app's folder of the user's
 * profile, never in the project) so that a map opens faster the next time. They are made from the user's own game
 * files, lighter than the game's (half size, see TEXTURE_LEVEL), and can be deleted at any time: they are made again.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DecodedTexture } from "./viewer/sceneData.ts";
import { TEXTURE_NAME_PATTERN } from "./viewer/gameTextures.ts";

/** The level the viewer shows: 1 is half the game's size (256 × 256), light enough for many materials at once. */
export const TEXTURE_LEVEL = 1;
/** The cache's folder, below the editor's folder in the user's profile. */
export const TEXTURE_CACHE_FOLDER = "texture-cache";
/** Changed when the decoding changes, so that old copies are not used. */
const DECODER_VERSION = 1;
const HEADER_BYTES = 8;

export class TextureCache {
  private readonly folder: string;
  private readonly memory = new Map<string, DecodedTexture>();

  /** `gameVersion` keeps the copies of one version of the game apart from another's. */
  constructor(userFolder: string, gameVersion: string | null) {
    const version = (gameVersion ?? "unknown").replace(/[^0-9A-Za-z.+-]/g, "_");
    this.folder = join(userFolder, TEXTURE_CACHE_FOLDER, `game-${version}-decoder-${DECODER_VERSION}`);
  }

  /** The texture, from memory, from the user's cache, or decoded by `decode` (then kept). */
  get(name: string, decode: () => DecodedTexture): DecodedTexture {
    if (!TEXTURE_NAME_PATTERN.test(name)) {
      throw new Error(`"${name}" is not a texture name.`);
    }
    const known = this.memory.get(name);
    if (known !== undefined) {
      return known;
    }
    const path = join(this.folder, `${name}-level${TEXTURE_LEVEL}.rgba`);
    let texture: DecodedTexture | null = null;
    if (existsSync(path)) {
      const bytes = readFileSync(path);
      const width = bytes.readUInt32LE(0);
      const height = bytes.readUInt32LE(4);
      if (bytes.length === HEADER_BYTES + width * height * 4) {
        texture = { name, width, height, rgba: new Uint8Array(bytes.buffer, bytes.byteOffset + HEADER_BYTES, width * height * 4) };
      }
    }
    if (texture === null) {
      texture = decode();
      try {
        mkdirSync(this.folder, { recursive: true });
        const header = Buffer.alloc(HEADER_BYTES);
        header.writeUInt32LE(texture.width, 0);
        header.writeUInt32LE(texture.height, 4);
        writeFileSync(path, Buffer.concat([header, texture.rgba]));
      } catch {
        // The cache is only a help: without it, the texture is decoded again next time.
      }
    }
    this.memory.set(name, texture);
    return texture;
  }
}
