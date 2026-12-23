/**
 * The dialogue of an NPC that shows a scene (core/patcher/sceneDialogue.ts), on the game's own conversation; its camera
 * ticket; and how a patch asks for it.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { checkEventFlowChart, NO_EVENT, readBfevfl, type EventFlowChart } from "../../core/formats/bfevfl.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { isBymlArray, isBymlHash, type BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import { getAtPath } from "../../core/bnzon/fieldPath.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { DataFileStore } from "../../core/patcher/dataFiles.ts";
import { addSceneCameraTicket, cameraFileOf } from "../../core/patcher/cameraTickets.ts";
import { LEAD_IN_FRAMES, makeSceneDialogueFile, makeSceneParameterFile } from "../../core/patcher/sceneDialogue.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const configured = openConfiguredRomfs();
const skip = "skipReason" in configured ? configured.skipReason : false;
const romfs = (): NonNullable<Extract<typeof configured, { romfs: unknown }>["romfs"]> => {
  assert.ok("romfs" in configured);
  return configured.romfs;
};

/** What plays from an event to the end, a fork's branches in brackets, taking case 1 of a question (no next line yet). */
function played(chart: EventFlowChart, start: number): string[] {
  const steps: string[] = [];
  const say = (index: number): string => {
    const event = chart.events[index];
    assert.ok(event?.kind === "action");
    const entries = event.parameters?.type === "container" ? event.parameters.entries : [];
    const shown = entries.filter((entry) => ["CameraName", "WaitFrames", "MessageLabelSuffix"].includes(entry.name)).map((entry) => String("value" in entry.value ? entry.value.value : ""));
    return `${chart.actors[event.actorIndex]?.actions[event.actionIndex]}${shown.length > 0 ? ` ${shown.join(" ")}` : ""}`;
  };
  for (let index = start, guard = 0; index !== NO_EVENT && guard < 60; guard++) {
    const event = chart.events[index];
    assert.ok(event !== undefined);
    if (event.kind === "action") {
      steps.push(say(index));
      index = event.nextEvent;
    } else if (event.kind === "fork") {
      steps.push(`[${event.branches.map(say).join(", ")}]`);
      index = event.joinEvent;
    } else if (event.kind === "switch") {
      index = event.cases.find((one) => one.value === 1)?.event ?? NO_EVENT;
    } else {
      index = event.nextEvent;
    }
  }
  return steps;
}

test("the scene's dialogue: the line, the camera on the scene, the switch on, the wait, then the camera back", { skip }, () => {
  const chart = readBfevfl(makeSceneDialogueFile(romfs(), "KongradeSceneTest", 360));
  checkEventFlowChart(chart);
  assert.equal(chart.name, "KongradeSceneTest");
  const talk = chart.entryPoints.find((entry) => entry.name === "Talk");
  assert.ok(talk !== undefined);
  const steps = played(chart, talk.mainEvent);
  assert.deepEqual(steps.slice(steps.indexOf("TalkMessage TalkMessage")), [
    "TalkMessage TalkMessage",
    "CameraEnd Look1",
    "CameraStart Look2",
    `WaitFrames ${LEAD_IN_FRAMES}`,
    "SwitchEventEndOn",
    "WaitFrames 360",
    "StartTalkEndIfExist",
    "[CameraEnd Look2, StartSystemHitReactionAtLastCameraEnd]",
    "OffEnableTalkSimpleNpc",
  ]);
  assert.ok(steps.some((step) => step.includes("CameraStart Look1")), "the ordinary camera of a talk first");
});

test("the scene's parameter file knows both cameras and names the dialogue", { skip }, () => {
  const { root } = readByml(makeSceneParameterFile(romfs(), "KongradeSceneTest"));
  assert.ok(root !== null && isBymlHash(root));
  assert.equal(root.entries.get("EvfcPath"), "Work/Event/EventFlow/SimpleNpc/KongradeSceneTest.evfc");
  const cameras = root.entries.get("ObjectCameras");
  assert.ok(isBymlArray(cameras));
  assert.deepEqual(cameras.items, ["Look1", "Look2"]);
});

