/**
 * The camera a script shows (editor/viewer/scriptCamera.ts, sceneShot.ts): held by the NPC's conversation whose end
 * starts the script ("Shows a scene"), else by the script; the same setting from both sides; kept when what starts the
 * script changes; how long it is on screen; what the export makes of it; the AI's way to set it.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { CapturedElement, CatalogueAsset } from "../../editor/viewer/assetCatalogue.ts";
import { newCamera } from "../../editor/viewer/cameraBlock.ts";
import { newGameLayer, readModDocument, withModInfo, withoutPlacements, withPlacement, type ModDocument, type ModPlacement } from "../../editor/viewer/modDocument.ts";
import { newDialogue, readDialogue, type NpcDialogue } from "../../editor/viewer/npcDialogue.ts";
import { DEFAULT_SCENE_SHOT, onScreenSeconds, readSceneShot, sceneSeconds, type SceneShot } from "../../editor/viewer/sceneShot.ts";
import { cardTimes, DEFAULT_SCRIPT, ruleTimes, SCRIPT_KEY, scriptOf, scriptSeconds, type Script, type ScriptLanes } from "../../editor/viewer/scriptBlock.ts";
import { scriptsOfTalk, shotOfScript, shownSecondsOfScript, usersOfCamera, withScriptKeepingCamera, withShotOfScript } from "../../editor/viewer/scriptCamera.ts";
import { withScriptChanged } from "../../editor/viewer/aiScripts.ts";
import { dialogueOffer, withNpcTextsChanged } from "../../editor/viewer/aiDialogue.ts";
import { documentView } from "../../editor/viewer/aiCommands.ts";
import { modPatch } from "../../editor/viewer/modExport.ts";
import { CAMERA_ZONE_ARRIVAL, CAMERA_ZONE_MODEL, compileScripts } from "../../editor/viewer/scriptExport.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";

const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };
const INFO = { name: "Shots", layerCount: 1, sublayerNames: [] as string[], author: "Me", version: "1.0", description: "Cameras.", contact: "", website: null, releaseNotes: null };

function asset(key: string, unitName: string, fields: Record<string, unknown> = {}): CatalogueAsset {
  const element = { id: key, list: "ObjectList", className: unitName, unitName, label: key, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], modelName: null, links: [], fields } as unknown as CapturedElement;
  return { key, stage: "RaceLevelStage", scenario: 3, element, parts: [], withDependencies: false, dependencies: [], linkedTargets: [], switches: [], missingTargets: [], picture: null, resources: null, objects: null, capturedAt: "2026-12-21T00:00:00.000Z", category: null };
}
const MONKEY = asset("monkey", "Npc2AnimalTalkerMonkey", { EventFileParamPath: "SimpleBalloon_Balloon" });
const ROCK = asset("rock", "FixMapParts");
const TALK: NpcDialogue = newDialogue("conversation", { USen: { TalkMessage: "Look over there." } }, []);

/** A mod with two monkeys that talk, a rock, two cameras and a script started by the first monkey. */
function mod() {
  let document: ModDocument = { ...withModInfo(newGameLayer("RaceLevelStage", 1, null), INFO), assets: { monkey: MONKEY, rock: ROCK } };
  const add = (placement: Omit<ModPlacement, "id" | "pinned">): string => {
    document = withPlacement(document, placement);
    return document.placements.at(-1)!.id;
  };
  const at = (assetKey: string, label: string, more: Partial<ModPlacement> = {}): Omit<ModPlacement, "id" | "pinned"> => ({ assetKey, label, position: [10, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], ...more });
  const first = add(at("monkey", "Miner", { dialogue: TALK }));
  const second = add(at("monkey", "Cook", { dialogue: TALK }));
  const rock = add(at("rock", "Rock"));
  const camera = add(newCamera(document, [0, 0, 50]));
  const other = add(newCamera(document, [90, 0, 0]));
  const script: Script = { ...DEFAULT_SCRIPT, start: { kind: "talked", target: first }, steps: [{ wait: 0, then: [{ kind: "appear", target: rock }] }, { wait: 4, then: [{ kind: "disappear", target: rock }] }] };
  const show = add(at(SCRIPT_KEY, "Rock comes", { script }));
  return { document, first, second, rock, camera, other, show, script };
}
const find = (document: ModDocument, id: string): ModPlacement => document.placements.find((placement) => placement.id === id)!;
const shotOn = (camera: string, more: Partial<SceneShot> = {}): SceneShot => ({ ...DEFAULT_SCENE_SHOT, camera, ...more });

