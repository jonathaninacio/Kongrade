/**
 * The camera that shows while a script plays. When the end of a talk starts the script, the character of this talk
 * holds the camera. Else the script holds it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { JsonObject } from "../../core/formats/json.ts";
import { withDialogueChanged } from "../../editor/viewer/aiActions/changeDialogue.ts";
import { withScriptChanged } from "../../editor/viewer/aiActions/changeScript.ts";
import { modView } from "../../editor/viewer/aiActions/describe/modView.ts";
import { newCamera } from "../../editor/viewer/blocks/cameras/cameraBlock.ts";
import { DEFAULT_SCENE_SHOT, onScreenSeconds, readSceneShot, sceneSeconds, type SceneShot } from "../../editor/viewer/blocks/cameras/sceneShot.ts";
import type { CatalogueAsset } from "../../editor/viewer/catalogue/capturedAsset.ts";
import type { ModDocument, ModPlacement } from "../../editor/viewer/document/modDocument.ts";
import { type ModInfo, withModInfo } from "../../editor/viewer/document/modInfo.ts";
import { newGameLayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { withScript } from "../../editor/viewer/document/placementSettings.ts";
import { readModDocument } from "../../editor/viewer/document/read/readModDocument.ts";
import { withoutPlacements } from "../../editor/viewer/document/removePlacements.ts";
import { modPatch } from "../../editor/viewer/export/modPatch.ts";
import { CAMERA_ZONE_ARRIVAL } from "../../editor/viewer/export/scripts/playerZones.ts";
import { CAMERA_ZONE_MODEL } from "../../editor/viewer/export/scripts/scriptObjects.ts";
import {
  scriptsOfTalk,
  shotOfScript,
  shownSecondsOfScript,
  usersOfCamera,
  withScriptKeepingCamera,
  withShotOfScript,
} from "../../editor/viewer/scripts/sceneOfScript.ts";
import { DEFAULT_SCRIPT, SCRIPT_KEY, scriptOf } from "../../editor/viewer/scripts/scriptBlock.ts";
import { cardTimes, ruleTimes, scriptSeconds } from "../../editor/viewer/scripts/scriptTimes.ts";
import type { Script, ScriptLanes } from "../../editor/viewer/scripts/scriptTypes.ts";
import { dialogueOffer } from "../../editor/viewer/texts/dialogue/dialogueKinds.ts";
import { newDialogue, type NpcDialogue } from "../../editor/viewer/texts/dialogue/npcDialogue.ts";
import { readDialogue } from "../../editor/viewer/texts/dialogue/readDialogue.ts";
import { asSaved } from "../support/asSaved.ts";
import { capturedElement } from "../support/capturedElement.ts";
import { compiled, scriptBlock } from "../support/compiledScripts.ts";
import { inventedAsset } from "../support/inventedAsset.ts";
import { elementWithId, lastElement } from "../support/modElements.ts";
import { present } from "../support/present.ts";

const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };
const INFO: ModInfo = {
  name: "Shots",
  layerCount: 1,
  sublayerNames: [],
  author: "Me",
  version: "1.0",
  description: "Cameras.",
  contact: "",
  website: null,
  releaseNotes: null,
};

function asset(key: string, unitName: string, fields: JsonObject = {}): CatalogueAsset {
  return inventedAsset({ element: capturedElement({ id: key, label: key, unitName, fields }) });
}
const MONKEY = asset("monkey", "Npc2AnimalTalkerMonkey", { EventFileParamPath: "SimpleBalloon_Balloon" });
const ROCK = asset("rock", "FixMapParts");
const TALK: NpcDialogue = newDialogue("conversation", { USen: { TalkMessage: "Look over there." } }, []);

/** A mod with two monkeys that talk, a rock, two cameras, and a script that the first monkey starts. */
function mod() {
  let document: ModDocument = { ...withModInfo(newGameLayer("RaceLevelStage", 1, null), INFO), assets: { monkey: MONKEY, rock: ROCK } };
  const add = (placement: Omit<ModPlacement, "id" | "pinned">): string => {
    document = withPlacement(document, placement);
    return lastElement(document).id;
  };
  const at = (assetKey: string, label: string, more: Partial<ModPlacement> = {}): Omit<ModPlacement, "id" | "pinned"> =>
    ({ assetKey, label, position: [10, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], ...more });
  const first = add(at("monkey", "Miner", { dialogue: TALK }));
  const second = add(at("monkey", "Cook", { dialogue: TALK }));
  const rock = add(at("rock", "Rock"));
  const camera = add(newCamera(document, [0, 0, 50]));
  const other = add(newCamera(document, [90, 0, 0]));
  const script: Script = {
    ...DEFAULT_SCRIPT,
    start: { kind: "talked", target: first },
    steps: [{ wait: 0, then: [{ kind: "appear", target: rock }] }, { wait: 4, then: [{ kind: "disappear", target: rock }] }],
  };
  const show = add(at(SCRIPT_KEY, "Rock comes", { script }));
  return { document, first, second, rock, camera, other, show, script };
}
const shotOn = (camera: string, more: Partial<SceneShot> = {}): SceneShot => ({ ...DEFAULT_SCENE_SHOT, camera, ...more });

