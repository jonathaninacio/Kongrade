/**
 * Draws the ground of a map, piece by piece.
 */

import * as THREE from "three";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import type { PieceMeshData, PiecePrimitive } from "../../viewer/gameModels/modelTypes.ts";
import { placeCopy } from "../creator/placeCopy.ts";
import { showResults } from "../lists/mapList.ts";
import { keepPieceBox, pickTargets, pieceMaterialNames, pieceProblems } from "../scene/drawnElements.ts";
import { type PiecePart, pieceParts, shareGeometry } from "../scene/geometries.ts";
import { veilOf } from "../scene/modColors.ts";
import { dressPieceOfMap, pieceMeshes, pieceModeOf } from "../scene/pieceLooks.ts";
import { modeGroups } from "../scene/scene3d.ts";
import { stencilCopiesOf } from "../slice/slicePlane.ts";
import { text } from "../strings.ts";
import { showDetails } from "../window/actions.ts";
import { addLoadWork, finishLoadWork, trackLoadWork } from "../window/loadingBar.ts";
import { statusText } from "../window/pageElements.ts";
import { api } from "../window/viewerApi.ts";
import { windowState } from "../window/windowState.ts";
import { placedDrawings } from "./mapDrawings.ts";
import { mapState } from "./mapState.ts";
import { loadModifierTerrain } from "./modifierTerrain.ts";
import { loadSinkholes } from "./sinkholes.ts";
import { loadVoxelFields } from "./voxelFields.ts";

/** The shapes of the pieces that the game makes itself, one metre wide. The size of an element stretches them. */
const PRIMITIVES: Readonly<Record<PiecePrimitive["kind"], THREE.BufferGeometry>> = {
  cube: shareGeometry(new THREE.BoxGeometry(1, 1, 1)),
  cylinder: shareGeometry(new THREE.CylinderGeometry(0.5, 0.5, 1, 32)),
};

/** A mesh to read, and the elements that show it. */
interface PieceWork {
  readonly read: () => Promise<PieceMeshData>;
  readonly objects: readonly SceneObject[];
  /** The name of the piece in the game. Null for a piece that has none. */
  readonly piece: string | null;
  /** A piece that others dig into has a mesh of its own. */
  readonly isCarved: boolean;
}

export function primitivePart({ kind, slot }: PiecePrimitive): PiecePart {
  return { name: slot, geometry: PRIMITIVES[kind] };
}

export function addPrimitive(object: SceneObject, primitive: PiecePrimitive): void {
  addPiece(object, [primitivePart(primitive)]);
}

/** Draws the ground. `loadNumber` is the number of the map that is opening. When another map opens, this one stops. */
export async function buildTerrain(objects: readonly SceneObject[], loadNumber: number): Promise<void> {
  trackLoadWork(loadNumber, loadModifierTerrain(loadNumber));
  trackLoadWork(loadNumber, loadVoxelFields(loadNumber));
  trackLoadWork(loadNumber, loadSinkholes(loadNumber));
  const works = piecesToRead(objects);
  addLoadWork(loadNumber, works.length);
  for (const [done, work] of works.entries()) {
    if (loadNumber !== mapState.loadNumber) {
      return;
    }
    statusText.textContent = text.meshing(done, works.length);
    const mesh = await work.read().finally(() => finishLoadWork(loadNumber));
    drawPieces(work, mesh);
  }
  if (windowState.currentMode === "scene") {
    if (mapState.selected === null) {
      showDetails(null);
    }
    // The list shows the colours of the materials, which are known now.
    showResults();
  }
}

/** The elements that share a piece come first. A piece that digs is not drawn: the ones that it digs show the hole. */
function piecesToRead(objects: readonly SceneObject[]): readonly PieceWork[] {
  const drawn = objects.filter((object) => !object.isEraser);
  const whole = Map.groupBy(drawn.filter((object) => object.carvedBy.length === 0), (object) => object.pieceGeometry ?? "");
  const carved = drawn.filter((object) => object.carvedBy.length > 0);
  return [
    ...[...whole].map(([piece, users]) => ({ read: () => api.pieceMesh(piece), objects: users, piece, isCarved: false })),
    ...carved.map((object) => ({ read: () => api.carvedPieceMesh(object.id), objects: [object], piece: object.pieceGeometry, isCarved: true })),
  ];
}

function drawPieces({ objects, piece, isCarved }: PieceWork, mesh: PieceMeshData): void {
  if (piece !== null) {
    keepPieceFacts(piece, mesh);
    if (!isCarved) {
      keepPieceBox(piece, mesh);
    }
  }
  const parts = pieceParts(mesh, !isCarved);
  objects.forEach((object) => addPiece(object, parts));
}

/** What the Properties say of a piece. */
export function keepPieceFacts(piece: string, { materials, problem }: PieceMeshData): void {
  pieceMaterialNames.set(piece, materials.map(({ name }) => name));
  pieceProblems.set(piece, problem);
}

function addPiece(object: SceneObject, parts: readonly PiecePart[]): void {
  const mode = pieceModeOf(object);
  const drawing = new THREE.Group();
  for (const { name, geometry } of parts) {
    const mesh = new THREE.Mesh(geometry);
    dressPieceOfMap(mesh, object, name);
    pieceMeshes.push(mesh);
    pickTargets.set(mesh, object);
    drawing.add(mesh, ...stencilCopiesOf(geometry), veilOf(geometry, mode, object));
  }
  placeCopy(drawing, object);
  placedDrawings.set(object, drawing);
  modeGroups[mode].add(drawing);
}
