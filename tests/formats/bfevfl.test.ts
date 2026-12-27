/**
 * Checks how the dialogue files (EventFlow) are written and read, on a small invented dialogue. It has every kind of
 * event and every type of setting, and it needs no file of the game.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { HEADER } from "../../core/formats/eventFlow/eventFlowLayout.ts";
import { type EventFlowChart, type EventFlowEvent, NO_EVENT } from "../../core/formats/eventFlow/eventFlowTypes.ts";
import { buildDictionary } from "../../core/formats/eventFlow/nameDictionary.ts";
import { readBfevfl } from "../../core/formats/eventFlow/readBfevfl.ts";
import { writeBfevfl } from "../../core/formats/eventFlow/writeBfevfl.ts";
import { checkPointers, findInDictionary } from "../support/eventFlowFiles.ts";

/** A dialogue with a line, a question with two answers, a fork with another flow in it, and a second entry point. */
function inventedChart(): EventFlowChart {
  return {
    name: "InventedDialogue",
    actors: [
      {
        name: "NpcCommon",
        secondaryName: "",
        argumentName: "",
        actions: ["TalkMessage", "WaitFrames"],
        queries: ["IsGetNpcBananamond"],
        parameters: {
          type: "container",
          entries: [
            { name: "Argument", value: { type: "argument", value: "SomeArgument" } },
            { name: "Count", value: { type: "int", value: -7 } },
            { name: "IsShown", value: { type: "bool", value: true } },
            { name: "Speed", value: { type: "float", value: 1.5 } },
            { name: "Label", value: { type: "string", value: "Some text" } },
            { name: "WideLabel", value: { type: "wstring", value: "Wide text" } },
            { name: "Counts", value: { type: "intArray", value: [1, -2, 3] } },
            { name: "Flags", value: { type: "boolArray", value: [true, false] } },
            { name: "Speeds", value: { type: "floatArray", value: [0.25, -4] } },
            { name: "Labels", value: { type: "stringArray", value: ["one", "two"] } },
            { name: "WideLabels", value: { type: "wstringArray", value: ["three"] } },
            { name: "Target", value: { type: "actor", name: "Player", secondaryName: "" } },
            { name: "Inner", value: { type: "container", entries: [{ name: "Deep", value: { type: "int", value: 42 } }] } },
          ],
        },
        entryPointIndex: NO_EVENT,
        cutNumber: 0,
      },
      {
        name: "Player",
        secondaryName: "",
        argumentName: "",
        actions: ["PlayerActionOneTime"],
        queries: [],
        parameters: null,
        entryPointIndex: NO_EVENT,
        cutNumber: 0,
      },
    ],
    events: [
      {
        kind: "action",
        name: "Event0",
        nextEvent: 1,
        actorIndex: 0,
        actionIndex: 0,
        parameters: { type: "container", entries: [{ name: "Label", value: { type: "string", value: "First" } }] },
      },
      { kind: "switch", name: "Event1", actorIndex: 0, queryIndex: 0, parameters: null, cases: [{ value: 0, event: 2 }, { value: 1, event: 3 }] },
      {
        kind: "action",
        name: "Event2",
        nextEvent: NO_EVENT,
        actorIndex: 0,
        actionIndex: 1,
        parameters: { type: "container", entries: [{ name: "WaitFrames", value: { type: "int", value: 15 } }] },
      },
      { kind: "fork", name: "Event3", joinEvent: 6, branches: [4, 5] },
      { kind: "action", name: "Event4", nextEvent: NO_EVENT, actorIndex: 1, actionIndex: 0, parameters: null },
      { kind: "subflow", name: "Event5", nextEvent: NO_EVENT, parameters: null, flowchartName: "", entryPointName: "Wait" },
      { kind: "join", name: "Event6", nextEvent: NO_EVENT },
    ],
    entryPoints: [
      { name: "Talk", mainEvent: 0, subflowEvents: [] },
      { name: "Wait", mainEvent: 2, subflowEvents: [5] },
    ],
  };
}

