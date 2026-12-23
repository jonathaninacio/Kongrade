import { test } from "node:test";
import assert from "node:assert/strict";

import { compileScripts, type ScriptTarget } from "../../editor/viewer/scriptExport.ts";
import { DEFAULT_SCRIPT, readScript, scriptEndRule, scriptRules, type Script, type ScriptLanes } from "../../editor/viewer/scriptBlock.ts";

const targets: Readonly<Record<string, ScriptTarget>> = {
  banana: { seed: "banana/seed", kind: "banana", label: "Banana" },
  cube: { seed: "cube/solid", kind: "solid", label: "Cube" },
  npc: { seed: "npc/seed", kind: "npc", label: "Monkey" },
  giver: { seed: "giver/seed", kind: "giver", label: "Zebra" },
};
const compile = (script: Script) => compileScripts([{ id: "sc", label: "Script", position: [10, 0, 0], script }], (id) => targets[id] ?? null, (at) => at);

test("steps: a banana taken, then the cube breaks 2 s later, remembered", () => {
  const made = compile({ ...DEFAULT_SCRIPT, start: { kind: "taken", target: "banana" }, steps: [{ wait: 2, then: [{ kind: "break", target: "cube" }] }] });
  assert.deepEqual(made.links.get("banana/seed"), { "Links.SwitchDeadOn": [{ $node: "script-event/taken/banana", LinkType: "Write" }] });
  // The timer: an invisible wall 30 m under the Script block, taken away by the switch, that the watcher waits for.
  const wall = made.objects.find((object) => object["idSeed"] === "script/sc/s1/timer-wall");
  assert.deepEqual(wall?.["moveTo"], { X: 10, Y: -30, Z: 0 });
  assert.deepEqual((wall?.["set"] as Record<string, unknown>)["Links.SwitchSaveKill"], [{ $node: "script-event/taken/banana", LinkType: "Read" }]);
  const watcher = made.objects.find((object) => object["idSeed"] === "script/sc/s1/watcher");
  assert.deepEqual((watcher?.["set"] as Record<string, unknown>)["SwitchOnDelayStep"], { $i32: 120 });
  assert.deepEqual((watcher?.["set"] as Record<string, unknown>)["Links.WatchTargetEnemy"], [{ $node: "script/sc/s1/timer-wall", LinkType: "Normal", LinkLabel: "監視対象敵" }]);
  // The timer's plain switch kept for good by an AND, which the cube reads.
  const keep = made.objects.find((object) => object["idSeed"] === "script/sc/s1/keep");
  assert.ok(keep !== undefined);
  const cube = made.links.get("cube/solid") ?? {};
  assert.deepEqual(cube["Links.SwitchBreakFromSwitch"], [{ $node: "script/sc/s1/keep/out", LinkType: "Read" }]);
  assert.ok(cube["Links.SwitchSaveBreakOn"] !== undefined, "broken for good");
  assert.ok(made.breakable.has("cube/solid"));
  assert.deepEqual(new Set(made.preload), new Set(["Pack/Actor/TransparentWall.pack", "Pack/Actor/AllDeadWatcher.pack", "Pack/Actor/SwitchAnd.pack"]));
  assert.ok(made.switches.every((operation) => operation["operation"] === "copySwitch"));
});

test("rules: OR of a banana and a conversation, plays again at each visit, the cube appears; a rule after it", () => {
  const script: Script = {
    ...DEFAULT_SCRIPT,
    form: "rules",
    remembered: false,
    rules: [
      { id: "r1", when: "any", events: [{ kind: "taken", target: "banana" }, { kind: "talked", target: "npc" }], wait: 0, then: [{ kind: "appear", target: "cube" }] },
      { id: "r2", when: "all", events: [{ kind: "rule", target: "r1" }], wait: 0, then: [{ kind: "nextLine", target: "npc" }] },
    ],
  };
  const made = compile(script);
  const or = made.objects.find((object) => object["idSeed"] === "script/sc/r1/gate");
  assert.equal(or?.["objectId"], "89ad71c0-23fd-400d-b879-83df49060354");
  const set = or?.["set"] as Record<string, unknown>;
  assert.ok(set["Links.InputSwitchA"] !== undefined && set["Links.InputSwitchB"] !== undefined && set["Links.OutputSwitchOn"] !== undefined);
  // The cube does not break: a plain switch is enough to make it appear.
  assert.deepEqual(made.links.get("cube/solid"), { "Links.SwitchAppear": [{ $node: "script/sc/r1/gate/out", LinkType: "Read" }] });
  assert.deepEqual(made.links.get("npc/seed")?.["Links.SwitchEventChange"], [{ $node: "script/sc/r1/gate/out", LinkType: "Read" }]);
  assert.ok(made.links.get("npc/seed")?.["Links.SwitchEventEndOn"] !== undefined);
  assert.ok(made.nextLines.has("npc/seed"));
});

