/**
 * Finds the files of a package that are files of the game. Nobody but the makers of the game may share them.
 */

import type { RomfsReader } from "../../../core/game/RomfsReader.ts";

/** What this check reads in the game. */
export type GameFilesBySize = Pick<RomfsReader, "sizeIndex" | "readStoredFile" | "readFile">;

export interface GameFileInPackage {
  readonly file: string;
  /** The path of the same file in the game. */
  readonly gamePath: string;
}

/** `files` are the files of the package, by name. Only the files of the game that have the same size are read. */
export function gameFilesInPackage(files: ReadonlyMap<string, Uint8Array>, game: GameFilesBySize): GameFileInPackage[] {
  if (files.size === 0) {
    return [];
  }
  const gameFiles = game.sizeIndex();
  return [...files].flatMap(([file, bytes]) => {
    const same = gameFiles.get(bytes.length)?.find(({ path, content }) =>
      Buffer.compare(content ? game.readFile(path) : game.readStoredFile(path), bytes) === 0);
    return same === undefined ? [] : [{ file, gamePath: same.path }];
  });
}
