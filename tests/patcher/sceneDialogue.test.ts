/**
 * The dialogue of a character that shows a scene (core/patcher/dialogues/sceneDialogue.ts). It is made from a
 * conversation of the game.
 * The file also tests the ticket for the camera, and how a patch asks for a scene.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { getAtPath } from "../../core/bnzon/fieldPath.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { float32Of } from "../../core/formats/byml/bymlNumbers.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { type BymlValue, isBymlArray, isBymlHash } from "../../core/formats/byml/bymlTypes.ts";
import { checkEventFlowChart } from "../../core/formats/eventFlow/checkEventFlow.ts";
import { type EventFlowChart, NO_EVENT, type SwitchEvent } from "../../core/formats/eventFlow/eventFlowTypes.ts";
import { readBfevfl } from "../../core/formats/eventFlow/readBfevfl.ts";
import type { JsonObject } from "../../core/formats/json.ts";
import { cameraFileOf } from "../../core/patcher/cameras/cameraTickets.ts";
import { addSceneCameraTicket } from "../../core/patcher/cameras/sceneCamera.ts";
import { DataFileStore } from "../../core/patcher/dataFiles.ts";
import { LEAD_IN_FRAMES, makeSceneDialogueFile, makeSceneParameterFile } from "../../core/patcher/dialogues/sceneDialogue.ts";
import { dialogueGamePath } from "../../core/patcher/dialogues/usualTalk.ts";
import { testOnGame } from "../support/gameFiles.ts";
import { racePatchText } from "../support/madeFiles.ts";

/** The links of a character whose switch is on. */
type LinksOn = readonly string[];

/** What a character of the game answers. A question that is not here fails the test. */
function answerOf(chart: EventFlowChart, event: SwitchEvent, on: LinksOn): number {
  const question = chart.actors[event.actorIndex]?.queries[event.queryIndex];
  if (question === "IsOnNpcEventChangeSwitch") {
    // The game does not look at the links whose names have a 2.
    return on.some((link) => /^(New)?SwitchEventChange(Save)?$/.test(link)) ? 0 : 1;
  }
  assert.equal(question, "IsOnStageSwitch");
  const [asked] = event.parameters?.type === "container" ? event.parameters.entries : [];
  assert.ok(asked?.name === "StageSwitchName" && asked.value.type === "string");
  return on.includes(asked.value.value) ? 1 : 0;
}

/** What plays from an event to the end. The branches of a fork are in brackets. */
function played(chart: EventFlowChart, start: number, on: LinksOn = []): string[] {
  const steps: string[] = [];
  const say = (index: number): string => {
    const event = chart.events[index];
    assert.ok(event?.kind === "action");
    const entries = event.parameters?.type === "container" ? event.parameters.entries : [];
    const shown = entries.filter((entry) => ["CameraName", "WaitFrames", "MessageLabelSuffix"].includes(entry.name)).map(
      (entry) => String("value" in entry.value ? entry.value.value : ""),
    );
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
      const answer = answerOf(chart, event, on);
      index = event.cases.find((one) => one.value === answer)?.event ?? NO_EVENT;
    } else {
      index = event.nextEvent;
    }
  }
  return steps;
}