test("a script an NPC's talk starts: its camera is that conversation's, the same from both sides", () => {
  const { document, first, camera, other, show } = mod();
  assert.equal(shotOfScript(document, show), null);
  const added = withShotOfScript(document, show, shotOn(camera));
  assert.equal(find(added, first).dialogue?.kind, "scene");
  assert.deepEqual(find(added, first).dialogue?.scene, shotOn(camera));
  assert.equal(scriptOf(find(added, show)).camera, undefined, "held once");
  // The lines stay: a scene is a conversation.
  assert.equal(find(added, first).dialogue?.lines[0]?.texts.USen, "Look over there.");
  const changed = withShotOfScript(added, show, shotOn(other, { back: "time", time: 8 }));
  assert.equal(shotOfScript(changed, show)?.camera, other);
  assert.deepEqual([usersOfCamera(changed, other).map((user) => user.label), usersOfCamera(changed, camera)], [["Rock comes"], []]);
  const removed = withShotOfScript(changed, show, null);
  assert.deepEqual([find(removed, first).dialogue?.kind, find(removed, first).dialogue?.scene, shotOfScript(removed, show)], ["conversation", undefined, null]);
});

test("any other script holds its camera itself; it follows when what starts the script changes", () => {
  const { document, first, second, rock, camera, show, script } = mod();
  const byTalk = withShotOfScript(document, show, shotOn(camera));
  // Another NPC starts it: the camera goes there, the first only talks again.
  const bySecond = withScriptKeepingCamera(byTalk, show, { ...script, start: { kind: "talked", target: second } });
  assert.deepEqual([find(bySecond, first).dialogue?.kind, find(bySecond, second).dialogue?.kind], ["conversation", "scene"]);
  assert.deepEqual(shotOfScript(bySecond, show), shotOn(camera));
  // A block broken starts it: the script holds it.
  const byBreak = withScriptKeepingCamera(bySecond, show, { ...script, start: { kind: "broken", target: rock } });
  assert.equal(find(byBreak, second).dialogue?.kind, "conversation");
  assert.deepEqual(scriptOf(find(byBreak, show)).camera, shotOn(camera));
  // And back to a talk.
  const back = withScriptKeepingCamera(byBreak, show, { ...scriptOf(find(byBreak, show)), start: { kind: "talked", target: first } });
  assert.deepEqual([scriptOf(find(back, show)).camera, find(back, first).dialogue?.scene], [undefined, shotOn(camera)]);
  // The scene stays with an NPC while another script still plays during it.
  const twin = withPlacement(byTalk, { ...find(byTalk, show), label: "Second script" });
  const left = withScriptKeepingCamera(twin, show, { ...script, start: null });
  assert.equal(find(left, first).dialogue?.kind, "scene");
  assert.deepEqual(scriptsOfTalk(left, first).map((each) => each.label), ["Second script"]);
});

