/**
 * BFEVFL: the game's EventFlow files (`Event/EventFlow/<name>.bfevfl`, version 3), the small programs that run an
 * NPC's dialogue. This file reads and writes them, so that the patcher can make an NPC's dialogue on the player's
 * computer.
 *
 * An EventFlow file holds one flowchart 🔠: a graph of events 🔠 that start at entry points 🔠 ("Talk" when DK talks
 * to the NPC). Each event uses an actor 🔠: an action does something, a switch asks a query and its answer chooses
 * the next event. A fork runs several branches at once until their join; a subflow runs another entry point.
 *
 * Layout (little-endian). Pointers are 8-byte offsets from the start of the file; a string is its length (2 bytes),
 * its UTF-8 bytes and a zero byte. Every non-zero pointer is listed in the relocation table ("RELT", at the end), as
 * the game expects.
 *   - Header (0x48 bytes): "BFEVFL\0\0", version 3, byte order mark FF FE, the offset of the file's name characters,
 *     the offset of the first block, of the relocation table, the file size, the flowchart count (always 1 here) and
 *     the timeline count (always 0 here: files with timelines are cut scenes, which are not handled), then pointers to
 *     the flowchart list and its dictionary, and to the timeline list and its dictionary.
 *   - Flowchart ("EVFL", 0x48 bytes): the offset of the string block from it, the counts (actors, actions, queries,
 *     events, entry points), its name, then pointers to its actors, events, entry point dictionary and entry points.
 *   - Actor (0x38 bytes), event (0x28 bytes), entry point (0x20 bytes): see the field tables below.
 *   - Parameters: a container of named values (a dictionary of names, then one pointer per value); each value has a
 *     16-byte header (type, count, dictionary pointer) followed by its data.
 *   - Dictionaries ("DIC "): core/formats/bfevflDictionary.ts.
 *   - String block ("STR "): every string once.
 *
 * Writing what was read gives the same flowchart, but not the same bytes: the game orders its strings in another way,
 * and lists a few zero pointers in its relocation table. Neither changes what the game reads.
 */

import {
  buildDictionary,
  DICTIONARY_ENTRIES_OFFSET,
  DICTIONARY_ENTRY_SIZE,
} from "./bfevflDictionary.ts";

/** The value of an event field that points to no event (the end of a branch). */
export const NO_EVENT = 0xffff;

/** A parameter of an actor or an event. */
export type EventFlowParameter =
  | { readonly type: "argument"; readonly value: string }
  | { readonly type: "container"; readonly entries: readonly EventFlowParameterEntry[] }
  | { readonly type: "int"; readonly value: number }
  | { readonly type: "bool"; readonly value: boolean }
  | { readonly type: "float"; readonly value: number }
  | { readonly type: "string"; readonly value: string }
  | { readonly type: "wstring"; readonly value: string }
  | { readonly type: "intArray"; readonly value: readonly number[] }
  | { readonly type: "boolArray"; readonly value: readonly boolean[] }
  | { readonly type: "floatArray"; readonly value: readonly number[] }
  | { readonly type: "stringArray"; readonly value: readonly string[] }
  | { readonly type: "wstringArray"; readonly value: readonly string[] }
  | { readonly type: "actor"; readonly name: string; readonly secondaryName: string };

/** One named value of a parameter container. */
export interface EventFlowParameterEntry {
  readonly name: string;
  readonly value: EventFlowParameter;
}

/** An actor: what the events use ("NpcCommon", "Player"…), with the actions and queries the flowchart calls. */
export interface EventFlowActor {
  readonly name: string;
  readonly secondaryName: string;
  readonly argumentName: string;
  readonly actions: readonly string[];
  readonly queries: readonly string[];
  readonly parameters: EventFlowParameter | null;
  readonly entryPointIndex: number;
  readonly cutNumber: number;
}

/** A switch case: the answer of the query, and the event that follows it. */
export interface EventFlowCase {
  readonly value: number;
  readonly event: number;
}

/** An event. Event fields are indexes in the flowchart's events, or NO_EVENT. */
export type EventFlowEvent =
  | {
      readonly kind: "action";
      readonly name: string;
      readonly nextEvent: number;
      readonly actorIndex: number;
      readonly actionIndex: number;
      readonly parameters: EventFlowParameter | null;
    }
  | {
      readonly kind: "switch";
      readonly name: string;
      readonly actorIndex: number;
      readonly queryIndex: number;
      readonly parameters: EventFlowParameter | null;
      readonly cases: readonly EventFlowCase[];
    }
  | { readonly kind: "fork"; readonly name: string; readonly joinEvent: number; readonly branches: readonly number[] }
  | { readonly kind: "join"; readonly name: string; readonly nextEvent: number }
  | {
      readonly kind: "subflow";
      readonly name: string;
      readonly nextEvent: number;
      readonly parameters: EventFlowParameter | null;
      /** The file of the entry point; "" for the same file. */
      readonly flowchartName: string;
      readonly entryPointName: string;
    };

/** An entry point: where the game starts ("Talk", "Wait"…), and the subflow events it uses. */
export interface EventFlowEntryPoint {
  readonly name: string;
  readonly mainEvent: number;
  readonly subflowEvents: readonly number[];
}

/** The flowchart of an EventFlow file. */
export interface EventFlowChart {
  readonly name: string;
  readonly actors: readonly EventFlowActor[];
  readonly events: readonly EventFlowEvent[];
  readonly entryPoints: readonly EventFlowEntryPoint[];
}

// ---------- the layout ----------

