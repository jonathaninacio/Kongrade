/**
 * Answers the requests of the Export page: the preview of the mod, its checks, and the .bnzmap that is written in the
 * end.
 */

import { basename } from "node:path";
import { BrowserWindow, dialog, nativeImage, type OpenDialogOptions } from "electron";
import type { SentFiles, SentValue } from "../../core/app/pageRequests.ts";
import { writeWholeFile } from "../../core/app/writeWholeFile.ts";
import { checkPreview } from "../../core/bnzmap/previewPicture.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { exportChecks } from "../viewer/checks/exportChecks.ts";
import type { ExportCheck } from "../viewer/checks/exportCheckTypes.ts";
import { type ExportPackage, exportPackageBytes, packageFileName } from "../viewer/package/exportPackage.ts";
import { PREVIEW_HEIGHT, PREVIEW_WIDTH } from "../viewer/screen/previewFrame.ts";
import { modPreview } from "./modPreview.ts";
import { openGame } from "./openGame.ts";
import { onFileRequest, onRequest } from "./requests.ts";

/** The path of a file of a mod: folders and a name, with no accent and no space. */
const ASSET_PATH = /^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)*$/;
const MOD_FILTERS = [{ name: "Mods", extensions: ["bnzmap"] }];

export function answerExportRequests(): void {
  answerPreviewRequests();
  onFileRequest("exportChecks", (_request, patchText, assets) => checksOf(packageToExport(patchText, assets)));
  onFileRequest("exportBnzmap", (_request, patchText, assets) => exportBnzmap(packageToExport(patchText, assets)));
}

// ---------- The preview ----------

function answerPreviewRequests(): void {
  onRequest("exportPreview", () => modPreview.png);
  onRequest("exportReadPicture", ({ sender }) => choosePicture(BrowserWindow.fromWebContents(sender)));
  onFileRequest("exportSetPreview", (_request, preview) => {
    modPreview.png = readPreview(preview);
  });
  onRequest("exportRemovePreview", () => {
    modPreview.png = null;
  });
}

/** A picture of the user's files, for the page to cut the preview out of it. Null when the user cancels. */
async function choosePicture(window: BrowserWindow | null): Promise<{ png: Uint8Array; width: number; height: number } | null> {
  const options: OpenDialogOptions = {
    properties: ["openFile"],
    title: "Choose the preview",
    filters: [{ name: "Pictures", extensions: ["png", "jpg", "jpeg", "bmp"] }],
  };
  const { filePaths } = window === null ? await dialog.showOpenDialog(options) : await dialog.showOpenDialog(window, options);
  const [path] = filePaths;
  if (path === undefined) {
    return null;
  }
  const picture = nativeImage.createFromPath(path);
  if (picture.isEmpty()) {
    throw new Error(`"${basename(path)}" is not a picture the editor can read (PNG, JPEG, BMP).`);
  }
  return { png: new Uint8Array(picture.toPNG()), ...picture.getSize() };
}

function readPreview(value: SentValue): Uint8Array {
  if (!(value instanceof Uint8Array)) {
    throw new Error("The preview must come as a PNG's bytes.");
  }
  checkPreview(value);
  const { width, height } = nativeImage.createFromBuffer(Buffer.from(value)).getSize();
  if (width !== PREVIEW_WIDTH || height !== PREVIEW_HEIGHT) {
    throw new Error(`The preview must be ${PREVIEW_WIDTH} × ${PREVIEW_HEIGHT} (it is ${width} × ${height}).`);
  }
  return value;
}

// ---------- The .bnzmap that is written ----------

/** The package that the Export page writes or tests. The page sends the patch and the files of the mod. */
export function packageToExport(patchText: SentValue, assets: SentValue): ExportPackage {
  if (typeof patchText !== "string") {
    throw new Error("The patch of the mod must come as text.");
  }
  parseBnzon(patchText);
  return { patchText, assets: readAssets(assets), preview: modPreview.png ?? undefined };
}

function readAssets(value: SentValue): SentFiles {
  if (!(value instanceof Map)) {
    throw new Error("The mod's files must be a map of paths and bytes.");
  }
  for (const path of value.keys()) {
    if (!ASSET_PATH.test(path) || path.split("/").includes("..")) {
      throw new Error("A file of the mod has a path that is not allowed.");
    }
  }
  return value;
}

function checksOf(toExport: ExportPackage): ExportCheck[] {
  const game = openGame();
  return exportChecks({
    exported: toExport,
    size: exportPackageBytes(toExport).length,
    game: game?.files ?? null,
    installedGameVersion: game?.version ?? null,
  });
}

/** Answers the name of the file. Null when the user cancels. */
async function exportBnzmap(toExport: ExportPackage): Promise<string | null> {
  // The patcher would refuse a mod with an error, so it is not written.
  if (checksOf(toExport).some((check) => check.level === "error")) {
    throw new Error("The checks before export found an error: see patch.bnzon's Checks.");
  }
  const { filePath } = await dialog.showSaveDialog({
    title: "Export the .bnzmap",
    defaultPath: packageFileName(toExport),
    filters: MOD_FILTERS,
  });
  if (filePath === "") {
    return null;
  }
  writeWholeFile(filePath, exportPackageBytes(toExport));
  return basename(filePath);
}
