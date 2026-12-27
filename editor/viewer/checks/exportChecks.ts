/**
 * The checks of a package before it is exported. The page "Export" shows what they find. `exportCheckTypes.ts` says
 * what each one means.
 *
 * The main program runs them, because it can read the files of the game.
 */

import { parseBnzon } from "../../../core/bnzon/parseBnzon.ts";
import type { ExportPackage } from "../package/exportPackage.ts";
import type { ExportCheck } from "./exportCheckTypes.ts";
import { type GameFilesBySize, gameFilesInPackage } from "./gameFilesInPackage.ts";
import { emptyBlockChecks } from "./packageBlocks.ts";

/** A larger package is slow to share and to install. In bytes. */
export const LARGE_PACKAGE_SIZE = 50 * 1024 * 1024;

export interface CheckedPackage {
  readonly exported: ExportPackage;
  /** The size of the .bnzmap file, in bytes. */
  readonly size: number;
  /** Null when the user has not chosen the folder of the game. */
  readonly game: GameFilesBySize | null;
  /** Null when it is unknown. */
  readonly installedGameVersion: string | null;
}

/** The errors come first. */
export function exportChecks({ exported, size, game, installedGameVersion }: CheckedPackage): ExportCheck[] {
  const inGame = game === null ? [] : gameFilesInPackage(authorFiles(exported), game);
  return [
    ...repeatedSeedChecks(exported.patchText),
    ...emptyBlockChecks(exported),
    ...inGame.map((found) => ({ kind: "gameFile", level: "warning", ...found }) as const),
    ...(size > LARGE_PACKAGE_SIZE ? [{ kind: "bigPackage", level: "warning", bytes: size } as const] : []),
    ...versionChecks(exported.patchText, installedGameVersion),
  ];
}

/** The patcher makes the id of a new object from its seed. So two objects cannot have the same one. */
function repeatedSeedChecks(patchText: string): ExportCheck[] {
  const counts = new Map<string, number>();
  for (const operation of parseBnzon(patchText).operations) {
    if ("idSeed" in operation && operation.idSeed !== undefined) {
      counts.set(operation.idSeed, (counts.get(operation.idSeed) ?? 0) + 1);
    }
  }
  return [...counts].filter(([, count]) => count > 1).map(([seed, count]) => ({ kind: "repeatedSeed", level: "error", seed, count }));
}

function versionChecks(patchText: string, installed: string | null): ExportCheck[] {
  const made = parseBnzon(patchText).gameVersion;
  return installed === null || made === "" || made === installed ? [] : [{ kind: "otherGameVersion", level: "warning", made, installed }];
}

/** All the files of the package except the patch, which the editor writes itself. */
function authorFiles({ assets, preview }: ExportPackage): Map<string, Uint8Array> {
  const files = new Map([...assets].map(([path, bytes]) => [`assets/${path}`, bytes]));
  return preview === undefined ? files : files.set("preview.png", preview);
}
