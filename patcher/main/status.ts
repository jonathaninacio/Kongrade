/**
 * What the page shows: the mods, the folder of the game, the settings, and what is wrong.
 */

import { gameRunning } from "../../core/app/gameProgram.ts";
import { errorMessage } from "../../core/errorMessage.ts";
import { isInstallFolder } from "../../core/game/gameInstallation.ts";
import { type InstalledVersions, readInstalledVersions } from "../../core/game/installedVersions.ts";
import type { MapChain, PatcherRefusal, PatcherStatus } from "../patcherTypes.ts";
import { libraryProblem, openedLibrary } from "./openLibrary.ts";
import { APP_VERSION } from "./program.ts";
import { findInstallFolder, isSet, modatoryLeftOut } from "./settings.ts";

const NO_VERSIONS: InstalledVersions = { recompVersion: null, gameVersion: null };

/** What a part of the status reads, and what went wrong while it was read. */
interface Read<Value> {
  readonly value: Value;
  readonly problems: readonly string[];
}

export async function currentStatus(): Promise<PatcherStatus> {
  const installFolder = findInstallFolder();
  const versions = readVersions(installFolder);
  const chains = readChains();
  const ownProblem = libraryProblem();
  const problems = [...(ownProblem === null ? [] : [ownProblem]), ...versions.problems, ...chains.problems];
  return {
    appVersion: APP_VERSION,
    installFolder,
    gameFilesFound: installFolder !== null && isInstallFolder(installFolder),
    problem: problems.length === 0 ? null : problems.join(" "),
    recompVersion: versions.value.recompVersion,
    gameVersion: versions.value.gameVersion,
    disclaimerAccepted: isSet("disclaimerAccepted"),
    riskyMode: isSet("riskyMode"),
    modatoryLeftOut: modatoryLeftOut(),
    gameRunning: await gameRunning(),
    chains: chains.value,
  };
}

function readVersions(installFolder: string | null): Read<InstalledVersions> {
  if (installFolder === null) {
    return { value: NO_VERSIONS, problems: [] };
  }
  if (!isInstallFolder(installFolder)) {
    return { value: NO_VERSIONS, problems: [`"${installFolder}" is not a recomp install folder (it has no romfs/index.json).`] };
  }
  return { value: readInstalledVersions(installFolder), problems: [] };
}

/** The mods of the list. When the mandatory one cannot be read, the others are still shown. */
function readChains(): Read<readonly MapChain[]> {
  const library = openedLibrary();
  if (library === null) {
    return { value: [], problems: [] };
  }
  const problems: string[] = [];
  const orProblem = <Value>(read: () => Value, otherwise: Value): Value => {
    try {
      return read();
    } catch (error: unknown) {
      problems.push(errorMessage(error));
      return otherwise;
    }
  };
  const modatory = orProblem(() => library.readModatory(), null);
  const chains = orProblem(() => library.chains(modatory), []);
  problems.push(...orProblem(() => library.unreadableMods(), []));
  return { value: chains, problems };
}

/** Does what the page asks, then answers the new status. A failure is not an error: the page shows its message. */
export async function doThenStatus(work: () => Promise<void> | void): Promise<PatcherStatus | PatcherRefusal> {
  return orRefusal(async () => {
    await work();
    return currentStatus();
  });
}

/** Answers what `work` gives, or the message of its failure. */
export async function orRefusal<Answer>(work: () => Promise<Answer> | Answer): Promise<Answer | PatcherRefusal> {
  try {
    return await work();
  } catch (error: unknown) {
    return { refused: errorMessage(error) };
  }
}
