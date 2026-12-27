/**
 * Checks that a dialogue can be written, and that the game can play it: each event leads to an event that exists, and
 * each name is there only once.
 */

import { MAXIMUM_COUNT } from "./eventFlowLayout.ts";
import { type EventFlowActor, type EventFlowChart, type EventFlowEvent, type EventFlowParameter, NO_EVENT } from "./eventFlowTypes.ts";

/** Stops with a message at the first problem. */
export function checkEventFlowChart(chart: EventFlowChart): void {
  const { actors, events, entryPoints } = chart;
  checkCount(actors.length, "actors");
  checkCount(events.length, "events");
  checkCount(entryPoints.length, "entry points");
  checkNames(entryPoints.map(({ name }) => name), "the entry points");
  actors.forEach(({ name, parameters }) => checkParameter(parameters, `the actor "${name}"`));
  events.forEach((event) => checkEvent(chart, event));
  for (const { name, mainEvent, subflowEvents } of entryPoints) {
    const where = `The entry point "${name}"`;
    checkNextEvent(chart, mainEvent, where);
    subflowEvents.forEach((index) => checkEventExists(chart, index, where));
  }
}

function checkCount(count: number, what: string): void {
  if (count > MAXIMUM_COUNT) {
    throw new Error(`The flowchart has too many ${what} (${count}; at most ${MAXIMUM_COUNT}).`);
  }
}

function checkNames(names: readonly string[], what: string): void {
  const twice = names.find((name, index) => names.indexOf(name) !== index);
  if (twice !== undefined) {
    throw new Error(`The name "${twice}" is used twice in ${what}.`);
  }
}

function checkParameter(parameter: EventFlowParameter | null, where: string): void {
  if (parameter?.type !== "container") {
    return;
  }
  checkCount(parameter.entries.length, `values in the parameters of ${where}`);
  checkNames(parameter.entries.map(({ name }) => name), `the parameters of ${where}`);
  parameter.entries.forEach(({ value }) => checkParameter(value, where));
}

function checkEventExists({ events }: EventFlowChart, index: number, where: string): void {
  if (events[index] === undefined) {
    throw new Error(`${where} points to event ${index}, which does not exist.`);
  }
}

/** The same, but there can be no next event. */
function checkNextEvent(chart: EventFlowChart, index: number, where: string): void {
  if (index !== NO_EVENT) {
    checkEventExists(chart, index, where);
  }
}

function requireActor({ actors }: EventFlowChart, index: number, where: string): EventFlowActor {
  const actor = actors[index];
  if (actor === undefined) {
    throw new Error(`${where} uses actor ${index}, which does not exist.`);
  }
  return actor;
}

function checkEvent(chart: EventFlowChart, event: EventFlowEvent): void {
  const where = `The event "${event.name}"`;
  switch (event.kind) {
    case "action":
      if (event.actionIndex >= requireActor(chart, event.actorIndex, where).actions.length) {
        throw new Error(`${where} calls action ${event.actionIndex}, which its actor does not have.`);
      }
      checkNextEvent(chart, event.nextEvent, where);
      checkParameter(event.parameters, where);
      break;
    case "switch":
      if (event.queryIndex >= requireActor(chart, event.actorIndex, where).queries.length) {
        throw new Error(`${where} asks query ${event.queryIndex}, which its actor does not have.`);
      }
      event.cases.forEach((answer) => checkNextEvent(chart, answer.event, `${where} (case ${answer.value})`));
      checkParameter(event.parameters, where);
      break;
    case "fork":
      checkEventExists(chart, event.joinEvent, where);
      event.branches.forEach((branch) => checkEventExists(chart, branch, where));
      break;
    case "join":
      checkNextEvent(chart, event.nextEvent, where);
      break;
    case "subflow":
      checkNextEvent(chart, event.nextEvent, where);
      checkParameter(event.parameters, where);
      break;
  }
}