test("a script an NPC's talk starts: its camera is that conversation's, the same from both sides", () => {
  const { document, first, camera, other, show } = mod();
  assert.equal(shotOfScript(document, show), null);
  const added = withShotOfScript(document, show, shotOn(camera));
  assert.equal(elementWithId(added, first).dialogue?.kind, "scene");
  assert.deepEqual(elementWithId(added, first).dialogue?.scene, shotOn(camera));
  assert.equal(scriptOf(elementWithId(added, show)).camera, undefined, "held once");
  // The lines stay, because a scene is a conversation too.
  assert.equal(elementWithId(added, first).dialogue?.lines[0]?.texts.USen, "Look over there.");
  const changed = withShotOfScript(added, show, shotOn(other, { back: "time", time: 8 }));
  assert.equal(shotOfScript(changed, show)?.camera, other);
  assert.deepEqual([usersOfCamera(changed, other).map((user) => user.label), usersOfCamera(changed, camera)], [["Rock comes"], []]);
  const removed = withShotOfScript(changed, show, null);
  assert.deepEqual(
    [elementWithId(removed, first).dialogue?.kind, elementWithId(removed, first).dialogue?.scene, shotOfScript(removed, show)],
    ["conversation", undefined, null],
  );
});

test("any other script holds its camera itself; it follows when what starts the script changes", () => {
  const { document, first, second, rock, camera, show, script } = mod();
  const byTalk = withShotOfScript(document, show, shotOn(camera));
  // Another character starts the script. The camera goes to it, and the first one only talks again.
  const bySecond = withScriptKeepingCamera(byTalk, show, { ...script, start: { kind: "talked", target: second } });
  assert.deepEqual([elementWithId(bySecond, first).dialogue?.kind, elementWithId(bySecond, second).dialogue?.kind], ["conversation", "scene"]);
  assert.deepEqual(shotOfScript(bySecond, show), shotOn(camera));
  // A broken block starts the script, so the script has the camera.
  const byBreak = withScriptKeepingCamera(bySecond, show, { ...script, start: { kind: "broken", target: rock } });
  assert.equal(elementWithId(byBreak, second).dialogue?.kind, "conversation");
  assert.deepEqual(scriptOf(elementWithId(byBreak, show)).camera, shotOn(camera));
  // It then becomes a simple talk again.
  const back = withScriptKeepingCamera(byBreak, show, { ...scriptOf(elementWithId(byBreak, show)), start: { kind: "talked", target: first } });
  assert.deepEqual([scriptOf(elementWithId(back, show)).camera, elementWithId(back, first).dialogue?.scene], [undefined, shotOn(camera)]);
  // The scene stays with a character while another script still plays during it.
  const twin = withPlacement(byTalk, { ...elementWithId(byTalk, show), label: "Second script" });
  const left = withScriptKeepingCamera(twin, show, { ...script, start: null });
  assert.equal(elementWithId(left, first).dialogue?.kind, "scene");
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
  // When each card plays in its lane. The time of a rule that waits for another event is not known.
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
  const lanes: ScriptLanes = {
    when: "all",
    events: [{ kind: "taken", target: "b" }],
    rows: [[{ kind: "wait", seconds: 2 }, { kind: "appear", target: "a" }], [{ kind: "wait", seconds: 6 }, { kind: "break", target: "a" }]],
  };
  assert.equal(scriptSeconds({ ...DEFAULT_SCRIPT, form: "lanes", lanes }), 6);
});

test("saved and read back, with an error that names the faulty field", () => {
  const { document, camera, show, script, rock } = mod();
  const held = withShotOfScript(
    withScriptKeepingCamera(document, show, { ...script, start: { kind: "broken", target: rock } }),
    show,
    shotOn(camera, { back: "time", time: 12.5 }),
  );
  assert.deepEqual(
    scriptOf(elementWithId(readModDocument(asSaved({ ...held, assets: undefined }), "document"), show)).camera,
    shotOn(camera, { back: "time", time: 12.5 }),
  );
  const talks = present(elementWithId(withShotOfScript(document, show, shotOn(camera)), present(document.placements[0]).id).dialogue);
  assert.deepEqual(readDialogue(asSaved(talks), "d"), talks);
  assert.throws(() => readSceneShot({ ...shotOn(camera), back: "never" }, "s"), /s\.back must be one of script, time/);
  assert.throws(() => readSceneShot({ ...shotOn(camera), time: 61 }, "s"), /s\.time must be a number from 1 to 60/);
});