const FILE_MAGIC = "BFEVFL\0\0";
/** The version bytes, the byte order mark FF FE (little-endian) and the alignment exponent of the game's files. */
const VERSION_AND_BYTE_ORDER = [0, 3, 0, 0, 0xff, 0xfe, 3, 0];
const FLOWCHART_MAGIC = "EVFL";
const DICTIONARY_MAGIC = "DIC ";
const STRING_BLOCK_MAGIC = "STR ";
const RELOCATION_MAGIC = "RELT";
/** A true boolean, as the game writes it (any non-zero value reads as true). */
const BOOLEAN_TRUE = 0x80000001;
const POINTER_SIZE = 8;
/** Blocks start on 8 bytes, strings on 2 bytes. */
const BLOCK_ALIGNMENT = 8;
const STRING_ALIGNMENT = 2;
/** The size of a string's length field. */
const STRING_LENGTH_SIZE = 2;
/** The largest count or index that fits in the 2-byte fields. */
const MAXIMUM_COUNT = 0xfffe;

const HEADER = {
  size: 0x48,
  versionAndByteOrder: 0x08,
  fileNameOffset: 0x10,
  firstBlockOffset: 0x16,
  relocationTableOffset: 0x18,
  fileSize: 0x1c,
  flowchartCount: 0x20,
  timelineCount: 0x22,
  flowchartList: 0x28,
  flowchartDictionary: 0x30,
  timelineList: 0x38,
  timelineDictionary: 0x40,
} as const;

const FLOWCHART = {
  size: 0x48,
  stringBlockDistance: 0x04,
  actorCount: 0x10,
  actionCount: 0x12,
  queryCount: 0x14,
  eventCount: 0x16,
  entryPointCount: 0x18,
  name: 0x20,
  actors: 0x28,
  events: 0x30,
  entryPointDictionary: 0x38,
  entryPoints: 0x40,
} as const;

const ACTOR = {
  size: 0x38,
  name: 0x00,
  secondaryName: 0x08,
  argumentName: 0x10,
  actions: 0x18,
  queries: 0x20,
  parameters: 0x28,
  actionCount: 0x30,
  queryCount: 0x32,
  entryPointIndex: 0x34,
  cutNumber: 0x36,
} as const;

/** An event: its name and type, then fields whose meaning depends on the type (see EVENT_TYPE). */
const EVENT = {
  size: 0x28,
  name: 0x00,
  type: 0x08,
  /** action, join, subflow: the next event; switch: the case count; fork: the branch count. */
  countOrNext: 0x0a,
  /** action, switch: the actor; fork: the join event. */
  actorOrJoin: 0x0c,
  /** action: the action; switch: the query. */
  actionOrQuery: 0x0e,
  /** action, switch, subflow: the parameters; fork: the branches. */
  parametersOrBranches: 0x10,
  /** switch: the cases; subflow: the file name. */
  casesOrFlowchartName: 0x18,
  /** subflow: the entry point name. */
  entryPointName: 0x20,
} as const;

const EVENT_TYPE = { action: 0, switch: 1, fork: 2, join: 3, subflow: 4 } as const;

/** A switch case as stored: the value (4 bytes), the event (2 bytes), 2 bytes of padding. */
const CASE = { size: 8, value: 0, event: 4 } as const;

const ENTRY_POINT = {
  size: 0x20,
  subflowEvents: 0x00,
  variableDictionary: 0x08,
  variables: 0x10,
  subflowEventCount: 0x18,
  variableCount: 0x1a,
  mainEvent: 0x1c,
} as const;

/** A parameter value: its type (1 byte), its count (2 bytes at 2), its dictionary (containers), its data at 0x10. */
const PARAMETER = { headerSize: 0x10, type: 0x00, count: 0x02, dictionary: 0x08 } as const;

/** The parameter types, by their number in the file. */
const PARAMETER_TYPES = [
  "argument", "container", "int", "bool", "float", "string", "wstring",
  "intArray", "boolArray", "floatArray", "stringArray", "wstringArray", "actor",
] as const satisfies readonly EventFlowParameter["type"][];

/** The size of one value of the 4-byte types (int, bool, float and their arrays). */
const NUMBER_SIZE = 4;
/** An actor parameter: two string pointers. */
const ACTOR_PARAMETER_SIZE = 2 * POINTER_SIZE;

/** The relocation table: header, one section, then entries (a base offset and a mask of the 32 pointers after it). */
const RELOCATION = {
  headerSize: 0x10,
  ownOffset: 0x04,
  sectionCount: 0x08,
  sectionSize: 0x18,
  sectionDataSize: 0x0c,
  sectionFirstEntry: 0x10,
  sectionEntryCount: 0x14,
  entrySize: 8,
  entryMask: 4,
  pointersPerEntry: 32,
} as const;

/** The string block's header: its magic, then the string count (the empty string left out) at 0x10. */
const STRING_BLOCK = { headerSize: 0x14, stringCount: 0x10 } as const;

// ---------- reading ----------

const decoder = new TextDecoder("utf-8", { fatal: true });

/** Reads the fields of a file; every read past its end throws a clear message. */
class FileReader {
  private readonly bytes: Uint8Array;
  private readonly view: DataView;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  byte(at: number): number {
    return this.view.getUint8(at);
  }

  uint16(at: number): number {
    return this.view.getUint16(at, true);
  }

  uint32(at: number): number {
    return this.view.getUint32(at, true);
  }

  int32(at: number): number {
    return this.view.getInt32(at, true);
  }

  float32(at: number): number {
    return this.view.getFloat32(at, true);
  }

  pointer(at: number): number {
    const value = this.view.getBigUint64(at, true);
    if (value >= BigInt(this.bytes.length)) {
      throw new RangeError(`a pointer at 0x${at.toString(16)} goes past the end of the file`);
    }
    return Number(value);
  }

