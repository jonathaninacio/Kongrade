/**
 * The drawing of each element of the mod. The blocks of the editor have one of their own. An element copied from the
 * game shows as View draws it.
 */

import * as THREE from "three";
import { isBarrel } from "../../viewer/blocks/barrel/barrelBlock.ts";
import { hasCameras } from "../../viewer/blocks/cameras/cameraViews.ts";
import { isMovingCamera, showsIntroView } from "../../viewer/blocks/cameras/movingCameras.ts";
import { customRainOf, isCustomRain } from "../../viewer/blocks/customRain.ts";
import { isDangerZone } from "../../viewer/blocks/dangerZone.ts";
import { isRecyclePair, recycleBox } from "../../viewer/blocks/recycleVoxel.ts";
import { isRegion } from "../../viewer/blocks/region/regionBlock.ts";
import { floorBoxOf } from "../../viewer/blocks/sublayer/floorBoxes.ts";
import { placementTunnel, tunnelOfPlacement } from "../../viewer/blocks/sublayer/tunnels.ts";
import { isTriggerArea } from "../../viewer/blocks/triggerArea.ts";
import { isVoxelSolid } from "../../viewer/blocks/voxelSolid.ts";
import { isWaterBlock } from "../../viewer/blocks/waterBlock.ts";
import type { ImportedModel } from "../../viewer/document/importedModel.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { isWorldResetBlock } from "../../viewer/mood/worldMood.ts";
import { isScriptBlock, scriptOf } from "../../viewer/scripts/scriptBlock.ts";
import { SCRIPT_COLORS } from "../../viewer/scripts/scriptTypes.ts";
import { isSwitchAnd } from "../../viewer/switches/andBlock.ts";
import { BARREL_PARTS, BarrelLook, placeBarrel } from "../scene/barrelDrawing.ts";
import { CAMERA_POINT_NAME, CameraLook } from "../scene/cameraDrawing.ts";
import { cloneDrawing } from "../scene/drawingFacts.ts";
import { recycleBlocks, RecycleLook } from "../scene/recycleDrawing.ts";
import { THEME_3D } from "../theme.ts";
import { BoxDrawings } from "./boxDrawing.ts";
import type { DrawnElement } from "./drawnElement.ts";
import { placeCopy } from "./placeCopy.ts";
import { SolidLook } from "./solidDrawing.ts";
import { TunnelLook } from "./tunnelDrawing.ts";
import { WaterLook } from "./waterDrawing.ts";

/** The side of the block that stands for an element without a drawing, in metres. */
const PLAIN_BLOCK_SIDE = 4;
/** The side of a Script block and of an AND block, in metres. */
const LOGIC_BLOCK_SIDE = 2;

/** What the drawings need to know of the mod. */
export interface DrawingSource {
  readonly models: readonly ImportedModel[];
  /** The look of an element copied from the game. Null while it is loading, or when there is nothing to draw. */
  readonly gameDrawing: (placement: ModPlacement) => THREE.Object3D | null;
}

type Draw = (placement: ModPlacement, source: DrawingSource) => DrawnElement;

interface ElementKind {
  readonly isKind: (placement: ModPlacement) => boolean;
  readonly draw: Draw;
}

/** The geometries and the materials are made once, and shared by all the elements. */
export class ElementDrawings {
  readonly tunnels = new TunnelLook();
  readonly boxes = new BoxDrawings();
  readonly #solids = new SolidLook();
  readonly #water = new WaterLook();
  readonly #recycle = new RecycleLook({ source: THEME_3D.mod, target: THEME_3D.mod });
  readonly #barrels = new BarrelLook(THEME_3D.mod, THEME_3D.straightShot);
  readonly #cameras = new CameraLook(THEME_3D.mod);
  /** The point that an intro camera looks at. */
  readonly #cameraPoint = new THREE.EdgesGeometry(new THREE.OctahedronGeometry(2));
  readonly #cameraPointEdges = new THREE.LineBasicMaterial({ color: THEME_3D.mod });
  readonly #logicBlock = new THREE.BoxGeometry(LOGIC_BLOCK_SIDE, LOGIC_BLOCK_SIDE, LOGIC_BLOCK_SIDE);
  readonly #logicMaterials = new Map<THREE.ColorRepresentation, THREE.Material>();
  /** The bottom of the plain block is at the place of its element. */
  readonly #plainBlock = new THREE.BoxGeometry(PLAIN_BLOCK_SIDE, PLAIN_BLOCK_SIDE, PLAIN_BLOCK_SIDE).translate(0, PLAIN_BLOCK_SIDE / 2, 0);
  readonly #plainMaterial = new THREE.MeshStandardMaterial({ color: THEME_3D.mod, roughness: 0.6 });

