/** The tools of the AI for the groups. Elements can move together, and blocks can be baked as one piece. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { type AiOnFile, ERASE, SCRIPT, withNewMod, WRITE } from "../support/aiOnFile.ts";

function placeBlocks(ai: AiOnFile): Promise<[string, string, string]> {
  return Promise.all([ai.place(WRITE), ai.place(WRITE, [5, 0, 0]), ai.place(WRITE, [10, 0, 0])]);
}

test("a group is made, joined and ended as with the right-click menu", () =>
  withNewMod(async (ai) => {
    const [first, second, third] = await placeBlocks(ai);
    await ai.refuses("group_elements", { ids: [first] }, /two elements/);
    const group = await ai.group([first, second]);
    await ai.refuses("group_elements", { ids: [first, second] }, /already the group/);
    assert.deepEqual(await ai.use("add_to_group", { ids: [third], group }), { group, members: [first, second, third] });
    await ai.refuses("add_to_group", { ids: [third], group }, /already in the group/);
    await ai.refuses("add_to_group", { ids: [third], group: "Nobody" }, /no group/);
    await ai.use("ungroup", { group });
    assert.deepEqual([first, second, third].map((id) => ai.element(id).group), [null, null, null]);
    await ai.refuses("ungroup", { group }, /no group/);
  }));

test("blocks baked together are one piece, with the refusals of the window", () =>
  withNewMod(async (ai) => {
    const [first, second, third] = await placeBlocks(ai);
    const erase = await ai.place(ERASE);
    await ai.refuses("bake_together", {}, /Give either ids/);
    await ai.refuses("bake_together", { ids: [first] }, /Choose two or more/);
    await ai.refuses("bake_together", { ids: [first, erase] }, /is not a Write block/);
    const group = await ai.group([first, second], "bake_together");
    assert.deepEqual([first, second, third].map((id) => ai.element(id).bakedTogether), [true, true, undefined]);
    await ai.refuses("bake_together", { group }, /already baked together/);
    await ai.refuses("group_elements", { ids: [first, third] }, /bake it apart first/);
    await ai.refuses("add_to_group", { ids: [erase], group }, /is not a Write block/);
    // A block with cells of another size is refused. The size of the piece goes to all its blocks.
    await ai.use("set_block", { id: third, cellSize: 0.5 });
    await ai.refuses("add_to_group", { ids: [third], group }, /cells of 0\.5 m/);
    await ai.use("set_block", { id: second, cellSize: 0.5 });
    assert.deepEqual((await ai.use("add_to_group", { ids: [third], group }))["members"], [first, second, third]);
  }));

test("baked apart, a piece is told with the scripts that used it, and undo bakes it again", () =>
  withNewMod(async (ai) => {
    const [first, second, wall] = await placeBlocks(ai);
    const group = await ai.group([first, second], "bake_together");
    const script = await ai.place(SCRIPT);
    await ai.use("set_script", { id: script, start: { kind: "broken", target: wall }, steps: [{ then: [{ kind: "break", target: first }] }] });
    const { bakedApart, note } = await ai.use("bake_apart", { group });
    assert.equal(bakedApart, group);
    assert.match(String(note), new RegExp(`1 script used the piece: now only its first block, ${first}`));
    assert.deepEqual([ai.element(first).bakedTogether, ai.element(first).group], [undefined, group]);
    await ai.refuses("bake_apart", { group }, /is not baked together/);
    await ai.use("undo");
    assert.equal(ai.element(first).bakedTogether, true);
  }));
