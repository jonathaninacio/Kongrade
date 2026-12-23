/**
 * What starts a script since 2026-12-22 (editor/viewer/scriptExport.ts): several of the mod's bananas, DK in a Trigger
 * area, an enemy beaten, an object of the game broken; and what the patch says of a Trigger area (modExport.ts).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { encodeTaggedValue } from "../../core/bnzon/taggedValue.ts";
import type { CapturedElement, CatalogueAsset } from "../../editor/viewer/assetCatalogue.ts";
import { newSublayer, withModInfo, withPlacement, withPlacementTransformed, type ModDocument, type ModPlacement } from "../../editor/viewer/modDocument.ts";
import { bananasOf, modPatch, scriptTargetOf } from "../../editor/viewer/modExport.ts";
import type { NpcDialogue } from "../../editor/viewer/npcDialogue.ts";
import { DEFAULT_SCRIPT, isEventSet, readScript, SCRIPT_BANANAS_MAX, SCRIPT_KEY, scriptTargets, type Script, type ScriptEvent } from "../../editor/viewer/scriptBlock.ts";
import { comesBackOnceBeaten, compileScripts, countsAsBanana, kindOfClass, SCRIPT_WANTED, type CompiledScripts, type ScriptTarget } from "../../editor/viewer/scriptExport.ts";
import { SWITCH_AND_MODEL } from "../../editor/viewer/switchLinks.ts";
import { newTriggerArea, triggerAreaSeed } from "../../editor/viewer/triggerArea.ts";

const targets: Readonly<Record<string, ScriptTarget>> = {
  cube: { seed: "cube/solid", kind: "solid", label: "Cube" },
  zain: { seed: "zain/seed", kind: "enemy", label: "Red patrol 1", comesBack: true },
  hopper: { seed: "hopper/seed", kind: "placedEnemy", label: "Hopper 1", comesBack: true },
  rock: { seed: "rock/seed", kind: "breakable", label: "Rock" },
  area: { seed: "area/trigger-area", kind: "area", label: "Terrace" },
  giver: { seed: "giver/seed", kind: "giver", label: "Zebra", gives: "giver/given-banana" },
};
const steps = (start: ScriptEvent, remembered = true): Script => ({ ...DEFAULT_SCRIPT, remembered, start, steps: [{ wait: 0, then: [{ kind: "appear", target: "cube" }] }] });

/** The script compiled with `count` bananas in the mod ("b1"…), and their ids. */
function withBananas(script: Script, count: number): { made: CompiledScripts; ids: string[] } {
  const ids = Array.from({ length: count }, (_, index) => `b${index + 1}`);
  const bananas = Object.fromEntries(ids.map((id): [string, ScriptTarget] => [id, { seed: `${id}/seed`, kind: "banana", label: id }]));
  return { made: compileScripts([{ id: "sc", label: "Script", position: [10, 0, 0], script }], (id) => ({ ...bananas, ...targets })[id] ?? null, (at) => at, undefined, ids), ids };
}

const nodeOf = (value: unknown): string => (value as { $node: string }[])[0]?.$node ?? "";

/** Whether the cube has appeared once the bananas `taken` are: the gates worked out as the game does. */
function plays(made: CompiledScripts, taken: ReadonlySet<string>): boolean {
  const on = new Set([...taken].map((id) => `script-event/taken/${id}`));
  for (let changed = true; changed; ) {
    changed = false;
    for (const gate of made.objects) {
      const links = Object.entries(gate["set"] as Record<string, unknown>).filter(([name]) => name.startsWith("Links."));
      const inputs = links.filter(([name]) => name.includes("InputSwitch")).map(([, value]) => on.has(nodeOf(value)));
      const output = nodeOf(links.find(([name]) => name.includes("OutputSwitch"))?.[1]);
      const isOn = gate["objectId"] === SWITCH_AND_MODEL.id ? inputs.every(Boolean) : inputs.some(Boolean);
      if (isOn && !on.has(output)) {
        on.add(output);
        changed = true;
      }
    }
  }
  const read = made.links.get("cube/solid") ?? {};
  return on.has(nodeOf(read["Links.SwitchSaveAppear"] ?? read["Links.SwitchAppear"]));
}

