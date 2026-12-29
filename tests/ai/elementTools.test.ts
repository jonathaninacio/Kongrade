/**
 * The tools of the AI for any element: it can place, move, delete, name and copy what the window lets the user do, no
 * more.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { allowedChanges } from "../../editor/viewer/aiActions/allowedChanges.ts";
import { INTRO_CAMERA_KEY, RETURN_CANNON_KEY, TUNNEL_OUT_KEY } from "../../editor/viewer/blocks/blockKeys.ts";
import { BUILT_IN_CARDS, offeredCards, SOLID_CARDS } from "../../editor/viewer/catalogue/blockCards.ts";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { type AiOnFile, EMPTY_WORKSPACE, ERASE, withNewMod, WRITE } from "../support/aiOnFile.ts";

const RISKY_WORKSPACE = { ...EMPTY_WORKSPACE, riskyMode: true };

test("the cards are the window's: what a mod has only once is offered while the mod does not have it", async () => {
  const keysOf = async (ai: AiOnFile): Promise<string[]> => (await ai.host.cards()).map((card) => card.key);
  await withNewMod(async (ai) => {
    assert.ok(!(await keysOf(ai)).includes(RETURN_CANNON_KEY));
    await ai.use("remove_elements", { ids: [ai.idOf(RETURN_CANNON_KEY)] });
    assert.ok((await keysOf(ai)).includes(RETURN_CANNON_KEY));
    await ai.place(RETURN_CANNON_KEY);
    assert.ok(!(await keysOf(ai)).includes(RETURN_CANNON_KEY));
  });
  await withNewMod(async (ai) => {
    assert.deepEqual(await keysOf(ai), [...offeredCards(BUILT_IN_CARDS, newSublayer(), true), ...SOLID_CARDS].map((card) => card.key));
    const { cards } = await ai.use("list_catalogue", { search: "region" });
    assert.deepEqual(cards, [{ key: "builtin:Region", name: "Region", from: "built in" }]);
  }, RISKY_WORKSPACE);
});

test("placing refuses what the window refuses", () =>
  withNewMod(async (ai) => {
    const position = [0, 0, 0];
    for (const card of [INTRO_CAMERA_KEY, TUNNEL_OUT_KEY, RETURN_CANNON_KEY]) {
      await ai.refuses("add_element", { card, position }, /No card/);
    }
    await ai.refuses("add_element", { card: "builtin:Nothing", position }, /No card/);
    await ai.refuses("add_element", { card: WRITE, position: [0, Number.NaN, 0] }, /three numbers/);
    const added = await ai.place(WRITE, [1.23456, 2, 3]);
    assert.deepEqual(ai.element(added).position, [1.235, 2, 3], "kept to a millimetre, as in the window");
  }, RISKY_WORKSPACE));

test("moving, turning and stretching follow the window's tools", () =>
  withNewMod(async (ai) => {
    const [cannon, camera] = [ai.idOf(RETURN_CANNON_KEY), ai.idOf(INTRO_CAMERA_KEY)];
    await ai.refuses("transform_element", { id: cannon, rotation: [10, 45, 0] }, /vertical only/);
    await ai.refuses("transform_element", { id: cannon, scale: [2, 2, 2] }, /stretched/);
    await ai.use("transform_element", { id: cannon, rotation: [0, 405, 0] });
    assert.deepEqual(ai.element(cannon).rotation, [0, 45, 0]);
    await ai.refuses("transform_element", { id: camera, rotation: [0, 10, 0] }, /cannot be turned/);
    await ai.refuses("transform_element", { id: camera, scale: [2, 2, 2] }, /stretched/);
    await ai.refuses("transform_element", { id: "arrival", scale: [2, 2, 2] }, /never stretched/);
    await ai.use("transform_element", { id: "arrival", position: [5, 6, 7], rotation: [0, 90, 0] });
    assert.deepEqual(ai.view().tunnels?.arrival.position, [5, 6, 7]);
    await ai.refuses("transform_element", { id: "p999", position: [0, 0, 0] }, /has no element p999/);
  }));

test("deleting leaves the blocks that a sublayer always has", () =>
  withNewMod(async (ai) => {
    const { elements } = ai.view();
    const fixed = elements.filter((element) => !element.can.delete).map((element) => element.id);
    assert.ok(fixed.length >= 4);
    await ai.refuses("remove_elements", { ids: fixed.slice(0, 1) }, /cannot be deleted/);
    await ai.use("remove_elements", { ids: [ai.idOf(RETURN_CANNON_KEY)] });
    assert.equal(ai.view().elements.length, elements.length - 1);
    for (const placement of newSublayer().placements) {
      assert.equal(allowedChanges(placement).delete, !fixed.includes(placement.id));
    }
  }));

test("a pin, and copies: a group copied whole is a new group", () =>
  withNewMod(async (ai) => {
    const [first, second] = [await ai.place(WRITE), await ai.place(WRITE, [20, 0, 0])];
    await ai.use("pin_element", { id: first, pinned: true });
    assert.equal(ai.element(first).pinned, true);
    const group = await ai.group([first, second]);
    await ai.refuses("paste", {}, /Nothing to paste/);
    const fixed = ai.view().elements.filter((element) => !element.can.delete).map((element) => element.id);
    await ai.refuses("copy_elements", { ids: fixed }, /cannot/);
    await ai.use("copy_elements", { ids: [first, second] });
    const { pasted } = await ai.use("paste", { offset: [0, 0, 30] });
    assert.ok(Array.isArray(pasted));
    const copies = pasted.map((id) => ai.element(String(id)));
    assert.deepEqual(copies.map((copy) => copy.position), [[0, 0, 30], [20, 0, 30]]);
    assert.ok(copies.every((copy) => copy.group !== null && copy.group !== group && !copy.pinned));
  }));

test("Rename follows the right-click menu, with its refusals", () =>
  withNewMod(async (ai) => {
    const [cannon, camera] = [ai.idOf(RETURN_CANNON_KEY), ai.idOf(INTRO_CAMERA_KEY)];
    const [first, second] = [await ai.place(WRITE), await ai.place(ERASE)];
    const group = await ai.group([first, second]);
    assert.deepEqual(await ai.use("rename", { group, name: "Snowmen" }), { renamed: group, name: "Snowmen" });
    await ai.use("rename", { id: cannon, name: "Cannon back to the layer above" });
    assert.equal(ai.element(cannon).name, "Cannon back to the layer above");
    await ai.refuses("rename", { id: camera, name: "Mine" }, /keeps its name/);
    await ai.refuses("rename", { id: first, name: " " }, /1 to 60/);
    await ai.refuses("rename", { name: "Nothing" }, /Give either id/);
    const other = await ai.group([await ai.place(WRITE), await ai.place(WRITE)]);
    await ai.refuses("rename", { group: other, name: "Snowmen" }, /Another group/);
  }));