testOnGame("the scene's dialogue: the line, the camera on the scene, the switch on, the wait, then the camera back", ({ romfs }) => {
  const chart = readBfevfl(makeSceneDialogueFile(romfs, "KongradeSceneTest", { waitFrames: 360, playsOnce: false }));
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

testOnGame("a scene plays with both lines; one that plays once does not play again, whichever line comes", ({ romfs }) => {
  const stepsOf = (playsOnce: boolean, on: LinksOn): string => {
    const chart = readBfevfl(makeSceneDialogueFile(romfs, "KongradeSceneTest", { waitFrames: 360, playsOnce }));
    checkEventFlowChart(chart);
    const steps = played(chart, chart.entryPoints.find((entry) => entry.name === "Talk")?.mainEvent ?? NO_EVENT, on);
    return steps.slice(steps.findIndex((step) => step.startsWith("TalkMessage"))).join(", ");
  };
  const scene = /, CameraStart Look2, .*WaitFrames 360, /;
  const first = /^TalkMessage TalkMessage, /;
  const second = /^TalkMessage TalkMessage_SwitchOn, /;
  assert.match(stepsOf(false, []), first);
  assert.match(stepsOf(false, []), scene);
  assert.match(stepsOf(false, ["SwitchEventChangeSave"]), second);
  assert.match(stepsOf(false, ["SwitchEventChangeSave"]), scene);
  for (const kept of ["", "Save"]) {
    const [nextLine, hasPlayed] = [`NewSwitchEventChange${kept}`, `NewSwitchEventChange2${kept}`];
    // The scene has not played yet. Something else may already have brought the second line.
    assert.match(stepsOf(true, []), first);
    assert.match(stepsOf(true, []), scene);
    assert.match(stepsOf(true, [nextLine]), second);
    assert.match(stepsOf(true, [nextLine]), scene);
    // Once the scene has played, the camera of the talk leaves, and the talk ends. The line stays the right one.
    for (const [on, line] of [[[hasPlayed], first], [[nextLine, hasPlayed], second]] as const) {
      const steps = stepsOf(true, on);
      assert.match(steps, line);
      assert.match(steps, /CameraEnd Look1.*OffEnableTalkSimpleNpc/);
      assert.doesNotMatch(steps, /Look2|WaitFrames 360/);
    }
  }
});

testOnGame("the question about a link is written as the game writes it", ({ romfs }) => {
  const questionsOf = (chart: EventFlowChart): SwitchEvent[] =>
    chart.events.filter((event) => event.kind === "switch").filter((event) => chart.actors[event.actorIndex]?.queries[event.queryIndex] === "IsOnStageSwitch");
  const [ofGame] = questionsOf(readBfevfl(romfs.readFile(dialogueGamePath("VipRoomGuardSoundLevelAfter"))));
  const ours = questionsOf(readBfevfl(makeSceneDialogueFile(romfs, "KongradeSceneTest", { waitFrames: 360, playsOnce: true })));
  const shapeOf = (event: SwitchEvent | undefined): string[] =>
    event?.parameters?.type === "container" ? event.parameters.entries.map(({ name, value }) => `${name}: ${value.type}`) : [];
  assert.equal(ours.length, 2);
  assert.deepEqual(shapeOf(ofGame), ["StageSwitchName: string"]);
  for (const question of ours) {
    assert.deepEqual(shapeOf(question), shapeOf(ofGame));
    assert.deepEqual(question.cases.map(({ value }) => value).sort(), ofGame?.cases.map(({ value }) => value).sort());
  }
});

testOnGame("the scene's parameter file knows both cameras and names the dialogue", ({ romfs }) => {
  const { root } = readByml(makeSceneParameterFile(romfs, "KongradeSceneTest"));
  assert.ok(root !== null && isBymlHash(root));
  assert.equal(root.entries.get("EvfcPath"), "Work/Event/EventFlow/SimpleNpc/KongradeSceneTest.evfc");
  const cameras = root.entries.get("ObjectCameras");
  assert.ok(isBymlArray(cameras));
  assert.deepEqual(cameras.items, ["Look1", "Look2"]);
});

testOnGame("the scene's camera is a ticket of its character, beside the ticket of the talk; made again, both keep their place", ({ romfs }) => {
  const store = new DataFileStore(romfs);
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
    return float32Of(value) ?? Number.NaN;
  };
  assert.deepEqual(["X", "Y", "Z"].map((axis) => number(["LookAtPos", "CameraParameterValue", "Value", axis])), [4, 5, 6]);
  assert.deepEqual([number(["AngleH", "CameraParameterValue", "Value"]), number(["AngleV"]), number(["Distance"])], [90, 15, 25]);
});

const camera = { lookAt: { X: 1, Y: 2, Z: 3 }, angleH: 90, angleV: 15, distance: 25 };
const npc = {
  operation: "addTalkingNpc",
  map: "RaceLevelStage",
  copyOf: "npc",
  idSeed: "test/npc",
  moveTo: { X: 0, Y: 0, Z: 0 },
  talk: "message",
  line: "Look!",
  scenarios: "all",
};
test("a patch asks for a scene by a conversation, a camera and a wait; what the patcher chooses or cannot mix is refused", () => {
  const read = parseBnzon(racePatchText([{ ...npc, scene: { waitFrames: 360, camera } }])).operations[0];
  assert.ok(read?.operation === "addTalkingNpc");
  assert.deepEqual(read.scene, { waitFrames: 360, playsOnce: false, camera: { lookAt: [1, 2, 3], angleH: 90, angleV: 15, distance: 25 } });
  const refused = (change: JsonObject, reason: RegExp): void => {
    assert.throws(() => parseBnzon(racePatchText([{ ...npc, scene: { waitFrames: 360, camera }, ...change }])), reason);
  };
  refused({ talk: "balloon" }, /only a conversation/);
  refused({ scene: { waitFrames: 0, camera } }, /waitFrames must be/);
  refused({ scene: { waitFrames: 60 } }, /must be an object/);
  refused({ scene: { waitFrames: 60, playsOnce: 1, camera } }, /playsOnce must be/);
  refused({ scene: { waitFrames: 60, camera: { ...camera, distance: 0 } } }, /distance must be/);
  refused({ scene: { waitFrames: 60, camera: { ...camera, angleV: 90 } } }, /angleV must be/);
  refused({ withoutSubActors: ["Pod"] }, /cannot be used with/);
  refused({ set: { UnitConfigName: "Other" } }, /the patcher chooses "UnitConfigName"/);
});
