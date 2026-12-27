/** The guides of the project: their links lead to a file, and the words in bold of the user guide are on the screen. */

import assert from "node:assert/strict";
import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { PROJECT_PAGE } from "../../core/about/about.ts";

const USER_PAGES = ["docs/USER_GUIDE.md", ...globSync("docs/user/*.md")];
/** The web page is not in this list: GitHub Pages shows it, so its links to the guides are web addresses. */
const PAGES = ["README.md", "CONTRIBUTING.md", ...globSync(".github/*.md"), ...globSync("docs/**/*.md")];
/** The files with the words that the two apps show. The names of the blocks are beside their code. */
const SCREEN_TEXTS = [
  ...globSync("editor/renderer/strings/*.ts"),
  ...globSync("editor/viewer/blocks/**/*.ts"),
  "patcher/renderer/strings.ts",
];

test("each link of a guide to a file of the project leads to a file", () => {
  const lost = PAGES.flatMap((page) =>
    linkedFiles(readFileSync(page, "utf-8"))
      .filter((file) => !existsSync(join(dirname(page), file)))
      .map((file) => `${page}: ${file}`),
  );
  assert.deepEqual(lost, []);
});

test("each link of the web page to a guide leads to a file of the project", () => {
  const files = readFileSync("docs/index.html", "utf-8").split(`"${PROJECT_PAGE}/blob/main/`).slice(1).map((rest) => rest.split('"', 1)[0] ?? "");
  assert.ok(files.length > 0);
  assert.deepEqual(files.filter((file) => !existsSync(file)), []);
});

test("each page of the user guide is in the table of its first page", () => {
  const first = linkedFiles(readFileSync("docs/USER_GUIDE.md", "utf-8")).map((file) => join("docs", file));
  assert.deepEqual(globSync("docs/user/*.md").filter((page) => !first.includes(page)), []);
});

test("each word in bold of the user guide is written in one of the apps", () => {
  const texts = SCREEN_TEXTS.map((file) => readFileSync(file, "utf-8")).join("\n");
  const unknown = USER_PAGES.flatMap((page) =>
    boldWords(readFileSync(page, "utf-8"))
      .filter((words) => !startsText(texts, words))
      .map((words) => `${page}: ${words}`),
  );
  assert.deepEqual(unknown, []);
});

/** The files that the links of a page name, without the place in the file. A web address is not a file. */
function linkedFiles(page: string): string[] {
  const links = [...page.matchAll(/\]\(([^)\s]+)\)/g)].map(([, link = ""]) => link);
  return links.filter((link) => !/^(https?:|#)/.test(link)).map((link) => link.replace(/#.*$/, ""));
}

function boldWords(page: string): string[] {
  return [...page.matchAll(/\*\*([^*]+)\*\*/g)].map(([, words = ""]) => words.replace(/\s+/g, " "));
}

/** A text can go on after these words: the name of a button is often the start of its help. */
function startsText(texts: string, words: string): boolean {
  return ['"', "`"].some((quote) => texts.includes(quote + words));
}
