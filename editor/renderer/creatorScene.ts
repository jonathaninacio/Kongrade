/**
 * What the Create environment shows: the mod open (editor/viewer/modDocument.ts), alone, in its own group of the 3D view
 * (View's map is hidden meanwhile). A sublayer shows its two tunnels as rings (the arrival at the top, the exit at the
 * bottom), each with a see-through tube: up from the arrival (where the player comes from), down from the exit (where
 * the player goes), a flat red arrow in the middle of each ring (the tunnel's direction: the player lands facing it),
 * and the copies placed in it, drawn as View draws their elements (the drawing is given by viewer.ts;
 * while it loads, or for an element with nothing to draw, a small block in the mods' red: design charter, docs/DESIGN.md).
 * A RecycleVoxel pair shows its two boxes: A in the mods' red, B see-through, each with its letter and a dot ("A.",
 * "B.") on its front face (+Z). A sublayer also shows its world limit: its death zone, see-through, in every
 * mode, and its invisible wall, in grey, in the Area mode; the view's framing leaves both out
 * (they are 2.5 km wide). A World mood block and the floor boxes (floor area,
 * map border, landing) show the edges of their box; a custom rain the edges of its area (a box, or an upright cylinder
 * standing on its place).
 * The blocks the game does not draw belong to a mode (`BLOCK_MODES`, editor/viewer/placementModes.ts); the view shows them
 * in their mode only. The cameras (a Camera, the intro camera's two) show in every mode: they are aimed
 * at what the other modes show (editor/renderer/cameraDrawing.ts). A Write block is drawn in the colour of the shapes that add matter, an Erase or
 * Dig block in the colour of those that dig, both see-through, with their edges.
 * A region (editor/viewer/regionBlock.ts) is a see-through box of its own colour with
 * its edges, in every mode (a place, not a kind of element); a click goes through it, to what is inside; the menu's
 * "Boxes" toggle hides it as the other boxes. Its name is on its floating tag (viewer.ts `addBoxTag`). A Trigger area
 * (editor/viewer/triggerArea.ts) looks the same, in blue, in the Area mode; so do a Death zone, in red, and a Survive zone, in green
 * (editor/viewer/dangerZone.ts).
 */

import * as THREE from "three";
import {
  floorBoxOf,
  isMovingCamera,
  showsIntroView,
  isWorldResetBlock,
  isRecyclePair,
  isCustomRain,
  customRainOf,
  isWaterBlock,
  isVoxelSolid,
  voxelSolidOf,
  VOXEL_SOLID_UNIT,
  decodeTriangles,
  modelsOf,
  type ImportedModel,
  placementTunnel,
  recycleBox,
  tunnelOfPlacement,
  type ModDocument,
  type ModPlacement,
  type PlacementTransform,
  type Tunnel,
  type TunnelName,
} from "../viewer/modDocument.ts";
import { RecycleLook } from "./recycleDrawing.ts";
import { THEME_3D } from "./theme.ts";
import { RING_HOLE } from "../../core/voxel/solids.ts";
import type { EditMode } from "../viewer/editModes.ts";
import { modesOfPlacement } from "../viewer/placementModes.ts";
import { isSwitchAnd } from "../viewer/switchLinks.ts";
import { isScriptBlock, scriptOf, SCRIPT_COLORS } from "../viewer/scriptBlock.ts";
import { isRegion, regionOf, REGION_COLORS } from "../viewer/regionBlock.ts";
import { isTriggerArea, TRIGGER_AREA_COLOR } from "../viewer/triggerArea.ts";
import { DEATH_ZONE_COLOR, isDangerZone, isSurviveZone, SURVIVE_ZONE_COLOR, WORLD_WALL_COLOR } from "../viewer/dangerZone.ts";
import { isBarrel } from "../viewer/barrelBlock.ts";
import { hasCameras } from "../viewer/cameraViews.ts";
import { CAMERA_POINT_NAME, CameraLook } from "./cameraDrawing.ts";
import { BARREL_PARTS, BarrelLook, placeBarrel } from "./barrelDrawing.ts";
import type { Vec3 } from "../viewer/modDocument.ts";

/** Where the modes a drawing shows in are kept in its `userData` (none: every mode). */
export const BLOCK_MODES = "blockModes";
/** Marks a drawing the game does not show, whatever the mode (see `CreatorScene.editorOnly`). */
const EDITOR_ONLY = "editorOnly";