test("how long it is on screen: the script then some seconds, or a time; one minute at most", () => {
  const { document, camera, show, script } = mod();
  assert.equal(scriptSeconds(script), 4);
  assert.equal(shownSecondsOfScript(document, show), null);
  assert.equal(shownSecondsOfScript(withShotOfScript(document, show, shotOn(camera)), show), 7);
  assert.equal(shownSecondsOfScript(withShotOfScript(document, show, shotOn(camera, { back: "time", time: 5 })), show), 5);
  assert.equal(onScreenSeconds(shotOn(camera), 300), 60);
  assert.deepEqual([sceneSeconds(0), sceneSeconds(2.3), sceneSeconds(99), sceneSeconds(Number.NaN)], [1, 2.5, 60, null]);
  // Each card's time in its lane; each rule's, one that waits for another event unknown.
  assert.deepEqual(cardTimes([{ kind: "appear", target: "a" }, { kind: "wait", seconds: 2 }, { kind: "break", target: "a" }]), [0, 0, 2]);
  const rules: Script = {
    ...DEFAULT_SCRIPT,
    form: "rules",
    rules: [
      { id: "r1", when: "all", events: [{ kind: "taken", target: "b" }], wait: 1, then: [] },
      { id: "r2", when: "all", events: [{ kind: "rule", target: "r1" }], wait: 2, then: [] },
      { id: "r3", when: "any", events: [{ kind: "rule", target: "r2" }, { kind: "taken", target: "c" }], wait: 1, then: [] },
      { id: "r4", when: "all", events: [{ kind: "rule", target: "r2" }, { kind: "taken", target: "c" }], wait: 1, then: [] },
    ],
  };
  assert.deepEqual([...ruleTimes(rules)], [["r1", 1], ["r2", 3], ["r3", 4]]);
  const lanes: ScriptLanes = { when: "all", events: [{ kind: "taken", target: "b" }], rows: [[{ kind: "wait", seconds: 2 }, { kind: "appear", target: "a" }], [{ kind: "wait", seconds: 6 }, { kind: "break", target: "a" }]] };
  assert.equal(scriptSeconds({ ...DEFAULT_SCRIPT, form: "lanes", lanes }), 6);
});

test("saved and read back, with an error that names the faulty field", () => {
  const { document, camera, show, script, rock } = mod();
  const held = withShotOfScript(withScriptKeepingCamera(document, show, { ...script, start: { kind: "broken", target: rock } }), show, shotOn(camera, { back: "time", time: 12.5 }));
  assert.deepEqual(scriptOf(find(readModDocument(JSON.parse(JSON.stringify({ ...held, assets: undefined })), "document"), show)).camera, shotOn(camera, { back: "time", time: 12.5 }));
  const talks = find(withShotOfScript(document, show, shotOn(camera)), document.placements[0]!.id).dialogue!;
  assert.deepEqual(readDialogue(JSON.parse(JSON.stringify(talks)), "d"), talks);
  assert.throws(() => readSceneShot({ ...shotOn(camera), back: "never" }, "s"), /s\.back must be one of script, time/);
  assert.throws(() => readSceneShot({ ...shotOn(camera), time: 61 }, "s"), /s\.time must be a number of seconds from 1 to 60/);
});

const patchOf = (document: ModDocument) => modPatch(document, (placement) => [MONKEY, ROCK].find((each) => each.key === placement.assetKey), VERSIONS);

test("exported from a talk: the conversation shows it; without a camera, an ordinary conversation, and it is said", () => {
  const { document, camera, show } = mod();
  const made = patchOf(withShotOfScript(document, show, shotOn(camera)));
  assert.deepEqual([made.pending, made.blocker], [[], null]);
  const [miner, cook] = parseBnzon(made.text).operations.filter((operation) => operation.operation === "addTalkingNpc");
  assert.ok(miner?.operation === "addTalkingNpc" && cook?.operation === "addTalkingNpc");
  const { waitFrames, camera: shown } = miner.scene!;
  assert.deepEqual([waitFrames, shown.lookAt, shown.angleH, Math.round(shown.angleV), Math.round(shown.distance)], [7 * 60, [0, 0, 50], 0, 15, 25]);
  const eventFileOf = (npc: typeof miner): boolean => npc.set.some(({ field }) => field.join(".") === "EventFileParamPath");
  assert.deepEqual([eventFileOf(miner), cook.scene ?? null, eventFileOf(cook)], [false, null, true], "the patcher names the scene's own dialogue");
  assert.ok(!made.text.includes(CAMERA_ZONE_MODEL.id), "no camera zone");
  // The Camera gone: the talk stays, the export says it.
  const gone = patchOf(withoutPlacements(withShotOfScript(document, show, shotOn(camera)), [camera]));
  assert.deepEqual(gone.pending, [{ part: "cameras", count: 1 }]);
  const plain = parseBnzon(gone.text).operations.find((operation) => operation.operation === "addTalkingNpc");
  assert.ok(plain?.operation === "addTalkingNpc" && (plain.scene ?? null) === null && eventFileOf(plain));
});

