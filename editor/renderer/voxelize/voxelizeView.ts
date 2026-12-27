/**
 * The 3D view of the Voxelize page: the model or its voxels on a floor, with Donkey Kong beside them.
 *
 * It is a view of its own, apart from the one of View and Create. It fills the page behind the two panels, and the
 * model is in the middle of what the panels leave free.
 */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { THEME_3D } from "../theme.ts";
import { DonkeyKongFigure } from "./donkeyKongFigure.ts";
import { type ShownPart, ShownParts } from "./shownParts.ts";
import { ViewReflections } from "./viewReflections.ts";

/** The side of the floor, in metres. It has one line for each metre. */
const FLOOR_SIZE = 200;
/** The height of the picture, as an angle in degrees. */
const FIELD_OF_VIEW = 45;
/** Where the camera first stands, seen from the model. */
const FIRST_DIRECTION = new THREE.Vector3(0.55, 0.4, 0.75).normalize();
/** The space left around a model, as a share of its size. */
const MARGIN = 1.1;
/** What the camera looks at while there is no model, in metres. */
const EMPTY_PLACE: Vector3 = [16, 4, 16];
/** A smaller model is framed as if it had this radius, in metres, so that Donkey Kong is in the picture too. */
const SMALLEST_RADIUS = 5;

export interface ShownModel {
  readonly id: string;
  readonly size: Vector3;
  readonly parts: readonly ShownPart[];
}

export class VoxelizeView {
  readonly #parent: HTMLElement;
  /** The panels over the view, at its left and at its right. */
  readonly #panels: { readonly left: HTMLElement; readonly right: HTMLElement };
  readonly #renderer = new THREE.WebGLRenderer({ antialias: true });
  readonly #reflections: ViewReflections;
  readonly #scene = new THREE.Scene();
  readonly #camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.05, 5000);
  readonly #controls: OrbitControls;
  readonly #model = new ShownParts();
  readonly #donkeyKong = new DonkeyKongFigure();
  readonly #mouse = new THREE.Raycaster();
  /** Where the mouse went since the last picture, from -1 to 1 on each side. Null: it did not move. */
  #pointer: THREE.Vector2 | null = null;
  /** The model that the camera was placed for. */
  #framed: Pick<ShownModel, "id" | "size"> | null = null;

  constructor(parent: HTMLElement, panels: { readonly left: HTMLElement; readonly right: HTMLElement }) {
    this.#parent = parent;
    this.#panels = panels;
    this.#renderer.setPixelRatio(window.devicePixelRatio);
    this.#reflections = new ViewReflections(this.#renderer);
    const canvas = this.#renderer.domElement;
    this.#controls = new OrbitControls(this.#camera, canvas);
    this.#controls.enableDamping = true;
    this.#controls.screenSpacePanning = true;
    this.#lightScene();
    this.#scene.add(this.#model.group, this.#donkeyKong.group);
    this.#donkeyKong.group.visible = false;
    canvas.addEventListener("pointermove", (event) => this.#followMouse(event));
    parent.append(canvas);
    this.#lookAt(EMPTY_PLACE, FIRST_DIRECTION);
    new ResizeObserver(() => this.resize()).observe(parent);
    this.#renderer.setAnimationLoop(() => this.#draw());
  }

  #lightScene(): void {
    const { background, groundLight, floor, floorMiddle } = THEME_3D.voxelizeView;
    this.#scene.background = new THREE.Color(background);
    const sun = new THREE.DirectionalLight(THEME_3D.skyLight, 1.6);
    sun.position.set(30, 60, 20);
    this.#scene.add(new THREE.HemisphereLight(THEME_3D.skyLight, groundLight, 2.2), sun, new THREE.GridHelper(FLOOR_SIZE, FLOOR_SIZE, floorMiddle, floor));
  }

  /** Null: there is no model. */
  show(model: ShownModel | null): void {
    this.#model.show(model?.parts ?? []);
    // The panels show or go away with the model.
    this.resize();
    if (model !== null) {
      this.#frame(model);
    }
  }

  /** The answer is why Donkey Kong cannot be shown, or null. */
  async showDonkeyKong(isShown: boolean): Promise<string | null> {
    this.#donkeyKong.group.visible = isShown;
    return isShown ? await this.#donkeyKong.read() : null;
  }

  #draw(): void {
    // The page is hidden in the other environments: nothing to draw then.
    if (this.#parent.clientWidth === 0) {
      return;
    }
    this.#controls.update();
    if (this.#pointer !== null && this.#donkeyKong.group.visible) {
      this.#mouse.setFromCamera(this.#pointer, this.#camera);
      this.#donkeyKong.follow(this.#mouse, this.#model.meshes, this.#camera);
    }
    this.#pointer = null;
    this.#reflections.lendWhile(() => this.#renderer.render(this.#scene, this.#camera), this.#model.meshes.map(({ material }) => material));
  }

  /** While a button is down, the mouse turns the view, and Donkey Kong stays where he is. */
  #followMouse({ buttons, offsetX, offsetY }: PointerEvent): void {
    const { clientWidth: width, clientHeight: height } = this.#parent;
    this.#pointer = buttons === 0 ? new THREE.Vector2((offsetX / width) * 2 - 1, 1 - (offsetY / height) * 2) : null;
  }

  resize(): void {
    const { clientWidth: width, clientHeight: height } = this.#parent;
    if (width === 0 || height === 0) {
      return;
    }
    this.#renderer.setSize(width, height, false);
    this.#camera.aspect = width / height;
    // The middle of the picture goes to the middle of what the panels leave free.
    const { left, right } = this.#panels;
    this.#camera.setViewOffset(width, height, (right.offsetWidth - left.offsetWidth) / 2, 0, width, height);
  }

  /**
   * Places the camera so that the whole model is in the free part of the view. A model that only changes its size is
   * still seen from the same side.
   */
  #frame({ id, size }: ShownModel): void {
    const isSameModel = this.#framed?.id === id;
    if (isSameModel && this.#framed?.size.every((side, axis) => side === size[axis])) {
      return;
    }
    const direction = isSameModel ? this.#camera.position.clone().sub(this.#controls.target).normalize() : FIRST_DIRECTION;
    this.#framed = { id, size };
    this.#lookAt(size, direction);
    this.#donkeyKong.standBeside(size, this.#camera);
  }

  /** Looks at the middle of something of this size, that stands on the floor. */
  #lookAt(size: Vector3, direction: THREE.Vector3): void {
    const distance = this.#distanceFor(Math.max(SMALLEST_RADIUS, Math.hypot(...size) / 2) * MARGIN);
    this.#controls.target.set(0, size[1] / 2, 0);
    this.#camera.position.copy(this.#controls.target).addScaledVector(direction, distance);
    this.#camera.near = distance / 1000;
    this.#camera.far = distance * 100;
    this.#camera.updateProjectionMatrix();
  }

  /** How far the camera stands to see a ball of this radius whole, between the two panels. */
  #distanceFor(radius: number): number {
    const { clientWidth: width, clientHeight: height } = this.#parent;
    const free = width - this.#panels.left.offsetWidth - this.#panels.right.offsetWidth;
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(FIELD_OF_VIEW / 2));
    const narrowest = height === 0 ? halfHeight : halfHeight * Math.min(1, Math.max(free, 1) / height);
    return radius / Math.sin(Math.atan(narrowest));
  }
}
