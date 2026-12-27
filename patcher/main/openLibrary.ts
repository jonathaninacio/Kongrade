/**
 * The library of the patcher: the mods that the user imported, and the mandatory one (patcher/library/modLibrary.ts).
 */

import { execFile } from "node:child_process";
import { app } from "electron";
import { systemProgram } from "../../core/app/systemPrograms.ts";
import { errorMessage } from "../../core/errorMessage.ts";
import { ModLibrary } from "../library/modLibrary.ts";
import { MODATORY_FOLDER } from "./program.ts";

let library: ModLibrary | null = null;
let problem: string | null = null;

/** Opens the library, once the app is ready. If it cannot be opened, the window says why. */
export function openLibrary(): void {
  try {
    library = new ModLibrary(app.getPath("userData"), MODATORY_FOLDER);
    if (library.makeModatoryFolder()) {
      hideFolder(library.modatoryFolder);
    }
  } catch (error: unknown) {
    problem = errorMessage(error);
  }
}

/** Null when the library cannot be opened. */
export function openedLibrary(): ModLibrary | null {
  return library;
}

/** Why the library cannot be opened, or null. */
export function libraryProblem(): string | null {
  return problem;
}

export function requireLibrary(): ModLibrary {
  if (library === null) {
    throw new Error(problem ?? "Kongrade Patcher's folder cannot be read.");
  }
  return library;
}

/** Hides a folder on Windows. The one of the mandatory mod is only for those who look for it. */
function hideFolder(folder: string): void {
  if (process.platform !== "win32") {
    return;
  }
  execFile(systemProgram("attrib"), ["+h", folder], { windowsHide: true }, (error) => {
    if (error !== null) {
      console.error(`The folder "${folder}" could not be hidden: ${errorMessage(error)}`);
    }
  });
}