const patchOf = (document: ModDocument) => modPatch(document, (placement) => [MONKEY, ROCK].find((each) => each.key === placement.assetKey), VERSIONS);

test("exported from a talk: the conversation shows it; without a camera, an ordinary conversation, and it is said", () => {
  const { document, camera, show } = mod();
  const made = patchOf(withShotOfScript(document, show, shotOn(camera)));
  assert.deepEqual([made.pending, made.blocker], [[], null]);
  const [miner, cook] = parseBnzon(made.text).operations.filter((operation) => operation.operation === "addTalkingNpc");
  assert.ok(miner?.operation === "addTalkingNpc" && cook?.operation === "addTalkingNpc");
  const { waitFrames, camera: shown } = present(miner.scene);
  assert.deepEqual([waitFrames, shown.lookAt, shown.angleH, Math.round(shown.angleV), Math.round(shown.distance)], [7 * 60, [0, 0, 50], 0, 15, 25]);
  const eventFileOf = (npc: typeof miner): boolean => npc.set.some(({ field }) => field.join(".") === "EventFileParamPath");
  assert.deepEqual([eventFileOf(miner), cook.scene ?? null, eventFileOf(cook)], [false, null, true], "the patcher names the scene's own dialogue");
  assert.ok(!made.text.includes(CAMERA_ZONE_MODEL.id), "no camera zone");
  // The Camera is deleted. The character still talks, and the export says it.
  const gone = patchOf(withoutPlacements(withShotOfScript(document, show, shotOn(camera)), [camera]));
  assert.deepEqual(gone.pending, [{ part: "cameras", count: 1 }]);
  const plain = parseBnzon(gone.text).operations.find((operation) => operation.operation === "addTalkingNpc");
  assert.ok(plain?.operation === "addTalkingNpc" && (plain.scene ?? null) === null && eventFileOf(plain));
});

test("exported from a talk: the scene plays once, for good when its scripts are remembered, whatever brings the second line", () => {
  const { document, first, second, camera, show, script } = mod();
  const exported = (changed: ModDocument) => {
    const operations = parseBnzon(patchOf(changed).text).operations;
    const miner = operations.find((operation) => operation.operation === "addTalkingNpc");
    assert.ok(miner?.operation === "addTalkingNpc");
    const links = miner.set.map(({ field }) => field.join(".")).filter((field) => /Switch/.test(field));
    return { playsOnce: miner.scene?.playsOnce, links: links.sort() };
  };
  const shown = withShotOfScript(document, show, shotOn(camera));
  const withScripts = (remembered: boolean): ModDocument => {
    // The other character brings the second line: DK may not have heard the first one yet.
    const other: Script = { ...DEFAULT_SCRIPT, remembered, start: { kind: "talked", target: second }, steps: [{ wait: 0, then: [{ kind: "nextLine", target: first }] }] };
    return withPlacement(withScript(shown, show, { ...script, remembered }), { ...elementWithId(shown, show), label: "Cook talks", script: other });
  };
  assert.deepEqual(exported(withScripts(true)), {
    playsOnce: true,
    links: ["Links.NewSwitchEventChange2Save", "Links.NewSwitchEventChangeSave", "Links.SwitchEventEndOn"],
  });
  assert.deepEqual(exported(withScripts(false)), {
    playsOnce: true,
    links: ["Links.NewSwitchEventChange", "Links.NewSwitchEventChange2", "Links.SwitchEventEndOn"],
  });
  // Without a script, the scene only shows something: it plays each time.
  assert.deepEqual(exported(withoutPlacements(shown, [show])), { playsOnce: false, links: [] });
});

test("the switch that the author chose for the second line of a scene goes in the link that the game reads with the other one", () => {
  const { document, first, camera, show } = mod();
  const shown = withShotOfScript(document, show, shotOn(camera));
  const door = { id: "s1", name: "Door", saved: true };
  const dialogue = present(elementWithId(shown, first).dialogue);
  const lines = dialogue.lines.map((line) => (line.key === "TalkMessage_SwitchOn" ? { ...line, texts: { USen: "Done." }, switch: { kind: "mod", id: door.id } as const } : line));
  const linksOf = (changed: ModDocument, kind: "scene" | "conversation"): string[] => {
    const placements = changed.placements.map((each) => (each.id === first ? { ...each, dialogue: { ...dialogue, kind, lines } } : each));
    const miner = parseBnzon(patchOf({ ...changed, placements, switches: [door] }).text).operations.find(({ operation }) => operation === "addTalkingNpc");
    assert.ok(miner?.operation === "addTalkingNpc");
    return miner.set.map(({ field }) => field.join(".")).filter((field) => /EventChange/.test(field)).sort();
  };
  assert.deepEqual(linksOf(shown, "scene"), ["Links.NewSwitchEventChange2Save", "Links.NewSwitchEventChangeSave"]);
  assert.deepEqual(linksOf(shown, "conversation"), ["Links.SwitchEventChangeSave"]);
});

