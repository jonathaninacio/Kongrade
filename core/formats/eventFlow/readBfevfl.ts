/**
 * Reads a dialogue file of the game (.bfevfl).
 */

import { ByteReader } from "../../binary/ByteReader.ts";
import {
  ACTION_EVENT,
  ACTOR,
  CASE,
  DICTIONARY,
  DICTIONARY_ENTRY,
  DICTIONARY_MAGIC,
  ENTRY_POINT,
  EVENT,
  EVENT_INDEX_SIZE,
  EVENT_KIND,
  FILE_MAGIC,
  FLOWCHART,
  FLOWCHART_MAGIC,
  FORK_EVENT,
  HEADER,
  JOIN_EVENT,
  NUMBER_SIZE,
  PARAMETER,
  PARAMETER_TYPES,
  POINTER_SIZE,
  SUBFLOW_EVENT,
  SWITCH_EVENT,
  TEXT_LENGTH_SIZE,
} from "./eventFlowLayout.ts";
import type { EventFlowActor, EventFlowChart, EventFlowEntryPoint, EventFlowEvent, EventFlowParameter, SwitchEvent } from "./eventFlowTypes.ts";

/** Reads a dialogue. A film of the game, or a broken file, is refused with a clear message. */
export function readBfevfl(bytes: Uint8Array): EventFlowChart {
  try {
    return readFlowchart(new ByteReader(bytes));
  } catch (error: unknown) {
    if (error instanceof RangeError) {
      throw new Error(`This EventFlow file is broken: ${error.message}`);
    }
    throw error;
  }
}

function readFlowchart(file: ByteReader): EventFlowChart {
  if (file.readAscii(0, FILE_MAGIC.length) !== FILE_MAGIC) {
    throw new Error("This is not an EventFlow (BFEVFL) file.");
  }
  if (file.readUint16(HEADER.flowchartCount) !== 1 || file.readUint16(HEADER.timelineCount) !== 0) {
    throw new Error("This EventFlow file is a cut scene (timelines, or several flowcharts): only dialogues are handled.");
  }
  const at = file.readOffset64(file.readOffset64(HEADER.flowchartList));
  if (file.readAscii(at, FLOWCHART_MAGIC.length) !== FLOWCHART_MAGIC) {
    throw new Error("This EventFlow file has no flowchart where its header says.");
  }
  const actors = file.readOffset64(at + FLOWCHART.actors);
  const events = file.readOffset64(at + FLOWCHART.events);
  const entryPoints = file.readOffset64(at + FLOWCHART.entryPoints);
  const entryPointNames = readDictionaryNames(file, file.readOffset64(at + FLOWCHART.entryPointDictionary));
  return {
    name: readTextOf(file, at + FLOWCHART.name),
    actors: readList(actors, file.readUint16(at + FLOWCHART.actorCount), ACTOR.size, (place) => readActor(file, place)),
    events: readList(events, file.readUint16(at + FLOWCHART.eventCount), EVENT.size, (place) => readEvent(file, place)),
    entryPoints: entryPointNames.map((name, index) => readEntryPoint(file, entryPoints + index * ENTRY_POINT.size, name)),
  };
}

/** Reads `count` items of the same size that follow each other. */
function readList<Item>(first: number, count: number, size: number, read: (at: number) => Item): Item[] {
  return Array.from({ length: count }, (_, index) => read(first + index * size));
}

/** The text that the pointer at this place leads to. It is empty when the pointer leads to nothing. */
function readTextOf(file: ByteReader, pointer: number): string {
  const at = file.readOffset64(pointer);
  return at === 0 ? "" : file.readText(at + TEXT_LENGTH_SIZE, file.readUint16(at));
}

function readTexts(file: ByteReader, first: number, count: number): string[] {
  return readList(first, count, POINTER_SIZE, (at) => readTextOf(file, at));
}

function readEventIndexes(file: ByteReader, first: number, count: number): number[] {
  return readList(first, count, EVENT_INDEX_SIZE, (at) => file.readUint16(at));
}

/** The names of a dictionary, in their order. The first entry of a dictionary has no name. */
function readDictionaryNames(file: ByteReader, at: number): string[] {
  if (at === 0) {
    return [];
  }
  if (file.readAscii(at, DICTIONARY_MAGIC.length) !== DICTIONARY_MAGIC) {
    throw new Error(`no dictionary at offset ${at}`);
  }
  const firstName = at + DICTIONARY.size + DICTIONARY_ENTRY.size;
  return readList(firstName, file.readUint32(at + DICTIONARY.nameCount), DICTIONARY_ENTRY.size, (entry) => readTextOf(file, entry + DICTIONARY_ENTRY.name));
}

/** The setting that the pointer at this place leads to. It is null when the pointer leads to nothing. */
function readParameterOf(file: ByteReader, pointer: number): EventFlowParameter | null {
  const at = file.readOffset64(pointer);
  return at === 0 ? null : readParameter(file, at);
}

