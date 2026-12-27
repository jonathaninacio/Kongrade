/**
 * "Bake": shows the ground of the mod as the game will show it, with its rains and its holes.
 *
 * It is only a picture in Create. Nothing of it is written in the mod.
 */

import * as THREE from "three";
import type { JsonObject } from "../../../core/formats/json.ts";
import { idsOf } from "../../viewer/aiActions/elements.ts";
import { bakedGroupOf } from "../../viewer/bake/bakedGroups.ts";
import type { PreviewJob } from "../../viewer/bake/previewJobs.ts";
import type { ModDocument } from "../../viewer/document/modDocument.ts";
import type { PreviewPieceMesh } from "../../viewer/gameModels/modelTypes.ts";
import { drawingModes, drawingName } from "../creator/drawnElement.ts";
import { drawingOf } from "../creator/findDrawing.ts";
import { placeCopy } from "../creator/placeCopy.ts";
import { drawingGroup } from "../scene/drawingGroup.ts";
import { surfaceGeometry } from "../scene/geometries.ts";
import { requestRender } from "../scene/renderLoop.ts";
import { previewGroup, previewSurfaces, scene } from "../scene/scene3d.ts";
import { text } from "../strings.ts";
import { showBakeProgress } from "../window/loadingBar.ts";
import { bakeButton, statusText } from "../window/pageElements.ts";
import { errorText } from "../window/statusLine.ts";
import { api } from "../window/viewerApi.ts";
import { windowState } from "../window/windowState.ts";
import { bakedSourceOf, blockJobs, currentJobs, textOfJob } from "./bakeJobs.ts";
import { forgetModPiece, modPiece } from "./modPieces.ts";
import { modState } from "./modState.ts";

interface BakedPiece {
  readonly drawing: THREE.Group;
  /** The text of the job that made the piece. */
  readonly jobText: string;
  readonly isWriteBlock: boolean;
}

/** The baked pieces, by the Id of their element. */
const bakedPieces = new Map<string, BakedPiece>();

/** Runs once, when the window opens. */
export function setUpTerrainBake(): void {
  previewGroup.name = "terrain-preview";
  previewGroup.visible = false;
  scene.add(previewGroup);
}

/** Shows each baked piece while the mod is still the same, and hides the elements that the piece replaces. */
export function showPreview(): void {
  const { environment, currentMode } = windowState;
  const current = new Map(currentJobs().map((job) => [job.placementId, textOfJob(job)]));
  previewGroup.visible = environment === "create";
  for (const [id, { drawing, jobText, isWriteBlock }] of bakedPieces) {
    // In the Source mode, a baked block shows inside its see-through shape.
    const isInMode = currentMode === "scene" || (currentMode === "source" && isWriteBlock);
    drawing.visible = isInMode && jobText === current.get(id);
  }
  hideReplacedElements();
  updateBakeButtons([...bakedPieces].some(([id, { jobText }]) => jobText !== current.get(id)));
}

/** In the Scene mode, the piece is shown instead of its element, or of all the blocks that are baked together. */
function hideReplacedElements(): void {
  const { currentMode } = windowState;
  for (const [id, piece] of bakedPieces) {
    const isReplaced = currentMode === "scene" && piece.drawing.visible;
    const elements = bakedGroupOf(modState.modDocument?.placements ?? [], id)?.members.map((member) => member.id) ?? [id];
    for (const drawing of elements.map(drawingOf).filter((found) => found !== undefined)) {
      drawing.visible = !isReplaced && drawingModes(drawing)?.includes(currentMode) !== false;
    }
  }
}

function updateBakeButtons(isStale: boolean): void {
  const { baking, bakeBlockButton, modDocument } = modState;
  const isInScene = windowState.currentMode === "scene";
  bakeButton.disabled = !isInScene || baking || modDocument === null;
  bakeButton.title = !isInScene ? text.bakeSceneOnly : isStale ? text.bakeStale : text.bakeHelp;
  if (bakeBlockButton?.isConnected === true && bakeBlockButton.title !== text.solid.bakeBlockNothing) {
    bakeBlockButton.disabled = baking;
  }
}

