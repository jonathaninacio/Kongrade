/**
 * The spacing rule of docs/DESIGN.md: a gap, a padding or a margin is a token of `ui/tokens.css` (`--space-…`), never a
 * size written by hand. A hairline (1px), 0, percentages and `auto` stay.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const PROJECT = join(import.meta.dirname, "..", "..");
const STYLE_SHEETS = ["ui/components.css", "editor/renderer/style.css", "patcher/renderer/style.css"];

/** The gaps, paddings and margins of a style sheet that hold a size other than a token or a hairline. */
function spacingsByHand(css: string): string[] {
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const spacings = rules.matchAll(/(?<![\w-])(?:gap|row-gap|column-gap|padding|margin)(?:-[a-z-]+)?\s*:\s*[^;}]+/g);
  return [...spacings]
    .map((found) => found[0].replace(/\s+/g, " ").trim())
    .filter((spacing) => [...spacing.matchAll(/-?\d*\.?\d+(?:px|r?em|v[wh]|pt)\b/g)].some((size) => !/^-?1px$/.test(size[0])));
}

test("a spacing written by hand is found", () => {
  assert.deepEqual(spacingsByHand(".a { gap: 7px; margin: 0 auto; padding: 1px var(--space-6); /* margin: 3px */ }"), ["gap: 7px"]);
  assert.deepEqual(spacingsByHand(".a { margin: calc(-1 * var(--space-4)) 0 }\n.b { margin-top: -8px }"), ["margin-top: -8px"]);
});

for (const file of STYLE_SHEETS) {
  test(`${file} takes its spacing from the tokens`, () => {
    assert.deepEqual(spacingsByHand(readFileSync(join(PROJECT, file), "utf-8")), []);
  });
}