  /** The first kind that fits an element draws it. */
  readonly #kinds: readonly ElementKind[] = [
    { isKind: (placement) => tunnelOfPlacement(placement) !== null, draw: (placement) => this.#tunnel(placement) },
    { isKind: hasCameras, draw: (placement) => this.#camera(placement) },
    { isKind: (placement) => floorBoxOf(placement) !== null || isWorldResetBlock(placement), draw: (placement) => this.#floorBox(placement) },
    {
      isKind: (placement) => isRegion(placement) || isTriggerArea(placement) || isDangerZone(placement),
      draw: (placement) => seenThrough(this.boxes.area(placement), placement, true),
    },
    { isKind: isScriptBlock, draw: (placement) => this.#logic(placement, SCRIPT_COLORS[scriptOf(placement).color]) },
    { isKind: isSwitchAnd, draw: (placement) => this.#logic(placement, THEME_3D.markers.action) },
    { isKind: isVoxelSolid, draw: (placement, { models }) => clickable(this.#solids.draw(placement, models), placement) },
    { isKind: isWaterBlock, draw: (placement) => this.#waterBlock(placement) },
    {
      isKind: isCustomRain,
      draw: (placement) => seenThrough(this.boxes.edges(customRainOf(placement).model === "AreaCylinderBase" ? "cylinder" : "box"), placement, true),
    },
    { isKind: isRecyclePair, draw: (placement) => this.#recyclePair(placement) },
    { isKind: isBarrel, draw: (placement, { gameDrawing }) => this.#barrel(placement, gameDrawing(placement)) },
  ];

  draw(placement: ModPlacement, source: DrawingSource): DrawnElement {
    const kind = this.#kinds.find(({ isKind }) => isKind(placement));
    return kind === undefined ? this.#gameElement(placement, source.gameDrawing(placement)) : kind.draw(placement, source);
  }

  /** A tunnel placed from the catalogue. Its tube hangs on its ring, and moves with it. */
  #tunnel(placement: ModPlacement): DrawnElement {
    const name = tunnelOfPlacement(placement) ?? "exit";
    const tunnel = placementTunnel(placement);
    const ring = this.tunnels.ring(name, tunnel);
    const tube = this.tunnels.tube(name, tunnel);
    tube.name = `tube-${placement.id}`;
    ring.add(tube);
    return { node: ring, surfaces: [ring], isEditorOnly: true };
  }

  /**
   * The cameras of the element, and the point of an intro camera. This point is hidden while the return shows the
   * intro.
   */
  #camera(placement: ModPlacement): DrawnElement {
    const node = new THREE.Group();
    if (isMovingCamera(placement) && !showsIntroView(placement)) {
      const point = new THREE.LineSegments(this.#cameraPoint, this.#cameraPointEdges);
      point.name = CAMERA_POINT_NAME;
      node.add(point);
    }
    return { node, surfaces: this.#cameras.add(node, placement), isEditorOnly: true };
  }

  #floorBox(placement: ModPlacement): DrawnElement {
    const floorBox = floorBoxOf(placement);
    return floorBox === "worldWall" || floorBox === "deathZone"
      ? seenThrough(this.boxes.worldLimit(floorBox), placement, true)
      : seenThrough(this.boxes.edges(), placement, false);
  }

  /** A small cube for a Script block or an AND block. It is never turned nor stretched. */
  #logic({ position }: ModPlacement, color: THREE.ColorRepresentation): DrawnElement {
    const material = this.#logicMaterials.get(color) ?? new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
    this.#logicMaterials.set(color, material);
    const cube = new THREE.Mesh(this.#logicBlock, material);
    cube.position.set(...position);
    return { node: cube, surfaces: [cube], isEditorOnly: false };
  }

  /** The edges of the water, and its surface. Only the surface takes the clicks. */
  #waterBlock(placement: ModPlacement): DrawnElement {
    const node = this.boxes.edges();
    const surface = this.#water.surface();
    node.add(surface);
    placeCopy(node, placement);
    return { node, surfaces: [surface], isEditorOnly: false };
  }

  #recyclePair(placement: ModPlacement): DrawnElement {
    const node = isRecyclePair(placement) ? this.#recycle.pair(recycleBox(placement, "source"), recycleBox(placement, "target")) : new THREE.Group();
    return { node, surfaces: recycleBlocks(node), isEditorOnly: false };
  }

  /** The barrel, and its shot to the place where DK lands. A click on this place selects the barrel. */
  #barrel(placement: ModPlacement, drawing: THREE.Object3D | null): DrawnElement {
    const model = drawing === null ? new THREE.Mesh(this.#plainBlock, this.#plainMaterial) : cloneDrawing(drawing);
    model.name = BARREL_PARTS.model;
    const node = new THREE.Group();
    node.add(model, ...this.#barrels.shotParts());
    placeBarrel(node, placement);
    const landing = node.getObjectByName(BARREL_PARTS.landing);
    return { node, surfaces: [...meshesOf(model), ...(landing === undefined ? [] : [landing])], isEditorOnly: false };
  }

  #gameElement(placement: ModPlacement, drawing: THREE.Object3D | null): DrawnElement {
    const node = drawing === null ? new THREE.Mesh(this.#plainBlock, this.#plainMaterial) : cloneDrawing(drawing);
    placeCopy(node, placement);
    return { node, surfaces: meshesOf(node), isEditorOnly: false };
  }
}

/** An element that a click selects. */
function clickable(node: THREE.Object3D, placement: ModPlacement): DrawnElement {
  placeCopy(node, placement);
  return { node, surfaces: [node], isEditorOnly: false };
}

/** An element that holds others. A click goes through it, to what is inside. */
function seenThrough(node: THREE.Object3D, placement: ModPlacement, isEditorOnly: boolean): DrawnElement {
  placeCopy(node, placement);
  return { node, surfaces: [], isEditorOnly };
}

function meshesOf(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      meshes.push(node);
    }
  });
  return meshes;
}
