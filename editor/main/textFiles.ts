/**
 * The files of texts that the user exports to translate a mod, and imports back (editor/viewer/texts/textsFile/).
 */

import { writeFileSync } from "node:fs";
import { dialog } from "electron";
import { readUserFile } from "../../core/app/readUserFile.ts";
import type { JsonValue } from "../../core/formats/json.ts";
import { readTextsFile } from "../viewer/texts/textsFile/readTextsFile.ts";
import { onRequest } from "./requests.ts";

const FILTERS = [{ name: "Texts (text)", extensions: ["txt"] }];
/** The texts of a mod in its 17 languages are far smaller. */
const LARGEST_FILE = 20 * 1024 * 1024;
/** The names that the page can propose. Any other is replaced by "texts". */
const FILE_NAME = /^[\w .-]{1,80}$/;

export function answerTextFileRequests(): void {
  onRequest("exportTexts", (_request, text, name) => exportTexts(readTexts(text), typeof name === "string" && FILE_NAME.test(name) ? name : "texts"));
  onRequest("importTexts", () => importTexts());
}

/** Stops when the page sends something that is not a file of texts. */
function readTexts(value: JsonValue | undefined): string {
  if (typeof value !== "string" || value.length > LARGEST_FILE) {
    throw new Error("The texts must come as text.");
  }
  readTextsFile(value);
  return value;
}

/** Answers false when the user cancels. */
async function exportTexts(texts: string, name: string): Promise<boolean> {
  const { filePath } = await dialog.showSaveDialog({ title: "Export the texts", defaultPath: `${name}.txt`, filters: FILTERS });
  if (filePath === "") {
    return false;
  }
  writeFileSync(filePath, texts, "utf-8");
  return true;
}

/** Answers null when the user cancels. */
async function importTexts(): Promise<string | null> {
  const { filePaths } = await dialog.showOpenDialog({ properties: ["openFile"], title: "Import texts", filters: FILTERS });
  const [path] = filePaths;
  return path === undefined ? null : readUserFile(path, LARGEST_FILE).toString("utf-8");
}
