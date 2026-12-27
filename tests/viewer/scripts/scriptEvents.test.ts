/**
 * What can start a script: some of the bananas of the mod, DK in a Trigger area, an enemy beaten, or an object of the
 * game broken.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { comesBackOnceBeaten, kindOfClass } from "../../../editor/viewer/export/scripts/objectClasses.ts";
import type { CompiledScripts } from "../../../editor/viewer/export/scripts/scriptDraft.ts";
import { SWITCH_AND_MODEL } from "../../../editor/viewer/export/scripts/scriptObjects.ts";
import { countsAsBanana, SCRIPT_WANTED, type ScriptTarget } from "../../../editor/viewer/export/scripts/scriptTarget.ts";
import { readScript } from "../../../editor/viewer/scripts/readScript.ts";
import { DEFAULT_SCRIPT } from "../../../editor/viewer/scripts/scriptBlock.ts";
import { scriptTargets } from "../../../editor/viewer/scripts/scriptTargets.ts";
import { isEventSet, type Script, SCRIPT_BANANAS_MAX, type ScriptEvent } from "../../../editor/viewer/scripts/scriptTypes.ts";
import { asSaved } from "../../support/asSaved.ts";
import { compiled, fieldsOf, linkedSeed, linkedSeeds, objectWithSeed, scriptBlock, type Targets } from "../../support/compiledScripts.ts";
import { present } from "../../support/present.ts";

const targets: Targets = {
  cube: { seed: "cube/solid", kind: "solid", label: "Cube" },
  zain: { seed: "zain/seed", kind: "enemy", label: "Red patrol 1", comesBack: true },
  hopper: { seed: "hopper/seed", kind: "placedEnemy", label: "Hopper 1", comesBack: true },
  rock: { seed: "rock/seed", kind: "breakable", label: "Rock" },
  area: { seed: "area/trigger-area", kind: "area", label: "Terrace" },
  giver: { seed: "giver/seed", kind: "giver", label: "Zebra", gives: "giver/given-banana" },
};

const steps = (start: ScriptEvent, remembered = true): Script => ({
  ...DEFAULT_SCRIPT,
  remembered,
  start,
  steps: [{ wait: 0, then: [{ kind: "appear", target: "cube" }] }],
});

/** The script, once the mod has `count` bananas ("b1"…), and their ids. */
function withBananas(script: Script, count: number): { made: CompiledScripts; ids: string[] } {
  const ids = Array.from({ length: count }, (_, index) => `b${index + 1}`);
  return { made: compiled([scriptBlock(script)], { ...bananaTargets(ids), ...targets }, { bananas: ids }), ids };
}

function bananaTargets(ids: readonly string[]): Targets {
  return Object.fromEntries(ids.map((id): [string, ScriptTarget] => [id, { seed: `${id}/seed`, kind: "banana", label: id }]));
}

/** Whether the cube is there, once the bananas `taken` are collected. The test works out the gates as the game does. */
function plays(made: CompiledScripts, taken: ReadonlySet<string>): boolean {
  const on = new Set([...taken].map((id) => `script-event/taken/${id}`));
  for (let changed = true; changed; ) {
    changed = false;
    for (const gate of made.objects) {
      const links = Object.entries(fieldsOf(gate)).filter(([name]) => name.startsWith("Links."));
      const inputs = links.filter(([name]) => name.includes("InputSwitch")).map(([, value]) => on.has(linkedSeed(value)));
      const output = linkedSeed(links.find(([name]) => name.includes("OutputSwitch"))?.[1]);
      const isOn = gate.objectId === SWITCH_AND_MODEL.id ? inputs.every(Boolean) : inputs.some(Boolean);
      if (isOn && !on.has(output)) {
        on.add(output);
        changed = true;
      }
    }
  }
  const read = made.links.get("cube/solid") ?? {};
  return on.has(linkedSeed(read["Links.SwitchSaveAppear"] ?? read["Links.SwitchAppear"]));
}

test("several bananas: whichever are taken, the script plays from that number on, never before", () => {
  for (const [total, counts] of [[1, [1]], [2, [1, 2]], [5, [1, 2, 3, 4, 5]], [8, [5, undefined]]] as const) {
    for (const count of counts) {
      const { made, ids } = withBananas(steps({ kind: "bananas", target: "", ...(count === undefined ? {} : { count }) }), total);
      for (let mask = 0; mask < 1 << total; mask++) {
        const taken = new Set(ids.filter((_, index) => (mask & (1 << index)) !== 0));
        assert.equal(plays(made, taken), taken.size >= (count ?? total), `${count ?? "all"} of ${total}, taken: ${[...taken].join(" ")}`);
      }
      // The bananas are counted over several visits, so all the switches are saved. The one of a banana is its
      // case "in the collection".
      assert.ok(made.objects.every((gate) => !JSON.stringify(gate.set).includes("Links.InputSwitchA\"")), "saved inputs only");
      for (const id of ids) {
        assert.deepEqual(made.switches.find((operation) => operation.idSeed === `script-event/taken/${id}`)?.savedAs, { bananaCollected: `${id}/seed` });
        assert.deepEqual(made.links.get(`${id}/seed`), { "Links.SwitchDeadOn": [{ $node: `script-event/taken/${id}`, LinkType: "Write" }] });
      }
    }
  }
});