/** The dialogue, with other events. */
function withEvents(chart: EventFlowChart, events: readonly EventFlowEvent[]): EventFlowChart {
  return { ...chart, events };
}

test("a written flowchart reads back the same", () => {
  const chart = inventedChart();
  assert.deepEqual(readBfevfl(writeBfevfl(chart)), chart);
});

test("writing the same flowchart twice gives the same bytes", () => {
  assert.deepEqual(writeBfevfl(inventedChart()), writeBfevfl(inventedChart()));
});

test("the file lists its pointers, and they all lead into the file", () => {
  const bytes = writeBfevfl(inventedChart());
  checkPointers(bytes, "the invented dialogue");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(view.getUint32(HEADER.fileSize, true), bytes.length);
});

test("a true boolean is written as the game writes it (0x80000001)", () => {
  const chart: EventFlowChart = {
    ...inventedChart(),
    actors: [
      {
        name: "NpcCommon",
        secondaryName: "",
        argumentName: "",
        actions: ["Show"],
        queries: [],
        parameters: { type: "container", entries: [{ name: "IsShown", value: { type: "bool", value: true } }] },
        entryPointIndex: NO_EVENT,
        cutNumber: 0,
      },
    ],
    events: [{ kind: "action", name: "Event0", nextEvent: NO_EVENT, actorIndex: 0, actionIndex: 0, parameters: null }],
    entryPoints: [{ name: "Talk", mainEvent: 0, subflowEvents: [] }],
  };
  const bytes = writeBfevfl(chart);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const found = Array.from({ length: bytes.length / 4 }, (_, index) => view.getUint32(index * 4, true)).includes(0x80000001);
  assert.ok(found);
});

test("a dictionary finds each of its names, and only them", () => {
  const names = ["Talk", "Wait", "TalkEnd", "A", "B", "SomeLongerEntryName", "Wait2", "talk"];
  const entries = buildDictionary(names);
  assert.equal(entries.length, names.length + 1, "one entry per name, after the root");
  names.forEach((name, index) => assert.equal(findInDictionary(entries, name), index + 1, name));
  assert.equal(findInDictionary(entries, "Missing"), null);
  assert.equal(findInDictionary(buildDictionary([]), "Talk"), null);
});

test("a name twice in a dictionary is refused", () => {
  assert.throws(() => buildDictionary(["Talk", "Wait", "Talk"]), /twice/);
});

test("a file that is not an EventFlow file is refused with a clear message", () => {
  assert.throws(() => readBfevfl(new TextEncoder().encode("NOT AN EVENTFLOW FILE AT ALL, SORRY")), /not an EventFlow/);
});

test("a cut scene (a file with timelines) is refused with a clear message", () => {
  const bytes = writeBfevfl(inventedChart());
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).setUint16(HEADER.timelineCount, 1, true);
  assert.throws(() => readBfevfl(bytes), /cut scene/);
});

test("a cut file is refused with a clear message", () => {
  const bytes = writeBfevfl(inventedChart());
  assert.throws(() => readBfevfl(bytes.slice(0, Math.floor(bytes.length / 2))), /broken/);
});

test("a flowchart that points to a missing event is refused before it is written", () => {
  const chart = inventedChart();
  const broken = withEvents(chart, chart.events.map((event) => (event.kind === "join" ? { ...event, nextEvent: 99 } : event)));
  assert.throws(() => writeBfevfl(broken), /Event6.*event 99/);
});

test("a flowchart that calls an action its actor does not have is refused", () => {
  const chart = inventedChart();
  const broken = withEvents(chart, chart.events.map((event) => (event.kind === "action" && event.name === "Event4" ? { ...event, actionIndex: 3 } : event)));
  assert.throws(() => writeBfevfl(broken), /Event4.*action 3/);
});

test("two entry points with the same name are refused", () => {
  const chart = inventedChart();
  assert.throws(() => writeBfevfl({ ...chart, entryPoints: [...chart.entryPoints, { name: "Talk", mainEvent: 0, subflowEvents: [] }] }), /Talk.*twice/);
});