/**
 * The ring of a tunnel's mouth: 3 wide around the hole, 4 high (the standard tunnel's wall). What you
 * see is what the game gets: the ring's top is the tunnel's height, where it opens (the top of its tube in the game);
 * the ring hangs under it.
 */
const RING_WALL = 3;
const RING_HEIGHT = 4;
/** The see-through tube of a tunnel, until the level's limits stretch it to the floor above or below. */
const TUBE_LENGTH = 60;
const TUBE_OPACITY = 0.18;
/** A sublayer's death zone: fainter than a tube (it is wide, and seen through to the level). */
const DEATH_ZONE_OPACITY = 0.08;
/** A sublayer's invisible wall: its faces hardly seen (everything is inside), its edges drawn solid. */
const WORLD_WALL_OPACITY = 0.05;
/** Marks what the view's framing leaves out (the boxes of the world limit). */
const OUT_OF_FRAME = "outOfFrame";
const SWITCH_LINES_NAME = "switch-lines";
/** The arrow of a tunnel's direction: its length against the radius, and how far it sits from the ring (above the exit's
 * top, under the arrival's bottom), so that the ring never hides it. */
const ARROW_LENGTH = 1.2;
const ARROW_GAP = 0.15;
/** A placed copy whose drawing is not there (loading, or nothing to draw): a block. */
const PLACEMENT_SIZE = 4;
/** A region's see-through fill: faint, so that what is inside stays clear (its edges are drawn solid). */
const REGION_FILL_OPACITY = 0.1;
/** A Trigger area's, a Death zone's and a Survive zone's, a little stronger: they are parts of the mod, not notes. */
const TRIGGER_AREA_FILL_OPACITY = 0.18;
const DEGREES = Math.PI / 180;

/** Puts a copy's drawing (or block) where its placement says: its place, its turn (the game's order, Z then Y then X), its stretch. */
export function placeCopy(target: THREE.Object3D, placement: PlacementTransform): void {
  target.position.set(...placement.position);
  target.rotation.set(placement.rotation[0] * DEGREES, placement.rotation[1] * DEGREES, placement.rotation[2] * DEGREES, "ZYX");
  target.scale.set(...placement.scale);
}

function ringGeometry(tunnel: Tunnel): THREE.BufferGeometry {
  const outline = new THREE.Shape().absarc(0, 0, tunnel.radius + RING_WALL, 0, Math.PI * 2, false);
  outline.holes.push(new THREE.Path().absarc(0, 0, tunnel.radius, 0, Math.PI * 2, true));
  const geometry = new THREE.ExtrudeGeometry(outline, { depth: RING_HEIGHT, bevelEnabled: false, curveSegments: 48 });
  // The shape is drawn in X-Y and pushed along Z: laid flat, it goes from 0 down to -RING_HEIGHT, its top at the
  // tunnel's height.
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

/**
 * A flat arrow across the ring, pointing along the tunnel's direction (+Z at 0°, turned with the ring), lying in the
 * ring's plane at `height` from its top (the tunnel's height).
 */
function arrowGeometry(tunnel: Tunnel, height: number): THREE.BufferGeometry {
  const length = tunnel.radius * ARROW_LENGTH;
  const half = length / 2;
  const shaft = length * 0.12;
  const head = length * 0.3;
  const headLength = length * 0.4;
  // Drawn in X-Y, its point up (+Y), then laid flat with the point along +Z.
  const outline = new THREE.Shape()
    .moveTo(-shaft, -half)
    .lineTo(shaft, -half)
    .lineTo(shaft, half - headLength)
    .lineTo(head, half - headLength)
    .lineTo(0, half)
    .lineTo(-head, half - headLength)
    .lineTo(-shaft, half - headLength)
    .closePath();
  const geometry = new THREE.ShapeGeometry(outline);
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, height, 0);
  return geometry;
}

/** An open tube of the tunnel's radius, from the ring's top up (the arrival) or from its bottom down (the exit). */
function tubeGeometry(tunnel: Tunnel, upward: boolean): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(tunnel.radius, tunnel.radius, TUBE_LENGTH, 48, 1, true);
  geometry.translate(0, upward ? TUBE_LENGTH / 2 : -RING_HEIGHT - TUBE_LENGTH / 2, 0);
  return geometry;
}

