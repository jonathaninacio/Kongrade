/**
 * Finishes the folder of the program, between the two steps of electron-builder. It takes away the parts of Electron
 * that the apps never use. Then it checks the files in "app.asar": the right ones are there, and none that the program
 * loads is missing.
 */

import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { type JsonObject, type JsonValue, parseJson } from "../core/formats/json.ts";
import { requireJsonObject } from "../core/formats/readJson.ts";
import { programProblems } from "./programFiles.ts";
import { missingFiles } from "./reachedFiles.ts";

/** What Chromium needs for WebGPU on Windows. It takes about 26 MB, and the editor draws with WebGL. */
const UNUSED_PARTS = ["dxcompiler.dll", "dxil.dll"];

/**
 * Where the parts of an "app.asar" are, in bytes: the start of the first file, the length of the list, and the list.
 */
const ASAR = { filesStart: 4, listLength: 12, list: 16 } as const;
/** The start of the first file is counted from here. */
const ASAR_COUNTED_FROM = 8;

/**
 * The files in the list of an "app.asar", by their path. A folder has "files", and a file has its "size" and its
 * "offset".
 */
function listedFiles(folder: JsonValue, path: string): [path: string, file: JsonObject][] {
  const { files } = requireJsonObject(folder, path, "a folder");
  return Object.entries(requireJsonObject(files, `${path}files`, "an object")).flatMap(([name, entry]) => {
    const file = requireJsonObject(entry, `${path}${name}`, "a file or a folder");
    return file["files"] === undefined ? [[`${path}${name}`, file]] : listedFiles(file, `${path}${name}/`);
  });
}

/**
 * The files in an "app.asar", by their path. The archive has four numbers, then the list of the files, then their
 * bytes.
 */
export function asarFiles(bytes: Buffer): Map<string, Buffer> {
  const first = ASAR_COUNTED_FROM + bytes.readUInt32LE(ASAR.filesStart);
  const list = bytes.toString("utf-8", ASAR.list, ASAR.list + bytes.readUInt32LE(ASAR.listLength));
  return new Map(
    listedFiles(parseJson(list), "").map(([path, { size, offset }]) => {
      const start = first + Number(offset);
      return [path, bytes.subarray(start, start + Number(size))];
    }),
  );
}

/** It throws an error that names every wrong file. */
export function finishProgram(folder: string): void {
  for (const name of UNUSED_PARTS) {
    rmSync(join(folder, name), { force: true });
  }
  const files = asarFiles(readFileSync(join(folder, "resources", "app.asar")));
  const problems = [...programProblems([...files.keys()]), ...missingFiles((path) => files.get(path)?.toString("utf-8") ?? null)];
  if (existsSync(join(folder, "resources", "app"))) {
    problems.push('The folder "resources/app" must not be there.');
  }
  if (problems.length > 0) {
    throw new Error(`The program is not as it must be:\n${problems.join("\n")}`);
  }
}
