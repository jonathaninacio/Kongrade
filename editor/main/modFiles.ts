/**
 * The mods of other files (.bnzmap and .bnzon) that the user opens in View, and what is saved in them.
 */

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { app, dialog } from "electron";
import { readUserFile } from "../../core/app/readUserFile.ts";
import { writeWholeFile } from "../../core/app/writeWholeFile.ts";
import { readBnzmap, writeBnzmap } from "../../core/bnzmap/bnzmapPackage.ts";
import { type EditedDetails, withPatchDetails } from "../../core/bnzon/patchHeader.ts";
import { readPatchFile } from "../../core/bnzon/readPatchFile.ts";
import { isRiskyPatch } from "../../core/bnzon/riskyPatch.ts";
import type { TransformEdit } from "../../core/bnzon/transformEdit.ts";
import { withTransformEdits } from "../../core/bnzon/transformEdits.ts";
import { errorMessage } from "../../core/errorMessage.ts";
import type { PatchSummary } from "../viewer/api/modFileTypes.ts";
import type { ViewerStatus } from "../viewer/api/viewerApi.ts";
import { readModDetails, readMoves } from "./modEdits.ts";
import { onRequest } from "./requests.ts";

/** The files that the user chose. The page can only ask for these ones. */
const chosenFiles = new Set<string>();

/** True when the user chose this file. */
export function isChosenFile(path: string): boolean {
  return chosenFiles.has(path);
}

/** Reads the file of a mod and says what the mod is. */
function summaryOf(path: string): PatchSummary {
  const { patch } = readPatchFile(path);
  const { name, map, scenario, author, version, description, contact, website, releaseNotes, layerCount, sublayerNames } = patch;
  return { path, name, map, scenario, author, version, description, contact, website, releaseNotes, layerCount, sublayerNames, risky: isRiskyPatch(patch) };
}

/** What the command line asks to open: "--stage=<map>", "--scenario=<number>", and the file of a mod. */
export function readCommandLine(): ViewerStatus["start"] {
  const words = process.argv.slice(app.isPackaged ? 1 : 2);
  const valueOf = (option: string): string | null => words.find((word) => word.startsWith(option))?.slice(option.length) ?? null;
  const scenario = Number.parseInt(valueOf("--scenario=") ?? "", 10);
  const file = words.find((word) => /\.(bnzmap|bnzon)$/i.test(word) && existsSync(word));
  return { stage: valueOf("--stage="), scenario: scenario >= 1 ? scenario : null, patch: file === undefined ? null : openedAtStart(resolve(file)) };
}

function openedAtStart(path: string): PatchSummary | null {
  try {
    const summary = summaryOf(path);
    chosenFiles.add(path);
    return summary;
  } catch (error: unknown) {
    console.error(`The mod "${path}" cannot be opened: ${errorMessage(error)}`);
    return null;
  }
}

/** Writes the details and the moves in the text of the mod. The rest of the text does not change. */
function saveInFile(path: string, details: EditedDetails, moves: readonly TransformEdit[]): void {
  const rewritten = (text: string): string => withTransformEdits(withPatchDetails(text, details), moves);
  if (path.toLowerCase().endsWith(".bnzmap")) {
    const { patchText, assets, preview } = readBnzmap(readUserFile(path));
    writeWholeFile(path, writeBnzmap(rewritten(patchText), assets, preview));
  } else {
    writeWholeFile(path, rewritten(readUserFile(path).toString("utf-8")));
  }
}

export function answerModFileRequests(): void {
  onRequest("choosePatch", async () => {
    const { filePaths } = await dialog.showOpenDialog({
      properties: ["openFile"],
      title: "Open a mod",
      filters: [{ name: "Mods", extensions: ["bnzmap", "bnzon"] }],
    });
    const [path] = filePaths;
    if (path === undefined) {
      return null;
    }
    const summary = summaryOf(path);
    chosenFiles.add(path);
    return summary;
  });

  onRequest("saveMod", (_request, path, details, moves) => {
    if (typeof path !== "string" || !isChosenFile(path)) {
      throw new Error("This mod was not opened by the user.");
    }
    saveInFile(path, readModDetails(details), readMoves(moves));
    return summaryOf(path);
  });
}
