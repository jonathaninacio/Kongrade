/**
 * Gives every changed or added file enough room in the resource size table, with the rules found while modding
 * (they crashed the game when they were missing):
 *
 *   - A changed game file keeps the margin its entry had over its original size, rounded up to 32 bytes, and never
 *     gets less than its original entry.
 *   - A changed pack member with a template gets the template's room too, when it is more.
 *   - A new file copies the margin of a game file of the same kind (its "size template").
 *   - Every member of an actor pack has its own entry too (the room for the loaded object). A new member gets the
 *     margin of a game member of the same kind, plus SAFETY_MARGIN.
 *
 * Text attribute files ("Event/MalsAttributesExporterParam/...") need room for each of their labels: room = size + 807
 + 144 per label (a rule fitted on the 657 files of the game, at most 15 bytes off), plus SAFETY_MARGIN. Without it the
 game crashed when a message was added (found while modding).
 */

import { readSarc } from "../formats/sarc.ts";
import {
  collidesWithExistingEntry,
  readResourceSizeTable,
  resourceKey,
  roomOf,
  setRoom,
  writeResourceSizeTable,
} from "../formats/resourceSizeTable.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import { readByml } from "../formats/byml/bymlReader.ts";
import { isBymlHash } from "../formats/byml/bymlTypes.ts";

const TEXT_ATTRIBUTES_PREFIX = "Event/MalsAttributesExporterParam/";
const TEXT_ATTRIBUTES_BASE = 807;
const TEXT_ATTRIBUTES_PER_LABEL = 144;

/** The room a text attribute file needs for its labels; 0 for other files. */
export function roomForLabels(gamePath: string, data: Uint8Array): number {
  if (!gamePath.startsWith(TEXT_ATTRIBUTES_PREFIX) || !gamePath.endsWith(".bgyml")) {
    return 0;
  }
  const root = readByml(data).root ?? undefined;
  const labels = isBymlHash(root) ? root.entries.get("LabelList") : undefined;
  const count = isBymlHash(labels) ? labels.entries.size : 0;
  return roundUp(data.length + TEXT_ATTRIBUTES_BASE + TEXT_ATTRIBUTES_PER_LABEL * count + SAFETY_MARGIN);
}

export const RESOURCE_SIZE_TABLE_PATH = "System/Resource/ResourceSizeTable.Product.rsizetable.zs";
/** Rooms are multiples of 32 bytes in the game's table. */
const ROOM_ALIGNMENT = 32;
/** Extra room for new pack members: the rule fitted on the game's members had errors of up to about 15 bytes. */
const SAFETY_MARGIN = 256;

/** A game pack member that gives its room to a member of the mod. */
export interface MemberTemplate {
  readonly pack: string;
  readonly member: string;
  readonly extraRoom?: number;
}

export interface SizeRequest {
  /** Every changed or new file, by game path, NOT compressed. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  /** For new files: the game file of the same kind whose margin they copy. */
  readonly sizeTemplates: ReadonlyMap<string, string>;
  /**
   * For new pack members: the game member of the same kind (in which pack). For a game member made bigger: a game
   * member that already holds as much, when its objects need more room than its file grows (a list of voxel parts:
   * 164 bytes more in the file, 552 more once loaded). "extraRoom": what a new member needs over its template's margin
   * (a voxel part that its template does not have).
   */
  readonly packMemberTemplates: ReadonlyMap<string, MemberTemplate>;
}

function roundUp(value: number): number {
  return Math.ceil(value / ROOM_ALIGNMENT) * ROOM_ALIGNMENT;
}

/** The room a file needs, keeping the margin `templateRoom - templateSize`; never less than `templateRoom`. */
export function roomKeepingMargin(templateRoom: number, templateSize: number, newSize: number): number {
  return Math.max(templateRoom, roundUp(newSize + (templateRoom - templateSize)));
}

export interface SizeTableResult {
  /** The new table, not compressed. */
  readonly table: Uint8Array;
  /** One line per entry that changed, for the user. */
  readonly report: readonly string[];
}

