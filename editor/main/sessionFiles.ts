/**
 * Saves and opens the sessions of the editor (.bnzsession files). The page sends its own parts of the session. The
 * picture of the mod is added here.
 */

import { basename } from "node:path";
import { dialog } from "electron";
import { readUserFile } from "../../core/app/readUserFile.ts";
import { writeWholeFile } from "../../core/app/writeWholeFile.ts";
import type { JsonValue } from "../../core/formats/json.ts";
import type { SessionFile } from "../viewer/api/modFileTypes.ts";
import { type EditorSession, OLD_SESSION_EXTENSION, SESSION_EXTENSION, sessionText } from "../viewer/document/editorSession.ts";
import { readSession } from "../viewer/document/read/readSession.ts";
import { modPreview } from "./modPreview.ts";
import { developerSetting } from "./program.ts";
import { onRequest } from "./requests.ts";

const FILTER_NAME = "Kongrade Editor sessions";

/** The file that was opened or saved last. "Save" writes in it without a question. The page never gives a path. */
let sessionPath: string | null = null;

export function answerSessionRequests(): void {
  onRequest("saveSession", (_request, text, saveAs) => saveSession(readPageParts(text), saveAs === true));
  onRequest("autosaveSession", (_request, text) => (sessionPath === null ? null : writeSession(sessionPath, readPageParts(text))));
  onRequest("openSession", () => openSession());
  // "New": the next "Save" asks for a file again.
  onRequest("forgetSession", () => {
    sessionPath = null;
    modPreview.png = null;
  });
}

/** The parts of the session that the page holds. A picture that the page would send is not read. */
function readPageParts(text: JsonValue | undefined): EditorSession {
  if (typeof text !== "string") {
    throw new Error("The session must come as text.");
  }
  const { modPreview: _modPreview, ...pageParts } = readSession(text);
  return pageParts;
}

/** Answers null when the user cancels. */
async function saveSession(pageParts: EditorSession, saveAs: boolean): Promise<SessionFile | null> {
  const path = sessionPath === null || saveAs ? await askWhereToSave() : sessionPath;
  if (path === null) {
    return null;
  }
  const saved = writeSession(path, pageParts);
  sessionPath = path;
  return saved;
}

async function askWhereToSave(): Promise<string | null> {
  const { filePath } = await dialog.showSaveDialog({
    title: "Save the session",
    defaultPath: sessionPath ?? `session.${SESSION_EXTENSION}`,
    filters: [{ name: FILTER_NAME, extensions: [SESSION_EXTENSION] }],
  });
  return filePath === "" ? null : filePath;
}

function writeSession(path: string, pageParts: EditorSession): SessionFile {
  writeWholeFile(path, sessionText(withPreview(pageParts)));
  return { name: basename(path), session: pageParts };
}

function withPreview(pageParts: EditorSession): EditorSession {
  return modPreview.png === null ? pageParts : { ...pageParts, modPreview: Buffer.from(modPreview.png).toString("base64") };
}

/** Answers null when the user cancels. */
async function openSession(): Promise<SessionFile | null> {
  const path = developerSetting("BNZ_VIEWER_SESSION") ?? (await askWhichToOpen());
  if (path === null) {
    return null;
  }
  const { modPreview: preview, ...pageParts } = readSession(readUserFile(path).toString("utf-8"));
  modPreview.png = preview === undefined ? null : new Uint8Array(Buffer.from(preview, "base64"));
  sessionPath = path;
  return { name: basename(path), session: pageParts };
}

async function askWhichToOpen(): Promise<string | null> {
  const { filePaths } = await dialog.showOpenDialog({
    properties: ["openFile"],
    title: "Open a session",
    filters: [{ name: FILTER_NAME, extensions: [SESSION_EXTENSION, OLD_SESSION_EXTENSION] }],
  });
  return filePaths[0] ?? null;
}