test("several bananas: whichever are taken, the script plays from that number on, never before", () => {
  for (const [total, counts] of [[1, [1]], [2, [1, 2]], [5, [1, 2, 3, 4, 5]], [8, [5, undefined]]] as const) {
    for (const count of counts) {
      const { made, ids } = withBananas(steps({ kind: "bananas", target: "", ...(count === undefined ? {} : { count }) }), total);
      for (let mask = 0; mask < 1 << total; mask++) {
        const taken = new Set(ids.filter((_, index) => (mask & (1 << index)) !== 0));
        assert.equal(plays(made, taken), taken.size >= (count ?? total), `${count ?? "all"} of ${total}, taken: ${[...taken].join(" ")}`);
      }
      // Counted over several visits: every switch is saved, each banana's in its own "in the collection" case.
      assert.ok(made.objects.every((gate) => !JSON.stringify(gate["set"]).includes("Links.InputSwitchA\"")), "saved inputs only");
      for (const id of ids) {
        assert.deepEqual(made.switches.find((operation) => operation["idSeed"] === `script-event/taken/${id}`)?.["savedAs"], { bananaCollected: `${id}/seed` });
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
  assert.ok(again.switches.filter((operation) => String(operation["idSeed"]).startsWith("script-event/taken/")).every((operation) => operation["savedAs"] !== undefined));
  // An NPC's banana counts, by the banana it gives.
  assert.equal(countsAsBanana(targets["giver"] ?? null), true);
  const given = compileScripts([{ id: "sc", label: "S", position: [0, 0, 0], script: steps({ kind: "bananas", target: "" }) }], (id) => targets[id] ?? null, (at) => at, undefined, ["giver"]);
  assert.deepEqual(given.links.get("giver/given-banana"), { "Links.SwitchDeadOn": [{ $node: "script-event/taken/giver", LinkType: "Write" }] });
  const twice = compileScripts(
    ["one", "two"].map((id) => ({ id, label: id, position: [0, 0, 0] as const, script: steps({ kind: "bananas", target: "", count: 2 }) })),
    (id) => ({ ...targets, b1: { seed: "b1/seed", kind: "banana", label: "b1" }, b2: { seed: "b2/seed", kind: "banana", label: "b2" }, b3: { seed: "b3/seed", kind: "banana", label: "b3" } } as Record<string, ScriptTarget>)[id] ?? null,
    (at) => at,
    undefined,
    ["b1", "b2", "b3"],
  );
  const seeds = twice.objects.map((object) => object["idSeed"]);
  assert.equal(new Set(seeds).size, seeds.length, "each gate once");
});

test("DK enters an area: the area turns a plain switch on, kept for good by a remembered script", () => {
  const { made } = withBananas(steps({ kind: "entered", target: "area" }), 0);
  assert.deepEqual(made.links.get("area/trigger-area"), { "Links.SwitchAreaOn": [{ $node: "script-event/entered/area", LinkType: "Write" }] });
  assert.equal(made.switches.find((operation) => operation["idSeed"] === "script-event/entered/area")?.["saveData"], undefined);
  assert.equal(nodeOf(made.links.get("cube/solid")?.["Links.SwitchSaveAppear"]), "script/sc/s1/keep/out");
  // An area is never shown nor hidden.
  const hidden = withBananas({ ...steps({ kind: "entered", target: "area" }), steps: [{ wait: 0, then: [{ kind: "disappear", target: "area" }] }] }, 0).made;
  assert.deepEqual(Object.keys(hidden.links.get("area/trigger-area") ?? {}), ["Links.SwitchAreaOn"]);
});

test("an enemy beaten: a watcher takes it, as the game's; one that a script makes appear: a watcher brings it, then watches it", () => {
  const { made } = withBananas(steps({ kind: "beaten", target: "zain" }), 0);
  const watcher = made.objects.find((object) => object["idSeed"] === "script-event/beaten/zain/watcher");
  assert.deepEqual(watcher?.["takes"], ["zain/seed"]);
  assert.deepEqual(watcher?.["moveTo"], { X: 10, Y: 0, Z: 0 });
  const set = watcher?.["set"] as Record<string, unknown>;
  assert.deepEqual([nodeOf(set["Links.WatchTargetEnemy"]), nodeOf(set["Links.SwitchDeadOn"]), set["SwitchOnDelayStep"]], ["zain/seed", "script-event/beaten/zain", { $i32: 10 }]);
  assert.equal(made.links.get("zain/seed"), undefined);
  assert.ok(made.preload.includes("Pack/Actor/AllDeadWatcher.pack"));
  const ambush: Script = {
    ...DEFAULT_SCRIPT,
    form: "rules",
    rules: [
      { id: "r1", when: "all", events: [{ kind: "entered", target: "area" }], wait: 0, then: [{ kind: "appear", target: "zain" }] },
      { id: "r2", when: "all", events: [{ kind: "beaten", target: "zain" }], wait: 0, then: [{ kind: "appear", target: "cube" }] },
    ],
  };
  const shown = withBananas(ambush, 0).made;
  const brings = shown.objects.find((object) => object["takes"] !== undefined);
  assert.deepEqual([brings?.["idSeed"], brings?.["takes"], brings?.["fromMap"]], ["script-event/beaten/zain/watcher", ["zain/seed"], "LakeTrialStage"]);
  const links = brings?.["set"] as Record<string, unknown>;
  assert.deepEqual([nodeOf(links["Links.WatchTargetEnemyGroup1"]), nodeOf(links["Links.SwitchDeadOn"])], ["zain/seed", "script-event/beaten/zain"]);
  // The "appear" switch wakes the watcher; the enemy has no link of its own.
  assert.equal(shown.links.get("zain/seed"), undefined);
  assert.deepEqual(Object.keys(shown.links.get("script-event/beaten/zain/watcher") ?? {}), ["Links.SwitchSaveAppear"]);
  assert.ok(shown.preload.includes("Pack/Actor/ContinuousBattleWatcher.pack"));
  assert.deepEqual([[...made.neverBack], [...shown.neverBack]], [["zain/seed"], ["zain/seed"]], "a watched enemy never comes back");
  // One that also disappears by a script: the watcher brings it, its own links take it away and tell it is beaten.
  const passing: Script = { ...ambush, rules: [...ambush.rules, { id: "r3", when: "all", events: [{ kind: "taken", target: "b1" }], wait: 0, then: [{ kind: "disappear", target: "zain" }] }] };
  const own = withBananas(passing, 1).made;
  assert.deepEqual(own.objects.filter((object) => object["takes"] !== undefined).map((object) => [object["idSeed"], object["takes"]]), [["script-action/zain/seed/brings", ["zain/seed"]]]);
  assert.deepEqual(Object.keys(own.links.get("zain/seed") ?? {}).sort(), ["Links.SwitchDeadOn", "Links.SwitchSaveKill"]);
  assert.deepEqual(Object.keys(own.links.get("script-action/zain/seed/brings") ?? {}), ["Links.SwitchSaveAppear"]);
});

test("the watcher that brings enemies stands in the middle of them, where the game's camera looks, not at the script", () => {
  const near: Readonly<Record<string, ScriptTarget>> = {
    ...targets,
    zain: { ...targets["zain"]!, at: [100, 5, 0] },
    bee: { seed: "bee/seed", kind: "enemy", label: "Bee 1", at: [110, 7, 20] },
  };
  const script: Script = { ...DEFAULT_SCRIPT, remembered: false, form: "steps", start: { kind: "entered", target: "area" }, steps: [{ wait: 0, then: ["zain", "bee"].map((target) => ({ kind: "appear" as const, target })) }] };
  const made = compileScripts([{ id: "sc", label: "Script", position: [10, 40, 0], script }], (id) => near[id] ?? null, ([x, y, z]) => [x - 100, y, z]);
  const watcher = made.objects.find((object) => object["fromMap"] === "LakeTrialStage");
  assert.deepEqual(watcher?.["moveTo"], { X: 5, Y: 7, Z: 10 }, "1 m above their middle, in the patch's frame");
});

test("an enemy a script makes appear, no script waiting for its end: always by a watcher, one for those that come together", () => {
  // Its own "appear" link left a Gororo in sight from the start (seen in game).
  const more: Readonly<Record<string, ScriptTarget>> = { ...targets, gororo: { seed: "gororo/seed", kind: "enemy", label: "Gororo 1", comesBack: true }, bee: { seed: "bee/seed", kind: "enemy", label: "Bee 1" } };
  const rule = (id: string, event: ScriptEvent, ...enemies: string[]): Script["rules"][number] => ({ id, when: "all", events: [event], wait: 0, then: enemies.map((target) => ({ kind: "appear" as const, target })) });
  const script: Script = { ...DEFAULT_SCRIPT, remembered: false, form: "rules", rules: [rule("r1", { kind: "entered", target: "area" }, "zain", "gororo"), rule("r2", { kind: "broken", target: "cube" }, "bee")] };
  const made = compileScripts([{ id: "sc", label: "Script", position: [10, 0, 0], script }], (id) => more[id] ?? null, (at) => at);
  const watchers = made.objects.filter((object) => object["takes"] !== undefined);
  assert.deepEqual(watchers.map((object) => [object["fromMap"], object["takes"]]), [["LakeTrialStage", ["zain/seed", "gororo/seed"]], ["LakeTrialStage", ["bee/seed"]]]);
  const held = (watchers[0]?.["set"] as Record<string, unknown>)["Links.WatchTargetEnemyGroup1"] as { $node: string }[];
  assert.deepEqual(held.map((link) => link.$node), ["zain/seed", "gororo/seed"]);
  // One "appear" link on each watcher, none on the enemies, which never come back.
  assert.deepEqual(watchers.map((object) => made.links.get(String(object["idSeed"]))?.["Links.SwitchAppear"]?.length), [1, 1]);
  assert.deepEqual(["zain/seed", "gororo/seed", "bee/seed"].map((seed) => made.links.get(seed)), [undefined, undefined, undefined]);
  assert.deepEqual([...made.neverBack], ["zain/seed", "gororo/seed"]);
  // Each watcher tells their end on a switch of its own.
  const ends = watchers.map((object) => nodeOf((object["set"] as Record<string, unknown>)["Links.SwitchDeadOn"]));
  assert.ok(ends.every((seed) => made.switches.some((one) => one["idSeed"] === seed)) && new Set(ends).size === 2);
});

test("an enemy the game never brings by a switch: a script never makes it appear, but it can be beaten and disappear", () => {
  const rule = (id: string, event: ScriptEvent, kind: "appear" | "disappear", target: string): Script["rules"][number] => ({ id, when: "all", events: [event], wait: 0, then: [{ kind, target }] });
  const { made } = withBananas(
    {
      ...DEFAULT_SCRIPT,
      form: "rules",
      rules: [rule("r1", { kind: "entered", target: "area" }, "appear", "hopper"), rule("r2", { kind: "beaten", target: "hopper" }, "appear", "cube")],
    },
    0,
  );
  // It is there from the start: held by the watcher of the enemies already there, with no "appear" link.
  assert.deepEqual(made.objects.filter((object) => object["takes"] !== undefined).map((object) => object["fromMap"]), ["DesertTutorialStage"]);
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
  // A Write block is not an object of the game, nor the other way round.
  assert.equal(withBananas(steps({ kind: "objectBroken", target: "cube" }), 0).made.links.size, 0);
  assert.equal(withBananas(steps({ kind: "broken", target: "rock" }), 0).made.links.size, 0);
  assert.deepEqual(["Zain", "BreakMapParts", "FixMapParts"].map(kindOfClass), ["enemy", "breakable", "copy"]);
  // Seen in game: a crate broken turns nothing on, and DK cannot beat a Marksman.
  assert.deepEqual(["ThrowableItemBox", "Marksman"].map(kindOfClass), ["copy", "copy"]);
  assert.deepEqual(["Zain", "Hopper", "Klaptrap"].map(comesBackOnceBeaten), [true, true, false]);
});

test("a script that counts bananas reads back from its session; a bad count is refused; it names no copy", () => {
  const script = steps({ kind: "bananas", target: "", count: 5 });
  assert.deepEqual(readScript(JSON.parse(JSON.stringify(script)), "script"), script);
  const all = steps({ kind: "bananas", target: "" });
  assert.deepEqual(readScript(JSON.parse(JSON.stringify(all)), "script"), all);
  for (const count of [0, -1, 1.5, "3", SCRIPT_BANANAS_MAX + 1, null]) {
    assert.throws(() => readScript({ ...script, start: { kind: "bananas", target: "", count } }, "script"), /count must be a whole number from 1 to/);
  }
  assert.deepEqual(scriptTargets(script).events, []);
  assert.deepEqual([isEventSet({ kind: "bananas", target: "" }), isEventSet({ kind: "beaten", target: "" }), isEventSet({ kind: "beaten", target: "zain" })], [true, false, true]);
});

// ---------- the mod's patch ----------

function element(id: string, className: string, unitName = className, links: CapturedElement["links"] = []): CapturedElement {
  return { id, list: "ObjectList", className, unitName, label: id, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], modelName: null, links, fields: {} };
}
function asset(first: CapturedElement, leftOutLinks?: string[]): CatalogueAsset {
  return {
    key: first.id, stage: "LakeLevelStage", scenario: 2, element: first, parts: [], withDependencies: false, dependencies: [], linkedTargets: [], switches: [], missingTargets: [],
    picture: null, resources: null, objects: null, capturedAt: "2026-12-22T00:00:00.000Z", category: null, ...(leftOutLinks === undefined ? {} : { leftOutLinks }),
  };
}
const HELD = [{ name: "BananamondSub", targetId: "held", linkType: "Normal", targetKind: "object" }] as unknown as CapturedElement["links"];
const ASSETS = new Map([
  ["zain", asset(element("zain", "Zain"))],
  ["zebra", asset(element("zebra", "Npc2AnimalTalkerZebra"))],
  ["cranky", asset(element("cranky", "Npc2KongTalkerCrankyKong", undefined, HELD))],
  ["freed", asset(element("freed", "Npc2KongTalkerCrankyKong", undefined, HELD), ["BananamondSub"])],
]);
const assetOf = (placement: ModPlacement): CatalogueAsset | undefined => ASSETS.get(placement.assetKey);
const INFO = { name: "Areas", layerCount: 1, sublayerNames: [] as string[], author: "Me", version: "1.0", description: "", contact: "", website: null, releaseNotes: null };
const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };
const place = (document: ModDocument, assetKey: string, label: string, extra: Partial<ModPlacement> = {}): ModDocument =>
  withPlacement(document, { assetKey, label, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], ...extra });

