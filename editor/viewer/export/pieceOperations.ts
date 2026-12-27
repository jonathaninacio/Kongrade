/**
 * The voxel pieces of a mod: pieces of the game, imported models, and Write blocks with the Erase and Dig blocks that
 * cut them.
 *
 * The patcher makes all of them when it installs the mod. A mere copy of a piece of the game would stay invisible, so
 * even that one is made again.
 */

import type {
  NamedObject,
  WrittenAddVoxelPiece,
  WrittenModelElement,
  WrittenRain,
  WrittenSolid,
  WrittenSolidPiece,
} from "../../../core/bnzon/writtenOperations.ts";
import type { WrittenFields, WrittenPoint } from "../../../core/bnzon/writtenValues.ts";
import { dataNumber } from "../../../core/formats/numbers.ts";
import { writeStl } from "../../../core/formats/stl.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { SolidRelief } from "../../../core/voxel/solids/solidTypes.ts";
import type { BlockSolid } from "../bake/blockSolids.ts";
import { type WriteBlockPiece, writeBlockPieces } from "../bake/writeBlockPieces.ts";
import { cellSizeOf, pieceTypeOf } from "../blocks/pieceCells.ts";
import type { CapturedElement } from "../catalogue/capturedAsset.ts";
import { type ImportedModel, modelsOf } from "../document/importedModel.ts";
import type { ModPlacement } from "../document/modDocument.ts";
import { paletteOfParts } from "../document/modelMaterials.ts";
import { decodeTriangles } from "../document/modelTriangles.ts";
import { elementTransform } from "../document/placementAsset.ts";
import { worldResetOf } from "../mood/worldMood.ts";
import { rainsOn } from "../rain/rainOrder.ts";
import type { GameCopy, ModelCopy } from "./copiesOfMod.ts";
import { copySeed, modelAssetPath, pieceName, solidSeed } from "./exportNames.ts";
import type { PatchDraft } from "./patchDraft.ts";
import { BREAK_MODEL, BREAK_SETTINGS } from "./scripts/scriptObjects.ts";
import { writeBlockComment } from "./writeBlockComment.ts";
import { changedFields, priorityField, roundedPoint } from "./writtenPlaces.ts";

const NO_TURN = roundedPoint([0, 0, 0]);
const NO_STRETCH = roundedPoint([1, 1, 1]);

/** What a piece of the mod is made of, and where it goes. */
interface NewPiece extends Pick<WrittenAddVoxelPiece, "derived" | "model" | "solids"> {
  readonly seed: string;
  /** Its place in its group. */
  readonly index?: number;
  readonly at: Vector3;
  readonly cellSize: number;
  readonly comment: string;
  readonly palette: string | undefined;
  readonly objectModel?: NamedObject | undefined;
  readonly settings?: WrittenFields | undefined;
}

/** Whether an element is a voxel piece of the game. */
export function isVoxelPiece(element: Pick<CapturedElement, "className">): boolean {
  return element.className === "VoxelFixMapParts";
}

function addedPiece(draft: PatchDraft, placement: ModPlacement, piece: NewPiece): WrittenAddVoxelPiece {
  const { seed, index, at, cellSize, comment, palette, objectModel, settings, ...source } = piece;
  const removesDecor = draft.placements.worldMood.some((block) => worldResetOf(block).actorDecor);
  return {
    operation: "addVoxelPiece",
    ...draft.map,
    name: pieceName(draft.namespace, placement, index),
    partsType: pieceTypeOf(cellSize),
    position: draft.point(at),
    idSeed: seed,
    comment: `MOD: ${comment}`,
    ...source,
    objectModel,
    palette,
    removeActorDecor: removesDecor ? true : undefined,
    set: changedFields({ ...priorityField(placement), ...settings }),
  };
}

/** A piece made from one of the game's. `index` is the place of the element in its copy. */
export function derivedPiece(draft: PatchDraft, { placement, asset }: GameCopy, element: CapturedElement, index: number): WrittenAddVoxelPiece {
  const shown = elementTransform(placement, asset.element, element);
  const { materials = {} } = placement;
  const cellSize = cellSizeOf(placement);
  return addedPiece(draft, placement, {
    seed: copySeed(placement, element.id),
    index,
    at: shown.position,
    cellSize,
    comment: `${placement.label}, derived from ${element.unitName}`,
    // Without a palette chosen by the author, the piece keeps the one of its map: Create shows it with that one.
    palette: placement.palette ?? draft.paletteOf(asset, element),
    derived: {
      piece: element.unitName,
      ...turnAndStretch(shown),
      cellSize,
      materials: Object.keys(materials).length === 0 ? undefined : materials,
      rainfalls: paintedRains(draft, placement),
    },
  });
}

