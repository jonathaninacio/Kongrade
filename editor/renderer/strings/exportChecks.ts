/** What the Export environment says of each problem that a check of the mod found. */

import { roundTo, shownNumber } from "../../../core/formats/numbers.ts";
import type { ExportCheck } from "../../viewer/checks/exportCheckTypes.ts";
import { counted } from "./counted.ts";

type CheckOf<Kind extends ExportCheck["kind"]> = Extract<ExportCheck, { kind: Kind }>;

/** The place of a block, in metres. Null when the check is not about a block that has a place. */
type Place = readonly number[] | null;

const NEVER_BREAKS = "It will not be in the game. A script that waits for it to break will never go on.";
const BYTES_IN_MEGABYTE = 1024 * 1024;

/** The sentence of a check. `place` is where its block is. */
export function exportCheckLine(check: ExportCheck, place: Place = null): string {
  switch (check.kind) {
    case "erasedBlock":
      return `${blockAt(check.label, place)}: the Erase and Dig blocks take all of it away. ${NEVER_BREAKS} Move it out of them.`;
    case "tooSmallBlock":
      return tooSmallBlock(check, place);
    case "repeatedSeed":
      return (
        `${check.count} objects of the mod would get the same Id in the game, from "${check.seed}". ` +
        "Kongrade Patcher refuses such a mod, so it cannot be exported yet."
      );
    case "goneTargets":
      return goneTargets(check);
    case "gameFile":
      return (
        `${check.file} is an exact copy of a file of the game: ${check.gamePath}. ` +
        "This file belongs to the developers of the game. A mod that holds it may be forbidden."
      );
    case "bigPackage":
      return `The mod weighs ${(check.bytes / BYTES_IN_MEGABYTE).toFixed(1)} MB: it will be slow to share and to install.`;
    case "otherGameVersion":
      return (
        `This mod was made with version ${check.made} of the game; version ${check.installed} is installed. ` +
        "The elements that it copies from the game may have changed. Try the mod in the game before you share it."
      );
  }
}

function blockAt(label: string, place: Place): string {
  return place === null ? label : `${label} at ${place.map((metres) => roundTo(metres, 1)).join(", ")}`;
}

function tooSmallBlock(check: CheckOf<"tooSmallBlock">, place: Place): string {
  const cell = shownNumber(check.cellSize);
  const advice = check.smallestCells ? `. Cells of ${cell} m are the smallest.` : ", or give it smaller cells.";
  return (
    `${blockAt(check.label, place)}: it is too small for its cells of ${cell} m. A cell is kept only when its centre is inside the block. ` +
    `Here, none is. ${NEVER_BREAKS} ` +
    `Make it at least ${shownNumber(check.safeSize)} m wide${advice}`
  );
}

function goneTargets({ label, events, actions }: CheckOf<"goneTargets">): string {
  const uses = [
    ...(events > 0 ? [`waits for ${counted(events, "element")}`] : []),
    ...(actions > 0 ? [`acts on ${counted(actions, "element")}`] : []),
  ].join(" and ");
  return events + actions === 1
    ? `Script “${label}” ${uses} that is no longer in the mod. Choose another in Script, or remove this card.`
    : `Script “${label}” ${uses} that are no longer in the mod. Choose others in Script, or remove these cards.`;
}
