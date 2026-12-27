/**
 * The materials that the terrain uses, each with the number of pieces that have it.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { copyObjectOf, gameLayerShown } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { mapState } from "../map/mapState.ts";
import { pieceMaterialNames } from "../scene/drawnElements.ts";
import { materialColor } from "../scene/materialColors.ts";
import { isModded } from "../scene/modColors.ts";
import { text } from "../strings.ts";
import { edibleMark } from "./edibleMark.ts";
import { gameMaterials } from "./gameMaterials.ts";
import { materialFold, materialSquare } from "./materialLabels.ts";

/** The two sides that a piece can come from: the original level, or the mod. */
const SIDES = ["original", "mod"] as const;
type Side = (typeof SIDES)[number];

interface TerrainPiece {
  /** The slots of its materials. */
  readonly slots: readonly string[];
  readonly side: Side;
}

interface MaterialUse {
  readonly count: number;
  readonly sides: ReadonlySet<Side>;
}

/** The materials of the map shown in View. An eraser piece has no material of its own. */
export function mapMaterials(): HTMLElement[] {
  return materialList(mapPieces());
}

/** The materials of the mod, and those of the map under it when it shows. */
export function modMaterials(): HTMLElement[] {
  const copies = (modState.modDocument?.placements ?? []).flatMap((placement): TerrainPiece[] => {
    const piece = copyObjectOf(placement)?.pieceGeometry ?? null;
    return piece === null ? [] : [{ slots: slotsOf(piece).map((slot) => placement.materials?.[slot] ?? slot), side: "mod" }];
  });
  return materialList(gameLayerShown() ? [...mapPieces().map(({ slots }) => ({ slots, side: "original" as const })), ...copies] : copies);
}

function mapPieces(): TerrainPiece[] {
  return (mapState.current?.objects ?? []).flatMap((object) =>
    object.isEraser || object.pieceGeometry === null ? [] : [{ slots: slotsOf(object.pieceGeometry), side: isModded(object) ? "mod" : "original" }],
  );
}

function slotsOf(piece: string): readonly string[] {
  return pieceMaterialNames.get(piece) ?? [];
}

function materialList(pieces: readonly TerrainPiece[]): HTMLElement[] {
  const uses = new Map<string, MaterialUse>();
  for (const { slots, side } of pieces) {
    for (const slot of slots) {
      const use = uses.get(slot);
      uses.set(slot, { count: (use?.count ?? 0) + 1, sides: new Set([...(use?.sides ?? []), side]) });
    }
  }
  const rows = [...uses].sort(([first], [second]) => first.localeCompare(second)).map(([slot, use]) => usedMaterialRow(slot, use));
  return rows.length === 0 ? [] : [makeElement("h3", text.sceneMaterials), ...rows];
}

function usedMaterialRow(slot: string, { count, sides }: MaterialUse): HTMLElement {
  const marks = makeElement("span", "", "material-sides");
  marks.append(...SIDES.map((side) => sideMark(side, sides.has(side))));
  const row = materialRow(slot);
  row.append(marks, makeElement("span", text.pieces(count), "count"));
  return row;
}

/** A mark for a side. It is faint when no piece of this side has the material. */
function sideMark(side: Side, isUsed: boolean): HTMLElement {
  const mark = makeElement("span", "", `side-mark ${side}`);
  mark.title = text.materialSides[side];
  mark.classList.toggle("absent", !isUsed);
  return mark;
}

/** A slot with its square. When its material is known, a closed fold holds what this material does. */
export function materialRow(slot: string, material: string | null = null): HTMLElement {
  const row = makeElement("div", "", "material");
  row.append(materialSquare(slot, material), makeElement("span", slot), edibleMark(gameMaterials, material));
  if (material !== null) {
    const fold = materialFold(false);
    fold.show(material, slot, null);
    row.append(fold.element);
  }
  return row;
}

/** The small square of a piece in a list: the colour of its material, or a rainbow when it has several. */
export function pieceSquare(slots: readonly string[]): HTMLElement | null {
  const names = [...new Set(slots)];
  const [only] = names;
  if (only === undefined) {
    return null;
  }
  const isSeveral = names.length > 1;
  const square = makeElement("span", "", isSeveral ? "list-swatch several" : "list-swatch");
  square.title = names.join("\n");
  if (!isSeveral) {
    square.style.background = `#${materialColor(only).getHexString()}`;
  }
  return square;
}
