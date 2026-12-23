/**
 * Draws the README's titles: GitHub shows no colour of ours in a text, so each title is a picture, yellow on red, and its
 * words are the picture's description. Run it after a title is added or changed in README.md:
 *
 *   node tools/makeReadmeTitles.ts
 *
 * A title is a line `### ![Its words](docs/page/readme/its-words.svg)`; the banner, `![…](docs/page/readme/banner.svg)`.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The colours of the project's page (docs/index.html). */
const RED = "#a50f1a";
const YELLOW = "#ffd21f";
const LIGHT_YELLOW = "#ffe88a";
const FONT = `font-family="'Segoe UI', 'Helvetica Neue', Arial, sans-serif"`;

export const README_PICTURES = "docs/page/readme";
const BANNER = `${README_PICTURES}/banner.svg`;

/** The titles of a README: their words, and their picture's path in the project. */
export function readmeTitles(readme: string): { readonly words: string; readonly path: string }[] {
  return [...readme.matchAll(/^### !\[([^\]]+)\]\(([^)]+)\)$/gm)].map(([, words = "", path = ""]) => ({ words, path }));
}

/** The picture's path for a title: its words in small letters, joined by "-". */
export function titlePath(words: string): string {
  return `${README_PICTURES}/${words.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.svg`;
}

/** One title: its words on a red band, a yellow edge at the left. */
export function titlePicture(words: string): string {
  const shown = words.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="68" viewBox="0 0 1000 68">
  <rect width="1000" height="68" rx="10" fill="${RED}"/>
  <rect width="12" height="68" rx="6" fill="${YELLOW}"/>
  <text x="34" y="46" ${FONT} font-size="34" font-weight="800" fill="${YELLOW}">${shown}</text>
</svg>
`;
}

/** The banner: Kongrade Patcher's icon, the project's name and what it is. */
function bannerPicture(icon: string): string {
  const drawing = icon.replace(/<svg [^>]*>/, `<svg x="60" y="45" width="160" height="160" viewBox="0 0 512 512">`).trim();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="250" viewBox="0 0 1000 250">
  <rect width="1000" height="250" rx="16" fill="${RED}"/>
  ${drawing}
  <text x="260" y="132" ${FONT} font-size="100" font-weight="900" letter-spacing="-2" fill="${YELLOW}">Kongrade</text>
  <text x="264" y="194" ${FONT} font-size="27" font-weight="600" fill="${LIGHT_YELLOW}">New worlds for Donkey Kong Bananza on PC</text>
</svg>
`;
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  mkdirSync(join(root, README_PICTURES), { recursive: true });
  writeFileSync(join(root, BANNER), bannerPicture(readFileSync(join(root, "docs/page/patcher.svg"), "utf-8")));
  const titles = readmeTitles(readFileSync(join(root, "README.md"), "utf-8"));
  for (const { words, path } of titles) {
    if (path !== titlePath(words)) {
      throw new Error(`The title "${words}" must name the picture ${titlePath(words)}.`);
    }
    writeFileSync(join(root, path), titlePicture(words));
  }
  console.log(`${titles.length} titles and the banner drawn in ${README_PICTURES}.`);
}