/** A wedge block of half size `half` (core/voxel/solids.ts): a ramp, full height at its back (-Z), none at its front. */
function wedgeGeometry(half: number): THREE.BufferGeometry {
  const corner = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x * half, y * half, z * half);
  const [leftFront, leftBack, leftTop] = [corner(-1, -1, 1), corner(-1, -1, -1), corner(-1, 1, -1)];
  const [rightFront, rightBack, rightTop] = [corner(1, -1, 1), corner(1, -1, -1), corner(1, 1, -1)];
  const faces = [
    [leftFront, leftTop, leftBack],
    [rightFront, rightBack, rightTop],
    [leftBack, rightBack, rightFront],
    [leftBack, rightFront, leftFront],
    [leftBack, leftTop, rightTop],
    [leftBack, rightTop, rightBack],
    [leftFront, rightFront, rightTop],
    [leftFront, rightTop, leftTop],
  ];
  const geometry = new THREE.BufferGeometry().setFromPoints(faces.flat());
  geometry.computeVertexNormals();
  return geometry;
}

/** A ring block of half size `half` (core/voxel/solids.ts): flat, its hole along Y. */
function ringBlockGeometry(half: number): THREE.BufferGeometry {
  const hole = half * RING_HOLE;
  const profile = [
    [hole, -half],
    [half, -half],
    [half, half],
    [hole, half],
    [hole, -half],
  ] as const;
  const geometry = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 32).toNonIndexed();
  geometry.computeVertexNormals();
  return geometry;
}

/** Shows or hides every RecycleVoxel box B ("recycle-target": its block, edges and label) under `root`. */
export function showRecycleTargets(root: THREE.Object3D, shown: boolean): void {
  root.traverse((node) => {
    if (node.name === "recycle-target") {
      node.visible = shown;
    }
  });
}

