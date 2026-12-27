/**
 * The picture of a group that the user keeps in the catalogue. It shows the group as the game would.
 */

import * as THREE from "three";
import { type PreviewJob, previewJobs } from "../../viewer/bake/previewJobs.ts";
import { isRecyclePair } from "../../viewer/blocks/recycleVoxel.ts";
import { isVoxelSolid } from "../../viewer/blocks/voxelSolid.ts";
import type { Build } from "../../viewer/catalogue/builds/build.ts";
import type { AssetPicture } from "../../viewer/catalogue/capturedAsset.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import type { PreviewPieceMesh } from "../../viewer/gameModels/modelTypes.ts";
import { chooseVoxelMaterial } from "../../viewer/materials/voxelMaterialChoice.ts";
import { bakedSourceOf, previewAssetOf } from "../create/bakeJobs.ts";
import { drawingOf } from "../creator/findDrawing.ts";
import { placeCopy } from "../creator/placeCopy.ts";
import { surfaceGeometry } from "../scene/geometries.ts";
import { pieceMaterial } from "../scene/modColors.ts";
import { requestRender } from "../scene/renderLoop.ts";
import { creatorScene, renderer } from "../scene/scene3d.ts";
import { api } from "../window/viewerApi.ts";
import { isSeen, readyMaterial, texturedLookOf } from "./pictureParts.ts";
import { type PicturePart, turnaroundPicture } from "./turnaroundPicture.ts";

/** Null when the game would show nothing of the group. */
export async function buildPicture({ placements, models }: Build): Promise<AssetPicture | null> {
  const jobs = previewJobs(placements, previewAssetOf, models);
  const baked = await bakedParts(jobs, placements);
  const isBaked = new Set(jobs.map((job) => job.placementId));
  const meshes = placements.filter((placement) => !isBaked.has(placement.id) && isInPicture(placement)).flatMap(meshesOf);
  const others = await Promise.all(meshes.map(async (mesh) => ({
    geometry: mesh.geometry,
    material: await texturedLookOf(mesh),
    matrix: mesh.matrixWorld.clone(),
    lines: false,
  })));
  try {
    return turnaroundPicture(renderer, [...baked, ...others]);
  } finally {
    baked.forEach(({ geometry }) => geometry.dispose());
    requestRender();
  }
}

/** A block that digs shows by the hole that it makes. A Recycle voxel only shows its two boxes in the editor. */
function isInPicture(placement: ModPlacement): boolean {
  return !isVoxelSolid(placement) && !isRecyclePair(placement);
}

/** The ground of the group, made as "Bake" makes it. */
async function bakedParts(jobs: readonly PreviewJob[], placements: readonly ModPlacement[]): Promise<readonly PicturePart[]> {
  const previews = jobs.length === 0 ? [] : await api.terrainPreview(jobs);
  const parts = await Promise.all(
    previews.map(async (preview, index) => {
      const job = jobs[index];
      const placement = placements.find(({ id }) => id === job?.placementId);
      return job === undefined || placement === undefined ? [] : await partsOfPreview(preview, job, placement);
    }),
  );
  return parts.flat();
}

async function partsOfPreview({ materials }: PreviewPieceMesh, job: PreviewJob, placement: ModPlacement): Promise<readonly PicturePart[]> {
  const source = await bakedSourceOf(job, placement);
  if (source === null) {
    return [];
  }
  const place = new THREE.Object3D();
  placeCopy(place, job.placement);
  place.updateMatrixWorld(true);
  return await Promise.all(
    materials.map(async (material) => {
      const gameMaterial = chooseVoxelMaterial(source.presets, source.object.fields, material.name);
      const look = gameMaterial === null ? pieceMaterial(material.name, false) : await readyMaterial(gameMaterial);
      return { geometry: surfaceGeometry(material), material: look, matrix: place.matrixWorld, lines: false };
    }),
  );
}

/** The meshes of an element, without the ones that only the editor shows. */
function meshesOf({ id }: ModPlacement): readonly THREE.Mesh[] {
  const editorOnly = new Set(creatorScene.editorOnly());
  const meshes: THREE.Mesh[] = [];
  const take = (node: THREE.Object3D): void => {
    if (editorOnly.has(node)) {
      return;
    }
    if (node instanceof THREE.Mesh && isSeen(node.material)) {
      meshes.push(node);
    }
    node.children.forEach(take);
  };
  const drawing = drawingOf(id);
  if (drawing !== undefined) {
    drawing.updateMatrixWorld(true);
    take(drawing);
  }
  return meshes;
}