test("several bananas: more than the mod has is all of them; none in the mod, the script never plays; counted once for two scripts", () => {
  const { made, ids } = withBananas(steps({ kind: "bananas", target: "", count: 9 }), 3);
  assert.equal(plays(made, new Set(ids)), true);
  assert.equal(plays(made, new Set(ids.slice(1))), false);
  assert.equal(withBananas(steps({ kind: "bananas", target: "" }), 0).made.links.size, 0);
  // A script that plays at each visit counts the same saved switches.
  const again = withBananas(steps({ kind: "bananas", target: "", count: 2 }, false), 3).made;
  assert.ok(again.switches.filter((operation) => operation.idSeed.startsWith("script-event/taken/")).every((operation) => operation.savedAs !== undefined));
  // The banana that a character gives counts too.
  assert.equal(countsAsBanana(targets["giver"] ?? null), true);
  const given = compiled([scriptBlock(steps({ kind: "bananas", target: "" }))], targets, { bananas: ["giver"] });
  assert.deepEqual(given.links.get("giver/given-banana"), { "Links.SwitchDeadOn": [{ $node: "script-event/taken/giver", LinkType: "Write" }] });
  const bananas = ["b1", "b2", "b3"];
  const twice = compiled(
    ["one", "two"].map((id) => ({ ...scriptBlock(steps({ kind: "bananas", target: "", count: 2 })), id, label: id })),
    { ...targets, ...bananaTargets(bananas) },
    { bananas },
  );
  const seeds = twice.objects.map((object) => object.idSeed);
  assert.equal(new Set(seeds).size, seeds.length, "each gate once");
});

test("DK enters an area: the area turns a plain switch on, kept for good by a remembered script", () => {
  const { made } = withBananas(steps({ kind: "entered", target: "area" }), 0);
  assert.deepEqual(made.links.get("area/trigger-area"), { "Links.SwitchAreaOn": [{ $node: "script-event/entered/area", LinkType: "Write" }] });
  assert.equal(made.switches.find((operation) => operation.idSeed === "script-event/entered/area")?.saveData, undefined);
  assert.equal(linkedSeed(made.links.get("cube/solid")?.["Links.SwitchSaveAppear"]), "script/sc/s1/keep/out");
  // An area is never shown nor hidden.
  const hidden = withBananas({ ...steps({ kind: "entered", target: "area" }), steps: [{ wait: 0, then: [{ kind: "disappear", target: "area" }] }] }, 0).made;
  assert.deepEqual(Object.keys(hidden.links.get("area/trigger-area") ?? {}), ["Links.SwitchAreaOn"]);
});

