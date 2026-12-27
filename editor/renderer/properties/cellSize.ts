/**
 * The size of the voxel cells of a piece or of a Write block.
 */

import { cellSizeOf, DEFAULT_PIECE_CELL_SIZE, PIECE_CELL_SIZES, pieceTypeOf } from "../../viewer/blocks/pieceCells.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { withPlacementCellSize } from "../../viewer/document/placementSettings.ts";
import { changeMod } from "../create/changeMod.ts";
import { text } from "../strings.ts";
import { api } from "../window/viewerApi.ts";
import { captionedControl, menu, mutedText } from "./controls.ts";

/** The size of the file of each piece, in bytes. It is measured once. */
const fileSizes = new Map<string, Promise<number>>();

function cellSizeName(size: number): string {
  const name = text.cellKind(size);
  return size === DEFAULT_PIECE_CELL_SIZE ? text.createInfo.cellSizeDefault(name) : name;
}

/**
 * The menu of the cell sizes, then what the one chosen gives. `piece` also shows how heavy each size makes its file.
 */
export function cellSizeChoice(placement: ModPlacement, piece: string | null = null): HTMLElement[] {
  const words = text.createInfo;
  const chosen = cellSizeOf(placement);
  const choices = PIECE_CELL_SIZES.map((size) => [String(size), cellSizeName(size)] as const);
  const sizes = menu(choices, String(chosen), (value) => {
    const size = Number(value);
    changeMod((mod) => withPlacementCellSize(mod, placement.id, size === DEFAULT_PIECE_CELL_SIZE ? null : size));
  });
  const what = text.cellType(chosen, pieceTypeOf(chosen));
  if (piece !== null) {
    showWeights(sizes, piece);
  }
  return [captionedControl(words.cellSize, words.cellSizeHelp, sizes), mutedText(piece === null ? what : `${what} ${words.cellSizeNote}`)];
}

/**
 * Adds to each size of the menu how heavy the file of the piece is with it, before its rains.
 *
 * Only the default size is measured, in less than a second. The file holds the surface of the piece, so its weight goes
 * down with the square of the size. For a piece of 0.5 m cells, this gives 403 KB instead of 380.
 */
function showWeights(sizes: HTMLSelectElement, piece: string): void {
  const measured = fileSizes.get(piece) ?? api.pieceFileSize(piece, DEFAULT_PIECE_CELL_SIZE);
  fileSizes.set(piece, measured);
  void measured.then(
    (bytes) => {
      for (const option of sizes.options) {
        const size = Number(option.value);
        const isMeasured = size === DEFAULT_PIECE_CELL_SIZE;
        const weight = isMeasured ? bytes : bytes * (DEFAULT_PIECE_CELL_SIZE / size) ** 2;
        option.textContent = text.createInfo.cellSizeWeight(cellSizeName(size), weight, !isMeasured);
      }
    },
    // The names stay without a weight when the piece cannot be read.
    () => undefined,
  );
}
