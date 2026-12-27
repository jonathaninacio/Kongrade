/**
 * Writes a dialogue file of the game (.bfevfl).
 *
 * A dialogue of the game that is read and written again plays in the same way, but its file is not the same: the texts
 * are in another order.
 */

import { checkEventFlowChart } from "./checkEventFlow.ts";
import {
  ACTION_EVENT,
  ACTOR,
  CASE,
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
  POINTER_SIZE,
  SUBFLOW_EVENT,
  SWITCH_EVENT,
  VERSION_AND_BYTE_ORDER,
} from "./eventFlowLayout.ts";
import { EventFlowOutput } from "./EventFlowOutput.ts";
import type { EventFlowActor, EventFlowCase, EventFlowChart, EventFlowEntryPoint, EventFlowEvent } from "./eventFlowTypes.ts";
import { setParameterPointer } from "./writeParameter.ts";

/** A dialogue that the game could not play is refused. */
export function writeBfevfl(chart: EventFlowChart): Uint8Array {
  checkEventFlowChart(chart);
  const output = new EventFlowOutput();
  const { bytes } = output;
  const flowchartPointer = writeHeader(output, chart.name);
  const flowchart = writeFlowchart(output, chart);
  output.setPointer(flowchartPointer, flowchart);
  output.writeLaterBlocks();
  const texts = output.writeTexts();
  const pointerList = output.writePointers();

  bytes.setUint16At(HEADER.firstBlock, flowchart);
  bytes.setUint32At(flowchart + FLOWCHART.textsDistance, texts - flowchart);
  bytes.setUint32At(HEADER.fileName, output.lettersOf(chart.name));
  bytes.setUint32At(HEADER.pointerList, pointerList);
  bytes.setUint32At(HEADER.fileSize, bytes.size);
  return bytes.toBytes();
}

/** Writes the start of the file. Gives the place of the pointer that must lead to the dialogue. */
function writeHeader(output: EventFlowOutput, name: string): number {
  const { bytes } = output;
  bytes.reserve(HEADER.size);
  output.writeMagic(0, FILE_MAGIC);
  bytes.setBytesAt(HEADER.versionAndByteOrder, VERSION_AND_BYTE_ORDER);
  bytes.setUint16At(HEADER.flowchartCount, 1);
  const flowchartList = bytes.reserve(POINTER_SIZE);
  output.setPointer(HEADER.flowchartList, flowchartList);
  output.setPointer(HEADER.flowchartDictionary, output.writeDictionary([name]));
  output.setPointer(HEADER.timelineList, 0);
  output.setPointer(HEADER.timelineDictionary, output.writeDictionary([]));
  return flowchartList;
}

/** Writes the dialogue with its actors, its events and its entry points. Gives its place. */
function writeFlowchart(output: EventFlowOutput, { name, actors, events, entryPoints }: EventFlowChart): number {
  const { bytes } = output;
  const at = output.startBlock(FLOWCHART.size);
  output.writeMagic(at, FLOWCHART_MAGIC);
  bytes.setUint16At(at + FLOWCHART.actorCount, actors.length);
  bytes.setUint16At(at + FLOWCHART.actionCount, actors.reduce((count, { actions }) => count + actions.length, 0));
  bytes.setUint16At(at + FLOWCHART.queryCount, actors.reduce((count, { queries }) => count + queries.length, 0));
  bytes.setUint16At(at + FLOWCHART.eventCount, events.length);
  bytes.setUint16At(at + FLOWCHART.entryPointCount, entryPoints.length);
  output.setTextPointer(at + FLOWCHART.name, name);
  output.setPointer(at + FLOWCHART.actors, writeList(output, actors, ACTOR.size, writeActor));
  output.setPointer(at + FLOWCHART.events, writeList(output, events, EVENT.size, writeEvent));
  output.setPointer(at + FLOWCHART.entryPointDictionary, output.writeDictionary(entryPoints.map((entryPoint) => entryPoint.name)));
  output.setPointer(at + FLOWCHART.entryPoints, writeList(output, entryPoints, ENTRY_POINT.size, writeEntryPoint));
  return at;
}

/** Writes items of the same size, one after the other. Gives the place of the first one. */
function writeList<Item>(
  output: EventFlowOutput,
  items: readonly Item[],
  size: number,
  write: (output: EventFlowOutput, at: number, item: Item) => void,
): number {
  const first = output.startBlock(items.length * size);
  items.forEach((item, index) => write(output, first + index * size, item));
  return first;
}