test("the scene's camera is a ticket of the NPC, at the place the patch says, beside its ordinary talk camera; made again, they take the first ones' place", { skip }, () => {
  const store = new DataFileStore(romfs());
  const file = cameraFileOf("RaceLevelStage");
  const tickets = (): readonly BymlValue[] => {
    const root = store.getDocument(file, null);
    const list = isBymlHash(root) ? root.entries.get("Tickets") : undefined;
    assert.ok(isBymlArray(list));
    return list.items;
  };
  const before = tickets().length;
  addSceneCameraTicket(store, "RaceLevelStage", "new-npc", { lookAt: [1, 2, 3], angleH: 45, angleV: 15, distance: 25 });
  addSceneCameraTicket(store, "RaceLevelStage", "new-npc", { lookAt: [4, 5, 6], angleH: 90, angleV: 15, distance: 25 });
  assert.equal(tickets().length, before + 2);
  const [talk, own] = tickets().filter((ticket) => getAtPath(ticket, ["Id", "ObjId"]) === "new-npc");
  assert.ok(talk !== undefined && own !== undefined);
  assert.equal(getAtPath(talk, ["Id", "Suffix"]), "TalkDefault");
  assert.equal(getAtPath(talk, ["Param", "Poser"]), undefined, "the model's own settings stay the model's");
  assert.equal(getAtPath(own, ["Id", "Suffix"]), "Look2");
  const number = (path: readonly string[]): number => {
    const value = getAtPath(own, ["Param", "Poser", ...path]);
    assert.ok(value !== undefined && typeof value !== "string" && value.kind === "scalar");
    return new DataView(value.bytes.buffer, value.bytes.byteOffset, 4).getFloat32(0, true);
  };
  assert.deepEqual(["X", "Y", "Z"].map((axis) => number(["LookAtPos", "CameraParameterValue", "Value", axis])), [4, 5, 6]);
  assert.deepEqual([number(["AngleH", "CameraParameterValue", "Value"]), number(["AngleV"]), number(["Distance"])], [90, 15, 25]);
});

const camera = { lookAt: { X: 1, Y: 2, Z: 3 }, angleH: 90, angleV: 15, distance: 25 };
const npc = { operation: "addTalkingNpc", map: "RaceLevelStage", copyOf: "npc", idSeed: "test/npc", moveTo: { X: 0, Y: 0, Z: 0 }, talk: "message", line: "Look!", scenarios: "all" };
const patch = (operation: object): string =>
  JSON.stringify({ format: "bnzon", formatVersion: 1, recompVersion: "0.5.1+44ba6b1", game: "Donkey Kong Bananza", gameVersion: "3.2.0", tool: "test", name: "test", author: "test", idNamespace: "test/scene", map: "RaceLevelStage", scenario: 1, operations: [operation] });

test("a patch asks for a scene by a conversation, a camera and a wait; what the patcher chooses or cannot mix is refused", () => {
  const read = parseBnzon(patch({ ...npc, scene: { waitFrames: 360, camera } })).operations[0];
  assert.ok(read?.operation === "addTalkingNpc");
  assert.deepEqual(read.scene, { waitFrames: 360, camera: { lookAt: [1, 2, 3], angleH: 90, angleV: 15, distance: 25 } });
  const refused = (change: object, reason: RegExp): void => {
    assert.throws(() => parseBnzon(patch({ ...npc, scene: { waitFrames: 360, camera }, ...change })), reason);
  };
  refused({ talk: "balloon" }, /only a conversation/);
  refused({ scene: { waitFrames: 0, camera } }, /waitFrames must be/);
  refused({ scene: { waitFrames: 60 } }, /must be an object/);
  refused({ scene: { waitFrames: 60, camera: { ...camera, distance: 0 } } }, /distance must be/);
  refused({ scene: { waitFrames: 60, camera: { ...camera, angleV: 90 } } }, /angleV must be/);
  refused({ withoutSubActors: ["Pod"] }, /cannot be used with/);
  refused({ set: { UnitConfigName: "Other" } }, /the patcher chooses "UnitConfigName"/);
});
