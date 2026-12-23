/**
 * One element, one mode (editor/viewer/placementModes.ts): what each element of Create shows in,
 * for every card built in the editor.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BUILT_IN_CARDS, placedCard, SOLID_CARDS, type BuiltInCard } from "../../editor/viewer/assetPlacing.ts";
import { modesOfPlacement } from "../../editor/viewer/placementModes.ts";
import { newSublayer, type ModPlacement } from "../../editor/viewer/modDocument.ts";
import { text } from "../../editor/renderer/strings.ts";

/** The element a card places in a sublayer without its own blocks. */
function placed(card: BuiltInCard): ModPlacement {
  const document = placedCard({ ...newSublayer(), placements: [] }, card, card.name, [0, 0, 0]);
  assert.ok(typeof document !== "string", card.name);
  const made = document.placements[0];
  assert.ok(made !== undefined, card.name);
  return made;
}

test("every built-in element shows in one mode; RecycleVoxel in two; the cameras, the regions and what the game draws in all", () => {
  const shown: Record<string, string> = {};
  for (const card of [...BUILT_IN_CARDS, ...SOLID_CARDS].filter(({ riskyOnly }) => riskyOnly !== true)) {
    shown[card.name] = modesOfPlacement(placed(card))?.join(" ") ?? "every";
  }
  assert.deepEqual(shown, {
    RecycleVoxel: "scene source",
    "Custom rain": "source",
    Water: "area",
    Script: "action",
    "Trigger area": "area",
    "Death zone": "area",
    "Survive zone": "area",
    Region: "every",
    "Return cannon": "every",
    Barrel: "every",
    Camera: "every",
    "World mood": "area",
    "Floor area": "area",
    "Map border": "area",
    Landing: "area",
    "Intro camera": "every",
    "Return camera": "every",
    Write: "source",
    Erase: "source",
    Dig: "source",
  });
});

test("the menu holds no camera button and the sky's is View's only; the camera's two are in the view", () => {
  const page = readFileSync(new URL("../../editor/renderer/index.html", import.meta.url), "utf-8");
  const menu = page.slice(page.indexOf('<header id="menu">'), page.indexOf("</header>"));
  assert.ok(!menu.includes("camera"));
  assert.match(menu, /id="sky-toggle" class="icon-button toggle" data-env="view">/);
  assert.match(page.slice(page.indexOf("</header>")), /id="camera-orbit"[\s\S]*id="camera-first-person"/);
});

test("the keys of the first person are the user's own keyboard's", () => {
  const azerty: Record<string, string> = { KeyW: "Z", KeyA: "Q", KeyS: "S", KeyD: "D", KeyE: "E", KeyC: "C" };
  assert.deepEqual(
    text.camera.keys((code) => azerty[code] ?? "?").map((line) => line.join(" ")),
    ["Z Q S D move", "Space faster", "E up", "C down", "Esc free the mouse"],
  );
});