export class CreatorScene {
  readonly group = new THREE.Group();
  private readonly ringMaterial = new THREE.MeshStandardMaterial({ color: THEME_3D.mod, roughness: 0.7 });
  // Seen through from both sides; it writes no depth, so what lies behind it still shows.
  private readonly tubeMaterial = new THREE.MeshStandardMaterial({
    color: THEME_3D.mod,
    roughness: 0.7,
    transparent: true,
    opacity: TUBE_OPACITY,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  private readonly placementMaterial = new THREE.MeshStandardMaterial({ color: THEME_3D.mod, roughness: 0.6 });
  /** A World mood block: the edges of a box of 10 m (the game's AreaCubeCenter, 10 m per unit of Scale), centred. */
  private readonly environmentEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(10, 10, 10));
  private readonly environmentMaterial = new THREE.LineBasicMaterial({ color: THEME_3D.mod });
  /** A Water block's top (its water's surface): 10 m across, on the box's top face, drawn with waves. */
  private readonly waterTopGeometry = new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2).translate(0, 5, 0);
  private waterTopLook: THREE.MeshBasicMaterial | null = null;
  /** The waves of a Water block's top (a wave texture, to show that it is the surface), made once. */
  private waterTopMaterial(): THREE.MeshBasicMaterial {
    if (this.waterTopLook === null) {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      const pen = canvas.getContext("2d");
      if (pen !== null) {
        pen.strokeStyle = "#ffffff";
        pen.lineWidth = 6;
        pen.lineCap = "round";
        for (let row = 0; row < 6; row++) {
          const base = 22 + row * 42;
          pen.beginPath();
          for (let x = 0; x <= 256; x += 4) {
            const y = base + 9 * Math.sin((x / 256) * Math.PI * 4 + row * 1.3);
            if (x === 0) {
              pen.moveTo(x, y);
            } else {
              pen.lineTo(x, y);
            }
          }
          pen.stroke();
        }
      }
      const waves = new THREE.CanvasTexture(canvas);
      waves.colorSpace = THREE.SRGBColorSpace;
      this.waterTopLook = new THREE.MeshBasicMaterial({ color: THEME_3D.mod, map: waves, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
    }
    return this.waterTopLook;
  }
  /** A custom rain's cylinder: the edges of the game's AreaCylinderBase (10 m across and high per unit), standing on its place. */
  private readonly rainCylinderEdges = new THREE.EdgesGeometry(new THREE.CylinderGeometry(5, 5, 10, 32, 1).translate(0, 5, 0), 1);
  /** The Write / Erase / Dig blocks: one unit of scale across, centred (a cylinder upright). */
  private readonly solidGeometries = {
    cube: new THREE.BoxGeometry(VOXEL_SOLID_UNIT, VOXEL_SOLID_UNIT, VOXEL_SOLID_UNIT),
    sphere: new THREE.SphereGeometry(VOXEL_SOLID_UNIT / 2, 32, 16),
    cylinder: new THREE.CylinderGeometry(VOXEL_SOLID_UNIT / 2, VOXEL_SOLID_UNIT / 2, VOXEL_SOLID_UNIT, 32, 1),
    cone: new THREE.ConeGeometry(VOXEL_SOLID_UNIT / 2, VOXEL_SOLID_UNIT, 32, 1),
    // A cone of four sides, turned so that its faces look along X and Z.
    pyramid: new THREE.ConeGeometry(VOXEL_SOLID_UNIT * Math.SQRT1_2, VOXEL_SOLID_UNIT, 4, 1).rotateY(Math.PI / 4).toNonIndexed(),
    wedge: wedgeGeometry(VOXEL_SOLID_UNIT / 2),
    ring: ringBlockGeometry(VOXEL_SOLID_UNIT / 2),
  } as const;
  private readonly solidEdges = {
    cube: new THREE.EdgesGeometry(this.solidGeometries.cube),
    sphere: new THREE.EdgesGeometry(new THREE.SphereGeometry(VOXEL_SOLID_UNIT / 2, 12, 6), 20),
    cylinder: new THREE.EdgesGeometry(this.solidGeometries.cylinder, 20),
    cone: new THREE.EdgesGeometry(this.solidGeometries.cone, 20),
    pyramid: new THREE.EdgesGeometry(this.solidGeometries.pyramid, 20),
    wedge: new THREE.EdgesGeometry(this.solidGeometries.wedge, 20),
    ring: new THREE.EdgesGeometry(this.solidGeometries.ring, 20),
  } as const;
  /** A cylinder block of 3 to 12 sides: its prism (a vertex towards +Z, as the patcher builds it) and its edges. */
  private readonly prismShapes = new Map<number, { geometry: THREE.BufferGeometry; edges: THREE.EdgesGeometry }>();
  private prismShape(sides: number): { geometry: THREE.BufferGeometry; edges: THREE.EdgesGeometry } {
    let shape = this.prismShapes.get(sides);
    if (shape === undefined) {
      const geometry = new THREE.CylinderGeometry(VOXEL_SOLID_UNIT / 2, VOXEL_SOLID_UNIT / 2, VOXEL_SOLID_UNIT, sides, 1);
      shape = { geometry, edges: new THREE.EdgesGeometry(geometry, 1) };
      this.prismShapes.set(sides, shape);
    }
    return shape;
  }
  /** A "model" block's shape: its model's triangles at its own size, and their edges (made once per model). */
  private readonly modelShapes = new WeakMap<ImportedModel, { geometry: THREE.BufferGeometry; edges: THREE.EdgesGeometry }>();
  private modelShape(model: ImportedModel): { geometry: THREE.BufferGeometry; edges: THREE.EdgesGeometry } {
    let shape = this.modelShapes.get(model);
    if (shape === undefined) {
      const parts = model.elements.map((element) => decodeTriangles(element.triangles));
      const positions = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
      let at = 0;
      for (const part of parts) {
        positions.set(part, at);
        at += part.length;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geometry.computeVertexNormals();
      shape = { geometry, edges: new THREE.EdgesGeometry(geometry, 30) };
      this.modelShapes.set(model, shape);
    }
    return shape;
  }
  private readonly solidMaterials = {
    write: new THREE.MeshStandardMaterial({ color: THEME_3D.shapeAdd, roughness: 0.7, transparent: true, opacity: 0.45, depthWrite: false }),
    erase: new THREE.MeshStandardMaterial({ color: THEME_3D.shapeDig, roughness: 0.7, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }),
    dig: new THREE.MeshStandardMaterial({ color: THEME_3D.solidDig, roughness: 0.7, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }),
    /** Write blocks baked together (editor/viewer/bakeTogether.ts). */
    baked: new THREE.MeshStandardMaterial({ color: THEME_3D.solidBaked, roughness: 0.7, transparent: true, opacity: 0.45, depthWrite: false }),
  } as const;
  private readonly solidEdgeMaterials = {
    write: new THREE.LineBasicMaterial({ color: THEME_3D.shapeAdd }),
    erase: new THREE.LineBasicMaterial({ color: THEME_3D.shapeDig }),
    dig: new THREE.LineBasicMaterial({ color: THEME_3D.solidDig }),
    baked: new THREE.LineBasicMaterial({ color: THEME_3D.solidBaked }),
  } as const;
  /** An AND block: a small solid box of 2 m, in the colour of the Action mode's markers. */
  private readonly andGeometry = new THREE.BoxGeometry(2, 2, 2);
  private readonly andMaterial = new THREE.MeshStandardMaterial({ color: THEME_3D.markers.action, roughness: 0.6 });
  /** The Script blocks' cubes, one material per colour. */
  private readonly scriptMaterials = Object.fromEntries(
    Object.entries(SCRIPT_COLORS).map(([name, color]) => [name, new THREE.MeshStandardMaterial({ color, roughness: 0.6 })]),
  ) as Record<keyof typeof SCRIPT_COLORS, THREE.MeshStandardMaterial>;
  /** The lines between what turns a switch on and what reacts to it (the Action mode). */
  private readonly switchLineMaterial = new THREE.LineBasicMaterial({ color: THEME_3D.markers.action });
  /** A sublayer's intro camera: a diamond 4 m across around the point the intro shows (no direction: its angles are the game's). */
  private readonly introCameraEdges = new THREE.EdgesGeometry(new THREE.OctahedronGeometry(2));
  // Seen from above and below.
  private readonly arrowMaterial = new THREE.MeshStandardMaterial({ color: THEME_3D.mod, roughness: 0.7, side: THREE.DoubleSide });
  // Its bottom at the copy's place.
  private readonly placementGeometry = new THREE.BoxGeometry(PLACEMENT_SIZE, PLACEMENT_SIZE, PLACEMENT_SIZE).translate(0, PLACEMENT_SIZE / 2, 0);
  // A RecycleVoxel pair, in the mods' red (editor/renderer/recycleDrawing.ts).
  private readonly recycleLook = new RecycleLook(THEME_3D.mod);
  /** The Barrels' shots (editor/renderer/barrelDrawing.ts). */
  private readonly barrelLook = new BarrelLook(THEME_3D.mod, THEME_3D.straightShot);
  /** The cameras: the Cameras and the intro camera's two (editor/renderer/cameraDrawing.ts). */
  private readonly cameraLook = new CameraLook(THEME_3D.mod);
  /** A region or a Trigger area: a box of 1 m, stretched to its size by its scale (metres), and its edges. */
  private readonly sizedBoxGeometry = new THREE.BoxGeometry(1, 1, 1);
  /** A sublayer's invisible wall or death zone: 10 m at scale 1, as the game's areas. */
  private readonly floorBoxGeometry = new THREE.BoxGeometry(10, 10, 10);
  private readonly sizedBoxEdges = new THREE.EdgesGeometry(this.sizedBoxGeometry);
  /** Their materials, made once per look: only the outer faces, so that the view stays clear from inside. */
  private readonly sizedBoxMaterials = new Map<string, { fill: THREE.MeshBasicMaterial; edge: THREE.LineBasicMaterial }>();
  private sizedBoxMaterial(color: string, opacity: number): { fill: THREE.MeshBasicMaterial; edge: THREE.LineBasicMaterial } {
    const look = `${color}/${opacity}`;
    let made = this.sizedBoxMaterials.get(look);
    if (made === undefined) {
      made = {
        fill: new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }),
        edge: new THREE.LineBasicMaterial({ color }),
      };
      made.fill.visible = this.boxesShown;
      made.edge.visible = this.boxesShown;
      this.sizedBoxMaterials.set(look, made);
    }
    return made;
  }
  /**
   * The menu's "Boxes" toggle: off, a RecycleVoxel pair's see-through box B is hidden (box A, solid, stays), and the
   * regions and Trigger areas.
   */
  private boxesShown = true;

  /** Shows or hides the see-through boxes B of the pairs drawn, and of those drawn later; the regions and areas likewise. */
  setBoxesShown(shown: boolean): void {
    this.boxesShown = shown;
    showRecycleTargets(this.group, shown);
    for (const { fill, edge } of this.sizedBoxMaterials.values()) {
      fill.visible = shown;
      edge.visible = shown;
    }
  }
  /** What can be clicked to place a copy on it (the rings and the copies). */
  readonly surfaces: THREE.Object3D[] = [];

  /**
   * A tunnel's ring, at its place and turned to its direction, with the direction's arrow (it turns and moves with the
   * ring): just above an exit's top, just under an arrival's bottom.
   */
  private tunnelRing(name: TunnelName, tunnel: Tunnel): THREE.Mesh {
    const ring = new THREE.Mesh(ringGeometry(tunnel), this.ringMaterial);
    ring.position.set(...tunnel.position);
    ring.rotation.y = THREE.MathUtils.degToRad(tunnel.direction);
    const arrow = new THREE.Mesh(arrowGeometry(tunnel, name === "exit" ? ARROW_GAP : -RING_HEIGHT - ARROW_GAP), this.arrowMaterial);
    arrow.name = `arrow-${name}`;
    ring.add(arrow);
    return ring;
  }

  constructor() {
    this.group.name = "creator";
    this.group.visible = false;
  }

  /**
   * Shows a document (null: nothing open). `drawingOf` gives a copy's drawing around its place (its geometries and
   * materials are shared, never freed here), or null for the block.
   */
  show(document: ModDocument | null, drawingOf: (placement: ModPlacement) => THREE.Object3D | null = () => null): void {
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      child.traverse((node) => {
        if (node instanceof THREE.Mesh && node.userData["ownGeometry"] === true) {
          node.geometry.dispose();
        }
      });
      if (child instanceof THREE.Mesh && child.geometry !== this.placementGeometry && child.userData["drawing"] !== true) {
        child.geometry.dispose();
        // A ring's arrow.
        for (const inner of child.children) {
          if (inner instanceof THREE.Mesh) {
            inner.geometry.dispose();
          }
        }
      }
    }
    this.surfaces.length = 0;
    if (document === null) {
      return;
    }
    // A game layer has no tunnels of its own: the game's stratum is drawn by View's scene.
    const tunnels = document.kind === "sublayer" ? ([["arrival", document.arrival], ["exit", document.exit]] as const) : [];
    for (const [name, tunnel] of tunnels) {
      const ring = this.tunnelRing(name, tunnel);
      ring.name = `tunnel-${name}`;
      ring.userData[EDITOR_ONLY] = true;
      // The tube is not a surface: a click goes through it.
      const tube = new THREE.Mesh(tubeGeometry(tunnel, name === "arrival"), this.tubeMaterial);
      tube.name = `tube-${name}`;
      tube.userData[EDITOR_ONLY] = true;
      tube.position.copy(ring.position);
      this.group.add(ring, tube);
      this.surfaces.push(ring);
    }
    for (const placement of document.placements) {
      // A tunnel IN or OUT of the catalogue (the risky mode): its ring, its tube hung under it (moved and turned with it).
      const tunnelName = tunnelOfPlacement(placement);
      if (tunnelName !== null) {
        const tunnel = placementTunnel(placement);
        const ring = this.tunnelRing(tunnelName, tunnel);
        ring.name = `placement-${placement.id}`;
        ring.userData[EDITOR_ONLY] = true;
        const tube = new THREE.Mesh(tubeGeometry({ ...tunnel, position: [0, 0, 0] }, tunnelName === "arrival"), this.tubeMaterial);
        tube.name = `tube-${placement.id}`;
        ring.add(tube);
        this.group.add(ring);
        this.surfaces.push(ring);
        continue;
      }
      if (hasCameras(placement)) {
        // A Camera, or an intro or return camera (its point, a diamond, and its two cameras; nothing while the return
        // camera shows the intro's view): in every mode, so that they can be
        // aimed at the terrain and at the copies (editor/renderer/cameraDrawing.ts).
        const root = new THREE.Group();
        root.name = `placement-${placement.id}`;
        root.userData["drawing"] = true;
        root.userData[EDITOR_ONLY] = true;
        if (isMovingCamera(placement) && !showsIntroView(placement)) {
          const point = new THREE.LineSegments(this.introCameraEdges, this.environmentMaterial);
          point.name = CAMERA_POINT_NAME;
          root.add(point);
        }
        this.surfaces.push(...this.cameraLook.add(root, placement));
        this.group.add(root);
        continue;
      }
      const floorBox = floorBoxOf(placement);
      if (floorBox === "worldWall" || floorBox === "deathZone") {
        // Its box, see-through. Not a surface: a click goes through it.
        const { fill, edge } = floorBox === "deathZone" ? this.sizedBoxMaterial(DEATH_ZONE_COLOR, DEATH_ZONE_OPACITY) : this.sizedBoxMaterial(WORLD_WALL_COLOR, WORLD_WALL_OPACITY);
        const box = new THREE.Mesh(this.floorBoxGeometry, fill);
        box.name = `placement-${placement.id}`;
        box.userData["drawing"] = true;
        box.userData[EDITOR_ONLY] = true;
        box.userData[OUT_OF_FRAME] = true;
        box.add(new THREE.LineSegments(this.environmentEdges, edge));
        placeCopy(box, placement);
        this.group.add(box);
        continue;
      }
      if (isWorldResetBlock(placement) || floorBox !== null) {
        // Its edges only, not a surface: it holds the whole sublayer, and a click must reach what is inside.
        const block = new THREE.LineSegments(this.environmentEdges, this.environmentMaterial);
        block.name = `placement-${placement.id}`;
        placeCopy(block, placement);
        this.group.add(block);
        continue;
      }
      if (isRegion(placement) || isTriggerArea(placement) || isDangerZone(placement)) {
        // A see-through box of its colour. Not a surface: a click goes through it.
        const { fill, edge } = isRegion(placement)
          ? this.sizedBoxMaterial(REGION_COLORS[regionOf(placement).color], REGION_FILL_OPACITY)
          : this.sizedBoxMaterial(isTriggerArea(placement) ? TRIGGER_AREA_COLOR : isSurviveZone(placement) ? SURVIVE_ZONE_COLOR : DEATH_ZONE_COLOR, TRIGGER_AREA_FILL_OPACITY);
        const box = new THREE.Mesh(this.sizedBoxGeometry, fill);
        box.name = `placement-${placement.id}`;
        box.userData["drawing"] = true;
        box.userData[EDITOR_ONLY] = true;
        box.add(new THREE.LineSegments(this.sizedBoxEdges, edge));
        placeCopy(box, placement);
        this.group.add(box);
        continue;
      }
      if (isScriptBlock(placement)) {
        // A Script block: one cube of its colour, in the Action mode.
        const cube = new THREE.Mesh(this.andGeometry, this.scriptMaterials[scriptOf(placement).color]);
        cube.name = `placement-${placement.id}`;
        cube.userData["drawing"] = true;
        cube.position.set(...placement.position);
        this.group.add(cube);
        this.surfaces.push(cube);
        continue;
      }
      if (isSwitchAnd(placement)) {
        const block = new THREE.Mesh(this.andGeometry, this.andMaterial);
        block.name = `placement-${placement.id}`;
        block.userData["drawing"] = true;
        block.position.set(...placement.position);
        this.group.add(block);
        this.surfaces.push(block);
        continue;
      }
      if (isVoxelSolid(placement)) {
        const { form, effect, model: modelId, sides } = voxelSolidOf(placement);
        const look = placement.baked === true ? "baked" : effect;
        // A model block: its model's shape (a cube while its model is gone).
        const model = form === "model" ? modelsOf(document).find((candidate) => candidate.id === modelId) : undefined;
        const shape =
          model !== undefined
            ? this.modelShape(model)
            : form === "cylinder" && sides !== undefined
              ? this.prismShape(sides)
              : { geometry: this.solidGeometries[form === "model" ? "cube" : form], edges: this.solidEdges[form === "model" ? "cube" : form] };
        const solid = new THREE.Mesh(shape.geometry, this.solidMaterials[look]);
        solid.name = `placement-${placement.id}`;
        // Its geometry is shared: never freed with the drawing.
        solid.userData["drawing"] = true;
        solid.add(new THREE.LineSegments(shape.edges, this.solidEdgeMaterials[look]));
        placeCopy(solid, placement);
        this.group.add(solid);
        this.surfaces.push(solid);
        continue;
      }
      if (isWaterBlock(placement)) {
        // Its edges, and its top drawn with waves: where the water's surface is.
        const area = new THREE.LineSegments(this.environmentEdges, this.environmentMaterial);
        area.name = `placement-${placement.id}`;
        const top = new THREE.Mesh(this.waterTopGeometry, this.waterTopMaterial());
        top.userData["drawing"] = true;
        area.add(top);
        placeCopy(area, placement);
        this.group.add(area);
        this.surfaces.push(top);
        continue;
      }
      if (isCustomRain(placement)) {
        // Its edges only, as a World mood block: a click must reach the pieces inside.
        const area = new THREE.LineSegments(customRainOf(placement).model === "AreaCylinderBase" ? this.rainCylinderEdges : this.environmentEdges, this.environmentMaterial);
        area.name = `placement-${placement.id}`;
        area.userData[EDITOR_ONLY] = true;
        placeCopy(area, placement);
        this.group.add(area);
        continue;
      }
      if (isRecyclePair(placement)) {
        const pair = this.recycleLook.pair(recycleBox(placement, "source"), recycleBox(placement, "target"));
        pair.name = `placement-${placement.id}`;
        showRecycleTargets(pair, this.boxesShown);
        this.group.add(pair);
        this.surfaces.push(...RecycleLook.blocks(pair));
        continue;
      }
      if (isBarrel(placement)) {
        // The cannon model (a block while it loads), and its shot to its landing; the ring can be clicked (Landing).
        const root = new THREE.Group();
        root.name = `placement-${placement.id}`;
        root.userData["drawing"] = true;
        const drawing = drawingOf(placement);
        const model = drawing === null ? new THREE.Mesh(this.placementGeometry, this.placementMaterial) : drawing.clone(true);
        model.name = BARREL_PARTS.model;
        model.userData["drawing"] = true;
        root.add(model, ...this.barrelLook.parts());
        placeBarrel(root, placement);
        this.group.add(root);
        model.traverse((node) => {
          if (node instanceof THREE.Mesh) {
            this.surfaces.push(node);
          }
        });
        const ring = root.getObjectByName(BARREL_PARTS.landing);
        if (ring !== undefined) {
          this.surfaces.push(ring);
        }
        continue;
      }
      const drawing = drawingOf(placement);
      if (drawing !== null) {
        const copy = drawing.clone(true);
        copy.name = `placement-${placement.id}`;
        copy.userData["drawing"] = true;
        placeCopy(copy, placement);
        this.group.add(copy);
        copy.traverse((node) => {
          if (node instanceof THREE.Mesh) {
            this.surfaces.push(node);
          }
        });
        continue;
      }
      const block = new THREE.Mesh(this.placementGeometry, this.placementMaterial);
      block.name = `placement-${placement.id}`;
      block.geometry.computeBoundingBox();
      placeCopy(block, placement);
      this.group.add(block);
      this.surfaces.push(block);
    }
    const modes = new Map(document.placements.map((placement) => [`placement-${placement.id}`, modesOfPlacement(placement)]));
    for (const child of this.group.children) {
      child.userData[BLOCK_MODES] = modes.get(child.name) ?? undefined;
    }
  }

