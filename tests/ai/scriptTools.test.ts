/**
 * The tool of the AI for the scripts, with the choices that the window's menus offer.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { withScriptChanged } from "../../editor/viewer/aiActions/changeScript.ts";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { withScript } from "../../editor/viewer/document/placementSettings.ts";
import { DEFAULT_SCRIPT, SCRIPT_KEY } from "../../editor/viewer/scripts/scriptBlock.ts";
import { DEFAULT_LANES } from "../../editor/viewer/scripts/scriptTypes.ts";
import { SCRIPT, withNewMod, WRITE } from "../support/aiOnFile.ts";

test("a script in steps: its memory, its colour, its start and its actions", () =>
  withNewMod(async (ai) => {
    const [id, other, wall] = [await ai.place(SCRIPT), await ai.place(SCRIPT), await ai.place(WRITE)];
    const start = { kind: "broken", target: wall };
    await ai.use("set_script", {
      id,
      remembered: false,
      color: "teal",
      start,
      steps: [{ wait: 2.5, then: [{ kind: "disappear", target: wall }] }, { then: [] }],
    });
    const script = ai.element(id).script;
    assert.deepEqual([script?.remembered, script?.color, script?.start], [false, "teal", start]);
    assert.deepEqual(script?.steps, [{ wait: 2.5, then: [{ kind: "disappear", target: wall }] }, { wait: 0, then: [] }]);
    // Each kind of event and of action names what fits it.
    await ai.refuses(
      "set_script",
      { id, start: { kind: "rule", target: "r1" } },
      /start\.kind must be one of taken, bananas, entered, beaten, broken, objectBroken, talked\./,
    );
    await ai.refuses("set_script", { id, start: { kind: "taken", target: wall } }, /nothing in the mod yet/);
    await ai.refuses("set_script", { id, steps: [{ wait: 0, then: [{ kind: "break", target: other }] }] }, new RegExp(`${wall} \\(Cube Write\\)`));
    await ai.refuses("set_script", { id, steps: [{ wait: 601 }] }, /0 to 600/);
    await ai.refuses("set_script", { id, steps: Array.from({ length: 33 }, () => ({})) }, /32 items at most/);
    await ai.refuses("set_script", { id, color: "black" }, /amber, red/);
    await ai.refuses("set_script", { id: wall, color: "red" }, /is not a Script block/);
  }));

test("a script in rules: a rule waits for another rule or another script, never for itself", () =>
  withNewMod(async (ai) => {
    const [id, other, wall] = [await ai.place(SCRIPT), await ai.place(SCRIPT), await ai.place(WRITE)];
    const rules = [
      { when: "any", events: [{ kind: "broken", target: wall }, { kind: "script", target: other }], wait: 1, then: [{ kind: "appear", target: wall }] },
      { events: [{ kind: "rule", target: "r1" }], then: [{ kind: "disappear", target: wall }] },
    ];
    await ai.use("set_script", { id, form: "rules", rules });
    const script = ai.element(id).script;
    assert.deepEqual([script?.form, script?.rules.map((rule) => rule.id), script?.rules[0]?.when], ["rules", ["r1", "r2"], "any"]);
    assert.deepEqual(script?.rules[1]?.events, [{ kind: "rule", target: "r1" }]);
    await ai.refuses("set_script", { id, rules: [{ id: "r1", events: [{ kind: "rule", target: "r1" }] }] }, /nothing in the mod yet/);
    await ai.refuses("set_script", { id, rules: [{ events: [{ kind: "script", target: id }] }] }, new RegExp(`${other} \\(Script\\)`));
    await ai.refuses("set_script", { id, form: "lanes" }, /form must be one of steps, rules/);
  }));

test("a script starts when DK enters a Trigger area", () =>
  withNewMod(async (ai) => {
    const id = await ai.place(SCRIPT);
    await ai.refuses("set_script", { id, start: { kind: "entered", target: "p99" } }, /nothing in the mod yet/);
    const area = await ai.place("builtin:TriggerArea", [40, 0, 0]);
    await ai.use("rename", { id: area, name: "Statue terrace" });
    await ai.use("transform_element", { id: area, scale: [20, 12, 20], rotation: [0, 45, 0] });
    await ai.use("set_script", { id, start: { kind: "entered", target: area } });
    assert.deepEqual(ai.element(id).script?.start, { kind: "entered", target: area });
    await ai.refuses("set_script", { id, start: { kind: "entered", target: id } }, new RegExp(`${area} \\(Statue terrace\\)`));
    await ai.refuses("set_script", { id, start: { kind: "entered", target: area, count: 2 } }, /start\.count is only for/);
    // The game has nothing to show there, so an area is neither shown nor hidden.
    await ai.refuses("set_script", { id, steps: [{ then: [{ kind: "appear", target: area }] }] }, /target/);
  }));

test("a script starts once the bananas are taken: all of them before there is one, or a number of those there are", () =>
  withNewMod(async (ai) => {
    const id = await ai.place(SCRIPT);
    await ai.use("set_script", { id, start: { kind: "bananas" } });
    assert.deepEqual(ai.element(id).script?.start, { kind: "bananas", target: "" });
    await ai.refuses("set_script", { id, start: { kind: "bananas", count: 2 } }, /start\.count: the mod has no banana to count yet/);
  }));

test("a script made in the Script environment only changes its name, memory, colour and camera with the tools", () => {
  const placed = withPlacement(newSublayer(), { assetKey: SCRIPT_KEY, label: "Script", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const id = placed.placements.at(-1)?.id ?? "";
  const lanes = withScript(placed, id, { ...DEFAULT_SCRIPT, form: "lanes", lanes: DEFAULT_LANES });
  const changed = withScriptChanged(lanes, () => undefined, id, { remembered: false, color: "pink" }).placements.at(-1)?.script;
  assert.deepEqual([changed?.remembered, changed?.color], [false, "pink"]);
  assert.throws(() => withScriptChanged(lanes, () => undefined, id, { form: "steps" }), /Script environment\..*not form/);
});