test("an area a script waits for is a zone of the game, at its place, turn and size; one no script waits for writes nothing", () => {
  const bare = withModInfo({ ...newSublayer(), placements: [] }, INFO);
  assert.ok(bare.kind === "sublayer");
  let mod: ModDocument = withPlacement(bare, newTriggerArea(bare, [30, 0, 0]));
  const area = mod.placements[0];
  assert.ok(area !== undefined);
  mod = withPlacementTransformed(mod, area.id, { position: [30, 5, 0], rotation: [0, 45, 0], scale: [20, 12, 30] });
  const unused = parseBnzon(modPatch(mod, assetOf, VERSIONS).text);
  assert.deepEqual(unused.operations, []);
  assert.deepEqual(modPatch(mod, assetOf, VERSIONS).pending, [], "not a lost asset");
  mod = place(mod, "zain", "Red patrol 1");
  const enemy = mod.placements[1];
  assert.ok(enemy !== undefined);
  mod = place(mod, SCRIPT_KEY, "Script", { script: { ...DEFAULT_SCRIPT, start: { kind: "entered", target: area.id }, steps: [{ wait: 0, then: [{ kind: "disappear", target: enemy.id }] }] } });
  const zone = parseBnzon(modPatch(mod, assetOf, VERSIONS).text).operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === triggerAreaSeed(area));
  assert.ok(zone?.operation === "copyObject");
  const arrival = bare.arrival.position;
  assert.deepEqual([zone.toList, zone.scenarios, zone.remove], ["AreaList", "all", [["Links", "SwitchAreaOn"]]]);
  assert.deepEqual(zone.moveTo, [30 - arrival[0], 5 - arrival[1], 0 - arrival[2]].map((value) => Math.round(value * 1000) / 1000));
  const fields = new Map(zone.set.map(({ field, value }) => [field.join("."), value]));
  const number = (name: string): number => {
    const value = fields.get(name);
    assert.ok(value !== undefined, name);
    return Math.round((encodeTaggedValue(value) as { $f32: number }).$f32 * 1000) / 1000;
  };
  assert.deepEqual(["Scale.X", "Scale.Y", "Scale.Z"].map(number), [2, 1.2, 3], "10 m at scale 1");
  assert.equal(number("Rotate.Y"), 45);
  assert.ok(fields.has("Links.SwitchAreaOn"));
});