/** A piece made from an imported model. */
export function modelPiece(draft: PatchDraft, { placement, model }: ModelCopy): WrittenAddVoxelPiece {
  return addedPiece(draft, placement, {
    seed: `${placement.id}/model`,
    at: placement.position,
    cellSize: model.cellSize,
    comment: `${placement.label}, made from the model ${model.name}`,
    palette: placement.palette ?? paletteOfParts(model.elements) ?? undefined,
    model: { elements: modelFiles(draft, model), ...turnAndStretch(placement), cellSize: model.cellSize, rainfalls: paintedRains(draft, placement) },
  });
}

/** The pieces of the Write blocks. `breakable` has the seeds of the ones that a script breaks. */
export function solidPieces(draft: PatchDraft, breakable: ReadonlySet<string>): WrittenAddVoxelPiece[] {
  const pieces = writeBlockPieces(draft.placements.solid, modelsOf(draft.document), draft.rains);
  return pieces.map((piece) => {
    const { block, origin } = piece;
    const seed = solidSeed(block.id);
    const breaks = breakable.has(seed);
    return addedPiece(draft, block, {
      seed,
      at: origin,
      cellSize: cellSizeOf(block),
      comment: writeBlockComment(piece),
      palette: block.palette,
      solids: solidsOf(draft, piece),
      objectModel: breaks ? BREAK_MODEL : undefined,
      settings: breaks ? BREAK_SETTINGS : undefined,
    });
  });
}

function solidsOf(draft: PatchDraft, { block, solids }: WriteBlockPiece): WrittenSolidPiece {
  return {
    solids: solids.map((solid) => solidOf(draft, solid)),
    // Each solid has a turn and a size of its own.
    rotation: NO_TURN,
    scale: NO_STRETCH,
    cellSize: cellSizeOf(block),
    rainfalls: paintedRains(draft, block),
  };
}

function solidOf(draft: PatchDraft, { form, effect, center, size, rotation, material, model, sides, rounding, relief }: BlockSolid): WrittenSolid {
  return {
    form,
    effect,
    center: roundedPoint(center),
    size: roundedPoint(size),
    rotation: roundedPoint(rotation),
    material,
    model: model === undefined ? undefined : modelFiles(draft, model),
    sides,
    rounding: rounding === undefined ? undefined : dataNumber(rounding),
    relief: relief === undefined ? undefined : reliefOf(relief),
  };
}

function reliefOf({ noise, strength, size, seed, lowerHalf }: SolidRelief): SolidRelief {
  return { noise, strength: dataNumber(strength), size: dataNumber(size), seed, lowerHalf: lowerHalf === true ? true : undefined };
}

/** The elements of a model, each with its STL file. The files go in the package, once however many copies there are. */
function modelFiles({ assets }: PatchDraft, model: ImportedModel): WrittenModelElement[] {
  return model.elements.map((element, index) => {
    const file = modelAssetPath(model, index);
    if (!assets.has(file)) {
      assets.set(file, writeStl(decodeTriangles(element.triangles), `Kongrade Editor: ${model.name} / ${element.name}`));
    }
    return { file, material: element.material };
  });
}

function turnAndStretch({ rotation, scale }: Pick<ModPlacement, "rotation" | "scale">): { readonly rotation: WrittenPoint; readonly scale: WrittenPoint } {
  return { rotation: roundedPoint(rotation), scale: roundedPoint(scale) };
}

/** The rains painted on a piece: all those of the mod, unless the author keeps the piece out of the rain. */
function paintedRains({ rains, point }: PatchDraft, placement: ModPlacement): WrittenRain[] {
  return rainsOn(placement, rains).map(({ center, rotation, scale, ...settings }) => ({
    ...settings,
    center: point(center),
    ...turnAndStretch({ rotation, scale }),
  }));
}
