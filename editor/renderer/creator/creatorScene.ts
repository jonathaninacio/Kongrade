/**
 * The mod open in Create, in its own group of the 3D view. The map of View is hidden meanwhile.
 *
 * What the game does not draw belongs to a mode, and shows in this mode only. The cameras show in every mode, because
 * they are aimed at what the other modes show.
 */

import * as THREE from "three";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { floorBoxOf } from "../../viewer/blocks/sublayer/floorBoxes.ts";
import { modelsOf } from "../../viewer/document/importedModel.ts";
import type { ModDocument, ModPlacement, Tunnel, TunnelName } from "../../viewer/document/modDocument.ts";
import { modesOfPlacement } from "../../viewer/lists/placementModes.ts";
import { BARREL_PARTS } from "../scene/barrelDrawing.ts";
import { volumeOf } from "../scene/drawingFacts.ts";
import { isOwnGeometry } from "../scene/geometries.ts";
import { showRecycleTargets } from "../scene/recycleDrawing.ts";
import { THEME_3D } from "../theme.ts";
import { drawingModes, drawingName, type DrawnElement, setDrawingModes } from "./drawnElement.ts";
import { ElementDrawings } from "./elementDrawings.ts";

/** A line between two elements joined by a switch. */
export interface SwitchLine {
  readonly from: Vector3;
  readonly to: Vector3;
}

export class CreatorScene {
  readonly group = new THREE.Group();
  /** What a click can reach: to select an element, or to put a new one on it. */
  readonly surfaces: THREE.Object3D[] = [];
  readonly #drawings = new ElementDrawings();
  readonly #elements: DrawnElement[] = [];
  /** The two boxes around a sublayer are 2.5 km wide, so the framing of the view leaves them out. */
  readonly #outOfFrame = new Set<THREE.Object3D>();
  readonly #switchMaterial = new THREE.LineBasicMaterial({ color: THEME_3D.markers.action });
  #switchLines: THREE.LineSegments | null = null;
  #boxesAreShown = true;

  constructor() {
    this.group.name = "creator";
    this.group.visible = false;
  }

  /** Shows a mod, or nothing. `gameDrawing` gives the look of an element copied from the game. */
  show(document: ModDocument | null, gameDrawing: (placement: ModPlacement) => THREE.Object3D | null): void {
    this.#clear();
    if (document === null) {
      return;
    }
    // A mod of a layer of the game has no tunnels: View draws those of the game.
    if (document.kind === "sublayer") {
      this.#addTunnel("arrival", document.arrival);
      this.#addTunnel("exit", document.exit);
    }
    const source = { models: modelsOf(document), gameDrawing };
    for (const placement of document.placements) {
      const drawn = this.#drawings.draw(placement, source);
      drawn.node.name = drawingName(placement.id);
      const modes = modesOfPlacement(placement);
      if (modes !== null) {
        setDrawingModes(drawn.node, modes);
      }
      const floorBox = floorBoxOf(placement);
      if (floorBox === "worldWall" || floorBox === "deathZone") {
        this.#outOfFrame.add(drawn.node);
      }
      this.#add(drawn);
    }
    showRecycleTargets(this.group, this.#boxesAreShown);
  }

  /** The "Boxes" button of the menu shows or hides the areas, the regions, and the box B of the pairs. */
  setBoxesShown(shown: boolean): void {
    this.#boxesAreShown = shown;
    this.#drawings.boxes.setShown(shown);
    showRecycleTargets(this.group, shown);
  }

  /**
   * Draws the lines between the elements joined by a switch, in place of the old ones. They show in the Action mode.
   */
  setSwitchLines(lines: readonly SwitchLine[]): void {
    if (this.#switchLines !== null) {
      this.group.remove(this.#switchLines);
      this.#switchLines.geometry.dispose();
      this.#switchLines = null;
    }
    if (lines.length === 0) {
      return;
    }
    const points = lines.flatMap(({ from, to }) => [new THREE.Vector3(...from), new THREE.Vector3(...to)]);
    this.#switchLines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), this.#switchMaterial);
    setDrawingModes(this.#switchLines, ["action"]);
    this.group.add(this.#switchLines);
  }

  /**
   * What the picture of a camera leaves out, because the game does not show it: the areas, the logic, the cameras, the
   * tunnels, and the shots of the barrels. The Write blocks stay: they stand for the matter that they make.
   */
  editorOnly(): THREE.Object3D[] {
    const hidden = this.#elements.flatMap(({ node, isEditorOnly }) => {
      const modes = drawingModes(node) ?? [];
      return isEditorOnly || modes.includes("area") || modes.includes("action") ? [node] : editorPartsOf(node);
    });
    return this.#switchLines === null ? hidden : [...hidden, this.#switchLines];
  }

  /** The box around the mod. It is empty when no mod is open. */
  bounds(): THREE.Box3 {
    const box = new THREE.Box3();
    for (const { node } of this.#elements) {
      if (!this.#outOfFrame.has(node)) {
        box.expandByObject(node);
      }
    }
    return box;
  }

  /** One of the two tunnels that every sublayer has. A click goes through its tube. */
  #addTunnel(name: TunnelName, tunnel: Tunnel): void {
    const ring = this.#drawings.tunnels.ring(name, tunnel);
    ring.name = `tunnel-${name}`;
    const tube = this.#drawings.tunnels.tube(name, tunnel);
    tube.name = `tube-${name}`;
    tube.position.copy(ring.position);
    this.#add({ node: ring, surfaces: [ring], isEditorOnly: true });
    this.#add({ node: tube, surfaces: [], isEditorOnly: true });
  }

  #add(drawn: DrawnElement): void {
    this.#elements.push(drawn);
    this.surfaces.push(...drawn.surfaces);
    this.group.add(drawn.node);
  }

  /** Takes everything away, and frees the geometries that belong to one element only. */
  #clear(): void {
    for (const { node } of this.#elements) {
      this.group.remove(node);
      node.traverse((part) => {
        if (part instanceof THREE.Mesh && isOwnGeometry(part.geometry)) {
          part.geometry.dispose();
        }
      });
    }
    this.#elements.length = 0;
    this.surfaces.length = 0;
    this.#outOfFrame.clear();
    this.setSwitchLines([]);
  }
}

const SHOT_PARTS: readonly string[] = [BARREL_PARTS.shot, BARREL_PARTS.arrow, BARREL_PARTS.landing];

/** The parts of a drawing that the game does not show: the zones of its element, and the shot of a barrel. */
function editorPartsOf(root: THREE.Object3D): THREE.Object3D[] {
  const parts: THREE.Object3D[] = [];
  root.traverse((node) => {
    if (volumeOf(node) !== undefined || SHOT_PARTS.includes(node.name)) {
      parts.push(node);
    }
  });
  return parts;
}
