/** A space between two things is a token of `ui/tokens.css`, never a size written by hand (docs/DESIGN.md). */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const PROJECT = join(import.meta.dirname, "..", "..");
const STYLE_FOLDERS = ["editor/renderer/styles", "patcher/renderer/styles"];
const STYLE_SHEETS = ["ui/components.css", ...STYLE_FOLDERS.flatMap((folder) => readdirSync(join(PROJECT, folder)).map((name) => `${folder}/${name}`))];

const COMMENTS = /\/\*[\s\S]*?\*\//g;
const SPACINGS = /(?<![\w-])(?:gap|row-gap|column-gap|padding|margin)(?:-[a-z-]+)?\s*:\s*[^;}]+/g;
const SIZES = /-?\d*\.?\d+(?:px|r?em|v[wh]|pt)\b/g;
/** A line of one pixel is not a space, so it needs no token. */
const ONE_PIXEL = /^-?1px$/;

function spacingsByHand(css: string): readonly string[] {
  const spacings = (css.replace(COMMENTS, "").match(SPACINGS) ?? []).map((spacing) => spacing.replace(/\s+/g, " ").trim());
  return spacings.filter((spacing) => (spacing.match(SIZES) ?? []).some((size) => !ONE_PIXEL.test(size)));
}

test("a space written by hand is found", () => {
  assert.deepEqual(spacingsByHand(".a { gap: 7px; margin: 0 auto; padding: 1px var(--space-6); /* margin: 3px */ }"), ["gap: 7px"]);
  assert.deepEqual(spacingsByHand(".a { margin: calc(-1 * var(--space-4)) 0 }\n.b { margin-top: -8px }"), ["margin-top: -8px"]);
});

test("every style sheet takes its spaces from the tokens", () => {
  for (const file of STYLE_SHEETS) {
    assert.deepEqual(spacingsByHand(readFileSync(join(PROJECT, file), "utf-8")), [], file);
  }
});
