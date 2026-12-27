/**
 * The banana dialogue recipe (core/patcher/dialogues/bananaDialogue.ts), on a small invented conversation that has the
 * events the recipe uses, and, with the user's game, on the game's own conversation.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { checkEventFlowChart } from "../../core/formats/eventFlow/checkEventFlow.ts";
import { type EventFlowChart, type EventFlowEvent, NO_EVENT } from "../../core/formats/eventFlow/eventFlowTypes.ts";
import { readBfevfl } from "../../core/formats/eventFlow/readBfevfl.ts";
import { writeBfevfl } from "../../core/formats/eventFlow/writeBfevfl.ts";
import { BANANA_DIALOGUE_LINES, makeBananaDialogue, makeBananaDialogueFile } from "../../core/patcher/dialogues/bananaDialogue.ts";
import { testsOnGame } from "../support/gameFiles.ts";

/**
 * A usual conversation: it opens, says one line, and closes. The question that follows must not be in the dialogue of
 * the banana.
 */
function inventedConversation(): EventFlowChart {
  const line = (suffix: string): EventFlowChart["events"][number] => ({
    kind: "action",
    name: "Event5",
    nextEvent: 3,
    actorIndex: 0,
    actionIndex: 1,
    parameters: {
      type: "container",
      entries: [
        { name: "ActorName", value: { type: "string", value: "SimpleNpc" } },
        { name: "MessageLabelSuffix", value: { type: "string", value: suffix } },
        { name: "IsCreateLabelByPlacement", value: { type: "bool", value: true } },
      ],
    },
  });
  return {
    name: "InventedConversation",
    actors: [
      {
        name: "NpcCommon",
        secondaryName: "",
        argumentName: "",
        actions: ["CameraStart", "TalkMessage", "CameraEnd"],
        queries: ["IsOnNpcEventChangeSwitch"],
        parameters: null,
        entryPointIndex: NO_EVENT,
        cutNumber: 0,
      },
      {
        name: "Player",
        secondaryName: "",
        argumentName: "",
        actions: ["PlayerTurnFaceToFace"],
        queries: [],
        parameters: null,
        entryPointIndex: NO_EVENT,
        cutNumber: 0,
      },
    ],
    events: [
      { kind: "action", name: "Event0", nextEvent: 1, actorIndex: 1, actionIndex: 0, parameters: null },
      { kind: "join", name: "Event15", nextEvent: 2 },
      line("TalkMessage"),
      { kind: "action", name: "Event6", nextEvent: 4, actorIndex: 0, actionIndex: 2, parameters: null },
      { kind: "join", name: "Event12", nextEvent: 5 },
      { kind: "switch", name: "Event11", actorIndex: 0, queryIndex: 0, parameters: null, cases: [{ value: 0, event: 2 }] },
    ],
    entryPoints: [{ name: "Talk", mainEvent: 0, subflowEvents: [] }],
  };
}

/**
 * What an event does, written "Actor.Action" or "Actor?Query". The end of the name of its message follows when it says
 * a line.
 */
function describeEvent(chart: EventFlowChart, event: EventFlowEvent): string {
  if (event.kind !== "action" && event.kind !== "switch") {
    return event.kind;
  }
  const actor = chart.actors[event.actorIndex];
  const call = event.kind === "action" ? `${actor?.name}.${actor?.actions[event.actionIndex]}` : `${actor?.name}?${actor?.queries[event.queryIndex]}`;
  const suffix = event.parameters?.type === "container" ? event.parameters.entries.find((entry) => entry.name === "MessageLabelSuffix")?.value : undefined;
  return suffix?.type === "string" ? `${call}(${suffix.value})` : call;
}

/** The events from `start` to the end, or to a switch. After a fork, the events go on where its branches meet. */
function walk(chart: EventFlowChart, start: number): { readonly steps: string[]; readonly last: EventFlowEvent | undefined } {
  const steps: string[] = [];
  let index = start;
  let last: EventFlowEvent | undefined;
  for (let guard = 0; index !== NO_EVENT && guard < chart.events.length; guard++) {
    const event = chart.events[index];
    if (event === undefined) {
      break;
    }
    last = event;
    steps.push(describeEvent(chart, event));
    if (event.kind === "switch") {
      break;
    }
    if (event.kind === "fork") {
      steps.push(...event.branches.map((branch) => `  ${describeEvent(chart, chart.events[branch] ?? event)}`));
      index = event.joinEvent;
    } else {
      index = event.nextEvent;
    }
  }
  return { steps, last };
}