  text(at: number, length: number): string {
    if (at + length > this.bytes.length) {
      throw new RangeError(`text at 0x${at.toString(16)} goes past the end of the file`);
    }
    return String.fromCharCode(...this.bytes.subarray(at, at + length));
  }

  /** The string a pointer at `at` points to; "" for a zero pointer. */
  stringAt(at: number): string {
    const target = this.pointer(at);
    if (target === 0) {
      return "";
    }
    const length = this.uint16(target);
    const start = target + STRING_LENGTH_SIZE;
    if (start + length > this.bytes.length) {
      throw new RangeError(`a string at 0x${target.toString(16)} goes past the end of the file`);
    }
    return decoder.decode(this.bytes.subarray(start, start + length));
  }
}

function readDictionaryNames(file: FileReader, at: number): string[] {
  if (at === 0) {
    return [];
  }
  if (file.text(at, DICTIONARY_MAGIC.length) !== DICTIONARY_MAGIC) {
    throw new Error(`no dictionary at 0x${at.toString(16)}`);
  }
  const count = file.uint32(at + DICTIONARY_MAGIC.length);
  // Entry 0 is the root: the names are in the entries after it, their pointer at +8.
  return Array.from({ length: count }, (_, index) =>
    file.stringAt(at + DICTIONARY_ENTRIES_OFFSET + (index + 1) * DICTIONARY_ENTRY_SIZE + POINTER_SIZE),
  );
}

function readParameter(file: FileReader, at: number): EventFlowParameter | null {
  if (at === 0) {
    return null;
  }
  const typeNumber = file.byte(at + PARAMETER.type);
  const type = PARAMETER_TYPES[typeNumber];
  const count = file.uint16(at + PARAMETER.count);
  const data = at + PARAMETER.headerSize;
  const numbers = <T>(read: (offset: number) => T): T[] => Array.from({ length: count }, (_, index) => read(data + index * NUMBER_SIZE));
  const strings = (): string[] => Array.from({ length: count }, (_, index) => file.stringAt(data + index * POINTER_SIZE));
  switch (type) {
    case "argument":
    case "string":
    case "wstring":
      return { type, value: file.stringAt(data) };
    case "container": {
      const names = readDictionaryNames(file, file.pointer(at + PARAMETER.dictionary));
      return {
        type,
        entries: names.map((name, index) => {
          const value = readParameter(file, file.pointer(data + index * POINTER_SIZE));
          if (value === null) {
            throw new Error(`the parameter "${name}" has no value`);
          }
          return { name, value };
        }),
      };
    }
    case "int":
      return { type, value: file.int32(data) };
    case "bool":
      return { type, value: file.uint32(data) !== 0 };
    case "float":
      return { type, value: file.float32(data) };
    case "intArray":
      return { type, value: numbers((offset) => file.int32(offset)) };
    case "boolArray":
      return { type, value: numbers((offset) => file.uint32(offset) !== 0) };
    case "floatArray":
      return { type, value: numbers((offset) => file.float32(offset)) };
    case "stringArray":
    case "wstringArray":
      return { type, value: strings() };
    case "actor":
      return { type, name: file.stringAt(data), secondaryName: file.stringAt(data + POINTER_SIZE) };
  }
  throw new Error(`unknown parameter type ${typeNumber}`);
}

function readNames(file: FileReader, arrayAt: number, count: number): string[] {
  return Array.from({ length: count }, (_, index) => file.stringAt(arrayAt + index * POINTER_SIZE));
}

function readActor(file: FileReader, at: number): EventFlowActor {
  return {
    name: file.stringAt(at + ACTOR.name),
    secondaryName: file.stringAt(at + ACTOR.secondaryName),
    argumentName: file.stringAt(at + ACTOR.argumentName),
    actions: readNames(file, file.pointer(at + ACTOR.actions), file.uint16(at + ACTOR.actionCount)),
    queries: readNames(file, file.pointer(at + ACTOR.queries), file.uint16(at + ACTOR.queryCount)),
    parameters: readParameter(file, file.pointer(at + ACTOR.parameters)),
    entryPointIndex: file.uint16(at + ACTOR.entryPointIndex),
    cutNumber: file.uint16(at + ACTOR.cutNumber),
  };
}

function readEvent(file: FileReader, at: number): EventFlowEvent {
  const name = file.stringAt(at + EVENT.name);
  const type = file.byte(at + EVENT.type);
  const countOrNext = file.uint16(at + EVENT.countOrNext);
  switch (type) {
    case EVENT_TYPE.action:
      return {
        kind: "action",
        name,
        nextEvent: countOrNext,
        actorIndex: file.uint16(at + EVENT.actorOrJoin),
        actionIndex: file.uint16(at + EVENT.actionOrQuery),
        parameters: readParameter(file, file.pointer(at + EVENT.parametersOrBranches)),
      };
    case EVENT_TYPE.switch: {
      const casesAt = file.pointer(at + EVENT.casesOrFlowchartName);
      return {
        kind: "switch",
        name,
        actorIndex: file.uint16(at + EVENT.actorOrJoin),
        queryIndex: file.uint16(at + EVENT.actionOrQuery),
        parameters: readParameter(file, file.pointer(at + EVENT.parametersOrBranches)),
        cases: Array.from({ length: countOrNext }, (_, index) => ({
          value: file.uint32(casesAt + index * CASE.size + CASE.value),
          event: file.uint16(casesAt + index * CASE.size + CASE.event),
        })),
      };
    }
    case EVENT_TYPE.fork: {
      const branchesAt = file.pointer(at + EVENT.parametersOrBranches);
      return {
        kind: "fork",
        name,
        joinEvent: file.uint16(at + EVENT.actorOrJoin),
        branches: Array.from({ length: countOrNext }, (_, index) => file.uint16(branchesAt + index * 2)),
      };
    }
    case EVENT_TYPE.join:
      return { kind: "join", name, nextEvent: countOrNext };
    case EVENT_TYPE.subflow:
      return {
        kind: "subflow",
        name,
        nextEvent: countOrNext,
        parameters: readParameter(file, file.pointer(at + EVENT.parametersOrBranches)),
        flowchartName: file.stringAt(at + EVENT.casesOrFlowchartName),
        entryPointName: file.stringAt(at + EVENT.entryPointName),
      };
    default:
      throw new Error(`the event "${name}" has an unknown type ${type}`);
  }
}

