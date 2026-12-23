/**
 * The number of resources a map can hold: "SceneResourceMainCapacityNum", one row per map in the game's table
 * "RSDB/HeapSize.Product.<n>.rstbl.byml" (1,800 for most maps, up to 2,700 for the biggest).
 *
 * The game writes every file a map loads in a register of that size. Once it is full, a file is still loaded but not
 * registered: the game cannot find it again, nor put it away when the map is left. The map works the first time, and
 * the game crashed when a save was loaded again after a return to the title screen (2026-12-22: 829 lines added to a
 * map of 1,121, for 1,800 places). No map of the game fills more than 92 % of its places.
 *
 * So a map gets as many places as the mods add lines to its preload list: it keeps the free places it had. The small
 * maps without a row (677 lines at most) keep the 1,800 places the game gives them.
 */

import { readByml } from "../formats/byml/bymlReader.ts";
import { BymlTypeCode, isBymlArray, isBymlHash, isBymlScalar, type BymlHash, type BymlScalar } from "../formats/byml/bymlTypes.ts";
import { writeByml } from "../formats/byml/bymlWriter.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";

/** The versions of the table, newest first: the game reads the newest it has. */
const CAPACITY_TABLE_VERSIONS = ["200", "100"];
const CAPACITY_KEY = "SceneResourceMainCapacityNum";
const ROW_KEY = "__RowId";

export interface RaisedCapacities {
  readonly gamePath: string;
  /** The new table, not compressed. */
  readonly data: Uint8Array;
  /** One line per map that changed, for the user. */
  readonly report: readonly string[];
}

function rowOf(mapName: string): string {
  return `Work/HeapSize/${mapName}.al__HeapSize.gyml`;
}

function placesOf(row: BymlHash, mapName: string): number {
  const value = row.entries.get(CAPACITY_KEY);
  if (!isBymlScalar(value) || value.typeCode !== BymlTypeCode.int32) {
    throw new Error(`the number of resources "${mapName}" can hold is not a whole number.`);
  }
  return new DataView(value.bytes.buffer, value.bytes.byteOffset, 4).getInt32(0, true);
}

function int32(value: number): BymlScalar {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setInt32(0, value, true);
  return { kind: "scalar", typeCode: BymlTypeCode.int32, bytes };
}

/**
 * The table with room for the lines added to the preload lists: `addedLines` gives, for each map, the most lines added
 * to one of its lists (one list per scenario, and one scenario is loaded at a time). Null when nothing changes.
 */
export function raiseCapacities(source: GameFileSource, addedLines: ReadonlyMap<string, number>): RaisedCapacities | null {
  const gamePath = CAPACITY_TABLE_VERSIONS.map((version) => `RSDB/HeapSize.Product.${version}.rstbl.byml.zs`).find((path) => source.has(path));
  if (gamePath === undefined) {
    return null;
  }
  const document = readByml(source.readFile(gamePath));
  const root = document.root ?? undefined;
  if (!isBymlArray(root)) {
    throw new Error(`"${gamePath}" is not a list of rows.`);
  }
  const rows = [...root.items];
  const report: string[] = [];
  for (const [mapName, added] of addedLines) {
    const index = rows.findIndex((candidate) => isBymlHash(candidate) && candidate.entries.get(ROW_KEY) === rowOf(mapName));
    const row = rows[index];
    if (added <= 0 || !isBymlHash(row)) {
      continue;
    }
    const places = placesOf(row, mapName);
    rows[index] = { kind: "hash", entries: new Map(row.entries).set(CAPACITY_KEY, int32(places + added)) };
    report.push(`${mapName}: room for ${places + added} resources instead of ${places} (${added} added to load).`);
  }
  if (report.length === 0) {
    return null;
  }
  const data = writeByml({ kind: "array", items: rows }, { endianness: document.endianness, version: document.version });
  return { gamePath, data, report };
}
