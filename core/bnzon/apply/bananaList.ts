/**
 * The game's lists of bananas. A banana that has a line there is in the collection of DK.
 *
 * Each level has a list. It has one section for each floor: a line that starts it, then the lines of its bananas.
 */

import { fieldOf, itemsOf, listValue, withFields } from "../../formats/byml/bymlEdits.ts";
import { int32Of } from "../../formats/byml/bymlNumbers.ts";
import { type BymlHash, type BymlValue, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { getAtPath, setAtPath } from "../fieldPath.ts";
import { asRoot } from "./bymlFields.ts";
import type { PatchRun } from "./patchRun.ts";

/** The archive of the lists. Each member is the list of a level, such as "Race.ss__BananamondInfoList.bgyml". */
const BANANA_LIST_FILE = "BananamondInfoList.alsarc.zs";
/** The field of a member that has the lines. */
const LINES_FIELD = "Bananamond";

/** What the line of a new banana says of it. */
export interface BananaLine {
  readonly objectId: string;
  readonly guid: string;
  /** The label of its name. */
  readonly label: string;
  readonly map: string;
  /** The file of its name. */
  readonly textFile: string;
}

interface BananaList {
  readonly member: string;
  readonly lines: readonly BymlValue[];
}

function bananaLists(run: PatchRun): BananaList[] {
  return run.dataFiles.members(BANANA_LIST_FILE).map((member) => ({
    member,
    lines: itemsOf(getAtPath(run.dataFiles.getDocument(BANANA_LIST_FILE, member), [LINES_FIELD])),
  }));
}

/** The line of a banana of the game. */
export function findBananaLine(run: PatchRun, objectId: string): BymlHash {
  const line = bananaLists(run).flatMap(({ lines }) => lines).find((candidate) => fieldOf(candidate, "ObjId") === objectId);
  if (!isBymlHash(line)) {
    throw new Error(
      `the copied object "${objectId}" is not a banana of the game's collection (no banana list has a line for it; scenery ` +
        `bananas such as BananamondDummy have none). Copy a collectable banana instead.`,
    );
  }
  return line;
}

/** Adds the line of a new banana at the end of the section of its floor. Gives the member that it changed. */
export function addBananaLine(run: PatchRun, floor: number, modelLine: BymlHash, line: BananaLine): string {
  const startsFloor = (candidate: BymlValue): boolean => fieldOf(candidate, "InfoType") === "Floor";
  const isFloor = (candidate: BymlValue): boolean => startsFloor(candidate) && int32Of(fieldOf(candidate, "FloorNum")) === floor;
  const list = bananaLists(run).find(({ lines }) => lines.some(isFloor));
  if (list === undefined) {
    throw new Error(`no banana list has a section for floor ${floor}; declare the floor first.`);
  }
  const { member, lines } = list;
  const floorAt = lines.findIndex(isFloor);
  const nextFloorAt = lines.findIndex((candidate, position) => position > floorAt && startsFloor(candidate));
  const added = withFields(modelLine, [
    ["ObjId", line.objectId],
    ["Guid", line.guid],
    ["Label", line.label],
    ["Stage", line.map],
    ["Mstxt", line.textFile],
  ]);
  const root = run.dataFiles.getDocument(BANANA_LIST_FILE, member);
  const newLines = lines.toSpliced(nextFloorAt < 0 ? lines.length : nextFloorAt, 0, added);
  run.dataFiles.setDocument(BANANA_LIST_FILE, member, asRoot(setAtPath(root, [LINES_FIELD], listValue(newLines)), member));
  return member;
}
