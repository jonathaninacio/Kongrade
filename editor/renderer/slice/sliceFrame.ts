/**
 * The red frame of the slice: its four sides, and a tag at each corner.
 *
 * The middle of the frame is empty, so that the cut stays easy to see.
 */

import * as THREE from "three";
import { THEME_3D } from "../theme.ts";

/** The width of a side on the screen, in pixels. */
const SIDE_WIDTH = 4;
const SIDE_FACES = 8;
const UP = new THREE.Vector3(0, 1, 0);

/** The corners of a frame of one metre. The size of the slice stretches them. */
const CORNERS: readonly THREE.Vector3[] = [
  new THREE.Vector3(-0.5, 0.5, 0),
  new THREE.Vector3(0.5, 0.5, 0),
  new THREE.Vector3(0.5, -0.5, 0),
  new THREE.Vector3(-0.5, -0.5, 0),
];

/** The size of the view on the screen, in pixels. */
export interface ViewSize {
  readonly width: number;
  readonly height: number;
}

/** One corner of the frame, and the side that goes from it to the next corner. */
interface Corner {
  readonly place: THREE.Vector3;
  readonly side: THREE.Mesh;
  readonly tag: HTMLButtonElement;
}

export class SliceFrame {
  readonly #corners: readonly Corner[];

  /** `makeTag` makes one tag and puts it on the page. */
  constructor(scene: THREE.Scene, makeTag: () => HTMLButtonElement, clicked: () => void) {
    const geometry = new THREE.CylinderGeometry(1, 1, 1, SIDE_FACES);
    const material = new THREE.MeshBasicMaterial({ color: THEME_3D.slice });
    this.#corners = CORNERS.map((place) => {
      const side = new THREE.Mesh(geometry, material);
      side.raycast = () => {};
      const tag = makeTag();
      tag.addEventListener("click", clicked);
      return { place, side, tag };
    });
    scene.add(...this.#corners.map(({ side }) => side));
    this.setShown(false);
  }

  setShown(isShown: boolean): void {
    for (const { side, tag } of this.#corners) {
      side.visible = isShown;
      tag.hidden = !isShown;
    }
  }

  setSelected(isSelected: boolean): void {
    for (const { tag } of this.#corners) {
      tag.classList.toggle("selected", isSelected);
    }
  }

  /** Puts the frame around the slice. The sides keep the same width on the screen, whatever their distance. */
  place(slice: THREE.Object3D, camera: THREE.PerspectiveCamera, view: ViewSize): void {
    slice.updateMatrixWorld();
    const places = this.#corners.map(({ place }) => place.clone().applyMatrix4(slice.matrixWorld));
    for (const [index, { side, tag }] of this.#corners.entries()) {
      const start = places[index];
      const end = places[(index + 1) % places.length];
      if (start !== undefined && end !== undefined) {
        placeSide(side, start, end, camera, view);
        placeTag(tag, start, camera, view);
      }
    }
  }
}

function placeSide(side: THREE.Mesh, start: THREE.Vector3, end: THREE.Vector3, camera: THREE.PerspectiveCamera, { height }: ViewSize): void {
  const along = end.clone().sub(start);
  const nearest = Math.min(start.distanceTo(camera.position), end.distanceTo(camera.position));
  // How many metres one pixel covers, one metre in front of the camera.
  const pixel = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / Math.max(1, height);
  const radius = (nearest * pixel * SIDE_WIDTH) / 2;
  side.position.copy(start).add(end).multiplyScalar(0.5);
  side.quaternion.setFromUnitVectors(UP, along.clone().normalize());
  side.scale.set(radius, along.length(), radius);
}

/** Puts a tag over its corner. A corner that the view does not show hides its tag. */
function placeTag(tag: HTMLButtonElement, corner: THREE.Vector3, camera: THREE.PerspectiveCamera, { width, height }: ViewSize): void {
  const { x, y, z } = corner.clone().project(camera);
  const isInView = z < 1 && Math.abs(x) <= 1 && Math.abs(y) <= 1;
  tag.style.visibility = isInView ? "" : "hidden";
  tag.style.left = `${((x + 1) / 2) * width}px`;
  tag.style.top = `${((1 - y) / 2) * height}px`;
}