test("the banana dialogue says its offer, asks for the banana, and gives it or says it was given", () => {
  const chart = makeBananaDialogue(inventedConversation(), "Banana");
  checkEventFlowChart(chart);
  const talk = chart.entryPoints.find((entry) => entry.name === "Talk");
  assert.ok(talk !== undefined);
  const opening = walk(chart, talk.mainEvent);
  assert.deepEqual(opening.steps, [
    "Player.PlayerTurnFaceToFace",
    "join",
    `NpcCommon.TalkMessage(${BANANA_DIALOGUE_LINES.offer})`,
    "NpcCommon?IsGetNpcBananamond",
  ]);
  const question = opening.last;
  assert.ok(question?.kind === "switch");
  const [alreadyGiven, given] = question.cases;
  assert.deepEqual(question.cases.map((oneCase) => oneCase.value), [0, 1]);
  assert.ok(alreadyGiven !== undefined && given !== undefined);
  assert.deepEqual(walk(chart, alreadyGiven.event).steps, [`NpcCommon.TalkMessage(${BANANA_DIALOGUE_LINES.alreadyGiven})`, "NpcCommon.CameraEnd", "join"]);
  assert.deepEqual(walk(chart, given.event).steps, [
    `NpcCommon.TalkMessage(${BANANA_DIALOGUE_LINES.given})`,
    "NpcCommon.ActionOneTime",
    "NpcCommon.CameraEnd",
    "fork",
    "  NpcCommon.ActionOneTime",
    "  NpcCommon.NpcGiveBananamond",
    "  NpcCommon.WaitFrames",
    "  Player.PlayerActionOneTime",
    "join",
    "join",
  ]);
});

test("the banana dialogue keeps the base's events, their order and their content, except where it joins them", () => {
  const base = inventedConversation();
  const chart = makeBananaDialogue(base, "Banana");
  base.events.forEach((event, index) => {
    if (event.name === "Event15" || event.name === "Event12") {
      assert.equal(chart.events[index]?.kind, "join");
      return;
    }
    assert.deepEqual(chart.events[index], event, event.name);
  });
  const lastJoin = chart.events[4];
  assert.ok(lastJoin?.kind === "join" && lastJoin.nextEvent === NO_EVENT, "the base's own question is never reached");
  assert.deepEqual(chart.entryPoints, base.entryPoints);
  assert.equal(chart.name, "Banana");
});

test("the lines keep the other settings of the base's line", () => {
  const chart = makeBananaDialogue(inventedConversation(), "Banana");
  const lines = chart.events.filter((event, index) =>
    index >= inventedConversation().events.length && describeEvent(chart, event).startsWith("NpcCommon.TalkMessage"));
  assert.equal(lines.length, 3);
  for (const line of lines) {
    assert.ok(line.kind === "action" && line.parameters?.type === "container");
    assert.deepEqual(line.parameters.entries.map((entry) => entry.name), ["ActorName", "MessageLabelSuffix", "IsCreateLabelByPlacement"]);
  }
});

test("the same base gives the same file", () => {
  assert.deepEqual(writeBfevfl(makeBananaDialogue(inventedConversation(), "Banana")), writeBfevfl(makeBananaDialogue(inventedConversation(), "Banana")));
});

test("a base that is not the conversation the recipe knows is refused with a clear message", () => {
  const base = inventedConversation();
  const renamed = { ...base, events: base.events.map((event) => (event.name === "Event6" ? { ...event, name: "Other" } : event)) };
  assert.throws(() => makeBananaDialogue(renamed, "Banana"), /not the one this recipe knows.*Event6/);
  const withoutPlayer = { ...base, actors: base.actors.map((actor) => (actor.name === "Player" ? { ...actor, name: "Other" } : actor)) };
  assert.throws(() => makeBananaDialogue(withoutPlayer, "Banana"), /no actor "Player"/);
});

testsOnGame("the banana dialogue made from the game's conversation", ({ romfs }) => {
  test("the banana dialogue made from the game's conversation reads back, and gives the banana", () => {
    const bytes = makeBananaDialogueFile(romfs, "KongradeBananaTest");
    const chart = readBfevfl(bytes);
    assert.equal(chart.name, "KongradeBananaTest");
    const talk = chart.entryPoints.find((entry) => entry.name === "Talk");
    assert.ok(talk !== undefined);
    const opening = walk(chart, talk.mainEvent);
    assert.equal(opening.steps.at(-2), `NpcCommon.TalkMessage(${BANANA_DIALOGUE_LINES.offer})`);
    assert.equal(opening.steps.at(-1), "NpcCommon?IsGetNpcBananamond");
    const question = opening.last;
    assert.ok(question?.kind === "switch");
    const given = question.cases.find((oneCase) => oneCase.value === 1);
    assert.ok(given !== undefined);
    assert.ok(walk(chart, given.event).steps.includes("  NpcCommon.NpcGiveBananamond"));
  });
});