export function updateResourceSizes(source: GameFileSource, request: SizeRequest): SizeTableResult {
  const table = readResourceSizeTable(source.readFile(RESOURCE_SIZE_TABLE_PATH));
  const report: string[] = [];
  const sizeOfGameFile = (gamePath: string): number => source.readFile(gamePath).length;

  for (const [gamePath, data] of request.files) {
    const key = resourceKey(gamePath);
    const template = request.sizeTemplates.get(gamePath);
    if (template === undefined) {
      const current = roomOf(table, key);
      if (current === undefined) {
        report.push(`${key}: no entry, as in the game (unchanged).`);
        continue;
      }
      const room = Math.max(roomKeepingMargin(current, sizeOfGameFile(gamePath), data.length), roomForLabels(gamePath, data));
      setRoom(table, key, room);
      report.push(`${key}: ${current} -> ${room} (file ${data.length}).`);
      continue;
    }
    if (collidesWithExistingEntry(table, key)) {
      throw new Error(`The new file "${key}" has the same table entry as an existing file; choose another name.`);
    }
    const templateRoom = roomOf(table, resourceKey(template));
    if (templateRoom === undefined) {
      throw new Error(`The size template "${template}" of "${key}" has no entry in the resource size table.`);
    }
    const room = roomKeepingMargin(templateRoom, sizeOfGameFile(template), data.length);
    setRoom(table, key, room);
    report.push(`${key}: new, ${room} (file ${data.length}, like ${resourceKey(template)}).`);
  }

  /** The room a member of `size` bytes needs, with the margin of its template, plus SAFETY_MARGIN. */
  const roomLikeTemplate = (member: string, size: number, template: MemberTemplate): number => {
    const templateRoom = roomOf(table, template.member);
    const templateData = readSarc(source.readFile(template.pack)).files.get(template.member);
    if (templateRoom === undefined || templateData === undefined) {
      throw new Error(`The size template "${template.member}" of "${member}" is missing in the game.`);
    }
    return Math.max(templateRoom, roundUp(size + (templateRoom - templateData.length) + SAFETY_MARGIN + (template.extraRoom ?? 0)));
  };

  for (const [gamePath, data] of request.files) {
    if (!gamePath.endsWith(".pack.zs")) {
      continue;
    }
    const originals = source.has(gamePath) ? readSarc(source.readFile(gamePath)).files : new Map<string, Uint8Array>();
    // A new pack made from a game pack: the members it takes as they are.
    const model = request.sizeTemplates.get(gamePath);
    const taken = model !== undefined && source.has(model) ? readSarc(source.readFile(model)).files : new Map<string, Uint8Array>();
    for (const [member, memberData] of readSarc(data).files) {
      const current = roomOf(table, member);
      const template = request.packMemberTemplates.get(member);
      if (current !== undefined) {
        // A member of the game made bigger: it keeps its margin.
        const original = originals.get(member);
        if (original === undefined || memberData.length <= original.length) {
          continue;
        }
        const kept = roomKeepingMargin(current, original.length, memberData.length);
        const room = template === undefined ? kept : Math.max(kept, roomLikeTemplate(member, memberData.length, template));
        if (room !== current) {
          setRoom(table, member, room);
          report.push(`${member}: ${current} -> ${room} (pack member ${memberData.length}).`);
        }
        continue;
      }
      if (template === undefined) {
        // The game's table leaves out a few members of its packs (the voxel NPCs' "ActorMaterialUsage"): so does ours.
        const original = taken.get(member);
        if (original !== undefined && Buffer.compare(original, memberData) === 0) {
          continue;
        }
        throw new Error(`The pack member "${member}" has no table entry and no size template.`);
      }
      const room = roomLikeTemplate(member, memberData.length, template);
      setRoom(table, member, room);
      report.push(`${member}: new pack member, ${room} (file ${memberData.length}).`);
    }
  }
  return { table: writeResourceSizeTable(table), report };
}
