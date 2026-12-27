/**
 * Finds every file that the program loads. It starts from the pages and from what runs without a page, and follows each
 * import. A file that is loaded but is not in the package would leave a window without its code.
 */

import { posix } from "node:path";
import { parseJson } from "../core/formats/json.ts";
import { fieldsOf, readText, tableOf } from "../core/formats/jsonReaders.ts";

const PAGES = ["editor/renderer/index.html", "patcher/renderer/index.html"];
/** The programs that no page loads: the two apps, and the server that an AI app starts (editor/ai/mcpServer.ts). */
const PROGRAMS = ["build/start/main.js", "build/editor/ai/mcpServer.js"];

/**
 * The ways to name a file in the code: `import … from "x"`, `import "x"`, `export … from "x"`, `import("x")`, and `new
 * URL("./x.js", import.meta.url)` for a worker.
 */
const LOADS = [
  /^\s*(?:import|export)\s*(?:[^'";]*?\sfrom\s*)?["']([^"']+)["']/gm,
  /\bimport\(\s*["']([^"']+)["']\s*\)/g,
  /\bnew URL\(\s*["'](\.[^"']+\.js)["']\s*,\s*import\.meta\.url\s*\)/g,
];

/** Gives the text of a file, or null when the program does not have it. */
type ReadFile = (path: string) => string | null;

/** Where a list of files starts: a page, or a program that runs without a page. */
interface Start {
  readonly path: string;
  readonly isPage: boolean;
  /** The short names that the import map of a page gives, such as "three/addons/", each with its folder or its file. */
  readonly shortNames: Readonly<Record<string, string>>;
}

/** The parts of a page that name another file: a style sheet, a script or a picture. */
const PAGE_LOADS = /<(?:link|script|img)\b[^>]*?\s(?:href|src)="([^"#:]+)"/g;
const IMPORT_MAP = /<script type="importmap">([\s\S]*?)<\/script>/;

function shortNamesOf(page: string): Start["shortNames"] {
  const map = IMPORT_MAP.exec(page)?.[1];
  return map === undefined ? {} : fieldsOf(parseJson(map), "The import map").read("imports", tableOf(readText, readText, "an object"));
}

/** The file that a piece of code names, or null when the program has no such file. */
function namedFile(name: string, from: string, start: Start): string | null {
  if (name.startsWith(".")) {
    return posix.join(posix.dirname(from), name);
  }
  for (const [short, place] of Object.entries(start.shortNames)) {
    if (name === short || (short.endsWith("/") && name.startsWith(short))) {
      return posix.join(posix.dirname(start.path), place, name.slice(short.length));
    }
  }
  return null;
}

/** Whether a program finds this name without a file: a part of Node, or Electron. A page has none of them. */
function isAlwaysThere(name: string, start: Start): boolean {
  return !start.isPage && (name.startsWith("node:") || name === "electron");
}

function namesLoadedBy(code: string): string[] {
  return LOADS.flatMap((load) => [...code.matchAll(load)].map(([, name = ""]) => name));
}

/** Follows the imports from `first`, the files that `start` loads. It says each file that is missing. */
function missingFrom(start: Start, first: readonly string[], read: ReadFile): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  const waiting = first.map((path) => ({ path, from: start.path }));
  for (let next = waiting.pop(); next !== undefined; next = waiting.pop()) {
    const { path, from } = next;
    if (seen.has(path)) {
      continue;
    }
    seen.add(path);
    const code = read(path);
    if (code === null) {
      problems.push(`"${path}", loaded by "${from}", is missing from the program.`);
      continue;
    }
    for (const name of path.endsWith(".js") ? namesLoadedBy(code) : []) {
      const file = namedFile(name, path, start);
      if (file !== null) {
        waiting.push({ path: file, from: path });
      } else if (!isAlwaysThere(name, start)) {
        problems.push(`"${name}", loaded by "${path}", is no file of the program.`);
      }
    }
  }
  return problems;
}

function missingFromPage(path: string, read: ReadFile): string[] {
  const page = read(path);
  if (page === null) {
    return [`"${path}" is missing from the program.`];
  }
  const files = [...page.matchAll(PAGE_LOADS)].map(([, name = ""]) => posix.join(posix.dirname(path), name));
  return missingFrom({ path, isPage: true, shortNames: shortNamesOf(page) }, files, read);
}

/** What the program loads and does not have, one sentence each. */
export function missingFiles(read: ReadFile): string[] {
  return [
    ...PAGES.flatMap((page) => missingFromPage(page, read)),
    ...PROGRAMS.flatMap((path) => missingFrom({ path, isPage: false, shortNames: {} }, [path], read)),
  ];
}
