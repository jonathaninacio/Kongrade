/**
 * Checks the places where the user can put a switch of the mod, and the lines between the elements that share one.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { VOXEL_SOLID_KEY } from "../../editor/viewer/blocks/blockKeys.ts";
import { newVoxelSolid } from "../../editor/viewer/blocks/voxelSolid.ts";
import type { ModDocument } from "../../editor/viewer/document/modDocument.ts";
import { withSwitch } from "../../editor/viewer/document/modSwitches.ts";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import type { SceneLink } from "../../editor/viewer/gameMap/mapTypes.ts";
import { andInputLinks, SWITCH_AND_KEY } from "../../editor/viewer/switches/andBlock.ts";
import { switchSlotsOf } from "../../editor/viewer/switches/slotsOfPlacement.ts";
import { switchConnections } from "../../editor/viewer/switches/switchConnections.ts";
import { switchInSlot, type SwitchSlot, withSwitchLink } from "../../editor/viewer/switches/switchSlots.ts";

function link(name: string, targetUnit: string, linkType: string): SceneLink {
  return { name, targetId: "t", linkType, targetKind: "object", targetLabel: "", targetUnit, targetClass: "", targetLinks: [] };
}

const inWords = (slots: readonly SwitchSlot[]): string[] => slots.map(({ key, direction }) => `${key}:${direction}`);

test("a copy has the slots of its own links, then the common ones that it does not have", () => {
  const rock = { links: [link("SwitchSaveAppear", "StageSwitchSave", "Read"), link("KeyMoveNext", "Mover", "Normal")], unitName: "Rock" };
  assert.deepEqual(inWords(switchSlotsOf({ assetKey: "rock" }, rock)), ["link:SwitchSaveAppear:read", "disappear:read"]);
});

test("a banana can turn a switch on when DK takes it", () => {
  assert.deepEqual(inWords(switchSlotsOf({ assetKey: "banana" }, { links: [], unitName: "Bananamond" })), ["taken:write", "appear:read", "disappear:read"]);
});

test("an AND block has six inputs and an output, and a Write block can come and go", () => {
  const slots = switchSlotsOf({ assetKey: SWITCH_AND_KEY }, null);
  assert.equal(slots.length, 7);
  assert.equal(slots[0]?.linkName(false), "InputSwitchA");
  assert.equal(slots.at(-1)?.linkName(true), "OutputSwitchSaveOn");
  assert.deepEqual(inWords(switchSlotsOf({ assetKey: VOXEL_SOLID_KEY }, null)), ["appear:read", "disappear:read"]);
  assert.deepEqual(switchSlotsOf(newVoxelSolid([0, 0, 0], { form: "cube", effect: "erase" }), null), []);
});

/** An AND block that turns on the switch that makes a Write block appear. */
function joinedMod(): ModDocument {
  const { document, id } = withSwitch({ ...newSublayer(), placements: [] }, "Taken");
  const withAnd = withPlacement(document, { assetKey: SWITCH_AND_KEY, label: "AND", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const withBlock = withPlacement(withAnd, newVoxelSolid([5, 0, 0], { form: "cube", effect: "write" }));
  return withSwitchLink(withSwitchLink(withBlock, "p1", "output", id), "p2", "appear", id);
}

test("the Action mode draws a line from what turns a switch on to what reacts to it", () => {
  const mod = joinedMod();
  assert.deepEqual(mod.placements.map((placement) => switchInSlot(mod, placement, "output")?.name), ["Taken", undefined]);
  assert.deepEqual(switchConnections(mod, (placement) => switchSlotsOf(placement, null)), [{ from: [0, 0, 0], to: [5, 0, 0] }]);
});

test("a slot can become empty again", () => {
  const mod = withSwitchLink(joinedMod(), "p2", "appear", null);
  assert.equal(mod.placements.some((placement) => placement.id === "p2" && "switchLinks" in placement), false);
  assert.deepEqual(switchConnections(mod, (placement) => switchSlotsOf(placement, null)), []);
});

test("the switches that the save keeps go on the two last inputs of the game, and a third one has no place", () => {
  const switches = [
    { id: "p", name: "Plain", saved: false },
    { id: "s1", name: "Saved 1", saved: true },
    { id: "s2", name: "Saved 2", saved: true },
    { id: "s3", name: "Saved 3", saved: true },
  ];
  const { links, dropped } = andInputLinks({ switches }, { switchLinks: { inputA: "s1", inputB: "p", inputC: "s2", inputD: "s3", output: "p" } });
  assert.deepEqual(links.map(({ slot, linkName }) => `${slot}:${linkName}`), ["inputA:InputSwitchSaveG", "inputB:InputSwitchB", "inputC:InputSwitchSaveH"]);
  assert.equal(dropped, 1);
});
