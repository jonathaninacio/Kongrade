/**
 * How many files a map can load. The game has a table with this number, one row for each map.
 *
 * The game keeps a register of the files that it has loaded, and the number is the size of this register. ⚠️ When the
 * register is full, the game still loads a file, but it cannot find it again. The map works the first time, and the
 * game stops when the map is loaded again.
 *
 * So a map gets as many places more as the mods make it load files. A small map has no row in the table, and always has
 * enough places.
 */

import { fieldOf, listValue, withFields } from "../formats/byml/bymlEdits.ts";
import { int32Of, int32Value } from "../formats/byml/bymlNumbers.ts";
import { readByml } from "../formats/byml/bymlReader.ts";
import { isBymlArray, isBymlHash } from "../formats/byml/bymlTypes.ts";
import { writeByml } from "../formats/byml/bymlWriter.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";

/** The versions of the table, newest first. The game reads the newest. */
const TABLE_VERSIONS = ["200", "100"];
const CAPACITY_FIELD = "SceneResourceMainCapacityNum";
const ROW_NAME_FIELD = "__RowId";

export interface RaisedCapacities {
  readonly gamePath: string;
  /** The new table. It is not compressed. */
  readonly data: Uint8Array;
  /** One line for each map that changed. */
  readonly report: readonly string[];
}

/**
 * Gives the table with room for more files. `addedLines` says how many files the mods add to each map. Null: nothing
 * changes.
 */
export function raiseCapacities(source: GameFileSource, addedLines: ReadonlyMap<string, number>): RaisedCapacities | null {
  const gamePath = TABLE_VERSIONS.map((version) => `RSDB/HeapSize.Product.${version}.rstbl.byml.zs`).find((path) => source.has(path));
  if (gamePath === undefined) {
    return null;
  }
  const document = readByml(source.readFile(gamePath));
  if (document.root === null || !isBymlArray(document.root)) {
    throw new Error(`"${gamePath}" is not a list of rows.`);
  }
  const rows = [...document.root.items];
  const report: string[] = [];
  for (const [map, added] of addedLines) {
    const index = rows.findIndex((row) => fieldOf(row, ROW_NAME_FIELD) === `Work/HeapSize/${map}.al__HeapSize.gyml`);
    const row = rows[index];
    if (added > 0 && isBymlHash(row)) {
      const places = int32Of(row.entries.get(CAPACITY_FIELD));
      if (places === undefined) {
        throw new Error(`the number of resources "${map}" can hold is not a whole number.`);
      }
      rows[index] = withFields(row, [[CAPACITY_FIELD, int32Value(places + added)]]);
      report.push(`${map}: room for ${places + added} resources instead of ${places} (${added} added to load).`);
    }
  }
  return report.length === 0 ? null : { gamePath, data: writeByml(listValue(rows), document), report };
}