test("an NPC that gives a banana appears and disappears by a script, but never says a script's next line (its lines are its own)", () => {
  const made = compile({ ...DEFAULT_SCRIPT, start: { kind: "taken", target: "banana" }, steps: [{ wait: 0, then: [{ kind: "nextLine", target: "giver" }, { kind: "appear", target: "giver" }] }] });
  assert.ok(!made.nextLines.has("giver/seed"));
  const links = made.links.get("giver/seed") ?? {};
  assert.equal(links["Links.SwitchEventChange"], undefined);
  assert.ok(Object.keys(links).length > 0, "its appear link");
});

test("a script reads back from its JSON; unfinished steps and rules are left out", () => {
  const script: Script = { ...DEFAULT_SCRIPT, start: { kind: "talked", target: "npc" }, steps: [{ wait: 0, then: [{ kind: "appear", target: "" }] }, { wait: 1.5, then: [] }] };
  assert.deepEqual(readScript(JSON.parse(JSON.stringify(script)), "script"), script);
  assert.deepEqual(scriptRules(script).map((rule) => [rule.id, rule.then.length, rule.events[0]?.kind]), [["s1", 0, "talked"], ["s2", 0, "rule"]]);
  assert.deepEqual(scriptRules({ ...script, start: null }), []);
  assert.throws(() => readScript({ ...script, color: "gold" }, "script"), /color/);
});

test("a remembered banana switch uses the banana's 'in the collection' case; a Write block's keeps its own", () => {
  // A switch with its own case is forgotten at a change of stratum (seen in game); the banana's case is kept.
  const made = compile({
    ...DEFAULT_SCRIPT,
    form: "rules",
    rules: [
      { id: "r1", when: "all", events: [{ kind: "taken", target: "banana" }], wait: 0, then: [{ kind: "appear", target: "npc" }] },
      { id: "r2", when: "all", events: [{ kind: "broken", target: "cube" }], wait: 0, then: [{ kind: "disappear", target: "npc" }] },
    ],
  });
  const taken = made.switches.find((operation) => operation["idSeed"] === "script-event/taken/banana");
  assert.deepEqual(taken?.["savedAs"], { bananaCollected: "banana/seed" });
  assert.equal(taken?.["saveData"], undefined);
  const broken = made.switches.find((operation) => operation["idSeed"] === "script-event/broken/cube");
  assert.equal(broken?.["saveData"], true);
  // Kept at a change of stratum (reset 1): a rule on blocks broken in several visits still plays.
  assert.equal(broken?.["saveKept"], true);
  assert.equal(broken?.["savedAs"], undefined);
  // Played at each visit: a plain switch, no case at all.
  const plain = compile({ ...DEFAULT_SCRIPT, remembered: false, start: { kind: "taken", target: "banana" }, steps: [{ wait: 0, then: [{ kind: "appear", target: "cube" }] }] });
  const plainTaken = plain.switches.find((operation) => operation["idSeed"] === "script-event/taken/banana");
  assert.equal(plainTaken?.["savedAs"], undefined);
  assert.equal(plainTaken?.["saveData"], undefined);
});

const npcs: Readonly<Record<string, ScriptTarget>> = {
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
      [{ kind: "replace", from: "zebra", to: "zebra2", place: true }, { kind: "wait", seconds: 1 }, { kind: "wait", seconds: 2 }, { kind: "break", target: "cube" }],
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
  const made = compileScripts([{ id: "sc", label: "Script", position: [0, 0, 0], script }], (id) => npcs[id] ?? null, (at) => at);
  assert.deepEqual(made.links.get("zebra/seed")?.["Links.SwitchSaveKill"], [{ $node: "script-event/taken/banana", LinkType: "Read" }]);
  assert.deepEqual(made.links.get("zebra2/seed")?.["Links.SwitchSaveAppear"], [{ $node: "script-event/taken/banana", LinkType: "Read" }]);
  assert.ok(made.objects.some((object) => object["idSeed"] === "script/sc/l1.2/watcher"), "the 3 s wait has its timer");
  // No events: nothing plays.
  assert.deepEqual(scriptRules(lanes({ when: "all", events: [], rows: [[{ kind: "appear", target: "cube" }]] })), []);
});

test("lanes: After another Script block reads that block's end (the last rule of its first lane)", () => {
  const first = lanes({ when: "all", events: [{ kind: "taken", target: "banana" }], rows: [[{ kind: "wait", seconds: 2 }, { kind: "appear", target: "cube" }]] });
  const second = lanes({ when: "all", events: [{ kind: "script", target: "a" }], rows: [[{ kind: "nextLine", target: "npc" }]] });
  assert.equal(scriptEndRule(first), "l1.1");
  const made = compileScripts(
    [
      { id: "b", label: "Second", position: [0, 0, 0], script: second },
      { id: "a", label: "First", position: [0, 0, 0], script: first },
    ],
    (id) => npcs[id] ?? null,
    (at) => at,
  );
  // The first block's end, kept for good, is what the NPC's line waits for.
  assert.deepEqual(made.links.get("npc/seed")?.["Links.SwitchEventChangeSave"], [{ $node: "script/a/l1.1/keep/out", LinkType: "Read" }]);
  // Two blocks waiting for each other play never, and nothing loops.
  const loop = compileScripts(
    [
      { id: "a", label: "A", position: [0, 0, 0], script: lanes({ when: "all", events: [{ kind: "script", target: "b" }], rows: [[{ kind: "appear", target: "cube" }]] }) },
      { id: "b", label: "B", position: [0, 0, 0], script: lanes({ when: "all", events: [{ kind: "script", target: "a" }], rows: [[{ kind: "appear", target: "cube" }]] }) },
    ],
    (id) => npcs[id] ?? null,
    (at) => at,
  );
  assert.equal(loop.links.get("cube/solid"), undefined);
});

