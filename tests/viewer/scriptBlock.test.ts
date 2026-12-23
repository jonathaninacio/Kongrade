import assert from "node:assert/strict";
import { test } from "node:test";
import {
  appearingTargets,
  appearingThenDisappearing,
  DEFAULT_LANES,
  DEFAULT_SCRIPT,
  isEmptyRule,
  replacedPlaces,
  ruleCards,
  rulesAsLanes,
  SCRIPT_KEY,
  scriptDoing,
  scriptRules,
  scriptsActingOn,
  shownLanes,
  stepsAsLanes,
  withoutRule,
  withRuleCards,
  type Script,
  type ScriptRule,
} from "../../editor/viewer/scriptBlock.ts";

const block = (id: string, script: Script): { id: string; assetKey: string; script: Script } => ({ id, assetKey: SCRIPT_KEY, script });

test("the Script blocks that make an NPC say its next line, in either form; a new one with its action chosen", () => {
  const made = scriptDoing("nextLine", "npc");
  assert.deepEqual(made.steps, [{ wait: 0, then: [{ kind: "nextLine", target: "npc" }] }]);
  assert.equal(made.start, null, "what starts it is the user's to choose");
  const started: Script = { ...made, start: { kind: "taken", target: "banana" } };
  const rules: Script = {
    ...DEFAULT_SCRIPT,
    form: "rules",
    rules: [{ id: "r1", when: "all", events: [{ kind: "broken", target: "wall" }], wait: 0, then: [{ kind: "nextLine", target: "npc" }] }],
  };
  const other: Script = { ...made, start: { kind: "taken", target: "banana" }, steps: [{ wait: 0, then: [{ kind: "appear", target: "npc" }] }] };
  const placements = [block("a", started), block("b", rules), block("c", other), { id: "npc", assetKey: "npc" }];
  assert.deepEqual(scriptsActingOn(placements, "npc", "nextLine").map((placement) => placement.id), ["a", "b"]);
  // One just added, its start still to choose, counts (so as not to be added twice).
  assert.deepEqual(scriptsActingOn([block("d", made)], "npc", "nextLine").map((placement) => placement.id), ["d"]);
});

test("the Script environment's helpers: steps shown as lanes, places taken by Replaces, NPCs that appear then disappear", () => {
  const steps: Script = { ...DEFAULT_SCRIPT, start: { kind: "taken", target: "banana" }, steps: [{ wait: 0, then: [{ kind: "appear", target: "zebra2" }] }, { wait: 2, then: [{ kind: "nextLine", target: "zebra2" }] }] };
  assert.deepEqual(stepsAsLanes(steps), {
    when: "all",
    events: [{ kind: "taken", target: "banana" }],
    rows: [[{ kind: "appear", target: "zebra2" }, { kind: "wait", seconds: 2 }, { kind: "nextLine", target: "zebra2" }]],
  });
  const replacing: Script = { ...DEFAULT_SCRIPT, form: "lanes", lanes: { when: "all", events: [], rows: [[{ kind: "replace", from: "zebra", to: "zebra2", place: true }]] } };
  const hiding: Script = { ...DEFAULT_SCRIPT, form: "lanes", lanes: { when: "all", events: [], rows: [[{ kind: "disappear", target: "zebra2" }]] } };
  const placements = [block("a", replacing), block("b", hiding)];
  assert.deepEqual([...replacedPlaces(placements)], [["zebra2", "zebra"]]);
  assert.deepEqual([...appearingTargets(placements)], ["zebra2"]);
  // Written, even before the script has events (the environment greys as soon as the card is there).
  assert.deepEqual(appearingThenDisappearing(placements), [], "a script without events plays never");
  const started = (script: Script): Script => ({ ...script, lanes: { ...(script.lanes ?? DEFAULT_LANES), events: [{ kind: "taken", target: "banana" }] } });
  assert.deepEqual(appearingThenDisappearing([block("a", started(replacing)), block("b", started(hiding))]), ["zebra2"]);
  assert.deepEqual(scriptsActingOn([block("a", replacing)], "zebra2", "appear").map((placement) => placement.id), ["a"]);
});

test("a rules script of one rule shows as a lane in the Script environment and plays the same once it becomes lanes", () => {
  const rule: ScriptRule = {
    id: "r1",
    when: "any",
    events: [{ kind: "broken", target: "gift1" }, { kind: "broken", target: "gift2" }],
    wait: 1.5,
    then: [{ kind: "appear", target: "banana" }, { kind: "nextLine", target: "miner" }],
  };
  const rules: Script = { ...DEFAULT_SCRIPT, form: "rules", rules: [rule] };
  const lanes = rulesAsLanes(rules);
  assert.deepEqual(lanes, {
    when: "any",
    events: rule.events,
    rows: [[{ kind: "wait", seconds: 1.5 }, { kind: "appear", target: "banana" }, { kind: "nextLine", target: "miner" }]],
  });
  assert.deepEqual(shownLanes(rules), lanes);
  assert.deepEqual(shownLanes({ ...DEFAULT_SCRIPT, form: "rules", rules: [] }), DEFAULT_LANES, "no rule yet: an empty lane");
  // As lanes, the same events start it, then the same wait and actions.
  const asLanes = scriptRules({ ...rules, form: "lanes", lanes: lanes ?? DEFAULT_LANES });
  assert.deepEqual(asLanes.flatMap((each) => each.events.filter((event) => event.kind !== "rule")), rule.events);
  assert.equal(asLanes[0]?.when, "any");
  assert.deepEqual(asLanes.flatMap((each) => each.then), rule.then);
  assert.equal(asLanes.reduce((sum, each) => sum + each.wait, 0), 1.5);
});

test("a rules script of several rules, or one waiting for a rule, shows one row per rule", () => {
  const first: ScriptRule = { id: "r1", when: "all", events: [{ kind: "taken", target: "b1" }], wait: 0, then: [{ kind: "appear", target: "door" }] };
  const second: ScriptRule = { id: "r2", when: "all", events: [{ kind: "rule", target: "r1" }, { kind: "talked", target: "npc" }], wait: 1, then: [{ kind: "break", target: "door" }] };
  assert.equal(shownLanes({ ...DEFAULT_SCRIPT, form: "rules", rules: [first, second] }), null);
  assert.equal(shownLanes({ ...DEFAULT_SCRIPT, form: "rules", rules: [second] }), null);
  assert.deepEqual(ruleCards(second), [{ kind: "wait", seconds: 1 }, { kind: "break", target: "door" }]);
  assert.deepEqual(ruleCards(first), [{ kind: "appear", target: "door" }], "no wait card at 0 s");
  // Cards back to a rule: the wait comes first whatever its place; "replace" is not a rule's.
  assert.deepEqual(withRuleCards(first, [{ kind: "appear", target: "door" }, { kind: "wait", seconds: 2 }, { kind: "replace", from: "a", to: "b", place: true }]), { ...first, wait: 2 });
  assert.deepEqual(withRuleCards(second, []), { ...second, wait: 0, then: [] });
  // A rule removed takes away the events that waited for it.
  assert.deepEqual(withoutRule([first, second], 0), [{ ...second, events: [{ kind: "talked", target: "npc" }] }]);
  assert.equal(isEmptyRule({ id: "r3", when: "all", events: [], wait: 0, then: [] }), true);
  assert.equal(isEmptyRule(first), false);
});