test("an enemy beaten goes to the patch: its copy first, then the watcher that takes it; read back", () => {
  let mod: ModDocument = place(withModInfo({ ...newSublayer(), placements: [] }, INFO), "zain", "Red patrol 1");
  const enemy = mod.placements[0];
  assert.ok(enemy !== undefined);
  mod = place(place(mod, "zebra", "Zebra"), SCRIPT_KEY, "Script", { script: { ...DEFAULT_SCRIPT, start: { kind: "beaten", target: enemy.id }, steps: [{ wait: 0, then: [{ kind: "appear", target: "p2" }] }] } });
  const copies = parseBnzon(modPatch(mod, assetOf, VERSIONS).text).operations.filter((operation) => operation.operation === "copyObject");
  const target = scriptTargetOf(mod, assetOf, enemy.id);
  assert.equal(target?.kind, "enemy");
  const enemyAt = copies.findIndex((operation) => operation.idSeed === target.seed);
  const watcherAt = copies.findIndex((operation) => operation.takes?.includes(target.seed) === true);
  assert.ok(enemyAt >= 0 && watcherAt > enemyAt, "the watcher names an object made before it");
  assert.deepEqual(copies[enemyAt]?.set?.find((change) => String(change.field) === "RecoverType")?.value, encodeTaggedValue("Never"));
});