test("lanes read back from their JSON; a card of an unknown kind is refused", () => {
  const script = lanes({ when: "any", events: [{ kind: "script", target: "x" }], rows: [[{ kind: "wait", seconds: 1.5 }, { kind: "replace", from: "a", to: "b", place: false }]] });
  assert.deepEqual(readScript(JSON.parse(JSON.stringify(script)), "script"), script);
  assert.throws(() => readScript({ ...script, lanes: { when: "all", events: [], rows: [[{ kind: "fly", target: "a" }]] } }, "script"), /script\.lanes\.rows\.0\.0\.kind/);
  assert.throws(() => readScript({ ...script, lanes: { when: "all", events: [], rows: [] } }, "script"), /one lane at least/);
});

test("a copy a script makes appear then disappear: one sync link on an AND of two giant player zones; a camera area reads it by SwitchAppear (seen in game)", () => {
  const zone: Readonly<Record<string, ScriptTarget>> = { ...targets, camera: { seed: "camera/seed", kind: "copy", label: "Camera" } };
  const script: Script = { ...DEFAULT_SCRIPT, remembered: false, start: { kind: "talked", target: "npc" }, steps: [{ wait: 0, then: [{ kind: "appear", target: "camera" }] }, { wait: 5, then: [{ kind: "disappear", target: "camera" }] }] };
  const made = compileScripts([{ id: "sc", label: "Script", position: [0, 0, 0], script }], (id) => zone[id] ?? null, (at) => at, { center: [1, 2, 3], size: [400, 300, 200] });
  // One link only: an object obeys one appear/disappear link.
  assert.deepEqual(made.links.get("camera/seed"), { "Links.SwitchSyncAppearKill": [{ $node: "script-action/camera/seed/present/out", LinkType: "Read" }] });
  const appeared = made.objects.find((object) => object["idSeed"] === "script-action/camera/seed/appeared");
  const notGone = made.objects.find((object) => object["idSeed"] === "script-action/camera/seed/not-gone");
  assert.equal(appeared?.["objectId"], "489d062f-fb81-42ce-b5a5-7221769ebafa");
  assert.deepEqual(appeared?.["moveTo"], { X: 1, Y: 2, Z: 3 });
  const appearedSet = appeared?.["set"] as Record<string, unknown>;
  const notGoneSet = notGone?.["set"] as Record<string, unknown>;
  assert.deepEqual(appearedSet["Scale.X"], { $f32: 40 });
  assert.deepEqual(appearedSet["Links.SwitchAppear"], [{ $node: "script-event/talked/npc", LinkType: "Read" }]);
  assert.deepEqual(appearedSet["Links.SwitchAreaOn"], [{ $node: "script-action/camera/seed/appeared/on", LinkType: "Write" }]);
  assert.deepEqual(notGoneSet["Links.SwitchKill"], [{ $node: "script/sc/s2/timer", LinkType: "Read" }]);
  assert.equal(appearedSet["Links.SwitchKill"], undefined);
  assert.equal(notGoneSet["Links.SwitchAppear"], undefined);
  const and = made.objects.find((object) => object["idSeed"] === "script-action/camera/seed/present")?.["set"] as Record<string, unknown>;
  assert.deepEqual(and["Links.InputSwitchA"], [{ $node: "script-action/camera/seed/appeared/on", LinkType: "Read" }]);
  assert.deepEqual(and["Links.InputSwitchB"], [{ $node: "script-action/camera/seed/not-gone/on", LinkType: "Read" }]);
  // A camera area ignores the sync link: the same AND, by the plain link.
  const area = compileScripts([{ id: "sc", label: "Script", position: [0, 0, 0], script }], (id) => (id === "camera" ? { seed: "camera/seed", kind: "copy", label: "Camera", camera: true } : (zone[id] ?? null)), (at) => at);
  assert.deepEqual(area.links.get("camera/seed"), { "Links.SwitchAppear": [{ $node: "script-action/camera/seed/present/out", LinkType: "Read" }] });
  // Appear only: the plain link, as before.
  const only = compileScripts([{ id: "sc", label: "Script", position: [0, 0, 0], script: { ...script, steps: [{ wait: 0, then: [{ kind: "appear", target: "camera" }] }] } }], (id) => zone[id] ?? null, (at) => at);
  assert.deepEqual(only.links.get("camera/seed"), { "Links.SwitchAppear": [{ $node: "script-event/talked/npc", LinkType: "Read" }] });
});
