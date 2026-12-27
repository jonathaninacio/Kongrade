/** The tools of the AI for the regions. They change their Properties and their To do list, and say what is inside. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { RETURN_CANNON_KEY } from "../../editor/viewer/blocks/blockKeys.ts";
import { type AiOnFile, withNewMod, WRITE } from "../support/aiOnFile.ts";

const REGION = "builtin:Region";

function regionOf(ai: AiOnFile, id: string): ReturnType<AiOnFile["view"]>["regions"][number] | undefined {
  return ai.view().regions.find((region) => region.id === id);
}

test("a region is placed, moved and sized, never turned", () =>
  withNewMod(async (ai) => {
    const id = await ai.place(REGION, [0, 10, 0]);
    const box = { min: [-20, 8, -20], max: [20, 28, 20] };
    assert.deepEqual(regionOf(ai, id), { id, name: "Region 1", color: "blue", description: "", tasks: [], box });
    assert.deepEqual([ai.element(id).can.rotate, ai.element(id).can.scale], ["no", true]);
    await ai.refuses("transform_element", { id, rotation: [0, 45, 0] }, /cannot be turned/);
    await ai.use("transform_element", { id, position: [5, 10, 5], scale: [10, 0, 10] });
    assert.deepEqual(regionOf(ai, id)?.box, { min: [0, 9.5, 0], max: [10, 10.5, 10] });
  }));

test("a region's Properties and its To do list change with the refusals of the window", () =>
  withNewMod(async (ai) => {
    const id = await ai.place(REGION);
    await ai.use("set_region", { id, name: " Village ", color: "amber", description: "Houses.", addTasks: ["Flatten", "Lamps", "Snow"] });
    await ai.use("set_region", { id, done: [0, 2], removeTasks: [1] });
    const region = regionOf(ai, id);
    assert.deepEqual([region?.name, region?.color, region?.description], ["Village", "amber", "Houses."]);
    assert.deepEqual(region?.tasks, [{ text: "Flatten", done: true }, { text: "Snow", done: true }]);
    await ai.use("set_region", { id, undone: [1] });
    assert.equal(regionOf(ai, id)?.tasks[1]?.done, false);
    await ai.refuses("set_region", { id, name: "  " }, /needs a name/);
    await ai.refuses("set_region", { id, color: "gold" }, /color must be one of blue, teal/);
    await ai.refuses("set_region", { id, done: [7] }, /no task at this place/);
    await ai.refuses("set_region", { id, addTasks: [""] }, /needs a text/);
    await ai.refuses("set_region", { id, removeTasks: ["one"] }, /removeTasks\[0\] must be a whole number/);
    await ai.refuses("set_region", { id: ai.idOf(RETURN_CANNON_KEY), name: "x" }, /is not a region/);
  }));

test("a region lists what stands in its box", () =>
  withNewMod(async (ai) => {
    const id = await ai.place(REGION);
    // Far from the sublayer's own blocks, which would be inside too.
    await ai.use("transform_element", { id, position: [500, 500, 500], scale: [40, 40, 40] });
    const block = await ai.place(WRITE, [500, 500, 500]);
    const { region, inside } = await ai.use("list_region_elements", { id });
    assert.equal(region, "Region 1");
    assert.deepEqual(inside, [{ id: block, name: "Cube Write", card: ai.element(block).card }]);
    await ai.refuses("list_region_elements", { id: block }, /is not a region/);
  }));