function readEntryPoint(file: FileReader, at: number, name: string): EventFlowEntryPoint {
  if (file.pointer(at + ENTRY_POINT.variableDictionary) !== 0 || file.uint16(at + ENTRY_POINT.variableCount) !== 0) {
    throw new Error(`the entry point "${name}" has variables, which are not handled`);
  }
  const subflowEventsAt = file.pointer(at + ENTRY_POINT.subflowEvents);
  return {
    name,
    mainEvent: file.uint16(at + ENTRY_POINT.mainEvent),
    subflowEvents: Array.from({ length: file.uint16(at + ENTRY_POINT.subflowEventCount) }, (_, index) =>
      file.uint16(subflowEventsAt + index * 2),
    ),
  };
}

function readFlowchart(file: FileReader): EventFlowChart {
  if (file.text(0, FILE_MAGIC.length) !== FILE_MAGIC) {
    throw new Error("This is not an EventFlow (BFEVFL) file.");
  }
  if (file.uint16(HEADER.flowchartCount) !== 1 || file.uint16(HEADER.timelineCount) !== 0) {
    throw new Error("This EventFlow file is a cut scene (timelines, or several flowcharts): only dialogues are handled.");
  }
  const at = file.pointer(file.pointer(HEADER.flowchartList));
  if (file.text(at, FLOWCHART_MAGIC.length) !== FLOWCHART_MAGIC) {
    throw new Error("This EventFlow file has no flowchart where its header says.");
  }
  const actorsAt = file.pointer(at + FLOWCHART.actors);
  const eventsAt = file.pointer(at + FLOWCHART.events);
  const entryPointsAt = file.pointer(at + FLOWCHART.entryPoints);
  return {
    name: file.stringAt(at + FLOWCHART.name),
    actors: Array.from({ length: file.uint16(at + FLOWCHART.actorCount) }, (_, index) => readActor(file, actorsAt + index * ACTOR.size)),
    events: Array.from({ length: file.uint16(at + FLOWCHART.eventCount) }, (_, index) => readEvent(file, eventsAt + index * EVENT.size)),
    entryPoints: readDictionaryNames(file, file.pointer(at + FLOWCHART.entryPointDictionary)).map((name, index) =>
      readEntryPoint(file, entryPointsAt + index * ENTRY_POINT.size, name),
    ),
  };
}

/** Reads the flowchart of an EventFlow file. A cut scene or a broken file is refused with a clear message. */
export function readBfevfl(bytes: Uint8Array): EventFlowChart {
  try {
    return readFlowchart(new FileReader(bytes));
  } catch (error) {
    if (error instanceof RangeError) {
      throw new Error(`This EventFlow file is broken: ${error.message}.`);
    }
    throw error;
  }
}

/** The offsets of the pointer fields that the relocation table of a file lists (to check a written file). */
export function readRelocatedPointerOffsets(bytes: Uint8Array): number[] {
  const file = new FileReader(bytes);
  const table = file.uint32(HEADER.relocationTableOffset);
  if (file.text(table, RELOCATION_MAGIC.length) !== RELOCATION_MAGIC) {
    throw new Error("This EventFlow file has no relocation table where its header says.");
  }
  const sectionCount = file.uint32(table + RELOCATION.sectionCount);
  const entriesAt = table + RELOCATION.headerSize + sectionCount * RELOCATION.sectionSize;
  const offsets: number[] = [];
  for (let section = 0; section < sectionCount; section++) {
    const sectionAt = table + RELOCATION.headerSize + section * RELOCATION.sectionSize;
    const first = file.uint32(sectionAt + RELOCATION.sectionFirstEntry);
    const count = file.uint32(sectionAt + RELOCATION.sectionEntryCount);
    for (let entry = first; entry < first + count; entry++) {
      const base = file.uint32(entriesAt + entry * RELOCATION.entrySize);
      const mask = file.uint32(entriesAt + entry * RELOCATION.entrySize + RELOCATION.entryMask);
      for (let bit = 0; bit < RELOCATION.pointersPerEntry; bit++) {
        if (((mask >>> bit) & 1) === 1) {
          offsets.push(base + bit * POINTER_SIZE);
        }
      }
    }
  }
  return offsets;
}

// ---------- checking a flowchart before it is written ----------

function checkCount(count: number, what: string): void {
  if (count > MAXIMUM_COUNT) {
    throw new Error(`The flowchart has too many ${what} (${count}; at most ${MAXIMUM_COUNT}).`);
  }
}

function checkUniqueNames(names: readonly string[], what: string): void {
  const seen = new Set<string>();
  for (const name of names) {
    if (seen.has(name)) {
      throw new Error(`The name "${name}" is used twice in ${what}.`);
    }
    seen.add(name);
  }
}

function checkParameter(parameter: EventFlowParameter | null, where: string): void {
  if (parameter === null || parameter.type !== "container") {
    return;
  }
  checkCount(parameter.entries.length, `values in the parameters of ${where}`);
  checkUniqueNames(parameter.entries.map((entry) => entry.name), `the parameters of ${where}`);
  for (const entry of parameter.entries) {
    checkParameter(entry.value, where);
  }
}

