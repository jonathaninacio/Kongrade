/**
 * What the program loads, followed from its starts (its two pages, and what runs without a page) through every import:
 * a file reached that is not in the package would leave a window without its code (packaging/finish.ts).
 */

import { posix } from "node:path";

const PAGES = ["editor/renderer/index.html", "patcher/renderer/index.html"];
/** Started without a page: the apps themselves, and the server an AI app starts (editor/ai/mcpServer.ts). */
const PROGRAMS = ["build/start/main.js", "build/editor/ai/mcpServer.js"];

/** `import … from "x"`, `import "x"`, `export … from "x"`; `import("x")`; `new URL("./x.js", import.meta.url)` (a worker). */
const LOADS = [
  /^\s*(?:import|export)\s*(?:[^'";]*?\sfrom\s*)?["']([^"']+)["']/gm,
  /\bimport\(\s*["']([^"']+)["']\s*\)/g,
  /\bnew URL\(\s*["'](\.[^"']+\.js)["']\s*,\s*import\.meta\.url\s*\)/g,
];

type ShortNames = Readonly<Record<string, string>>;

/** The file a page's short name stands for ("three", "three/addons/…"), from its import map; null when it has none. */
function namedFile(name: string, page: string, names: ShortNames): string | null {
  for (const [short, place] of Object.entries(names)) {
    if (name === short || (short.endsWith("/") && name.startsWith(short))) {
      return posix.join(posix.dirname(page), place, name.slice(short.length));
    }
  }
  return null;
}

/** What the program loads and does not have, one sentence each. `read` gives a file's text, or null when it is missing. */
export function missingFiles(read: (path: string) => string | null): string[] {
  const problems: string[] = [];
  const follow = (start: string, first: readonly string[], page: string | null, names: ShortNames): void => {
    const seen = new Set<string>();
    const waiting = first.map((path) => ({ path, from: start }));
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
      if (!path.endsWith(".js")) {
        continue;
      }
      for (const [, name = ""] of LOADS.flatMap((load) => [...code.matchAll(load)])) {
        const file = name.startsWith(".") ? posix.join(posix.dirname(path), name) : page === null ? null : namedFile(name, page, names);
        if (file !== null) {
          waiting.push({ path: file, from: path });
        } else if (page !== null || (!name.startsWith("node:") && name !== "electron")) {
          problems.push(`"${name}", loaded by "${path}", is no file of the program.`);
        }
      }
    }
  };
  for (const page of PAGES) {
    const text = read(page);
    if (text === null) {
      problems.push(`"${page}" is missing from the program.`);
      continue;
    }
    const map = /<script type="importmap">([\s\S]*?)<\/script>/.exec(text)?.[1];
    const names = map === undefined ? {} : (JSON.parse(map) as { imports: ShortNames }).imports;
    const files = [...text.matchAll(/<(?:link|script|img)\b[^>]*?\s(?:href|src)="([^"#:]+)"/g)].map(([, path = ""]) => posix.join(posix.dirname(page), path));
    follow(page, files, page, names);
  }
  for (const program of PROGRAMS) {
    follow(program, [program], null, {});
  }
  return problems;
}
