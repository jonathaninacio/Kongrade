/**
 * What "Bake" makes: one job for each piece of ground of the mod. The main program does the jobs.
 */

import { bakedGroupOf } from "../../viewer/bake/bakedGroups.ts";
import { type PreviewAsset, type PreviewJob, previewJobs } from "../../viewer/bake/previewJobs.ts";
import type { CapturedElement } from "../../viewer/catalogue/capturedAsset.ts";
import { modelsOf } from "../../viewer/document/importedModel.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { presetsOfChosenPalette } from "../../viewer/materials/voxelMaterialChoice.ts";
import type { PieceSource } from "../scene/drawingFacts.ts";
import { assetPresetsOf } from "./assetDrawings.ts";
import { assetOfPlacement, assetShapesOf, capturedAsObject, copyObjectOf } from "./modElements.ts";
import { CHOSEN_PALETTE_KEY, modPiecePalette, readGamePalettes } from "./modPalettes.ts";
import { modState } from "./modState.ts";

/** What a job needs of the card of an element. Undefined when the element does not come from a card. */
export function previewAssetOf(placement: ModPlacement): PreviewAsset | undefined {
  const asset = assetOfPlacement(placement);
  if (asset === undefined) {
    return undefined;
  }
  const { element, parts, key } = asset;
  const piece = element.list === "VoxelObjList" ? (assetShapesOf.get(key)?.[0]?.pieceGeometry ?? null) : null;
  return { element, parts, piece };
}

export function currentJobs(): PreviewJob[] {
  return jobsOf(modState.modDocument?.placements ?? []);
}

function jobsOf(placements: readonly ModPlacement[]): PreviewJob[] {
  return modState.modDocument === null ? [] : previewJobs(placements, previewAssetOf, modelsOf(modState.modDocument));
}

/** The text of a job changes when anything in the job changes. So it tells whether a baked piece is still right. */
export function textOfJob(job: PreviewJob): string {
  return JSON.stringify(job);
}

/** The jobs that show a block: its own, or the ones of the blocks that it digs. */
export function blockJobs(id: string): PreviewJob[] {
  const placements = modState.modDocument?.placements ?? [];
  const jobs = currentJobs();
  const own = jobs.filter((job) => job.placementId === pieceIdOf(id));
  if (own.length > 0) {
    return own;
  }
  // Without the block, only the jobs of the blocks that it digs are different.
  const without = new Map(jobsOf(placements.filter((placement) => placement.id !== id)).map((job) => [job.placementId, textOfJob(job)]));
  return jobs.filter((job) => job.solids !== undefined && without.get(job.placementId) !== textOfJob(job));
}

/** The blocks that are baked together make one piece, which has the Id of the first one. */
function pieceIdOf(id: string): string {
  return bakedGroupOf(modState.modDocument?.placements ?? [], id)?.members[0]?.id ?? id;
}

/** The element and the palettes that give its materials to a baked piece. Null when they are not known. */
export async function bakedSourceOf(job: PreviewJob, placement: ModPlacement): Promise<PieceSource | null> {
  if (job.solids !== undefined) {
    return await blockSource(placement);
  }
  const asset = assetOfPlacement(placement);
  const object = copyObjectOf(placement);
  if (asset === undefined || object === null || !assetShapesOf.has(asset.key)) {
    return null;
  }
  const presets = assetPresetsOf.get(asset.key) ?? {};
  if (placement.palette === undefined) {
    return { object, presets };
  }
  const palettes = await readGamePalettes();
  return {
    object: { ...object, fields: { ...object.fields, MaterialPresetKeyName: CHOSEN_PALETTE_KEY } },
    presets: { ...presets, [CHOSEN_PALETTE_KEY]: palettes[placement.palette] ?? {} },
  };
}

/**
 * A Write block does not come from a map. Without a palette of its own, it takes the one of the first piece of the mod.
 */
async function blockSource(placement: ModPlacement): Promise<PieceSource> {
  const palette = placement.palette ?? modPiecePalette();
  const palettes = await readGamePalettes();
  const element: CapturedElement = {
    id: placement.id,
    list: "VoxelObjList",
    className: "VoxelFixMapParts",
    unitName: "WriteBlock",
    label: placement.label,
    position: placement.position,
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    modelName: null,
    links: [],
    fields: palette === null ? {} : { MaterialPresetKeyName: CHOSEN_PALETTE_KEY },
  };
  return {
    object: capturedAsObject(element, { pieceGeometry: null, piecePrimitive: null, modelName: null }),
    presets: palette === null ? palettes : presetsOfChosenPalette(palettes, palette, CHOSEN_PALETTE_KEY),
  };
}