/**
 * Checks that a flowchart can be written and run: every index points to something that exists, names are unique
 * where the file needs them to be, counts fit in their fields. Throws a clear message for the first problem.
 */
export function checkEventFlowChart(chart: EventFlowChart): void {
  checkCount(chart.actors.length, "actors");
  checkCount(chart.events.length, "events");
  checkCount(chart.entryPoints.length, "entry points");
  checkUniqueNames(chart.entryPoints.map((entry) => entry.name), "the entry points");
  const eventCount = chart.events.length;
  const checkEvent = (index: number, where: string, mayBeNone: boolean): void => {
    if (mayBeNone && index === NO_EVENT) {
      return;
    }
    if (!Number.isInteger(index) || index < 0 || index >= eventCount) {
      throw new Error(`${where} points to event ${index}, which does not exist.`);
    }
  };
  const actorOf = (index: number, where: string): EventFlowActor => {
    const actor = chart.actors[index];
    if (actor === undefined) {
      throw new Error(`${where} uses actor ${index}, which does not exist.`);
    }
    return actor;
  };
  chart.actors.forEach((actor) => checkParameter(actor.parameters, `the actor "${actor.name}"`));
  for (const event of chart.events) {
    const where = `The event "${event.name}"`;
    switch (event.kind) {
      case "action":
        if (event.actionIndex >= actorOf(event.actorIndex, where).actions.length) {
          throw new Error(`${where} calls action ${event.actionIndex}, which its actor does not have.`);
        }
        checkEvent(event.nextEvent, where, true);
        checkParameter(event.parameters, where);
        break;
      case "switch":
        if (event.queryIndex >= actorOf(event.actorIndex, where).queries.length) {
          throw new Error(`${where} asks query ${event.queryIndex}, which its actor does not have.`);
        }
        event.cases.forEach((oneCase) => checkEvent(oneCase.event, `${where} (case ${oneCase.value})`, true));
        checkParameter(event.parameters, where);
        break;
      case "fork":
        checkEvent(event.joinEvent, where, false);
        event.branches.forEach((branch) => checkEvent(branch, where, false));
        break;
      case "join":
        checkEvent(event.nextEvent, where, true);
        break;
      case "subflow":
        checkEvent(event.nextEvent, where, true);
        checkParameter(event.parameters, where);
        break;
    }
  }
  for (const entry of chart.entryPoints) {
    checkEvent(entry.mainEvent, `The entry point "${entry.name}"`, true);
    entry.subflowEvents.forEach((index) => checkEvent(index, `The entry point "${entry.name}"`, false));
  }
}

// ---------- writing ----------

/** Where a pointer field points; known only once everything is written. */
type PointerTarget = () => number;

const NULL_POINTER: PointerTarget = () => 0;
const INITIAL_BUFFER_SIZE = 1 << 16;
const encoder = new TextEncoder();

/** A buffer that grows as blocks are added, with pointer fields filled at the end. */
class GrowingBuffer {
  bytes = new Uint8Array(INITIAL_BUFFER_SIZE);
  private view = new DataView(this.bytes.buffer);
  size = 0;
  /** The pointer fields: where each one is, and what it points to. */
  readonly pointers: { readonly at: number; readonly target: PointerTarget }[] = [];

  private makeRoom(length: number): void {
    if (this.size + length <= this.bytes.length) {
      return;
    }
    let capacity = this.bytes.length;
    while (capacity < this.size + length) {
      capacity *= 2;
    }
    const larger = new Uint8Array(capacity);
    larger.set(this.bytes);
    this.bytes = larger;
    this.view = new DataView(larger.buffer);
  }

  align(alignment: number): void {
    const padding = (alignment - (this.size % alignment)) % alignment;
    this.reserve(padding);
  }

  /** Adds `length` zero bytes at the end; their offset. */
  reserve(length: number): number {
    this.makeRoom(length);
    const at = this.size;
    this.size += length;
    return at;
  }

  setBytes(at: number, bytes: Uint8Array | readonly number[]): void {
    this.bytes.set(bytes, at);
  }

  setByte(at: number, value: number): void {
    this.view.setUint8(at, value);
  }

  setUint16(at: number, value: number): void {
    this.view.setUint16(at, value, true);
  }

  setUint32(at: number, value: number): void {
    this.view.setUint32(at, value >>> 0, true);
  }

  setInt32(at: number, value: number): void {
    this.view.setInt32(at, value, true);
  }

  setFloat32(at: number, value: number): void {
    this.view.setFloat32(at, value, true);
  }

  setPointer(at: number, target: PointerTarget): void {
    this.pointers.push({ at, target });
  }

  /** Fills every pointer field; the offsets of the non-zero ones, sorted. */
  resolvePointers(): number[] {
    const filled: number[] = [];
    for (const pointer of this.pointers) {
      const target = pointer.target();
      this.view.setBigUint64(pointer.at, BigInt(target), true);
      if (target !== 0) {
        filled.push(pointer.at);
      }
    }
    return filled.sort((first, second) => first - second);
  }
}

/**
 * Writes the blocks of one flowchart. The main tables come first; arrays, parameters and their dictionaries are
 * written after them, in the order they were asked for ("deferred"), then the string block and the relocation table.
 */
class FlowchartWriter {
  private readonly output = new GrowingBuffer();
  /** Each string once, in the order first asked for; its offset once the string block is written. */
  private readonly stringOffsets = new Map<string, number>();
  private readonly deferredWrites: (() => void)[] = [];

  constructor() {
    this.stringPointer("");
  }