  /** Draws the lines between the copies joined by a switch (shown in the Action mode only), in place of the old ones. */
  setSwitchLines(connections: readonly { from: Vec3; to: Vec3 }[]): void {
    const old = this.group.getObjectByName(SWITCH_LINES_NAME);
    if (old instanceof THREE.LineSegments) {
      this.group.remove(old);
      old.geometry.dispose();
    }
    if (connections.length === 0) {
      return;
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(connections.flatMap(({ from, to }) => [new THREE.Vector3(...from), new THREE.Vector3(...to)]));
    const lines = new THREE.LineSegments(geometry, this.switchLineMaterial);
    lines.name = SWITCH_LINES_NAME;
    lines.userData[BLOCK_MODES] = ["action"] satisfies EditMode[];
    this.group.add(lines);
  }

  /**
   * What the game would not show of the copies' drawings (what a camera's picture leaves out): the cameras, the regions,
   * the tunnels' rings and tubes, the areas and the logic, the Barrels' shots. The Write / Erase / Dig blocks stay: they
   * show in the Source mode only, where they stand for the matter they make.
   */
  editorOnly(): THREE.Object3D[] {
    const found: THREE.Object3D[] = [];
    for (const child of this.group.children) {
      const modes = child.userData[BLOCK_MODES] as readonly EditMode[] | undefined;
      if (child.userData[EDITOR_ONLY] === true || modes?.includes("area") === true || modes?.includes("action") === true) {
        found.push(child);
        continue;
      }
      child.traverse((node) => {
        if (node.userData["zone"] === true || node.name === BARREL_PARTS.shot || node.name === BARREL_PARTS.arrow || node.name === BARREL_PARTS.landing) {
          found.push(node);
        }
      });
    }
    return found;
  }

  /** The box around the document's drawings (empty when nothing is open). */
  bounds(): THREE.Box3 {
    const box = new THREE.Box3();
    for (const child of this.group.children) {
      if (child.userData[OUT_OF_FRAME] !== true && child.name !== SWITCH_LINES_NAME) {
        box.expandByObject(child);
      }
    }
    return box;
  }
}
