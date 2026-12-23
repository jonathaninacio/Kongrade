/**
 * What a captured element needs besides its links (editor/viewer/assetCatalogue.ts), read from the game's files:
 *
 *   - its camera tickets: the camera file of its map ("Stage/Component/Camera/<map>.CameraParam.byml") keys each ticket
 *     by an object's Id ("Id.ObjId"); a copied object without its tickets stopped the game (the barrel cannon);
 *   - its preload lines: the lines of its map's preload list for the scenario ("SystemData/PreLoadList/<map>_<n>.byml")
 *     whose file name, up to its first dot, is a name the element gives: its actor, model and geometry (the lagoon's
 *     barrel cannon: "Pack/Actor/CannonBarrel.pack", "Model/CannonBarrel.CannonBarrel.bfres", "AS/CannonBarrel.root.asb"),
 *     the texts of its actor's pack (what the actor makes: an item box's "LifeItem", a piece's materials) and of its own
 *     fields (an NPC's event flow, "MonkeyFisherLakeLevel3"). The map's own name (every element has it, in
 *     "PlacementFileName") and names every actor shares ("Default"…) are left out. The objects every map has
 *     (checkpoints, bananas…) have no line there: the game loads them elsewhere; the screens (HUD, shops…) are the map's;
 *   - its texts: the messages whose label starts with its Id ("<Id>_TalkBalloon", "<Id>_Bananamond"), in one language
 *     (the patcher adds a message to every language);
 *   - its line in the banana lists ("BananamondInfoList.alsarc", "ObjId" = its Id), for a banana.
 *
 * Measured in the lagoon (scenario 1, 1,751 lines): the actors' and models' names give 986 lines, the packs' and fields'
 * texts most of the event flows and of what actors make; what is left is the map's own (scene, light, sounds, tables,
 * screens).
 */

import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { isBymlArray, isBymlHash, type BymlHash, type BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import { msbtLabels, readMsbt } from "../../core/formats/msbt.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import type { CapturedResources, ResourceOwner } from "./captureResourceTypes.ts";

export type { CapturedResources, ResourceOwner } from "./captureResourceTypes.ts";

const TEXT_LANGUAGE = "USen";
const MESSAGE_ARCHIVE_VERSIONS = ["300", "200", "100"];
const BANANA_LIST_FILE = "BananamondInfoList.alsarc.zs";

function rootOf(source: GameFileSource, path: string): BymlValue | undefined {
  return source.has(path) ? (readByml(source.readFile(path)).root ?? undefined) : undefined;
}

/** The camera tickets of a map, counted by object Id. */
export function cameraTicketCounts(source: GameFileSource, stage: string): Map<string, number> {
  const counts = new Map<string, number>();
  const root = rootOf(source, `Stage/Component/Camera/${stage}.CameraParam.byml`);
  const tickets = isBymlHash(root) ? root.entries.get("Tickets") : undefined;
  for (const ticket of isBymlArray(tickets) ? tickets.items : []) {
    const id = isBymlHash(ticket) ? ticket.entries.get("Id") : undefined;
    const objectId = isBymlHash(id) ? id.entries.get("ObjId") : undefined;
    if (typeof objectId === "string") {
      counts.set(objectId, (counts.get(objectId) ?? 0) + 1);
    }
  }
  return counts;
}

/** The lines of a map's preload list for a scenario (empty when it has none). */
export function preloadLines(source: GameFileSource, stage: string, scenario: number): string[] {
  const root = rootOf(source, `SystemData/PreLoadList/${stage}_${scenario}.byml.zs`);
  return isBymlArray(root) ? root.items.filter((item): item is string => typeof item === "string") : [];
}

/** A file name up to its first dot, without its folders ("Model/CannonBarrel.CannonBarrel.bfres" → "CannonBarrel"). */
export function stemOf(path: string): string {
  const fileName = path.slice(path.lastIndexOf("/") + 1);
  const dot = fileName.indexOf(".");
  return dot < 0 ? fileName : fileName.slice(0, dot);
}

/** Names every actor gives (shared files): they do not tie a line to an element. */
const SHARED_NAMES = new Set(["Default", "Invalid", "Undefined", "Base", "Common", "None", "Null"]);

/** The preload lines whose file name, up to its first dot, is one of these names (the map's own name left out). */
export function preloadLinesOf(lines: readonly string[], names: Iterable<string>, mapName = ""): string[] {
  const wanted = new Set([...names].filter((name) => name.length >= 3 && name !== mapName && !SHARED_NAMES.has(name)));
  return lines.filter((line) => wanted.has(stemOf(line)));
}

/** Field keys whose texts say where an element was placed, not what it uses. */
const PLACEMENT_KEYS = new Set(["Id", "Guid", "PreviousIds", "PlacementFileName", "PlacementPrefabId", "Links", "comment", "DisplayName"]);

/** The names an element's own fields give (the stems of their texts; its links and its placement left out). */
export function fieldNames(object: BymlHash): string[] {
  const names = new Set<string>();
  const walk = (value: BymlValue | undefined): void => {
    if (typeof value === "string") {
      names.add(stemOf(value));
    } else if (isBymlArray(value)) {
      value.items.forEach(walk);
    } else if (isBymlHash(value)) {
      value.entries.forEach((item) => walk(item));
    }
  };
  for (const [key, value] of object.entries) {
    if (!PLACEMENT_KEYS.has(key)) {
      walk(value);
    }
  }
  return [...names];
}

/**
 * Files an actor uses under names its pack does not give, by actor: DodgeBoy's eyes are another actor's, the voxel NPCs'
 * shared animations are written "VoxelNPC" where the packs say "VoxelNpc", and his material is named by his map's
 * palette (seen in game: he works in another map with all of them).
 */
const FURTHER_NAMES: Readonly<Record<string, readonly string[]>> = {
  Npc2DodgeBoy: ["DodgeBoyEyeCenter", "VoxelNPC", "VoxelNPC015"],
};

/** The names an actor's pack gives: its members' names and the stems of every text of its documents. */
export function actorPackNames(source: GameFileSource, actor: string): string[] {
  const path = `Pack/Actor/${actor}.pack.zs`;
  if (!source.has(path)) {
    return [];
  }
  const names = new Set<string>(FURTHER_NAMES[actor]);
  const walk = (value: BymlValue | undefined): void => {
    if (typeof value === "string") {
      names.add(stemOf(value));
    } else if (isBymlArray(value)) {
      value.items.forEach(walk);
    } else if (isBymlHash(value)) {
      value.entries.forEach((item) => walk(item));
    }
  };
  for (const [member, data] of readSarc(source.readFile(path)).files) {
    names.add(stemOf(member));
    if (member.endsWith(".bgyml") || member.endsWith(".byml")) {
      try {
        walk(readByml(data).root ?? undefined);
      } catch {
        // A member that is not a BYML document gives only its name.
      }
    }
  }
  return [...names];
}

/** Every message label of one language, by the Id its label starts with (labels "<Id>_…" only). */
export function textLabelsById(source: GameFileSource): Map<string, { file: string; label: string }[]> {
  const byId = new Map<string, { file: string; label: string }[]>();
  const archive = MESSAGE_ARCHIVE_VERSIONS.map((version) => `Mals/${TEXT_LANGUAGE}.Product.${version}.sarc.zs`).find((path) => source.has(path));
  if (archive === undefined) {
    return byId;
  }
  for (const [file, data] of readSarc(source.readFile(archive)).files) {
    if (!file.endsWith(".msbt")) {
      continue;
    }
    for (const label of msbtLabels(readMsbt(data)).keys()) {
      const id = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})_/.exec(label)?.[1];
      if (id !== undefined) {
        byId.set(id, [...(byId.get(id) ?? []), { file, label }]);
      }
    }
  }
  return byId;
}