  /** A pointer to a string of the string block. */
  private stringPointer(value: string): PointerTarget {
    if (!this.stringOffsets.has(value)) {
      this.stringOffsets.set(value, -1);
    }
    return () => {
      const offset = this.stringOffsets.get(value);
      if (offset === undefined || offset < 0) {
        throw new Error(`The string "${value}" was not written.`);
      }
      return offset;
    };
  }

  /** A block written later, after the main tables; a pointer to it. */
  private deferred(write: () => number): PointerTarget {
    let offset = -1;
    this.deferredWrites.push(() => {
      offset = write();
    });
    return () => {
      if (offset < 0) {
        throw new Error("A block of the EventFlow file was not written.");
      }
      return offset;
    };
  }

  private writeDictionary(names: readonly string[]): number {
    const output = this.output;
    output.align(BLOCK_ALIGNMENT);
    const entries = buildDictionary(names);
    const at = output.reserve(DICTIONARY_ENTRIES_OFFSET + entries.length * DICTIONARY_ENTRY_SIZE);
    output.setBytes(at, encoder.encode(DICTIONARY_MAGIC));
    output.setUint32(at + DICTIONARY_MAGIC.length, names.length);
    entries.forEach((entry, index) => {
      const entryAt = at + DICTIONARY_ENTRIES_OFFSET + index * DICTIONARY_ENTRY_SIZE;
      output.setInt32(entryAt, entry.bit);
      output.setUint16(entryAt + 4, entry.left);
      output.setUint16(entryAt + 6, entry.right);
      output.setPointer(entryAt + POINTER_SIZE, this.stringPointer(entry.name));
    });
    return at;
  }

  private writeNumbers<T>(values: readonly T[], write: (at: number, value: T) => void): void {
    const at = this.output.reserve(values.length * NUMBER_SIZE);
    values.forEach((value, index) => write(at + index * NUMBER_SIZE, value));
  }

  /** Writes one string pointer per value; the offset of the first. */
  private writeStringPointers(values: readonly string[]): number {
    const at = this.output.reserve(values.length * POINTER_SIZE);
    values.forEach((value, index) => this.output.setPointer(at + index * POINTER_SIZE, this.stringPointer(value)));
    return at;
  }

  private writeParameter(parameter: EventFlowParameter): number {
    const output = this.output;
    output.align(BLOCK_ALIGNMENT);
    const at = output.reserve(PARAMETER.headerSize);
    output.setByte(at + PARAMETER.type, PARAMETER_TYPES.indexOf(parameter.type));
    const setCount = (count: number): void => output.setUint16(at + PARAMETER.count, count);
    if (parameter.type === "container") {
      setCount(parameter.entries.length);
      const slots = output.reserve(parameter.entries.length * POINTER_SIZE);
      output.setPointer(at + PARAMETER.dictionary, this.deferred(() => this.writeDictionary(parameter.entries.map((entry) => entry.name))));
      parameter.entries.forEach((entry, index) =>
        output.setPointer(slots + index * POINTER_SIZE, this.deferred(() => this.writeParameter(entry.value))),
      );
      return at;
    }
    output.setPointer(at + PARAMETER.dictionary, NULL_POINTER);
    switch (parameter.type) {
      case "argument":
      case "string":
      case "wstring":
        setCount(1);
        this.writeStringPointers([parameter.value]);
        break;
      case "int":
        setCount(1);
        this.writeNumbers([parameter.value], (offset, value) => output.setInt32(offset, value));
        break;
      case "bool":
        setCount(1);
        this.writeNumbers([parameter.value], (offset, value) => output.setUint32(offset, value ? BOOLEAN_TRUE : 0));
        break;
      case "float":
        setCount(1);
        this.writeNumbers([parameter.value], (offset, value) => output.setFloat32(offset, value));
        break;
      case "intArray":
        setCount(parameter.value.length);
        this.writeNumbers(parameter.value, (offset, value) => output.setInt32(offset, value));
        break;
      case "boolArray":
        setCount(parameter.value.length);
        this.writeNumbers(parameter.value, (offset, value) => output.setUint32(offset, value ? BOOLEAN_TRUE : 0));
        break;
      case "floatArray":
        setCount(parameter.value.length);
        this.writeNumbers(parameter.value, (offset, value) => output.setFloat32(offset, value));
        break;
      case "stringArray":
      case "wstringArray":
        setCount(parameter.value.length);
        this.writeStringPointers(parameter.value);
        break;
      case "actor": {
        setCount(1);
        const data = output.reserve(ACTOR_PARAMETER_SIZE);
        output.setPointer(data, this.stringPointer(parameter.name));
        output.setPointer(data + POINTER_SIZE, this.stringPointer(parameter.secondaryName));
        break;
      }
    }
    return at;
  }

  private optionalParameter(parameter: EventFlowParameter | null): PointerTarget {
    return parameter === null ? NULL_POINTER : this.deferred(() => this.writeParameter(parameter));
  }

  private uint16Array(values: readonly number[]): PointerTarget {
    if (values.length === 0) {
      return NULL_POINTER;
    }
    return this.deferred(() => {
      this.output.align(BLOCK_ALIGNMENT);
      const at = this.output.reserve(values.length * 2);
      values.forEach((value, index) => this.output.setUint16(at + index * 2, value));
      return at;
    });
  }

  private nameArray(values: readonly string[]): PointerTarget {
    if (values.length === 0) {
      return NULL_POINTER;
    }
    return this.deferred(() => {
      this.output.align(BLOCK_ALIGNMENT);
      return this.writeStringPointers(values);
    });
  }

