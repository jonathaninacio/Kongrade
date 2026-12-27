/**
 * The user's own game files, for the tests that need them.
 *
 * Without a game on the computer, these tests are skipped, and the report says why. They are never counted as passed: a
 * test that did not run protects nothing.
 */

import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { findGameInstallFolder, openGameInstallation } from "../../core/game/gameInstallation.ts";
import { RomfsReader } from "../../core/game/RomfsReader.ts";

export interface ConfiguredGame {
  readonly romfs: RomfsReader;
  /** The folder of the recomp. */
  readonly installFolder: string;
  /** The ground of DK Island is only in the add-on content. */
  readonly hasAddOnContent: boolean;
}

export type ConfiguredRomfs = ConfiguredGame | { readonly skipReason: string };

const NO_GAME = "No game installation is configured: set BNZ_RECOMP_INSTALL or create local-settings.json (see docs/DEVELOPER.md).";

let opened: ConfiguredRomfs | undefined;

function openConfiguredRomfs(): ConfiguredRomfs {
  return (opened ??= openGame());
}

function openGame(): ConfiguredRomfs {
  const folder = findGameInstallFolder(fileURLToPath(new URL("../..", import.meta.url)), process.env);
  if (folder === null) {
    return { skipReason: NO_GAME };
  }
  const installation = openGameInstallation(folder);
  return "problem" in installation
    ? { skipReason: installation.problem }
    : { romfs: new RomfsReader(installation), installFolder: folder, hasAddOnContent: installation.addOnFolders.length > 0 };
}

/** A test that needs the game. */
export function testOnGame(name: string, work: (game: ConfiguredGame, context: TestContext) => Promise<void> | void): void {
  const game = openConfiguredRomfs();
  if ("skipReason" in game) {
    test(name, { skip: game.skipReason }, () => undefined);
  } else {
    test(name, (context) => work(game, context));
  }
}

/**
 * Several tests that need the game and share what they read of it. Without a game, `name` is one test that is skipped.
 */
export function testsOnGame<Result>(name: string, declareTests: (game: ConfiguredGame) => Result): Result | undefined {
  const game = openConfiguredRomfs();
  if ("skipReason" in game) {
    test(name, { skip: game.skipReason }, () => undefined);
    return undefined;
  }
  return declareTests(game);
}

/** A test that needs the add-on content of the game: DK Island and its characters. */
export function testOnAddOnContent(name: string, work: (game: ConfiguredGame) => Promise<void> | void): void {
  testOnGame(name, (game, context) => {
    if (!game.hasAddOnContent) {
      context.skip("The game on this computer has no add-on content (DK Island).");
      return;
    }
    return work(game);
  });
}

/** Several tests that need the add-on content of the game, and share what they read of it. */
export function testsOnAddOnContent(name: string, declareTests: (game: ConfiguredGame) => void): void {
  const game = openConfiguredRomfs();
  if ("skipReason" in game || !game.hasAddOnContent) {
    testOnAddOnContent(name, () => undefined);
  } else {
    declareTests(game);
  }
}
