/** What a test needs of a mod: its elements, and its kind. */

import assert from "node:assert/strict";
import type { ModDocument, ModPlacement, SublayerDocument } from "../../editor/viewer/document/modDocument.ts";

/** The element with an identifier. The test fails when there is none. */
export function elementWithId({ placements }: ModDocument, id: string | undefined): ModPlacement {
  const element = placements.find((placement) => placement.id === id);
  assert.ok(element !== undefined, `no element "${id}"`);
  return element;
}

/** The element that was added last. The test fails when the mod is empty. */
export function lastElement({ placements }: ModDocument): ModPlacement {
  const element = placements.at(-1);
  assert.ok(element !== undefined, "the mod is empty");
  return element;
}

/** The mod, which must be a sublayer. */
export function asSublayer(document: ModDocument): SublayerDocument {
  assert.ok(document.kind === "sublayer");
  return document;
}

/** The mod that a change gives. The test fails when the change is refused: the result is then the reason. */
export function accepted(result: ModDocument | string): ModDocument {
  assert.ok(typeof result !== "string", `refused: ${String(result)}`);
  return result;
}