test("exported from anything else: a camera zone as large as the mod, there from the start for its time", () => {
  const { document, camera, show, script, second } = mod();
  // Two conversations start the script, so none of them can show it alone.
  const lanes: ScriptLanes = {
    when: "any",
    events: [{ kind: "talked", target: present(document.placements[0]).id }, { kind: "talked", target: second }],
    rows: [[{ kind: "appear", target: elementWithId(document, present(document.placements[2]).id).id }]],
  };
  const held = withShotOfScript(withScriptKeepingCamera(document, show, { ...script, form: "lanes", lanes }), show, shotOn(camera, { back: "time", time: 6 }));
  const operations = parseBnzon(patchOf(held).text).operations;
  const zone = operations.find((operation) => operation.operation === "copyObject" && operation.objectId === CAMERA_ZONE_MODEL.id);
  assert.ok(zone?.operation === "copyObject");
  assert.deepEqual([zone.fromMap, zone.toList, zone.camera?.lookAt, zone.camera?.angleH], ["LakeLevelStage", "AreaList", [0, 0, 50], 0]);
  assert.deepEqual(zone.cameraSet?.get("")?.map(({ field }) => field.join(".")), ["Param.CameraStartInterpoleParam.InterpoleStep", "Param.IsPrefabCamera"]);
  assert.ok(CAMERA_ZONE_ARRIVAL >= 30);
  const links = zone.set.map(({ field }) => field.join(".")).filter((field) => field.startsWith("Links."));
  assert.equal(links.length, 1, links.join(", "));
  assert.match(present(links[0]), /SwitchAppear/);
  assert.ok(patchOf(held).text.includes(`"$i32": ${6 * 60}`), "it leaves after its time");
  // The arrival of this sublayer is not at 0, 0, 0. The point that the camera looks at moves once, as the rest does.
  const played: Script = { ...DEFAULT_SCRIPT, start: { kind: "talked", target: "npc" }, steps: [{ wait: 0, then: [{ kind: "appear", target: "rock" }] }] };
  const moved = compiled(
    [{ ...scriptBlock(played), shows: { lookAt: [0, 0, 50], angleH: 0, angleV: 15, distance: 25, seconds: 6 } }],
    { npc: { seed: "npc/seed", kind: "npc", label: "npc" }, rock: { seed: "rock/seed", kind: "copy", label: "rock" } },
    { relative: ([x, y, z]) => [x - 120, y - 100, z] },
  ).objects.find((object) => object.objectId === CAMERA_ZONE_MODEL.id);
  assert.deepEqual(moved?.camera?.lookAt, { X: -120, Y: -100, Z: 50 });
  // A script that plays nothing, or has no camera, has none of it.
  assert.ok(!patchOf(withShotOfScript(held, show, null)).text.includes(CAMERA_ZONE_MODEL.id));
});

test("the AI sets the same camera, from the script or from the NPC, with the same refusals", () => {
  const { document, first, camera, rock, show } = mod();
  const assetOf = (placement: ModPlacement): CatalogueAsset | undefined => [MONKEY, ROCK].find((each) => each.key === placement.assetKey);
  const set = withScriptChanged(document, assetOf, show, { camera: { back: "time", time: 9 } });
  assert.deepEqual(elementWithId(set, first).dialogue?.scene, shotOn(camera, { back: "time", time: 9 }), "a new one shows the first Camera");
  const view = modView(set, assetOf).elements.find((element) => element.id === show);
  assert.deepEqual(view?.script?.camera, { ...shotOn(camera, { back: "time", time: 9 }), onScreen: 9 });
  assert.equal(elementWithId(withScriptChanged(set, assetOf, show, { camera: null }), first).dialogue?.kind, "conversation");
  assert.throws(() => withScriptChanged(document, assetOf, show, { camera: { camera: rock } }), /camera\.camera must be the id of a Camera of the mod/);
  assert.throws(() => withScriptChanged(document, assetOf, show, { camera: 4 }), /camera must be an object/);
  const offer = dialogueOffer(MONKEY, "sublayer");
  const talked = withDialogueChanged(document, first, { kind: "scene", scene: { later: 5 } }, { offer, gameDialogue: null }).document;
  assert.deepEqual(elementWithId(talked, first).dialogue?.scene, shotOn(camera, { later: 5 }));
  assert.throws(() => withDialogueChanged(document, first, { scene: { later: 5 } }, { offer, gameDialogue: null }), /Only an NPC that shows a scene/);
});
