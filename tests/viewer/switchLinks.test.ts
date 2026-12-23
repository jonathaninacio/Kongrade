import { test } from "node:test";
import assert from "node:assert/strict";

import { newSublayer, withPlacement, withSwitch, type ModDocument } from "../../editor/viewer/modDocument.ts";
import { andInputLinks, switchConnections, switchInSlot, switchSlotsOf, SWITCH_AND_KEY, withSwitchLink } from "../../editor/viewer/switchLinks.ts";

const link = (name: string, targetUnit: string, linkType: string) => ({ name, targetId: "t", linkType, targetKind: "object" as never, targetLabel: "", targetUnit, targetClass: "", targetLinks: [] }) as never;

test("a copy's switch slots: its own switch links, then appear and disappear; a banana's taken; an AND block's", () => {
  const keys = (slots: ReturnType<typeof switchSlotsOf>) => slots.map((slot) => `${slot.key}:${slot.direction}`);
  const piece = { links: [link("SwitchSaveAppear", "StageSwitchSave", "Read"), link("KeyMoveNext", "Mover", "Normal")], unitName: "Rock" };
  assert.deepEqual(keys(switchSlotsOf({ assetKey: "a" }, piece)), ["link:SwitchSaveAppear:read", "disappear:read"]);
  assert.deepEqual(keys(switchSlotsOf({ assetKey: "a" }, { links: [], unitName: "Bananamond" })), ["taken:write", "appear:read", "disappear:read"]);
  const and = switchSlotsOf({ assetKey: SWITCH_AND_KEY }, null);
  assert.equal(and.length, 7);
  assert.equal(and.at(-1)?.linkName(true), "OutputSwitchSaveOn");
  assert.equal(and[0]?.linkName(false), "InputSwitchA");
  assert.deepEqual(keys(switchSlotsOf({ assetKey: "builtin:VoxelSolid" }, null, true)), ["appear:read", "disappear:read"]);
});

test("slots keep their switch; the Action mode joins what turns a switch on to what reacts to it", () => {
  let mod: ModDocument = { ...newSublayer(), placements: [] };
  const made = withSwitch(mod, "Taken");
  mod = withPlacement(made.document, { assetKey: SWITCH_AND_KEY, label: "AND", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  mod = withPlacement(mod, { assetKey: "builtin:VoxelSolid", label: "Cube", position: [5, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const [and, cube] = mod.placements;
  mod = withSwitchLink(mod, and?.id ?? "", "output", made.id);
  mod = withSwitchLink(mod, cube?.id ?? "", "appear", made.id);
  assert.equal(switchInSlot(mod, mod.placements[0] ?? {}, "output")?.name, "Taken");
  const slotsOf = (placement: (typeof mod.placements)[number]) => switchSlotsOf(placement, null, placement.assetKey !== SWITCH_AND_KEY);
  assert.deepEqual(switchConnections(mod, slotsOf), [{ from: [0, 0, 0], to: [5, 0, 0] }]);
  const cleared = withSwitchLink(mod, cube?.id ?? "", "appear", null);
  assert.equal(cleared.placements[1]?.switchLinks, undefined, "no slot left: no field");
  assert.deepEqual(switchConnections(cleared, slotsOf), []);
});

test("an AND block's inputs: plain switches on their letter, saved ones on G then H, a third saved one left out", () => {
  const switches = [
    { id: "p", name: "Plain", saved: false },
    { id: "s1", name: "Saved 1", saved: true },
    { id: "s2", name: "Saved 2", saved: true },
    { id: "s3", name: "Saved 3", saved: true },
  ];
  const made = andInputLinks({ switches, placements: [] }, { id: "and", switchLinks: { inputA: "s1", inputB: "p", inputC: "s2", inputD: "s3", output: "p" } });
  assert.deepEqual(made.links.map((link) => `${link.slot}:${link.linkName}`), ["inputA:InputSwitchSaveG", "inputB:InputSwitchB", "inputC:InputSwitchSaveH"]);
  assert.equal(made.dropped, 1);
});
