/**
 * Answers the requests about the mods of the list: import one, change their order, remove one.
 */

import { basename } from "node:path";
import { dialog, shell } from "electron";
import { readUserFile } from "../../core/app/readUserFile.ts";
import type { JsonValue } from "../../core/formats/json.ts";
import { readInstalledVersions } from "../../core/game/installedVersions.ts";
import type { ModFile } from "../library/modLibrary.ts";
import type { ImportProposal } from "../patcherTypes.ts";
import { requireLibrary } from "./openLibrary.ts";
import { developerSetting } from "./program.ts";
import { onRequest } from "./requests.ts";
import { findInstallFolder, isSet } from "./settings.ts";
import { currentStatus, doThenStatus, orRefusal } from "./status.ts";

/** The mod that the user chose, while the page asks whether to add it. */
let proposed: ModFile | null = null;

export function answerLibraryRequests(): void {
  onRequest("importMod", () => {
    proposed = null;
    return orRefusal(async () => {
      const proposal = await chooseMod();
      return proposal === null ? currentStatus() : { proposal };
    });
  });

  onRequest("finishImport", (_request, choice) =>
    doThenStatus(() => {
      const mod = proposed;
      proposed = null;
      if (mod !== null && (choice === "add" || choice === "copy")) {
        requireLibrary().importMod(mod, { riskyMode: isSet("riskyMode"), asCopy: choice === "copy" });
      }
    }),
  );

  onRequest("reorder", (_request, map, ids) =>
    doThenStatus(() => {
      if (typeof map !== "string" || !Array.isArray(ids) || !ids.every(isText)) {
        throw new Error("The new order is not a map and a list of mods.");
      }
      requireLibrary().reorder(map, ids);
    }),
  );

  onRequest("removeMod", (_request, id) =>
    doThenStatus(async () => {
      if (typeof id !== "string") {
        throw new Error("The mod to remove is not named.");
      }
      // The user can still take the file of the mod back from the recycle bin.
      await shell.trashItem(requireLibrary().fileOf(id));
      requireLibrary().remove(id);
    }),
  );
}

function isText(value: JsonValue): value is string {
  return typeof value === "string";
}

/** What the mod that the user chooses would change. Null when the user cancels. */
async function chooseMod(): Promise<ImportProposal | null> {
  const path = developerSetting("BNZ_PATCHER_IMPORT") ?? (await askForMod());
  if (path === null) {
    return null;
  }
  const mod = { bytes: readUserFile(path), name: basename(path) };
  const installFolder = findInstallFolder();
  const { gameVersion, recompVersion } = installFolder === null ? { gameVersion: null, recompVersion: null } : readInstalledVersions(installFolder);
  const proposal = requireLibrary().proposalOf(mod, { riskyMode: isSet("riskyMode") }, { game: gameVersion, recomp: recompVersion });
  proposed = mod;
  return proposal;
}

async function askForMod(): Promise<string | null> {
  const { filePaths } = await dialog.showOpenDialog({ properties: ["openFile"], title: "Import a mod", filters: [{ name: "Mods", extensions: ["bnzmap"] }] });
  return filePaths[0] ?? null;
}
