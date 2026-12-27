/**
 * What an object of the map leads to: the rails that it follows, the shot of a barrel, the second box of a Recycle
 * voxel.
 */

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { shownNumber } from "../../../core/formats/numbers.ts";
import type { Placement } from "../../../core/geometry/affine.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { isCurvedShot, shotLength, shotTop } from "../../viewer/blocks/barrel/shotLine.ts";
import type { GameShot, SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import type { RailGraph } from "../../viewer/gameMap/rails.ts";
import { addLabel } from "../labels/addLabel.ts";
import { fitToText } from "../labels/labelLayer.ts";
import { BarrelLook, placeShot } from "../scene/barrelDrawing.ts";
import { drawingGroup } from "../scene/drawingGroup.ts";
import { pickTargets } from "../scene/drawnElements.ts";
import { track } from "../scene/looks.ts";
import { ORIGINAL_COLOR } from "../scene/modColors.ts";
import { recycleBlocks, RecycleLook, type RecyclePart, showRecycleTargets } from "../scene/recycleDrawing.ts";
import { modeGroups } from "../scene/scene3d.ts";
import { text } from "../strings.ts";
import { THEME_3D } from "../theme.ts";
import { windowState } from "../window/windowState.ts";
import { recycleModeNow, recyclePairs } from "./linkedPairs.ts";
import { mapState } from "./mapState.ts";

/** The sizes of the drawing of the rails, in metres. */
const RAIL_RADIUS = 0.35;
const NODE_RADIUS = 0.63;
const JUNCTION_RADIUS = 1.4;
const STATION = { width: 4, height: 1.5 } as const;
/** Each curve of the rails is a tube, made of this many straight parts. */
const SEGMENTS_PER_CURVE = 24;

/** Draws the rails that a minecart follows. A click on them selects the minecart. */
export function addRail(object: SceneObject, { nodes, edges, junctions, stations }: RailGraph): void {
  const { rail, railGlow, node, junction, junctionGlow, station } = THEME_3D.rail;
  const placeOf = (index: number): Vector3 => nodes[index] ?? [0, 0, 0];
  const tubes = edges.map(({ from, to, controls }) => tubeOf([placeOf(from), controls[0], controls[1], placeOf(to)]));
  const plainNodes = nodes.filter((_, index) => !junctions.includes(index));
  const parts = [
    railPart(tubes, { color: rail, emissive: railGlow, roughness: 0.5 }),
    railPart(plainNodes.map((place) => ballAt(place, NODE_RADIUS)), { color: node, roughness: 0.6 }),
    railPart(junctions.map((index) => ballAt(placeOf(index), JUNCTION_RADIUS)), { color: junction, emissive: junctionGlow, roughness: 0.4 }),
    railPart(stations.map(stationAt), { color: station, roughness: 0.6 }),
  ].filter((part) => part !== null);
  parts.forEach((part) => pickTargets.set(part, object));
  modeGroups.scene.add(drawingGroup(parts));
}

/** One mesh for all the parts of the same kind. Null when there is none. */
function railPart(geometries: THREE.BufferGeometry[], look: THREE.MeshStandardMaterialParameters): THREE.Mesh | null {
  return geometries.length === 0 ? null : new THREE.Mesh(mergeGeometries(geometries), track(new THREE.MeshStandardMaterial(look), "marker", "scene"));
}

function tubeOf(points: readonly [Vector3, Vector3, Vector3, Vector3]): THREE.BufferGeometry {
  const [start, firstControl, secondControl, end] = points;
  const curve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(...start),
    new THREE.Vector3(...firstControl),
    new THREE.Vector3(...secondControl),
    new THREE.Vector3(...end),
  );
  return new THREE.TubeGeometry(curve, SEGMENTS_PER_CURVE, RAIL_RADIUS, 6, false);
}

function ballAt(place: Vector3, radius: number): THREE.BufferGeometry {
  return new THREE.SphereGeometry(radius, 10, 8).translate(...place);
}

function stationAt([x, y, z]: Vector3): THREE.BufferGeometry {
  const { width, height } = STATION;
  return new THREE.BoxGeometry(width, height, width).translate(x, y + height / 2, z);
}

/** Draws where a barrel of the game shoots, with the distance above the curve. A click on it selects the barrel. */
export function addGameShot(object: SceneObject, shot: GameShot): void {
  const drawing = new THREE.Group().add(...shotLook().shotParts());
  drawing.children.forEach((part) => pickTargets.set(part, object));
  placeShot(drawing, shot.from, shot);
  modeGroups.scene.add(drawing);
  const label = addLabel({
    element: object,
    mode: "scene",
    className: `region-tag following-tag original${isCurvedShot(shot.from, shot) ? "" : " straight"}`,
    title: object.label,
    content: text.barrel.tag(shownNumber(shotLength(shot.from, shot.landing))),
    anchor: shotTop(shot.from, shot),
  });
  label.size = fitToText(label.button);
}

/** The look is made again for each map, because its materials are freed with the map. */
function shotLook(): BarrelLook {
  if (mapState.gameShotLook === null) {
    mapState.gameShotLook = new BarrelLook(ORIGINAL_COLOR, THEME_3D.straightShot);
    mapState.gameShotLook.materials.forEach((material) => track(material, "marker", "scene"));
  }
  return mapState.gameShotLook;
}

/** Draws the two boxes of a Recycle voxel, with their number in the map. A click on one of them selects the element. */
export function addRecyclePair(object: SceneObject, target: Placement): void {
  mapState.recycleLook ??= new RecycleLook(THEME_3D.recycle, trackRecyclePart);
  mapState.recyclePairCount++;
  const pair = mapState.recycleLook.pair(object, target, mapState.recyclePairCount);
  showRecycleTargets(pair, windowState.boxesShown);
  recycleBlocks(pair).forEach((block) => pickTargets.set(block, object));
  recyclePairs.push(pair);
  modeGroups[recycleModeNow()].add(pair);
}

/** A Recycle voxel changes the ground, so it shows in the Source mode as well as in the Scene mode. */
function trackRecyclePart(material: THREE.Material, part: RecyclePart): void {
  const look = part === "source" ? "marker" : part === "target" ? "recycleTarget" : "boxEdge";
  track(material, look, "scene", { isInSourceToo: true });
}