  private casesArray(cases: readonly EventFlowCase[]): PointerTarget {
    if (cases.length === 0) {
      return NULL_POINTER;
    }
    return this.deferred(() => {
      this.output.align(BLOCK_ALIGNMENT);
      const at = this.output.reserve(cases.length * CASE.size);
      cases.forEach((oneCase, index) => {
        this.output.setUint32(at + index * CASE.size + CASE.value, oneCase.value);
        this.output.setUint16(at + index * CASE.size + CASE.event, oneCase.event);
      });
      return at;
    });
  }

  private writeActor(at: number, actor: EventFlowActor): void {
    const output = this.output;
    output.setPointer(at + ACTOR.name, this.stringPointer(actor.name));
    output.setPointer(at + ACTOR.secondaryName, this.stringPointer(actor.secondaryName));
    output.setPointer(at + ACTOR.argumentName, this.stringPointer(actor.argumentName));
    output.setPointer(at + ACTOR.actions, this.nameArray(actor.actions));
    output.setPointer(at + ACTOR.queries, this.nameArray(actor.queries));
    output.setPointer(at + ACTOR.parameters, this.optionalParameter(actor.parameters));
    output.setUint16(at + ACTOR.actionCount, actor.actions.length);
    output.setUint16(at + ACTOR.queryCount, actor.queries.length);
    output.setUint16(at + ACTOR.entryPointIndex, actor.entryPointIndex);
    output.setUint16(at + ACTOR.cutNumber, actor.cutNumber);
  }

  private writeEvent(at: number, event: EventFlowEvent): void {
    const output = this.output;
    output.setPointer(at + EVENT.name, this.stringPointer(event.name));
    output.setByte(at + EVENT.type, EVENT_TYPE[event.kind]);
    switch (event.kind) {
      case "action":
        output.setUint16(at + EVENT.countOrNext, event.nextEvent);
        output.setUint16(at + EVENT.actorOrJoin, event.actorIndex);
        output.setUint16(at + EVENT.actionOrQuery, event.actionIndex);
        output.setPointer(at + EVENT.parametersOrBranches, this.optionalParameter(event.parameters));
        output.setPointer(at + EVENT.casesOrFlowchartName, NULL_POINTER);
        break;
      case "switch":
        output.setUint16(at + EVENT.countOrNext, event.cases.length);
        output.setUint16(at + EVENT.actorOrJoin, event.actorIndex);
        output.setUint16(at + EVENT.actionOrQuery, event.queryIndex);
        output.setPointer(at + EVENT.parametersOrBranches, this.optionalParameter(event.parameters));
        output.setPointer(at + EVENT.casesOrFlowchartName, this.casesArray(event.cases));
        break;
      case "fork":
        output.setUint16(at + EVENT.countOrNext, event.branches.length);
        output.setUint16(at + EVENT.actorOrJoin, event.joinEvent);
        output.setPointer(at + EVENT.parametersOrBranches, this.uint16Array(event.branches));
        output.setPointer(at + EVENT.casesOrFlowchartName, NULL_POINTER);
        break;
      case "join":
        output.setUint16(at + EVENT.countOrNext, event.nextEvent);
        output.setPointer(at + EVENT.parametersOrBranches, NULL_POINTER);
        output.setPointer(at + EVENT.casesOrFlowchartName, NULL_POINTER);
        break;
      case "subflow":
        output.setUint16(at + EVENT.countOrNext, event.nextEvent);
        output.setPointer(at + EVENT.parametersOrBranches, this.optionalParameter(event.parameters));
        output.setPointer(at + EVENT.casesOrFlowchartName, this.stringPointer(event.flowchartName));
        output.setPointer(at + EVENT.entryPointName, this.stringPointer(event.entryPointName));
        break;
    }
  }

  private writeEntryPoint(at: number, entry: EventFlowEntryPoint): void {
    const output = this.output;
    output.setPointer(at + ENTRY_POINT.subflowEvents, this.uint16Array(entry.subflowEvents));
    output.setPointer(at + ENTRY_POINT.variableDictionary, NULL_POINTER);
    output.setPointer(at + ENTRY_POINT.variables, NULL_POINTER);
    output.setUint16(at + ENTRY_POINT.subflowEventCount, entry.subflowEvents.length);
    output.setUint16(at + ENTRY_POINT.mainEvent, entry.mainEvent);
  }

  /** The header, the flowchart list and the two dictionaries of the file. */
  private writeHeader(chart: EventFlowChart): { readonly flowchartSlot: number } {
    const output = this.output;
    const header = output.reserve(HEADER.size);
    output.setBytes(header, encoder.encode(FILE_MAGIC));
    output.setBytes(header + HEADER.versionAndByteOrder, VERSION_AND_BYTE_ORDER);
    output.setUint16(header + HEADER.flowchartCount, 1);
    const flowchartSlot = output.reserve(POINTER_SIZE);
    output.setPointer(header + HEADER.flowchartList, () => flowchartSlot);
    const flowchartDictionary = this.writeDictionary([chart.name]);
    output.setPointer(header + HEADER.flowchartDictionary, () => flowchartDictionary);
    output.setPointer(header + HEADER.timelineList, NULL_POINTER);
    const timelineDictionary = this.writeDictionary([]);
    output.setPointer(header + HEADER.timelineDictionary, () => timelineDictionary);
    return { flowchartSlot };
  }

