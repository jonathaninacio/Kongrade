/**
 * Gives each changed or new file enough room in the memory of the game.
 *
 * The game has a table that says how much memory each of its files takes once it is loaded: its room. ⚠️ The game stops
 * when a file needs more. The needed room is not known, but it grows with the file. So these rules are used:
 *   - a changed file keeps its margin, which is its room minus its size;
 *   - a new file has the margin of a file of the game of the same kind, which is its template;
 *   - each file inside the pack of an actor has its own room too, and follows the same rules.
 */

import { fieldOf } from "../formats/byml/bymlEdits.ts";
import { readByml } from "../formats/byml/bymlReader.ts";
import { isBymlHash } from "../formats/byml/bymlTypes.ts";
import {
  collidesWithExistingEntry,
  readResourceSizeTable,
  resourceKey,
  type ResourceSizeTable,
  roomOf,
  setRoom,
  writeResourceSizeTable,
} from "../formats/resourceSizeTable.ts";
import { readSarc } from "../formats/sarc.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";

export const RESOURCE_SIZE_TABLE_PATH = "System/Resource/ResourceSizeTable.Product.rsizetable.zs";

/** The rooms of the game's table are multiples of this number of bytes. */
const ROOM_ALIGNMENT = 32;
/** Room that is added where a rule is not exact. On the files of the game, the rules are wrong by 15 bytes at most. */
const SAFETY_MARGIN = 256;

/** The files with the settings of the texts. Each of their labels needs room of its own. */
const TEXT_ATTRIBUTES_FOLDER = "Event/MalsAttributesExporterParam/";
/** This rule was found by comparing the 657 files of this kind that the game has. */
const TEXT_ATTRIBUTES_ROOM = { base: 807, perLabel: 144 };

/** A file inside a pack of the game. Its margin is copied. */
export interface MemberTemplate {
  readonly pack: string;
  readonly member: string;
  /** What the new file needs more than its template, in bytes. */
  readonly extraRoom?: number;
}

export interface SizeRequest {
  /** The changed and the new files, by their path in the game. They are not compressed. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  /** The template of each new file. */
  readonly sizeTemplates: ReadonlyMap<string, string>;
  /**
   * The template of each new file inside a pack.
   *
   * A changed file can have a template too, when its content needs more room than its size says. It then gets the room
   * of a file of the game that has as much in it.
   */
  readonly packMemberTemplates: ReadonlyMap<string, MemberTemplate>;
}

export interface SizeTableResult {
  /** The new table. It is not compressed. */
  readonly table: Uint8Array;
  /** One line for each file. */
  readonly report: readonly string[];
}

/** The table that is being changed. */
interface TableUpdate {
  readonly source: GameFileSource;
  readonly request: SizeRequest;
  readonly table: ResourceSizeTable;
  readonly report: string[];
}

export function updateResourceSizes(source: GameFileSource, request: SizeRequest): SizeTableResult {
  const table = readResourceSizeTable(source.readFile(RESOURCE_SIZE_TABLE_PATH));
  const update: TableUpdate = { source, request, table, report: [] };
  for (const [path, data] of request.files) {
    const template = request.sizeTemplates.get(path);
    if (template === undefined) {
      updateChangedFile(update, path, data);
    } else {
      addNewFile(update, path, data, template);
    }
  }
  for (const [path, data] of request.files) {
    if (path.endsWith(".pack.zs")) {
      updatePack(update, path, data);
    }
  }
  return { table: writeResourceSizeTable(table), report: update.report };
}

function roundUp(value: number): number {
  return Math.ceil(value / ROOM_ALIGNMENT) * ROOM_ALIGNMENT;
}

/** The room of a file that keeps the margin of its template. It is never less than the room of the template. */
function roomKeepingMargin(templateRoom: number, templateSize: number, newSize: number): number {
  return Math.max(templateRoom, roundUp(newSize + (templateRoom - templateSize)));
}

/** The room that a file with the settings of texts needs for its labels. It is 0 for the other files. */
function roomForLabels(gamePath: string, data: Uint8Array): number {
  if (!gamePath.startsWith(TEXT_ATTRIBUTES_FOLDER) || !gamePath.endsWith(".bgyml")) {
    return 0;
  }
  const labels = fieldOf(readByml(data).root ?? undefined, "LabelList");
  const count = isBymlHash(labels) ? labels.entries.size : 0;
  return roundUp(data.length + TEXT_ATTRIBUTES_ROOM.base + TEXT_ATTRIBUTES_ROOM.perLabel * count + SAFETY_MARGIN);
}

