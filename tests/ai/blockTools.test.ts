/**
 * The tools of the AI for the Properties of the editor's own blocks, with the choices and the refusals of the window.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { WORLD_RESET_KEY } from "../../editor/viewer/blocks/blockKeys.ts";
import { DIG, ERASE, withNewMod, WRITE } from "../support/aiOnFile.ts";

const RAIN = "builtin:CustomRain";

test("a block: its form, its relief, its cells", () =>
  withNewMod(async (ai) => {
    const id = await ai.place(WRITE);
    await ai.refuses("set_block", { id, sides: 6 }, /Only a cylinder/);
    await ai.use("set_block", { id, form: "cylinder", sides: 6, rounding: 1.25, relief: { strength: 4, noise: "worley" }, cellSize: 0.5 });
    const { form, sides, rounding, relief, cellSize } = ai.element(id).block ?? {};
    assert.deepEqual([form, sides, rounding, relief?.strength, relief?.noise, cellSize], ["cylinder", 6, 1.25, 4, "worley", 0.5]);
    await ai.refuses("set_block", { id, rounding: 1.1 }, /by 0\.25/);
    await ai.refuses("set_block", { id, relief: { strength: 3 } }, /strength must be one of/);
    await ai.refuses("set_block", { id, cellSize: 0.7 }, /cellSize must be one of/);
    await ai.refuses("set_block", { id, form: "model" }, /no imported model/);
    await ai.use("set_block", { id, reliefOn: false });
    assert.equal(ai.element(id).block?.reliefOff, true);
    await ai.use("set_block", { id, effect: "erase" });
    assert.equal(ai.element(id).block?.cellSize, undefined);
    await ai.refuses("set_block", { id, cellSize: 1 }, /Only a Write block/);
    await ai.refuses("set_block", { id: ai.idOf(WORLD_RESET_KEY), effect: "dig" }, /not a Write/);
  }));

test("a Dig block's material is one of the Write blocks'", () =>
  withNewMod(async (ai) => {
    const [write, dig] = [await ai.place(WRITE), await ai.place(DIG)];
    await ai.refuses("set_block", { id: write, material: "Rock_Type_00" }, /only for a Dig block/);
    await ai.refuses("set_block", { id: dig, material: "Lava_Type_00" }, /Rock_Type_00/);
    await ai.use("set_block", { id: dig, material: "Rock_Type_00" });
    assert.equal(ai.element(dig).block?.material, "Rock_Type_00");
  }));

test("the World mood: a preset takes the glow away too, and what is taken away can be given back", () =>
  withNewMod(async (ai) => {
    const id = ai.idOf(WORLD_RESET_KEY);
    const mood = (): ReturnType<typeof ai.element>["worldReset"] => ai.element(id).worldReset;
    await ai.use("set_world_mood", { id, fog: false, preset: "racoonCity" });
    assert.deepEqual([mood()?.fog, mood()?.glow, mood()?.mood !== undefined], [false, true, true]);
    await ai.refuses("set_world_mood", { id, preset: "sunny" }, /preset must be one of/);
    await ai.use("set_world_mood", { id, preset: "none" });
    assert.equal(mood()?.mood, undefined);
    await ai.use("set_world_mood", { id, noMist: true, confetti: true });
    assert.deepEqual([mood()?.envEffect, mood()?.mood?.settings?.["63aadc70"]], ["none", 100000]);
    await ai.use("set_world_mood", { id, noMist: false, confetti: false });
    assert.deepEqual([mood()?.envEffect, mood()?.mood], [undefined, undefined]);
    await ai.refuses("set_world_mood", { id, noMist: "yes" }, /noMist/);
  }));

test("a Water block: its type and its look, turned around the vertical only", () =>
  withNewMod(async (ai) => {
    const id = await ai.place("builtin:Water", [0, 10, 0]);
    assert.deepEqual([ai.element(id).water, ai.element(id).can.rotate], [{ type: "normal", look: "melt" }, "vertical"]);
    await ai.use("set_water", { id, type: "icy", look: "iceTrial" });
    assert.deepEqual(ai.element(id).water, { type: "icy", look: "iceTrial" });
    await ai.refuses("set_water", { id, type: "lava" }, /type must be one of normal, poison, icy/);
    await ai.refuses("set_water", { id, look: "sea" }, /look must be one of/);
    await ai.refuses("transform_element", { id, rotation: [10, 0, 0] }, /around the vertical only/);
    await ai.refuses("set_water", { id: ai.idOf(WORLD_RESET_KEY), type: "poison" }, /not a Water block/);
  }));

test("a custom rain: its sliders by their steps, and a cylinder that stands on its place", () =>
  withNewMod(async (ai) => {
    const id = await ai.place(RAIN);
    const y = ai.element(id).position[1];
    await ai.use("set_rain", { id, shape: "cylinder", interval: 2.5, height: 0.3, seed: 42, priority: -3 });
    const { model, interval, height, seed, priority } = ai.element(id).rain ?? {};
    assert.deepEqual([model, interval, height, seed, priority], ["AreaCylinderBase", 2.5, 0.3, 42, -3]);
    assert.equal(ai.element(id).position[1], y - 20, "the same space: its base moves down by half its height");
    await ai.refuses("set_rain", { id, interval: 1.1 }, /interval must be 0\.25 to 20, by 0\.25/);
    await ai.refuses("set_rain", { id, slopeLimit: 92 }, /by 5/);
    await ai.refuses("set_rain", { id, seed: 1.5 }, /whole number/);
    await ai.refuses("set_rain", { id, behaviour: "flood" }, /paint, onTop, dig/);
    await ai.use("set_rain", { id, shape: "box" });
    assert.deepEqual([ai.element(id).rain?.model, ai.element(id).position[1]], ["AreaCubeCenter", y]);
    await ai.refuses("set_rain", { id: "p1", seed: 2 }, /is not a custom rain/);
  }));

test("a custom rain digs, and falls on a material that the mod has", () =>
  withNewMod(async (ai) => {
    const id = await ai.place(RAIN);
    await ai.refuses("set_rain", { id, digDepth: 1 }, /Only a digging rain/);
    await ai.use("set_rain", { id, behaviour: "dig", digDepth: 1.25 });
    // Without the game, only what the rains leave is known.
    await ai.refuses("set_rain", { id, target: "Lava_Type_00" }, /Snow_Type_00/);
    await ai.use("set_rain", { id, target: "Snow_Type_00" });
    const { behaviour, digDepth, target } = ai.element(id).rain ?? {};
    assert.deepEqual([behaviour, digDepth, target], ["dig", 1.25, "Snow_Type_00"]);
    await ai.use("set_rain", { id, target: null });
    assert.equal(ai.element(id).rain?.target, null);
  }));

test("not affected by rain: a Write block, a whole baked piece, and nothing that a rain never paints", () =>
  withNewMod(async (ai) => {
    const [gift, knot, loop] = [await ai.place(WRITE), await ai.place(WRITE, [20, 0, 0]), await ai.place(WRITE, [25, 0, 0])];
    const [erase, rain] = [await ai.place(ERASE, [40, 0, 0]), await ai.place(RAIN)];
    const dry = (): string[] => ai.view().elements.filter((element) => element.notAffectedByRain === true).map((element) => element.id);
    await ai.group([knot, loop], "bake_together");
    assert.deepEqual(await ai.use("set_not_affected_by_rain", { ids: [gift, loop], notAffected: true }), { changed: [gift, knot, loop], notAffected: true });
    assert.deepEqual(dry(), [gift, knot, loop]);
    const { saved } = await ai.use("save");
    await ai.use("open_mod", { path: saved });
    assert.deepEqual(dry(), [gift, knot, loop], "kept in the session");
    await ai.use("set_not_affected_by_rain", { ids: [knot], notAffected: false });
    assert.deepEqual(dry(), [gift]);
    for (const id of [erase, rain]) {
      await ai.refuses("set_not_affected_by_rain", { ids: [id], notAffected: true }, /takes no rain/);
    }
    await ai.refuses("set_not_affected_by_rain", { ids: [gift] }, /true or false/);
    await ai.refuses("set_not_affected_by_rain", { ids: ["p99"], notAffected: true }, /no element p99/);
  }));