/** The banana list lines, by banana Id. */
export function bananaRowsById(source: GameFileSource): Map<string, string> {
  const byId = new Map<string, string>();
  if (!source.has(BANANA_LIST_FILE)) {
    return byId;
  }
  for (const [member, data] of readSarc(source.readFile(BANANA_LIST_FILE)).files) {
    const root = readByml(data).root ?? undefined;
    const list = isBymlHash(root) ? root.entries.get("Bananamond") : undefined;
    for (const row of isBymlArray(list) ? list.items : []) {
      const objectId = isBymlHash(row) ? row.entries.get("ObjId") : undefined;
      if (typeof objectId === "string") {
        byId.set(objectId, member);
      }
    }
  }
  return byId;
}

/** The resources of these elements (an element and its dependencies), each found once. */
export function resourcesOf(
  owners: readonly ResourceOwner[],
  mapName: string,
  found: {
    readonly tickets: ReadonlyMap<string, number>;
    readonly preload: readonly string[];
    readonly texts: ReadonlyMap<string, readonly { file: string; label: string }[]>;
    readonly bananas: ReadonlyMap<string, string>;
  },
): CapturedResources {
  const ids = [...new Set(owners.map((owner) => owner.id))];
  const names = new Set(owners.flatMap((owner) => [owner.unitName, owner.modelName ?? "", owner.pieceGeometry ?? "", ...(owner.names ?? [])]));
  return {
    cameraTickets: ids.flatMap((objectId) => {
      const count = found.tickets.get(objectId) ?? 0;
      return count > 0 ? [{ objectId, count }] : [];
    }),
    preloadPaths: preloadLinesOf(found.preload, names, mapName),
    texts: ids.flatMap((id) => found.texts.get(id) ?? []),
    bananaRows: ids.flatMap((objectId) => {
      const member = found.bananas.get(objectId);
      return member === undefined ? [] : [{ member, objectId }];
    }),
  };
}
