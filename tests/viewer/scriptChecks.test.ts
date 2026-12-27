/** The check of the scripts before the export: a script can name an element that is no longer in the mod. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { text } from "../../editor/renderer/strings.ts";
import { scriptChecks } from "../../editor/viewer/checks/scriptChecks.ts";
import { DEFAULT_SCRIPT, SCRIPT_KEY } from "../../editor/viewer/scripts/scriptBlock.ts";
import type { Script } from "../../editor/viewer/scripts/scriptTypes.ts";

const element = (id: string): { id: string; label: string; assetKey: string } => ({ id, label: id, assetKey: "a map|1|object|now|0" });
const block = (script: Partial<Script>): { id: string; label: string; assetKey: string; script: Script } => ({
  id: "s",
  label: "Statue appears",
  assetKey: SCRIPT_KEY,
  script: { ...DEFAULT_SCRIPT, ...script },
});

test("a script whose elements are all there, or not chosen yet, says nothing", () => {
  const lanes: Partial<Script> = {
    form: "lanes",
    lanes: {
      when: "all",
      events: [{ kind: "taken", target: "banana" }, { kind: "talked", target: "" }],
      rows: [[{ kind: "wait", seconds: 1 }, { kind: "replace", from: "a", to: "", place: true }]],
    },
  };
  assert.deepEqual(scriptChecks([element("banana"), element("a"), block(lanes)]), []);
});

test("the elements gone are counted once each, in the lanes, the steps and the rules", () => {
  const lanes: Partial<Script> = {
    form: "lanes",
    lanes: {
      when: "all",
      events: [{ kind: "taken", target: "banana" }],
      rows: [[{ kind: "break", target: "gone1" }], [{ kind: "appear", target: "gone2" }, { kind: "disappear", target: "gone1" }]],
    },
  };
  assert.deepEqual(scriptChecks([element("banana"), block(lanes)]), [
    { kind: "goneTargets", level: "warning", id: "s", label: "Statue appears", events: 0, actions: 2 },
  ]);
  const steps: Partial<Script> = {
    form: "steps",
    start: { kind: "script", target: "another" },
    steps: [{ wait: 0, then: [{ kind: "appear", target: "gone" }] }],
  };
  assert.deepEqual(scriptChecks([block(steps)]).map((check) => (check.kind === "goneTargets" ? [check.events, check.actions] : [])), [[1, 1]]);
  // A rule can wait for another rule of its script. It then names no element.
  const rules: Partial<Script> = { form: "rules", rules: [{ id: "r1", when: "all", events: [{ kind: "rule", target: "r2" }], wait: 0, then: [] }] };
  assert.deepEqual(scriptChecks([block(rules)]), []);
});

test("Export's words, as accepted", () => {
  const line = (events: number, actions: number): string =>
    text.exportPage.checks.line({ kind: "goneTargets", level: "warning", id: "s", label: "Statue appears", events, actions });
  assert.equal(line(0, 2), "Script “Statue appears” acts on 2 elements that are no longer in the mod. Choose others in Script, or remove these cards.");
  assert.equal(line(1, 0), "Script “Statue appears” waits for 1 element that is no longer in the mod. Choose another in Script, or remove this card.");
});