test("the mod's bananas: those placed and those its NPCs give, but not one an NPC holds from the game", () => {
  const giver = {
    kind: "banana",
    lines: ["BananaOffer", "BananaGiving", "BananaAlreadyGiven"].map((key) => ({ key, texts: { USen: key }, switch: null })),
  } as unknown as NpcDialogue;
  let mod: ModDocument = withModInfo({ ...newSublayer(), placements: [] }, INFO);
  for (const key of ["zebra", "cranky", "freed"]) {
    mod = place(mod, key, key, { dialogue: giver });
  }
  const [zebra, cranky, freed] = mod.placements.map((placement) => placement.id);
  assert.deepEqual(bananasOf(mod, assetOf), [zebra, freed], `not ${cranky}`);
  mod = place(mod, SCRIPT_KEY, "Script", { script: { ...DEFAULT_SCRIPT, start: { kind: "bananas", target: "" }, steps: [{ wait: 0, then: [{ kind: "disappear", target: cranky ?? "" }] }] } });
  const patch = parseBnzon(modPatch(mod, assetOf, VERSIONS).text);
  const given = patch.operations.filter((operation) => operation.operation === "addBanana");
  assert.deepEqual(
    given.map((operation) => [operation.idSeed, operation.set.some(({ field }) => field.join(".") === "Links.SwitchDeadOn")]),
    [[`${zebra}/given-banana`, true], [`${cranky}/given-banana`, false], [`${freed}/given-banana`, true]],
  );
});