function readParameter(file: ByteReader, at: number): EventFlowParameter {
  const typeNumber = file.readUint8(at + PARAMETER.type);
  const type = PARAMETER_TYPES[typeNumber];
  const count = file.readUint16(at + PARAMETER.count);
  const value = at + PARAMETER.size;
  if (type === undefined) {
    throw new Error(`unknown parameter type ${typeNumber}`);
  }
  switch (type) {
    case "container":
      return { type, entries: readContainer(file, at) };
    case "argument":
    case "string":
    case "wstring":
      return { type, value: readTextOf(file, value) };
    case "int":
      return { type, value: file.readInt32(value) };
    case "bool":
      return { type, value: file.readUint32(value) !== 0 };
    case "float":
      return { type, value: file.readFloat32(value) };
    case "intArray":
      return { type, value: readList(value, count, NUMBER_SIZE, (place) => file.readInt32(place)) };
    case "boolArray":
      return { type, value: readList(value, count, NUMBER_SIZE, (place) => file.readUint32(place) !== 0) };
    case "floatArray":
      return { type, value: readList(value, count, NUMBER_SIZE, (place) => file.readFloat32(place)) };
    case "stringArray":
    case "wstringArray":
      return { type, value: readTexts(file, value, count) };
    case "actor":
      return { type, name: readTextOf(file, value), secondaryName: readTextOf(file, value + POINTER_SIZE) };
  }
}

function readContainer(file: ByteReader, at: number): Extract<EventFlowParameter, { type: "container" }>["entries"] {
  const names = readDictionaryNames(file, file.readOffset64(at + PARAMETER.dictionary));
  return names.map((name, index) => {
    const value = readParameterOf(file, at + PARAMETER.size + index * POINTER_SIZE);
    if (value === null) {
      throw new Error(`the parameter "${name}" has no value`);
    }
    return { name, value };
  });
}

function readActor(file: ByteReader, at: number): EventFlowActor {
  return {
    name: readTextOf(file, at + ACTOR.name),
    secondaryName: readTextOf(file, at + ACTOR.secondaryName),
    argumentName: readTextOf(file, at + ACTOR.argumentName),
    actions: readTexts(file, file.readOffset64(at + ACTOR.actions), file.readUint16(at + ACTOR.actionCount)),
    queries: readTexts(file, file.readOffset64(at + ACTOR.queries), file.readUint16(at + ACTOR.queryCount)),
    parameters: readParameterOf(file, at + ACTOR.parameters),
    entryPointIndex: file.readUint16(at + ACTOR.entryPointIndex),
    cutNumber: file.readUint16(at + ACTOR.cutNumber),
  };
}

function readEvent(file: ByteReader, at: number): EventFlowEvent {
  const name = readTextOf(file, at + EVENT.name);
  const kind = file.readUint8(at + EVENT.kind);
  switch (kind) {
    case EVENT_KIND.action:
      return {
        kind: "action",
        name,
        nextEvent: file.readUint16(at + ACTION_EVENT.nextEvent),
        actorIndex: file.readUint16(at + ACTION_EVENT.actor),
        actionIndex: file.readUint16(at + ACTION_EVENT.action),
        parameters: readParameterOf(file, at + ACTION_EVENT.parameters),
      };
    case EVENT_KIND.switch:
      return {
        kind: "switch",
        name,
        actorIndex: file.readUint16(at + SWITCH_EVENT.actor),
        queryIndex: file.readUint16(at + SWITCH_EVENT.query),
        parameters: readParameterOf(file, at + SWITCH_EVENT.parameters),
        cases: readCases(file, at),
      };
    case EVENT_KIND.fork:
      return {
        kind: "fork",
        name,
        joinEvent: file.readUint16(at + FORK_EVENT.joinEvent),
        branches: readEventIndexes(file, file.readOffset64(at + FORK_EVENT.branches), file.readUint16(at + FORK_EVENT.branchCount)),
      };
    case EVENT_KIND.join:
      return { kind: "join", name, nextEvent: file.readUint16(at + JOIN_EVENT.nextEvent) };
    case EVENT_KIND.subflow:
      return {
        kind: "subflow",
        name,
        nextEvent: file.readUint16(at + SUBFLOW_EVENT.nextEvent),
        parameters: readParameterOf(file, at + SUBFLOW_EVENT.parameters),
        flowchartName: readTextOf(file, at + SUBFLOW_EVENT.flowchartName),
        entryPointName: readTextOf(file, at + SUBFLOW_EVENT.entryPointName),
      };
    default:
      throw new Error(`the event "${name}" has an unknown type ${kind}`);
  }
}

function readCases(file: ByteReader, event: number): SwitchEvent["cases"] {
  const first = file.readOffset64(event + SWITCH_EVENT.cases);
  return readList(first, file.readUint16(event + SWITCH_EVENT.caseCount), CASE.size, (at) => ({
    value: file.readUint32(at + CASE.value),
    event: file.readUint16(at + CASE.event),
  }));
}

function readEntryPoint(file: ByteReader, at: number, name: string): EventFlowEntryPoint {
  if (file.readOffset64(at + ENTRY_POINT.variableDictionary) !== 0 || file.readUint16(at + ENTRY_POINT.variableCount) !== 0) {
    throw new Error(`the entry point "${name}" has variables, which are not handled`);
  }
  return {
    name,
    mainEvent: file.readUint16(at + ENTRY_POINT.mainEvent),
    subflowEvents: readEventIndexes(file, file.readOffset64(at + ENTRY_POINT.subflowEvents), file.readUint16(at + ENTRY_POINT.subflowEventCount)),
  };
}