/**
 * Makes the pointer at this place lead to a list, which is written later. The pointer of an empty list leads to
 * nothing.
 */
function setListPointer<Item>(output: EventFlowOutput, at: number, items: readonly Item[], write: () => number): void {
  if (items.length === 0) {
    output.setPointer(at, 0);
  } else {
    output.setLaterPointer(at, write);
  }
}

function setNamesPointer(output: EventFlowOutput, at: number, names: readonly string[]): void {
  setListPointer(output, at, names, () => {
    output.startBlock(0);
    return output.writeTextPointers(names);
  });
}

function setEventsPointer(output: EventFlowOutput, at: number, events: readonly number[]): void {
  setListPointer(output, at, events, () => writeList(output, events, EVENT_INDEX_SIZE, ({ bytes }, place, event) => bytes.setUint16At(place, event)));
}

function writeCase({ bytes }: EventFlowOutput, at: number, { value, event }: EventFlowCase): void {
  bytes.setUint32At(at + CASE.value, value);
  bytes.setUint16At(at + CASE.event, event);
}

function writeActor(output: EventFlowOutput, at: number, actor: EventFlowActor): void {
  const { bytes } = output;
  output.setTextPointer(at + ACTOR.name, actor.name);
  output.setTextPointer(at + ACTOR.secondaryName, actor.secondaryName);
  output.setTextPointer(at + ACTOR.argumentName, actor.argumentName);
  setNamesPointer(output, at + ACTOR.actions, actor.actions);
  setNamesPointer(output, at + ACTOR.queries, actor.queries);
  setParameterPointer(output, at + ACTOR.parameters, actor.parameters);
  bytes.setUint16At(at + ACTOR.actionCount, actor.actions.length);
  bytes.setUint16At(at + ACTOR.queryCount, actor.queries.length);
  bytes.setUint16At(at + ACTOR.entryPointIndex, actor.entryPointIndex);
  bytes.setUint16At(at + ACTOR.cutNumber, actor.cutNumber);
}

function writeEvent(output: EventFlowOutput, at: number, event: EventFlowEvent): void {
  const { bytes } = output;
  output.setTextPointer(at + EVENT.name, event.name);
  bytes.setUint8At(at + EVENT.kind, EVENT_KIND[event.kind]);
  switch (event.kind) {
    case "action":
      bytes.setUint16At(at + ACTION_EVENT.nextEvent, event.nextEvent);
      bytes.setUint16At(at + ACTION_EVENT.actor, event.actorIndex);
      bytes.setUint16At(at + ACTION_EVENT.action, event.actionIndex);
      setParameterPointer(output, at + ACTION_EVENT.parameters, event.parameters);
      break;
    case "switch":
      bytes.setUint16At(at + SWITCH_EVENT.caseCount, event.cases.length);
      bytes.setUint16At(at + SWITCH_EVENT.actor, event.actorIndex);
      bytes.setUint16At(at + SWITCH_EVENT.query, event.queryIndex);
      setParameterPointer(output, at + SWITCH_EVENT.parameters, event.parameters);
      setListPointer(output, at + SWITCH_EVENT.cases, event.cases, () => writeList(output, event.cases, CASE.size, writeCase));
      break;
    case "fork":
      bytes.setUint16At(at + FORK_EVENT.branchCount, event.branches.length);
      bytes.setUint16At(at + FORK_EVENT.joinEvent, event.joinEvent);
      setEventsPointer(output, at + FORK_EVENT.branches, event.branches);
      break;
    case "join":
      bytes.setUint16At(at + JOIN_EVENT.nextEvent, event.nextEvent);
      break;
    case "subflow":
      bytes.setUint16At(at + SUBFLOW_EVENT.nextEvent, event.nextEvent);
      setParameterPointer(output, at + SUBFLOW_EVENT.parameters, event.parameters);
      output.setTextPointer(at + SUBFLOW_EVENT.flowchartName, event.flowchartName);
      output.setTextPointer(at + SUBFLOW_EVENT.entryPointName, event.entryPointName);
      break;
  }
}

function writeEntryPoint(output: EventFlowOutput, at: number, { mainEvent, subflowEvents }: EventFlowEntryPoint): void {
  setEventsPointer(output, at + ENTRY_POINT.subflowEvents, subflowEvents);
  output.bytes.setUint16At(at + ENTRY_POINT.subflowEventCount, subflowEvents.length);
  output.bytes.setUint16At(at + ENTRY_POINT.mainEvent, mainEvent);
}
