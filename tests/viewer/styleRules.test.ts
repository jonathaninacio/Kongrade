import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const components = readFileSync(new URL("../../ui/components.css", import.meta.url), "utf-8");
const html = readFileSync(new URL("../../editor/renderer/index.html", import.meta.url), "utf-8");

describe("the window's style rules", () => {
  it("always hides what has the hidden attribute, whatever display its own rules give it", () => {
    // Without it, a button's or a tab's display (inline-flex) showed again what the code hid: the Dialogue tab for
    // every copy, the Boxes button in every mode (2026-12-03).
    assert.match(components, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);
  });

  it("links the shared charter (tokens, then components) before the editor's own sheet", () => {
    // The editor's sheet overrides the shared tokens (its environments' colours): it must come last.
    const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((match) => match[1]);
    assert.deepEqual(sheets, ["../../ui/tokens.css", "../../ui/components.css", "style.css"]);
  });

  it("starts the Dialogue tab hidden (only an NPC copy shows it)", () => {
    assert.match(html, /<button id="create-tab-dialogue-button"[^>]*\shidden[\s>]/);
  });
});
