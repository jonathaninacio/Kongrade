/**
 * Where each value is in a dialogue file (.bfevfl). The reader and the writer both use these places, so they always
 * agree.
 *
 * The file has, in this order: the header, the dialogue with its actors, events and entry points, their settings, the
 * texts, and the list of the pointers. A pointer is a place in the file, on 8 bytes. A pointer that leads to nothing is
 * 0.
 */

import type { EventFlowEvent, EventFlowParameter } from "./eventFlowTypes.ts";

export const FILE_MAGIC = "BFEVFL\0\0";
/** The version of the format, the order of the bytes, and the alignment. All the files of the game have the same. */
export const VERSION_AND_BYTE_ORDER = [0, 3, 0, 0, 0xff, 0xfe, 3, 0];
export const FLOWCHART_MAGIC = "EVFL";
export const DICTIONARY_MAGIC = "DIC ";
export const TEXTS_MAGIC = "STR ";
export const POINTER_LIST_MAGIC = "RELT";

export const POINTER_SIZE = 8;
/** Each block starts at a multiple of this number. */
export const BLOCK_ALIGNMENT = 8;
/** The highest count that fits in the file. */
export const MAXIMUM_COUNT = 0xfffe;

export const HEADER = {
  size: 0x48,
  versionAndByteOrder: 0x08,
  fileName: 0x10,
  firstBlock: 0x16,
  pointerList: 0x18,
  fileSize: 0x1c,
  flowchartCount: 0x20,
  /** A film of the game has timelines. A dialogue has none. */
  timelineCount: 0x22,
  flowchartList: 0x28,
  flowchartDictionary: 0x30,
  timelineList: 0x38,
  timelineDictionary: 0x40,
} as const;

export const FLOWCHART = {
  size: 0x48,
  /** How far the texts are from the start of the dialogue. */
  textsDistance: 0x04,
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

export const ACTOR = {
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

/** The number that the files have for each kind of event. */
export const EVENT_KIND = { action: 0, switch: 1, fork: 2, join: 3, subflow: 4 } as const satisfies Record<EventFlowEvent["kind"], number>;

/** All the events have the same size and the same first fields. The other fields depend on the kind of the event. */
export const EVENT = { size: 0x28, name: 0x00, kind: 0x08 } as const;
export const ACTION_EVENT = { nextEvent: 0x0a, actor: 0x0c, action: 0x0e, parameters: 0x10 } as const;
export const SWITCH_EVENT = { caseCount: 0x0a, actor: 0x0c, query: 0x0e, parameters: 0x10, cases: 0x18 } as const;
export const FORK_EVENT = { branchCount: 0x0a, joinEvent: 0x0c, branches: 0x10 } as const;
export const JOIN_EVENT = { nextEvent: 0x0a } as const;
export const SUBFLOW_EVENT = { nextEvent: 0x0a, parameters: 0x10, flowchartName: 0x18, entryPointName: 0x20 } as const;

export const CASE = { size: 8, value: 0, event: 4 } as const;

export const ENTRY_POINT = {
  size: 0x20,
  subflowEvents: 0x00,
  variableDictionary: 0x08,
  subflowEventCount: 0x18,
  variableCount: 0x1a,
  mainEvent: 0x1c,
} as const;
/** The size of the place of an event, in a list of events. */
export const EVENT_INDEX_SIZE = 2;

/** A setting. Its value comes after these fields. Only a container has a dictionary: the one of its names. */
export const PARAMETER = { size: 0x10, type: 0x00, count: 0x02, dictionary: 0x08 } as const;
/** The types of the settings. The files have their position in this list. */
export const PARAMETER_TYPES = [
  "argument",
  "container",
  "int",
  "bool",
  "float",
  "string",
  "wstring",
  "intArray",
  "boolArray",
  "floatArray",
  "stringArray",
  "wstringArray",
  "actor",
] as const satisfies readonly EventFlowParameter["type"][];
/** The size of a number, or of a true or false. */
export const NUMBER_SIZE = 4;
/** How the game writes true. It reads any number other than 0 as true. */
export const TRUE = 0x80000001;

export const DICTIONARY = { size: 8, nameCount: 4 } as const;
export const DICTIONARY_ENTRY = { size: 16, bit: 0, left: 4, right: 6, name: 8 } as const;

export const TEXTS = { size: 0x14, count: 0x10 } as const;
/** A text starts at a multiple of 2, and its length comes first, on 2 bytes. */
export const TEXT_ALIGNMENT = 2;
export const TEXT_LENGTH_SIZE = 2;

/** The list of the pointers of the file. The game needs it to load the file. */
export const POINTER_LIST = {
  size: 0x10,
  ownPlace: 0x04,
  sectionCount: 0x08,
  section: { size: 0x18, dataSize: 0x0c, firstEntry: 0x10, entryCount: 0x14 },
  /**
   * An entry has the place of a pointer, and 32 bits. Bit n says that there is another pointer n × 8 bytes after it.
   */
  entry: { size: 8, place: 0, bits: 4, pointerCount: 32 },
} as const;
