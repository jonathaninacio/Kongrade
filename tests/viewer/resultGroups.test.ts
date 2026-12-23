/**
 * The list of the info window: elements with the same name go together, in the order of the list.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { groupByName } from "../../editor/viewer/resultGroups.ts";

test("items with the same name go together, in the order of the first one of each name", () => {
  const items = ["MOD: cannon", "BreakMapParts", "FixMapParts", "BreakMapParts", "BreakMapParts", "FixMapParts", "Npc"];
  const groups = groupByName(items, (item) => item);
  assert.deepEqual(
    groups.map((group) => [group.name, group.items.length]),
    [
      ["MOD: cannon", 1],
      ["BreakMapParts", 3],
      ["FixMapParts", 2],
      ["Npc", 1],
    ],
  );
});

test("an empty list gives no group", () => {
  assert.deepEqual(groupByName([], String), []);
});