  /** The flowchart block and its tables of actors, events and entry points; the flowchart's offset. */
  private writeFlowchartBlock(chart: EventFlowChart, flowchartSlot: number): number {
    const output = this.output;
    output.align(BLOCK_ALIGNMENT);
    const at = output.reserve(FLOWCHART.size);
    output.setPointer(flowchartSlot, () => at);
    output.setUint16(HEADER.firstBlockOffset, at);
    output.setBytes(at, encoder.encode(FLOWCHART_MAGIC));
    output.setUint16(at + FLOWCHART.actorCount, chart.actors.length);
    output.setUint16(at + FLOWCHART.actionCount, chart.actors.reduce((total, actor) => total + actor.actions.length, 0));
    output.setUint16(at + FLOWCHART.queryCount, chart.actors.reduce((total, actor) => total + actor.queries.length, 0));
    output.setUint16(at + FLOWCHART.eventCount, chart.events.length);
    output.setUint16(at + FLOWCHART.entryPointCount, chart.entryPoints.length);
    output.setPointer(at + FLOWCHART.name, this.stringPointer(chart.name));
    const actorsAt = output.reserve(chart.actors.length * ACTOR.size);
    output.setPointer(at + FLOWCHART.actors, () => actorsAt);
    chart.actors.forEach((actor, index) => this.writeActor(actorsAt + index * ACTOR.size, actor));
    const eventsAt = output.reserve(chart.events.length * EVENT.size);
    output.setPointer(at + FLOWCHART.events, () => eventsAt);
    chart.events.forEach((event, index) => this.writeEvent(eventsAt + index * EVENT.size, event));
    const entryPointDictionary = this.writeDictionary(chart.entryPoints.map((entry) => entry.name));
    output.setPointer(at + FLOWCHART.entryPointDictionary, () => entryPointDictionary);
    output.align(BLOCK_ALIGNMENT);
    const entryPointsAt = output.reserve(chart.entryPoints.length * ENTRY_POINT.size);
    output.setPointer(at + FLOWCHART.entryPoints, () => entryPointsAt);
    chart.entryPoints.forEach((entry, index) => this.writeEntryPoint(entryPointsAt + index * ENTRY_POINT.size, entry));
    return at;
  }

  /** The string block, every string once; its offset. */
  private writeStringBlock(): number {
    const output = this.output;
    output.align(BLOCK_ALIGNMENT);
    const at = output.reserve(STRING_BLOCK.headerSize);
    output.setBytes(at, encoder.encode(STRING_BLOCK_MAGIC));
    output.setUint32(at + STRING_BLOCK.stringCount, this.stringOffsets.size - 1);
    for (const value of [...this.stringOffsets.keys()]) {
      output.align(STRING_ALIGNMENT);
      const bytes = encoder.encode(value);
      const stringAt = output.reserve(STRING_LENGTH_SIZE + bytes.length + 1);
      output.setUint16(stringAt, bytes.length);
      output.setBytes(stringAt + STRING_LENGTH_SIZE, bytes);
      this.stringOffsets.set(value, stringAt);
    }
    return at;
  }

  /**
   * The relocation table: one section over the data, then entries. An entry holds a pointer's offset and a mask whose
   * bit n says that the field n × 8 bytes after it is a pointer too (32 fields per entry).
   */
  private writeRelocationTable(pointerOffsets: readonly number[], dataSize: number): number {
    const output = this.output;
    const entries: { base: number; mask: number }[] = [];
    for (const offset of pointerOffsets) {
      const last = entries[entries.length - 1];
      const distance = last === undefined ? Infinity : (offset - last.base) / POINTER_SIZE;
      if (last !== undefined && distance < RELOCATION.pointersPerEntry) {
        last.mask |= 1 << distance;
      } else {
        entries.push({ base: offset, mask: 1 });
      }
    }
    output.align(BLOCK_ALIGNMENT);
    const at = output.reserve(RELOCATION.headerSize + RELOCATION.sectionSize + entries.length * RELOCATION.entrySize);
    output.setBytes(at, encoder.encode(RELOCATION_MAGIC));
    output.setUint32(at + RELOCATION.ownOffset, at);
    output.setUint32(at + RELOCATION.sectionCount, 1);
    const section = at + RELOCATION.headerSize;
    output.setUint32(section + RELOCATION.sectionDataSize, dataSize);
    output.setUint32(section + RELOCATION.sectionEntryCount, entries.length);
    const entriesAt = section + RELOCATION.sectionSize;
    entries.forEach((entry, index) => {
      output.setUint32(entriesAt + index * RELOCATION.entrySize, entry.base);
      output.setUint32(entriesAt + index * RELOCATION.entrySize + RELOCATION.entryMask, entry.mask);
    });
    return at;
  }

  write(chart: EventFlowChart): Uint8Array {
    const output = this.output;
    const { flowchartSlot } = this.writeHeader(chart);
    const flowchartAt = this.writeFlowchartBlock(chart, flowchartSlot);
    // Deferred blocks may ask for more deferred blocks (a container's values): the list grows while it is read.
    for (let index = 0; index < this.deferredWrites.length; index++) {
      this.deferredWrites[index]?.();
    }
    const stringBlock = this.writeStringBlock();
    output.setUint32(flowchartAt + FLOWCHART.stringBlockDistance, stringBlock - flowchartAt);
    const dataSize = output.size;
    const relocationTable = this.writeRelocationTable(output.resolvePointers(), dataSize);
    // The header's last fields: the characters of the file's name, the relocation table, the size.
    output.setUint32(HEADER.fileNameOffset, this.stringPointer(chart.name)() + STRING_LENGTH_SIZE);
    output.setUint32(HEADER.relocationTableOffset, relocationTable);
    output.setUint32(HEADER.fileSize, output.size);
    return output.bytes.slice(0, output.size);
  }
}

/** Writes a flowchart as an EventFlow file. The flowchart is checked first (checkEventFlowChart). */
export function writeBfevfl(chart: EventFlowChart): Uint8Array {
  checkEventFlowChart(chart);
  return new FlowchartWriter().write(chart);
}