/** The Bake button: bakes the whole mod. */
export async function bakeTerrain(): Promise<void> {
  if (modState.baking || modState.modDocument === null || windowState.currentMode !== "scene") {
    return;
  }
  const jobs = currentJobs();
  if (jobs.length === 0) {
    statusText.textContent = text.nothingToBake;
    return;
  }
  await bake(jobs, [...bakedPieces.keys()]);
}

/** "Bake block": bakes one block alone. The other baked pieces stay. */
export async function bakeBlock(id: string): Promise<void> {
  const jobs = blockJobs(id);
  if (!modState.baking && jobs.length > 0) {
    await bakeOnly(jobs);
  }
}

/** Bakes for the AI: the whole mod, or the elements that it names. */
export async function bakeForAi(document: ModDocument, input: JsonObject): Promise<JsonObject> {
  if (windowState.environment !== "create" || windowState.currentMode !== "scene") {
    throw new Error("Bake shows in Create's scene mode: go_to it first.");
  }
  if (modState.baking) {
    throw new Error("A bake is running already: wait for its end.");
  }
  const isWhole = input["ids"] === undefined;
  const jobs = isWhole ? currentJobs() : [...new Map(idsOf(document, input["ids"]).flatMap(blockJobs).map((job) => [job.placementId, job])).values()];
  if (jobs.length === 0) {
    throw new Error(text.nothingToBake);
  }
  await (isWhole ? bake(jobs, [...bakedPieces.keys()]) : bakeOnly(jobs));
  return { baked: jobs.length, result: statusText.textContent };
}

async function bakeOnly(jobs: readonly PreviewJob[]): Promise<void> {
  await bake(jobs, jobs.map((job) => job.placementId));
}

/** Does the jobs, then shows their pieces. `replaced` are the Ids of the baked pieces that go away. */
async function bake(jobs: readonly PreviewJob[], replaced: readonly string[]): Promise<void> {
  const started = performance.now();
  modState.baking = true;
  statusText.textContent = text.baking;
  showPreview();
  showBakeProgress(0);
  try {
    const meshes = await api.terrainPreview(jobs);
    replaced.forEach(removePiece);
    for (const [index, mesh] of meshes.entries()) {
      const job = jobs[index];
      if (job !== undefined) {
        await addPiece(job, mesh);
      }
    }
    const problems = meshes.filter(({ problem }) => problem !== null).map(({ placementId, problem }) => `${placementId}: ${problem}`);
    statusText.textContent = text.baked(meshes.length, (performance.now() - started) / 1000, problems);
  } catch (error: unknown) {
    statusText.textContent = errorText(error);
  } finally {
    modState.baking = false;
    showBakeProgress(null);
    showPreview();
    requestRender();
  }
}

async function addPiece(job: PreviewJob, { placementId, materials }: PreviewPieceMesh): Promise<void> {
  // The user may have removed the element during the bake.
  const placement = modState.modDocument?.placements.find(({ id }) => id === placementId);
  const source = placement === undefined ? null : await bakedSourceOf(job, placement);
  if (source === null) {
    return;
  }
  const parts = materials.map((material) => modPiece(surfaceGeometry(material), material.name, source));
  const drawing = drawingGroup(parts);
  drawing.name = drawingName(placementId);
  placeCopy(drawing, job.placement);
  previewGroup.add(drawing);
  previewSurfaces.push(...parts);
  bakedPieces.set(placementId, { drawing, jobText: textOfJob(job), isWriteBlock: job.solids !== undefined });
}

function removePiece(id: string): void {
  const drawing = bakedPieces.get(id)?.drawing;
  if (drawing === undefined) {
    return;
  }
  bakedPieces.delete(id);
  previewGroup.remove(drawing);
  const parts = drawing.children.filter((part) => part instanceof THREE.Mesh);
  for (const part of parts) {
    part.geometry.dispose();
    forgetModPiece(part);
  }
  previewSurfaces.splice(0, previewSurfaces.length, ...previewSurfaces.filter((surface) => !parts.includes(surface)));
}
