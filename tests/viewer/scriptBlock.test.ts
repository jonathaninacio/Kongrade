/**
 * What the scripts of a mod do to its elements, and the rows of cards that the Script page shows.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_SCRIPT, type MaybeScript, SCRIPT_KEY } from "../../editor/viewer/scripts/scriptBlock.ts";
import { cardsOf, isEmptyRule, shownLanes, withoutRule, withRuleCards } from "../../editor/viewer/scripts/scriptLanes.ts";
import { scriptRules } from "../../editor/viewer/scripts/scriptRules.ts";
import { appearingTargets, appearingThenDisappearing, replacedPlaces, scriptDoing, scriptsActingOn } from "../../editor/viewer/scripts/scriptTargets.ts";
import { DEFAULT_LANES, type Script, type ScriptCard, type ScriptEvent, type ScriptRule } from "../../editor/viewer/scripts/scriptTypes.ts";

const BANANA_TAKEN: ScriptEvent = { kind: "taken", target: "banana" };

function block(id: string, script: Script): MaybeScript & { readonly id: string } {
  return { id, assetKey: SCRIPT_KEY, script };
}

function rowScript(cards: readonly ScriptCard[], events: readonly ScriptEvent[] = []): Script {
  return { ...DEFAULT_SCRIPT, form: "lanes", lanes: { when: "all", events, rows: [cards] } };
}

function rulesScript(...rules: readonly ScriptRule[]): Script {
  return { ...DEFAULT_SCRIPT, form: "rules", rules };
}

function idsOf(placements: readonly { readonly id: string }[]): string[] {
  return placements.map(({ id }) => id);
}

test("the scripts that make a character say its next line are found in every form", () => {
  const steps = scriptDoing("nextLine", "npc");
  assert.deepEqual(steps.steps, [{ wait: 0, then: [{ kind: "nextLine", target: "npc" }] }]);
  assert.equal(steps.start, null, "the user chooses what starts it");

  const rules = rulesScript({ id: "r1", when: "all", events: [{ kind: "broken", target: "wall" }], wait: 0, then: [{ kind: "nextLine", target: "npc" }] });
  const placements = [
    block("a", { ...steps, start: BANANA_TAKEN }),
    block("b", rules),
    block("c", { ...scriptDoing("appear", "npc"), start: BANANA_TAKEN }),
    { id: "npc", assetKey: "npc" },
  ];
  assert.deepEqual(idsOf(scriptsActingOn(placements, "npc", "nextLine")), ["a", "b"]);
  assert.deepEqual(idsOf(scriptsActingOn([block("d", steps)], "npc", "nextLine")), ["d"], "also a script without a start");
});

test("the steps of a script show as one row", () => {
  const script: Script = {
    ...DEFAULT_SCRIPT,
    start: BANANA_TAKEN,
    steps: [
      { wait: 0, then: [{ kind: "appear", target: "zebra" }] },
      { wait: 2, then: [{ kind: "nextLine", target: "zebra" }] },
    ],
  };
  const row: readonly ScriptCard[] = [
    { kind: "appear", target: "zebra" },
    { kind: "wait", seconds: 2 },
    { kind: "nextLine", target: "zebra" },
  ];
  assert.deepEqual(shownLanes(script), { when: "all", events: [BANANA_TAKEN], rows: [row] });
});

test("an element that replaces another one takes its place", () => {
  const replacing: readonly ScriptCard[] = [{ kind: "replace", from: "zebra", to: "zebra2", place: true }];
  const hiding: readonly ScriptCard[] = [{ kind: "disappear", target: "zebra2" }];
  const placements = [block("a", rowScript(replacing)), block("b", rowScript(hiding))];
  assert.deepEqual([...replacedPlaces(placements)], [["zebra2", "zebra"]]);
  assert.deepEqual([...appearingTargets(placements)], ["zebra2"]);
  assert.deepEqual(idsOf(scriptsActingOn(placements, "zebra2", "appear")), ["a"]);

  assert.deepEqual(appearingThenDisappearing(placements), [], "a script without an event never plays");
  const started = [block("a", rowScript(replacing, [BANANA_TAKEN])), block("b", rowScript(hiding, [BANANA_TAKEN]))];
  assert.deepEqual(appearingThenDisappearing(started), ["zebra2"]);
});

test("a script of one rule shows as one row, and plays the same in the form of rows", () => {
  const rule: ScriptRule = {
    id: "r1",
    when: "any",
    events: [
      { kind: "broken", target: "gift1" },
      { kind: "broken", target: "gift2" },
    ],
    wait: 1.5,
    then: [
      { kind: "appear", target: "banana" },
      { kind: "nextLine", target: "miner" },
    ],
  };
  const lanes = shownLanes(rulesScript(rule));
  assert.deepEqual(lanes, { when: "any", events: rule.events, rows: [[{ kind: "wait", seconds: 1.5 }, ...rule.then]] });
  assert.deepEqual(shownLanes(rulesScript()), DEFAULT_LANES, "no rule yet");

  const asRows = scriptRules({ ...DEFAULT_SCRIPT, form: "lanes", lanes: lanes ?? DEFAULT_LANES });
  assert.equal(asRows[0]?.when, "any");
  assert.deepEqual(asRows.flatMap(({ events }) => events).filter(({ kind }) => kind !== "rule"), rule.events);
  assert.deepEqual(asRows.flatMap(({ then }) => then), rule.then);
  assert.equal(asRows.reduce((sum, { wait }) => sum + wait, 0), 1.5);
});

test("a script of several rules shows one row for each rule", () => {
  const first: ScriptRule = { id: "r1", when: "all", events: [{ kind: "taken", target: "b1" }], wait: 0, then: [{ kind: "appear", target: "door" }] };
  const second: ScriptRule = {
    id: "r2",
    when: "all",
    events: [
      { kind: "rule", target: "r1" },
      { kind: "talked", target: "npc" },
    ],
    wait: 1,
    then: [{ kind: "break", target: "door" }],
  };
  assert.equal(shownLanes(rulesScript(first, second)), null);
  assert.equal(shownLanes(rulesScript(second)), null, "it waits for another rule");
  assert.deepEqual(cardsOf(second), [{ kind: "wait", seconds: 1 }, { kind: "break", target: "door" }]);
  assert.deepEqual(cardsOf(first), [{ kind: "appear", target: "door" }], "no wait, no card for it");

  const cards: readonly ScriptCard[] = [
    { kind: "appear", target: "door" },
    { kind: "wait", seconds: 2 },
    { kind: "replace", from: "a", to: "b", place: true },
  ];
  assert.deepEqual(withRuleCards(first, cards), { ...first, wait: 2 }, "a rule has no Replace");
  assert.deepEqual(withRuleCards(second, []), { ...second, wait: 0, then: [] });

  assert.deepEqual(withoutRule([first, second], 0), [{ ...second, events: [{ kind: "talked", target: "npc" }] }]);
  assert.equal(isEmptyRule({ id: "r3", when: "all", events: [], wait: 0, then: [] }), true);
  assert.equal(isEmptyRule(first), false);
});