test("exported from anything else: a camera zone as large as the mod, there from the start for its time", () => {
  const { document, camera, show, script, second } = mod();
  // Both talks start it: no single conversation can show it.
  const lanes: ScriptLanes = { when: "any", events: [{ kind: "talked", target: document.placements[0]!.id }, { kind: "talked", target: second }], rows: [[{ kind: "appear", target: find(document, document.placements[2]!.id).id }]] };
  const held = withShotOfScript(withScriptKeepingCamera(document, show, { ...script, form: "lanes", lanes }), show, shotOn(camera, { back: "time", time: 6 }));
  const operations = parseBnzon(patchOf(held).text).operations;
  const zone = operations.find((operation) => operation.operation === "copyObject" && operation.objectId === CAMERA_ZONE_MODEL.id);
  assert.ok(zone?.operation === "copyObject");
  assert.deepEqual([zone.fromMap, zone.toList, zone.camera?.lookAt, zone.camera?.angleH], ["LakeLevelStage", "AreaList", [0, 0, 50], 0]);
  assert.deepEqual(zone.cameraSet?.get("")?.map(({ field }) => field.join(".")), ["Param.CameraStartInterpoleParam.InterpoleStep", "Param.IsPrefabCamera"]);
  assert.ok(CAMERA_ZONE_ARRIVAL >= 30);
  const links = zone.set.map(({ field }) => field.join(".")).filter((field) => field.startsWith("Links."));
  assert.equal(links.length, 1, links.join(", "));
  assert.match(links[0]!, /SwitchAppear/);
  assert.ok(patchOf(held).text.includes(`"$i32": ${6 * 60}`), "it leaves after its time");
  // In a sublayer whose arrival is not at 0, 0, 0: the point looked at is moved once, like everything else.
  const played: Script = { ...DEFAULT_SCRIPT, start: { kind: "talked", target: "npc" }, steps: [{ wait: 0, then: [{ kind: "appear", target: "rock" }] }] };
  const moved = compileScripts(
    [{ id: "sc", label: "Script", position: [0, 0, 0], script: played, shows: { lookAt: [0, 0, 50], angleH: 0, angleV: 15, distance: 25, seconds: 6 } }],
    (id) => ({ seed: `${id}/seed`, kind: id === "npc" ? "npc" : "copy", label: id }),
    ([x, y, z]) => [x - 120, y - 100, z],
  ).objects.find((object) => object["objectId"] === CAMERA_ZONE_MODEL.id);
  assert.deepEqual((moved?.["camera"] as { lookAt: unknown } | undefined)?.lookAt, { X: -120, Y: -100, Z: 50 });
  // Nothing of it when the script plays nothing or has no camera.
  assert.ok(!patchOf(withShotOfScript(held, show, null)).text.includes(CAMERA_ZONE_MODEL.id));
});

test("the AI sets the same camera, from the script or from the NPC, with the same refusals", () => {
  const { document, first, camera, rock, show } = mod();
  const assetOf = (placement: ModPlacement): CatalogueAsset | undefined => [MONKEY, ROCK].find((each) => each.key === placement.assetKey);
  const set = withScriptChanged(document, assetOf, show, { camera: { back: "time", time: 9 } });
  assert.deepEqual(find(set, first).dialogue?.scene, shotOn(camera, { back: "time", time: 9 }), "a new one shows the first Camera");
  const view = (documentView(set, assetOf) as { elements: { id: string; script?: { camera?: unknown } }[] }).elements.find((element) => element.id === show);
  assert.deepEqual(view?.script?.camera, { ...shotOn(camera, { back: "time", time: 9 }), onScreen: 9 });
  assert.equal(find(withScriptChanged(set, assetOf, show, { camera: null }), first).dialogue?.kind, "conversation");
  assert.throws(() => withScriptChanged(document, assetOf, show, { camera: { camera: rock } }), /camera\.camera must be the id of a Camera of the mod/);
  assert.throws(() => withScriptChanged(document, assetOf, show, { camera: 4 }), /camera must be an object/);
  const offer = dialogueOffer(MONKEY, "sublayer");
  const talked = withNpcTextsChanged(document, first, { kind: "scene", scene: { later: 5 } }, offer, null).document;
  assert.deepEqual(find(talked, first).dialogue?.scene, shotOn(camera, { later: 5 }));
  assert.throws(() => withNpcTextsChanged(document, first, { scene: { later: 5 } }, offer, null), /Only an NPC that shows a scene/);
});
