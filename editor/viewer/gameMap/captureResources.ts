/**
 * Finds what an object of the game needs to work in another map: its cameras, its files, its texts, and its line in the
 * lists of bananas.
 *
 * Without its cameras, a copied barrel stops the game.
 */

import { fieldOf, objectsOf } from "../../../core/formats/byml/bymlEdits.ts";
import type { BymlHash } from "../../../core/formats/byml/bymlTypes.ts";
import { readSarc } from "../../../core/formats/sarc.ts";
import { readMsbt } from "../../../core/formats/texts/msbtFile.ts";
import { msbtLabels } from "../../../core/formats/texts/msbtLabels.ts";
import { messageArchivePath } from "../../../core/game/messageArchive.ts";
import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";
import { cameraFileOf } from "../../../core/patcher/cameras/cameraTickets.ts";
import { remember } from "../../../core/remember.ts";
import { rootOf } from "../../../core/voxel/materials/materialFiles.ts";
import type { CapturedResources, MessageLabel, ResourceOwner } from "./captureResourceTypes.ts";
import { existingLines, linesWithNames, namesInFields, namesInPack, readPreloadList } from "./usedNames.ts";

/** Each text has the same label in all the languages, so one of them is enough. */
const LANGUAGE = "USen";
const BANANA_LIST_FILE = "BananamondInfoList.alsarc.zs";
/** The start of the label of a text of an object: the Id of the object. */
const OBJECT_LABEL = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})_/;

/** What a map has for its objects. Everything but the lines of the preload list is by the Id of the object. */
export interface MapResources {
  /** How many cameras an object has. */
  readonly tickets: ReadonlyMap<string, number>;
  readonly preload: readonly string[];
  readonly texts: ReadonlyMap<string, readonly MessageLabel[]>;
  /** The list that has the line of a banana. */
  readonly bananas: ReadonlyMap<string, string>;
}

/** An object that needs resources, and the names that its fields and its pack have (`usedNames.ts`). */
export interface NamedOwner extends ResourceOwner {
  readonly names?: readonly string[];
}

/**
 * Reads the resources of the objects of a map. What was read once is kept, because the user can capture many objects of
 * the same map.
 */
export class ResourceReader {
  readonly #source: GameFileSource;
  readonly #stage: string;
  readonly #scenario: number;
  readonly #namesInPacks = new Map<string, string[]>();
  #map: MapResources | null = null;

  constructor(source: GameFileSource, stage: string, scenario: number) {
    this.#source = source;
    this.#stage = stage;
    this.#scenario = scenario;
  }

  /** `placed` has the objects of the map, by Id. */
  resourcesOf(owners: readonly ResourceOwner[], placed: ReadonlyMap<string, BymlHash>): CapturedResources {
    const source = this.#source;
    this.#map ??= {
      tickets: readCameraTickets(source, this.#stage),
      preload: readPreloadList(source, this.#stage, this.#scenario),
      texts: readTextLabels(source),
      bananas: readBananaLists(source),
    };
    const named = owners.map((owner) => {
      const object = placed.get(owner.id);
      const inPack = remember(this.#namesInPacks, owner.unitName, () => namesInPack(source, owner.unitName));
      return { ...owner, names: [...inPack, ...(object === undefined ? [] : namesInFields(object))] };
    });
    const resources = resourcesOf(named, this.#stage, this.#map);
    return { ...resources, preloadPaths: existingLines(source, resources.preloadPaths) };
  }
}

export function resourcesOf(owners: readonly NamedOwner[], stage: string, map: MapResources): CapturedResources {
  const ids = [...new Set(owners.map(({ id }) => id))];
  const names = owners.flatMap((owner) => [owner.unitName, owner.modelName ?? "", owner.pieceGeometry ?? "", ...(owner.names ?? [])]);
  return {
    cameraTickets: ids.map((objectId) => ({ objectId, count: map.tickets.get(objectId) ?? 0 })).filter(({ count }) => count > 0),
    preloadPaths: linesWithNames(map.preload, names, stage),
    texts: ids.flatMap((id) => map.texts.get(id) ?? []),
    bananaRows: ids.flatMap((objectId) => {
      const member = map.bananas.get(objectId);
      return member === undefined ? [] : [{ member, objectId }];
    }),
  };
}

/** How many cameras each object of a map has. */
function readCameraTickets(source: GameFileSource, stage: string): Map<string, number> {
  const path = cameraFileOf(stage);
  const tickets = source.has(path) ? objectsOf(fieldOf(rootOf(source.readFile(path)), "Tickets")) : [];
  const counts = new Map<string, number>();
  for (const ticket of tickets) {
    const id = fieldOf(ticket.entries.get("Id"), "ObjId");
    if (typeof id === "string") {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return counts;
}

/** The labels of the texts of the game that belong to an object, by its Id. */
function readTextLabels(source: GameFileSource): Map<string, MessageLabel[]> {
  const archive = messageArchivePath(source, LANGUAGE);
  const files = archive === undefined ? [] : [...readSarc(source.readFile(archive)).files];
  const byId = new Map<string, MessageLabel[]>();
  for (const [file, data] of files.filter(([name]) => name.endsWith(".msbt"))) {
    for (const label of msbtLabels(readMsbt(data)).keys()) {
      const id = OBJECT_LABEL.exec(label)?.[1];
      if (id !== undefined) {
        remember(byId, id, () => []).push({ file, label });
      }
    }
  }
  return byId;
}

/** The list that has each banana of the game. */
function readBananaLists(source: GameFileSource): Map<string, string> {
  const lists = source.has(BANANA_LIST_FILE) ? [...readSarc(source.readFile(BANANA_LIST_FILE)).files] : [];
  return new Map(
    lists.flatMap(([member, data]) =>
      objectsOf(fieldOf(rootOf(data), "Bananamond")).flatMap((line) => {
        const id = line.entries.get("ObjId");
        return typeof id === "string" ? [[id, member] as const] : [];
      }),
    ),
  );
}
