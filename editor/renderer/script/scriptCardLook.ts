/**
 * How a card looks: its family gives its colour, its kind gives its picture.
 *
 * An event is blue, a wait is grey, an object is orange, a character is violet, and the camera is red. "After another
 * script" is amber, with a dashed line.
 */

import type { IconName } from "../../../ui/icons.ts";
import type { ScriptCardKind, ScriptEventKind } from "../../viewer/scripts/scriptTypes.ts";

type Family = "event" | "wait" | "object" | "character" | "camera" | "after";
/** A card is an event, a card of a lane, or the camera of the script. */
export type CardKind = ScriptEventKind | ScriptCardKind | "camera";

export const FAMILY: Readonly<Record<CardKind, Family>> = {
  camera: "camera",
  taken: "event",
  bananas: "event",
  entered: "event",
  beaten: "event",
  broken: "event",
  objectBroken: "event",
  talked: "event",
  rule: "after",
  script: "after",
  wait: "wait",
  appear: "object",
  disappear: "object",
  break: "object",
  replace: "object",
  nextLine: "character",
};

export const PICTURE: Readonly<Record<CardKind, IconName>> = {
  camera: "camera",
  taken: "banana",
  bananas: "banana",
  entered: "area",
  beaten: "target",
  broken: "cubeBroken",
  objectBroken: "cubeBroken",
  talked: "message",
  rule: "after",
  script: "after",
  wait: "clock",
  appear: "cubePlus",
  disappear: "eyeOff",
  break: "bomb",
  replace: "replace",
  nextLine: "message",
};
