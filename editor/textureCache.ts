/**
 * The textures of the game that were already decoded. They are kept on the user's computer, so that a map opens faster
 * the next time. They come from the user's own game files. They can be deleted at any time: they are made again.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DecodedTexture } from "./viewer/gameModels/modelTypes.ts";
import { TEXTURE_NAME_PATTERN } from "./viewer/materials/gameTextures.ts";

/** Level 0 is the size of the game. Level 1 is half of it, light enough for many materials at once. */
export const TEXTURE_LEVEL = 1;
/** The folder of the cache, in the editor's folder of the user's profile. */
export const TEXTURE_CACHE_FOLDER = "texture-cache";

/** It goes up when the decoding changes, so that the old copies are not used. */
const DECODER_VERSION = 1;
/** A file starts with the width and the height. Each takes 4 bytes. */
const HEIGHT_OFFSET = 4;
const HEADER_BYTES = 8;
const BYTES_IN_PIXEL = 4;

export class TextureCache {
  readonly #folder: string;
  readonly #inMemory = new Map<string, DecodedTexture>();

  /** Each version of the game has its own copies. */
  constructor(userFolder: string, gameVersion: string | null) {
    const version = (gameVersion ?? "unknown").replace(/[^0-9A-Za-z.+-]/g, "_");
    this.#folder = join(userFolder, TEXTURE_CACHE_FOLDER, `game-${version}-decoder-${DECODER_VERSION}`);
  }

  /** `decode` is called only when the texture is neither in memory nor in the user's folder. */
  get(name: string, decode: () => DecodedTexture): DecodedTexture {
    if (!TEXTURE_NAME_PATTERN.test(name)) {
      throw new Error(`"${name}" is not a texture name.`);
    }
    const texture = this.#inMemory.get(name) ?? this.#readFile(name) ?? this.#decodeAndKeep(name, decode);
    this.#inMemory.set(name, texture);
    return texture;
  }

  /** Null when the texture has no whole file. */
  #readFile(name: string): DecodedTexture | null {
    const path = this.#pathOf(name);
    const bytes = existsSync(path) ? readFileSync(path) : null;
    if (bytes === null || bytes.length < HEADER_BYTES) {
      return null;
    }
    const width = bytes.readUInt32LE(0);
    const height = bytes.readUInt32LE(HEIGHT_OFFSET);
    const size = width * height * BYTES_IN_PIXEL;
    const isWhole = bytes.length === HEADER_BYTES + size;
    return isWhole ? { name, width, height, rgba: new Uint8Array(bytes.buffer, bytes.byteOffset + HEADER_BYTES, size) } : null;
  }

  #decodeAndKeep(name: string, decode: () => DecodedTexture): DecodedTexture {
    const texture = decode();
    const header = Buffer.alloc(HEADER_BYTES);
    header.writeUInt32LE(texture.width, 0);
    header.writeUInt32LE(texture.height, HEIGHT_OFFSET);
    try {
      mkdirSync(this.#folder, { recursive: true });
      writeFileSync(this.#pathOf(name), Buffer.concat([header, texture.rgba]));
    } catch {
      // The cache only saves time. Without it, the texture is decoded again the next time.
    }
    return texture;
  }

  #pathOf(name: string): string {
    return join(this.#folder, `${name}-level${TEXTURE_LEVEL}.rgba`);
  }
}