test("an enemy beaten: a watcher takes it, as the game's; one that a script makes appear: a watcher brings it, then watches it", () => {
  const { made } = withBananas(steps({ kind: "beaten", target: "zain" }), 0);
  const watcher = objectWithSeed(made, "script-event/beaten/zain/watcher");
  assert.deepEqual(watcher?.takes, ["zain/seed"]);
  assert.deepEqual(watcher?.moveTo, { X: 10, Y: 0, Z: 0 });
  const set = fieldsOf(watcher);
  assert.deepEqual(
    [linkedSeed(set["Links.WatchTargetEnemy"]), linkedSeed(set["Links.SwitchDeadOn"]), set["SwitchOnDelayStep"]],
    ["zain/seed", "script-event/beaten/zain", { $i32: 10 }],
  );
  assert.equal(made.links.get("zain/seed"), undefined);
  assert.ok(made.preload.has("Pack/Actor/AllDeadWatcher.pack"));
  const ambush: Script = {
    ...DEFAULT_SCRIPT,
    form: "rules",
    rules: [
      { id: "r1", when: "all", events: [{ kind: "entered", target: "area" }], wait: 0, then: [{ kind: "appear", target: "zain" }] },
      { id: "r2", when: "all", events: [{ kind: "beaten", target: "zain" }], wait: 0, then: [{ kind: "appear", target: "cube" }] },
    ],
  };
  const shown = withBananas(ambush, 0).made;
  const brings = shown.objects.find((object) => object.takes !== undefined);
  assert.deepEqual([brings?.idSeed, brings?.takes, brings?.fromMap], ["script-event/beaten/zain/watcher", ["zain/seed"], "LakeTrialStage"]);
  const links = fieldsOf(brings);
  assert.deepEqual([linkedSeed(links["Links.WatchTargetEnemyGroup1"]), linkedSeed(links["Links.SwitchDeadOn"])], ["zain/seed", "script-event/beaten/zain"]);
  // The switch that makes it appear wakes the watcher. The enemy has no link of its own.
  assert.equal(shown.links.get("zain/seed"), undefined);
  assert.deepEqual(Object.keys(shown.links.get("script-event/beaten/zain/watcher") ?? {}), ["Links.SwitchSaveAppear"]);
  assert.ok(shown.preload.has("Pack/Actor/ContinuousBattleWatcher.pack"));
  assert.deepEqual([[...made.neverBack], [...shown.neverBack]], [["zain/seed"], ["zain/seed"]], "a watched enemy never comes back");
  // This enemy also disappears with a script. The watcher makes it appear. Its own links make it disappear, and say
  // that it is beaten.
  const passing: Script = {
    ...ambush,
    rules: [
      ...ambush.rules,
      { id: "r3", when: "all", events: [{ kind: "taken", target: "b1" }], wait: 0, then: [{ kind: "disappear", target: "zain" }] },
    ],
  };
  const own = withBananas(passing, 1).made;
  assert.deepEqual(
    own.objects.filter((object) => object.takes !== undefined).map((object) => [object.idSeed, object.takes]),
    [["script-action/zain/seed/brings", ["zain/seed"]]],
  );
  assert.deepEqual(Object.keys(own.links.get("zain/seed") ?? {}).sort(), ["Links.SwitchDeadOn", "Links.SwitchSaveKill"]);
  assert.deepEqual(Object.keys(own.links.get("script-action/zain/seed/brings") ?? {}), ["Links.SwitchSaveAppear"]);
});

test("the watcher that brings enemies stands in the middle of them, where the game's camera looks, not at the script", () => {
  const near: Targets = {
    ...targets,
    zain: { ...present(targets["zain"]), at: [100, 5, 0] },
    bee: { seed: "bee/seed", kind: "enemy", label: "Bee 1", at: [110, 7, 20] },
  };
  const script: Script = {
    ...DEFAULT_SCRIPT,
    remembered: false,
    form: "steps",
    start: { kind: "entered", target: "area" },
    steps: [{ wait: 0, then: ["zain", "bee"].map((target) => ({ kind: "appear" as const, target })) }],
  };
  const made = compiled([scriptBlock(script, [10, 40, 0])], near, { relative: ([x, y, z]) => [x - 100, y, z] });
  const watcher = made.objects.find((object) => object.fromMap === "LakeTrialStage");
  assert.deepEqual(watcher?.moveTo, { X: 5, Y: 7, Z: 10 }, "1 m above their middle, in the patch's frame");
});

test("an enemy a script makes appear, no script waiting for its end: always by a watcher, one for those that come together", () => {
  // The enemy must not have a link "appear" of its own, or it is there from the start.
  const more: Targets = {
    ...targets,
    gororo: { seed: "gororo/seed", kind: "enemy", label: "Gororo 1", comesBack: true },
    bee: { seed: "bee/seed", kind: "enemy", label: "Bee 1" },
  };
  const rule = (id: string, event: ScriptEvent, ...enemies: string[]): Script["rules"][number] => ({
    id,
    when: "all",
    events: [event],
    wait: 0,
    then: enemies.map((target) => ({ kind: "appear" as const, target })),
  });
  const script: Script = {
    ...DEFAULT_SCRIPT,
    remembered: false,
    form: "rules",
    rules: [rule("r1", { kind: "entered", target: "area" }, "zain", "gororo"), rule("r2", { kind: "broken", target: "cube" }, "bee")],
  };
  const made = compiled([scriptBlock(script)], more);
  const watchers = made.objects.filter((object) => object.takes !== undefined);
  assert.deepEqual(watchers.map((object) => [object.fromMap, object.takes]), [
    ["LakeTrialStage", ["zain/seed", "gororo/seed"]],
    ["LakeTrialStage", ["bee/seed"]],
  ]);
  assert.deepEqual(linkedSeeds(fieldsOf(watchers[0])["Links.WatchTargetEnemyGroup1"]), ["zain/seed", "gororo/seed"]);
  // Each watcher has the link that makes them appear, and the enemies have none. They never come back.
  assert.deepEqual(watchers.map((object) => linkedSeeds(made.links.get(object.idSeed)?.["Links.SwitchAppear"]).length), [1, 1]);
  assert.deepEqual(["zain/seed", "gororo/seed", "bee/seed"].map((seed) => made.links.get(seed)), [undefined, undefined, undefined]);
  assert.deepEqual([...made.neverBack], ["zain/seed", "gororo/seed"]);
  // Each watcher says that they are beaten on a switch of its own.
  const ends = watchers.map((object) => linkedSeed(fieldsOf(object)["Links.SwitchDeadOn"]));
  assert.ok(ends.every((seed) => made.switches.some((one) => one.idSeed === seed)) && new Set(ends).size === 2);
});

