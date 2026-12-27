/**
 * What the Script blocks become in the patch: their switches, their timers, and the links of the elements they name.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { readScript } from "../../editor/viewer/scripts/readScript.ts";
import { DEFAULT_SCRIPT } from "../../editor/viewer/scripts/scriptBlock.ts";
import { scriptEndRule, scriptRules } from "../../editor/viewer/scripts/scriptRules.ts";
import type { Script, ScriptLanes } from "../../editor/viewer/scripts/scriptTypes.ts";
import { asSaved } from "../support/asSaved.ts";
import { compiled, fieldsOf, objectWithSeed, scriptBlock, type Targets } from "../support/compiledScripts.ts";

const targets: Targets = {
  banana: { seed: "banana/seed", kind: "banana", label: "Banana" },
  cube: { seed: "cube/solid", kind: "solid", label: "Cube" },
  npc: { seed: "npc/seed", kind: "npc", label: "Monkey" },
  giver: { seed: "giver/seed", kind: "giver", label: "Zebra" },
};
const compile = (script: Script) => compiled([scriptBlock(script)], targets);

test("steps: a banana taken, then the cube breaks 2 s later, remembered", () => {
  const made = compile({ ...DEFAULT_SCRIPT, start: { kind: "taken", target: "banana" }, steps: [{ wait: 2, then: [{ kind: "break", target: "cube" }] }] });
  assert.deepEqual(made.links.get("banana/seed"), { "Links.SwitchDeadOn": [{ $node: "script-event/taken/banana", LinkType: "Write" }] });
  // The timer is an invisible wall, 30 m under the Script block. The switch takes it away, and the watcher waits for
  // that.
  const wall = objectWithSeed(made, "script/sc/s1/timer-wall");
  assert.deepEqual(wall?.moveTo, { X: 10, Y: -30, Z: 0 });
  assert.deepEqual(fieldsOf(wall)["Links.SwitchSaveKill"], [{ $node: "script-event/taken/banana", LinkType: "Read" }]);
  const watcher = objectWithSeed(made, "script/sc/s1/watcher");
  assert.deepEqual(fieldsOf(watcher)["SwitchOnDelayStep"], { $i32: 120 });
  assert.deepEqual(fieldsOf(watcher)["Links.WatchTargetEnemy"], [{ $node: "script/sc/s1/timer-wall", LinkType: "Normal", LinkLabel: "監視対象敵" }]);
  // The switch of the timer does not stay. A gate AND keeps it for good, and the cube reads this gate.
  const keep = objectWithSeed(made, "script/sc/s1/keep");
  assert.ok(keep !== undefined);
  const cube = made.links.get("cube/solid") ?? {};
  assert.deepEqual(cube["Links.SwitchBreakFromSwitch"], [{ $node: "script/sc/s1/keep/out", LinkType: "Read" }]);
  assert.ok(cube["Links.SwitchSaveBreakOn"] !== undefined, "broken for good");
  assert.ok(made.breakable.has("cube/solid"));
  assert.deepEqual(made.preload, new Set(["Pack/Actor/TransparentWall.pack", "Pack/Actor/AllDeadWatcher.pack", "Pack/Actor/SwitchAnd.pack"]));
  assert.ok(made.switches.every((operation) => operation.operation === "copySwitch"));
});

test("rules: OR of a banana and a conversation, plays again at each visit, the cube appears; a rule after it", () => {
  const script: Script = {
    ...DEFAULT_SCRIPT,
    form: "rules",
    remembered: false,
    rules: [
      {
        id: "r1",
        when: "any",
        events: [{ kind: "taken", target: "banana" }, { kind: "talked", target: "npc" }],
        wait: 0,
        then: [{ kind: "appear", target: "cube" }],
      },
      { id: "r2", when: "all", events: [{ kind: "rule", target: "r1" }], wait: 0, then: [{ kind: "nextLine", target: "npc" }] },
    ],
  };
  const made = compile(script);
  const or = objectWithSeed(made, "script/sc/r1/gate");
  assert.equal(or?.objectId, "89ad71c0-23fd-400d-b879-83df49060354");
  const set = fieldsOf(or);
  assert.ok(set["Links.InputSwitchA"] !== undefined && set["Links.InputSwitchB"] !== undefined && set["Links.OutputSwitchOn"] !== undefined);
  // The cube cannot be broken, so a simple switch is enough to make it appear.
  assert.deepEqual(made.links.get("cube/solid"), { "Links.SwitchAppear": [{ $node: "script/sc/r1/gate/out", LinkType: "Read" }] });
  assert.deepEqual(made.links.get("npc/seed")?.["Links.SwitchEventChange"], [{ $node: "script/sc/r1/gate/out", LinkType: "Read" }]);
  assert.ok(made.links.get("npc/seed")?.["Links.SwitchEventEndOn"] !== undefined);
  assert.ok(made.nextLines.has("npc/seed"));
});

test("an NPC that gives a banana appears and disappears by a script, but never says a script's next line (its lines are its own)", () => {
  const made = compile({
    ...DEFAULT_SCRIPT,
    start: { kind: "taken", target: "banana" },
    steps: [{ wait: 0, then: [{ kind: "nextLine", target: "giver" }, { kind: "appear", target: "giver" }] }],
  });
  assert.ok(!made.nextLines.has("giver/seed"));
  const links = made.links.get("giver/seed") ?? {};
  assert.equal(links["Links.SwitchEventChange"], undefined);
  assert.ok(Object.keys(links).length > 0, "its appear link");
});

test("a script reads back from its JSON; unfinished steps and rules are left out", () => {
  const script: Script = {
    ...DEFAULT_SCRIPT,
    start: { kind: "talked", target: "npc" },
    steps: [{ wait: 0, then: [{ kind: "appear", target: "" }] }, { wait: 1.5, then: [] }],
  };
  assert.deepEqual(readScript(asSaved(script), "script"), script);
  assert.deepEqual(scriptRules(script).map((rule) => [rule.id, rule.then.length, rule.events[0]?.kind]), [["s1", 0, "talked"], ["s2", 0, "rule"]]);
  assert.deepEqual(scriptRules({ ...script, start: null }), []);
  assert.throws(() => readScript(asSaved({ ...script, color: "gold" }), "script"), /color/);
});

test("a remembered banana switch uses the banana's 'in the collection' case; a Write block's keeps its own", () => {
  // The game forgets such a switch when DK leaves the layer. The one of the banana is kept in the save.
  const made = compile({
    ...DEFAULT_SCRIPT,
    form: "rules",
    rules: [
      { id: "r1", when: "all", events: [{ kind: "taken", target: "banana" }], wait: 0, then: [{ kind: "appear", target: "npc" }] },
      { id: "r2", when: "all", events: [{ kind: "broken", target: "cube" }], wait: 0, then: [{ kind: "disappear", target: "npc" }] },
    ],
  });
  const taken = made.switches.find((operation) => operation.idSeed === "script-event/taken/banana");
  assert.deepEqual(taken?.savedAs, { bananaCollected: "banana/seed" });
  assert.equal(taken?.saveData, undefined);
  const broken = made.switches.find((operation) => operation.idSeed === "script-event/broken/cube");
  assert.equal(broken?.saveData, true);
  // The switch is kept when the stratum changes (reset 1). So a rule about blocks broken in several visits still
  // plays.
  assert.equal(broken?.saveKept, true);
  assert.equal(broken?.savedAs, undefined);
  // A script that plays at each visit has a simple switch, and nothing in the save.
  const plain = compile({
    ...DEFAULT_SCRIPT,
    remembered: false,
    start: { kind: "taken", target: "banana" },
    steps: [{ wait: 0, then: [{ kind: "appear", target: "cube" }] }],
  });
  const plainTaken = plain.switches.find((operation) => operation.idSeed === "script-event/taken/banana");
  assert.equal(plainTaken?.savedAs, undefined);
  assert.equal(plainTaken?.saveData, undefined);
});

const npcs: Targets = {
  ...targets,
  zebra: { seed: "zebra/seed", kind: "npc", label: "Zebra" },
  zebra2: { seed: "zebra2/seed", kind: "npc", label: "Zebra 2" },
};
const lanes = (events: ScriptLanes, remembered = true): Script => ({ ...DEFAULT_SCRIPT, form: "lanes", remembered, lanes: events });

test("lanes: the events' rule, then each lane split at its waits (consecutive waits summed); Replaces is a disappear and an appear", () => {
  const script = lanes({
    when: "all",
    events: [{ kind: "taken", target: "banana" }],
    rows: [
      [
        { kind: "replace", from: "zebra", to: "zebra2", place: true },
        { kind: "wait", seconds: 1 },
        { kind: "wait", seconds: 2 },
        { kind: "break", target: "cube" },
      ],
      [{ kind: "nextLine", target: "npc" }],
    ],
  });
  const rules = scriptRules(script);
  assert.deepEqual(rules.map((rule) => [rule.id, rule.events[0]?.target, rule.wait, rule.then.map((action) => `${action.kind}:${action.target}`)]), [
    ["l0", "banana", 0, []],
    ["l1.1", "l0", 0, ["disappear:zebra", "appear:zebra2"]],
    ["l1.2", "l1.1", 3, ["break:cube"]],
    ["l2.1", "l0", 0, ["nextLine:npc"]],
  ]);
  const made = compiled([scriptBlock(script)], npcs);
  assert.deepEqual(made.links.get("zebra/seed")?.["Links.SwitchSaveKill"], [{ $node: "script-event/taken/banana", LinkType: "Read" }]);
  assert.deepEqual(made.links.get("zebra2/seed")?.["Links.SwitchSaveAppear"], [{ $node: "script-event/taken/banana", LinkType: "Read" }]);
  assert.ok(made.objects.some((object) => object.idSeed === "script/sc/l1.2/watcher"), "the 3 s wait has its timer");
  // A script without an event never plays.
  assert.deepEqual(scriptRules(lanes({ when: "all", events: [], rows: [[{ kind: "appear", target: "cube" }]] })), []);
});

test("lanes: After another Script block reads that block's end (the last rule of its first lane)", () => {
  const first = lanes({
    when: "all",
    events: [{ kind: "taken", target: "banana" }],
    rows: [[{ kind: "wait", seconds: 2 }, { kind: "appear", target: "cube" }]],
  });
  const second = lanes({ when: "all", events: [{ kind: "script", target: "a" }], rows: [[{ kind: "nextLine", target: "npc" }]] });
  assert.equal(scriptEndRule(first), "l1.1");
  const made = compiled(
    [
      { id: "b", label: "Second", position: [0, 0, 0], script: second },
      { id: "a", label: "First", position: [0, 0, 0], script: first },
    ],
    npcs,
  );
  // The line of the character waits for the end of the first block. This end is kept for good.
  assert.deepEqual(made.links.get("npc/seed")?.["Links.SwitchEventChangeSave"], [{ $node: "script/a/l1.1/keep/out", LinkType: "Read" }]);
  // Two blocks that wait for each other never play, and nothing turns for ever.
  const loop = compiled(
    [
      {
        id: "a",
        label: "A",
        position: [0, 0, 0],
        script: lanes({ when: "all", events: [{ kind: "script", target: "b" }], rows: [[{ kind: "appear", target: "cube" }]] }),
      },
      {
        id: "b",
        label: "B",
        position: [0, 0, 0],
        script: lanes({ when: "all", events: [{ kind: "script", target: "a" }], rows: [[{ kind: "appear", target: "cube" }]] }),
      },
    ],
    npcs,
  );
  assert.equal(loop.links.get("cube/solid"), undefined);
});

test("lanes read back from their JSON; a card of an unknown kind is refused", () => {
  const script = lanes({
    when: "any",
    events: [{ kind: "script", target: "x" }],
    rows: [[{ kind: "wait", seconds: 1.5 }, { kind: "replace", from: "a", to: "b", place: false }]],
  });
  assert.deepEqual(readScript(asSaved(script), "script"), script);
  assert.throws(
    () => readScript(asSaved({ ...script, lanes: { when: "all", events: [], rows: [[{ kind: "fly", target: "a" }]] } }), "script"),
    /script\.lanes\.rows\[0\]\[0\]\.kind/,
  );
  assert.throws(() => readScript(asSaved({ ...script, lanes: { when: "all", events: [], rows: [] } }), "script"), /must have one row at least/);
});

test("a copy a script makes appear then disappear: one sync link on an AND of two giant player zones; a camera area reads it by SwitchAppear", () => {
  const zone: Targets = { ...targets, camera: { seed: "camera/seed", kind: "copy", label: "Camera" } };
  const script: Script = {
    ...DEFAULT_SCRIPT,
    remembered: false,
    start: { kind: "talked", target: "npc" },
    steps: [{ wait: 0, then: [{ kind: "appear", target: "camera" }] }, { wait: 5, then: [{ kind: "disappear", target: "camera" }] }],
  };
  const made = compiled([scriptBlock(script)], zone, { world: { center: [1, 2, 3], size: [400, 300, 200] } });
  // An object only obeys one link that makes it appear or disappear, so there is one.
  assert.deepEqual(made.links.get("camera/seed"), { "Links.SwitchSyncAppearKill": [{ $node: "script-action/camera/seed/present/out", LinkType: "Read" }] });
  const appeared = objectWithSeed(made, "script-action/camera/seed/appeared");
  const notGone = objectWithSeed(made, "script-action/camera/seed/not-gone");
  assert.equal(appeared?.objectId, "489d062f-fb81-42ce-b5a5-7221769ebafa");
  assert.deepEqual(appeared?.moveTo, { X: 1, Y: 2, Z: 3 });
  const appearedSet = fieldsOf(appeared);
  const notGoneSet = fieldsOf(notGone);
  assert.deepEqual(appearedSet["Scale.X"], { $f32: 40 });
  assert.deepEqual(appearedSet["Links.SwitchAppear"], [{ $node: "script-event/talked/npc", LinkType: "Read" }]);
  assert.deepEqual(appearedSet["Links.SwitchAreaOn"], [{ $node: "script-action/camera/seed/appeared/on", LinkType: "Write" }]);
  assert.deepEqual(notGoneSet["Links.SwitchKill"], [{ $node: "script/sc/s2/timer", LinkType: "Read" }]);
  assert.equal(appearedSet["Links.SwitchKill"], undefined);
  assert.equal(notGoneSet["Links.SwitchAppear"], undefined);
  const and = fieldsOf(objectWithSeed(made, "script-action/camera/seed/present"));
  assert.deepEqual(and["Links.InputSwitchA"], [{ $node: "script-action/camera/seed/appeared/on", LinkType: "Read" }]);
  assert.deepEqual(and["Links.InputSwitchB"], [{ $node: "script-action/camera/seed/not-gone/on", LinkType: "Read" }]);
  // A camera area does not obey the link "sync". It gets the same gate AND through a simple link.
  const area = compiled([scriptBlock(script)], { ...zone, camera: { seed: "camera/seed", kind: "copy", label: "Camera", camera: true } });
  assert.deepEqual(area.links.get("camera/seed"), { "Links.SwitchAppear": [{ $node: "script-action/camera/seed/present/out", LinkType: "Read" }] });
  // An element that only appears has the simple link.
  const only = compiled([scriptBlock({ ...script, steps: [{ wait: 0, then: [{ kind: "appear", target: "camera" }] }] })], zone);
  assert.deepEqual(only.links.get("camera/seed"), { "Links.SwitchAppear": [{ $node: "script-event/talked/npc", LinkType: "Read" }] });
});
