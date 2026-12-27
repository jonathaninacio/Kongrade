/** The rules of style that the whole window of the editor needs. */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const components = readFileSync(new URL("../../ui/components.css", import.meta.url), "utf-8");
const page = readFileSync(new URL("../../editor/renderer/index.html", import.meta.url), "utf-8");

test("what has the attribute `hidden` is always hidden", () => {
  // The display of a button would else show what the code hides.
  assert.match(components, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);
});

test("the shared style sheets come before the ones of the editor", () => {
  // The editor has its own colours for some shared tokens, so its theme must come after them.
  const sheets = [...page.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(([, address]) => address ?? "");
  assert.deepEqual(sheets.slice(0, 3), ["../../ui/tokens.css", "../../ui/components.css", "styles/theme.css"]);
  assert.ok(sheets.slice(2).every((sheet) => sheet.startsWith("styles/")));
});

test("the tab Dialogue is hidden at first", () => {
  assert.match(page, /<button id="create-tab-dialogue-button"[^>]*\shidden[\s>]/);
});