test("an enemy the game never brings by a switch: a script never makes it appear, but it can be beaten and disappear", () => {
  const rule = (id: string, event: ScriptEvent, kind: "appear" | "disappear", target: string): Script["rules"][number] =>
    ({ id, when: "all", events: [event], wait: 0, then: [{ kind, target }] });
  const { made } = withBananas(
    {
      ...DEFAULT_SCRIPT,
      form: "rules",
      rules: [rule("r1", { kind: "entered", target: "area" }, "appear", "hopper"), rule("r2", { kind: "beaten", target: "hopper" }, "appear", "cube")],
    },
    0,
  );
  // It is there from the start. The watcher of the enemies that are already there has it, without a link that makes
  // it appear.
  assert.deepEqual(made.objects.filter((object) => object.takes !== undefined).map((object) => object.fromMap), ["DesertTutorialStage"]);
  assert.equal(made.links.get("hopper/seed"), undefined);
  assert.ok(made.neverBack.has("hopper/seed"));
  const gone = withBananas({ ...DEFAULT_SCRIPT, form: "rules", rules: [rule("r1", { kind: "entered", target: "area" }, "disappear", "hopper")] }, 0).made;
  assert.deepEqual(Object.keys(gone.links.get("hopper/seed") ?? {}), ["Links.SwitchSaveKill"]);
  assert.deepEqual([SCRIPT_WANTED.appear, SCRIPT_WANTED.disappear, SCRIPT_WANTED.beaten].map((kinds) => kinds.includes("placedEnemy")), [false, true, true]);
  assert.deepEqual(["BattanWall", "Gororo", "Kaboom", "Klaptrap", "Pettan", "RockBee", "Zain"].map(kindOfClass), Array(7).fill("enemy"));
  assert.deepEqual(["Hopper", "Gush", "Kageski", "Debrischan", "Ueyowaida"].map(kindOfClass), Array(5).fill("placedEnemy"));
});

test("an object of the game broken: its own switch; what a class is to the scripts", () => {
  const { made } = withBananas(steps({ kind: "objectBroken", target: "rock" }), 0);
  assert.deepEqual(made.links.get("rock/seed"), { "Links.SwitchDeadOn": [{ $node: "script-event/objectBroken/rock", LinkType: "Write" }] });
  assert.equal(made.breakable.size, 0, "not a Write block");
  // A Write block is not an object of the game, and an object of the game is not a block.
  assert.equal(withBananas(steps({ kind: "objectBroken", target: "cube" }), 0).made.links.size, 0);
  assert.equal(withBananas(steps({ kind: "broken", target: "rock" }), 0).made.links.size, 0);
  assert.deepEqual(["Zain", "BreakMapParts", "FixMapParts"].map(kindOfClass), ["enemy", "breakable", "copy"]);
  // A broken crate turns nothing on in the game, and DK cannot beat a Marksman.
  assert.deepEqual(["ThrowableItemBox", "Marksman"].map(kindOfClass), ["copy", "copy"]);
  assert.deepEqual(["Zain", "Hopper", "Klaptrap"].map(comesBackOnceBeaten), [true, true, false]);
});

test("a script that counts bananas reads back from its session; a bad count is refused; it names no copy", () => {
  const script = steps({ kind: "bananas", target: "", count: 5 });
  assert.deepEqual(readScript(asSaved(script), "script"), script);
  const all = steps({ kind: "bananas", target: "" });
  assert.deepEqual(readScript(asSaved(all), "script"), all);
  for (const count of [0, -1, 1.5, "3", SCRIPT_BANANAS_MAX + 1, null]) {
    assert.throws(() => readScript(asSaved({ ...script, start: { kind: "bananas", target: "", count } }), "script"), /count must be a whole number from 1 to/);
  }
  assert.deepEqual(scriptTargets(script).events, []);
  assert.deepEqual(
    [
      isEventSet({ kind: "bananas", target: "" }),
      isEventSet({ kind: "beaten", target: "" }),
      isEventSet({ kind: "beaten", target: "zain" }),
    ],
    [true, false, true],
  );
});