function updateChangedFile({ source, table, report }: TableUpdate, path: string, data: Uint8Array): void {
  const key = resourceKey(path);
  const current = roomOf(table, key);
  if (current === undefined) {
    report.push(`${key}: no entry, as in the game (unchanged).`);
    return;
  }
  const room = Math.max(roomKeepingMargin(current, source.readFile(path).length, data.length), roomForLabels(path, data));
  setRoom(table, key, room);
  report.push(`${key}: ${current} -> ${room} (file ${data.length}).`);
}

function addNewFile({ source, table, report }: TableUpdate, path: string, data: Uint8Array, template: string): void {
  const key = resourceKey(path);
  if (collidesWithExistingEntry(table, key)) {
    // The names are chosen before, so that this never happens (core/bnzon/apply/freeNames.ts).
    throw new Error(`internal error: the new file "${key}" has the number of another file in the resource size table.`);
  }
  const templateRoom = roomOf(table, resourceKey(template));
  if (templateRoom === undefined) {
    throw new Error(`The size template "${template}" of "${key}" has no entry in the resource size table.`);
  }
  const room = roomKeepingMargin(templateRoom, source.readFile(template).length, data.length);
  setRoom(table, key, room);
  report.push(`${key}: new, ${room} (file ${data.length}, like ${resourceKey(template)}).`);
}

type Members = ReadonlyMap<string, Uint8Array>;

function membersOfPack(source: GameFileSource, path: string | undefined): Members {
  return path !== undefined && source.has(path) ? readSarc(source.readFile(path)).files : new Map();
}

/** Gives room to the files inside a pack. */
function updatePack(update: TableUpdate, path: string, data: Uint8Array): void {
  const { source, request, table } = update;
  const before = membersOfPack(source, path);
  const model = membersOfPack(source, request.sizeTemplates.get(path));
  for (const [member, content] of readSarc(data).files) {
    const current = roomOf(table, member);
    if (current === undefined) {
      addNewMember(update, member, content, model.get(member));
    } else {
      updateChangedMember(update, member, { content, current, before: before.get(member) });
    }
  }
}

interface ChangedMember {
  readonly content: Uint8Array;
  /** Its room now. */
  readonly current: number;
  /** Its content in the game. It is undefined when it was not in this pack. */
  readonly before: Uint8Array | undefined;
}

function updateChangedMember(update: TableUpdate, member: string, { content, current, before }: ChangedMember): void {
  const { request, table, report } = update;
  if (before === undefined || content.length <= before.length) {
    return;
  }
  const template = request.packMemberTemplates.get(member);
  const kept = roomKeepingMargin(current, before.length, content.length);
  const room = template === undefined ? kept : Math.max(kept, roomLikeTemplate(update, member, content.length, template));
  if (room !== current) {
    setRoom(table, member, room);
    report.push(`${member}: ${current} -> ${room} (pack member ${content.length}).`);
  }
}

/** `inModel` is the same file in the pack of the game that this pack is a copy of. */
function addNewMember(update: TableUpdate, member: string, content: Uint8Array, inModel: Uint8Array | undefined): void {
  const { request, table, report } = update;
  const template = request.packMemberTemplates.get(member);
  if (template !== undefined) {
    const room = roomLikeTemplate(update, member, content.length, template);
    setRoom(table, member, room);
    report.push(`${member}: new pack member, ${room} (file ${content.length}).`);
    return;
  }
  // The game has no room in its table for some of its own files. A copy of such a file needs none either.
  if (inModel === undefined || Buffer.compare(inModel, content) !== 0) {
    throw new Error(`The pack member "${member}" has no table entry and no size template.`);
  }
}

/** The room of a file of `size` bytes that has the margin of its template. */
function roomLikeTemplate({ source, table }: TableUpdate, member: string, size: number, template: MemberTemplate): number {
  const templateRoom = roomOf(table, template.member);
  const templateData = readSarc(source.readFile(template.pack)).files.get(template.member);
  if (templateRoom === undefined || templateData === undefined) {
    throw new Error(`The size template "${template.member}" of "${member}" is missing in the game.`);
  }
  return Math.max(templateRoom, roundUp(size + (templateRoom - templateData.length) + SAFETY_MARGIN + (template.extraRoom ?? 0)));
}
