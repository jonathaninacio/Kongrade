/**
 * The 3D view of the Import page: the model as its files hold it, and the voxels that the game will show.
 *
 * It is a view of its own, apart from the one of View and Create. Two buttons on it show or hide the model and the
 * voxels.
 */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { makeElement } from "../../../ui/makeElement.ts";
import type { PieceMeshMaterial } from "../../viewer/gameModels/modelTypes.ts";
import { text } from "../strings.ts";
import { THEME_3D } from "../theme.ts";

/** The side of the floor, in metres. It has one line for each metre. */
const FLOOR_SIZE = 200;
/** How much of the model shows through while its voxels are drawn too: both can then be compared. */
const COMPARED_OPACITY = 0.35;

/** The triangles of one element of the model, and the colour of its material. */
export interface ShownElement {
  readonly triangles: Float32Array;
  readonly color: THREE.Color;
}

export class ImportView {
  readonly #parent: HTMLElement;
  readonly #renderer = new THREE.WebGLRenderer({ antialias: true });
  readonly #scene = new THREE.Scene();
  readonly #camera = new THREE.PerspectiveCamera(45, 1, 0.05, 5000);
  readonly #controls: OrbitControls;
  readonly #model = new THREE.Group();
  readonly #voxels = new THREE.Group();
  #showsModel = true;
  #showsVoxels = true;

  constructor(parent: HTMLElement) {
    this.#parent = parent;
    this.#renderer.setPixelRatio(window.devicePixelRatio);
    this.#controls = new OrbitControls(this.#camera, this.#renderer.domElement);
    this.#controls.enableDamping = true;
    this.#controls.screenSpacePanning = true;
    this.#controls.target.set(0, 2, 0);
    this.#camera.position.set(14, 10, 18);
    this.#lightScene();
    parent.append(this.#renderer.domElement, this.#toggles());
    new ResizeObserver(() => this.resize()).observe(parent);
    this.#renderer.setAnimationLoop(() => this.#draw());
  }

  #lightScene(): void {
    this.#scene.background = new THREE.Color(THEME_3D.importView.background);
    const sun = new THREE.DirectionalLight(THEME_3D.skyLight, 1.6);
    sun.position.set(30, 60, 20);
    this.#scene.add(new THREE.HemisphereLight(THEME_3D.skyLight, THEME_3D.importView.groundLight, 2.2), sun);
    this.#scene.add(new THREE.GridHelper(FLOOR_SIZE, FLOOR_SIZE, THEME_3D.importView.floorMiddle, THEME_3D.importView.floor), this.#model, this.#voxels);
  }

  #toggles(): HTMLDivElement {
    const toggles = makeElement("div", "", "import-view-toggles");
    toggles.append(
      this.#toggle(text.importPage.showModel, () => (this.#showsModel = !this.#showsModel)),
      this.#toggle(text.importPage.showVoxels, () => (this.#showsVoxels = !this.#showsVoxels)),
    );
    return toggles;
  }

  /** A button that shows or hides something. `flip` does it, and answers whether the thing now shows. */
  #toggle(label: string, flip: () => boolean): HTMLButtonElement {
    const button = makeElement("button", label, "import-toggle pressed");
    button.setAttribute("aria-pressed", "true");
    button.addEventListener("click", () => {
      const shows = flip();
      button.classList.toggle("pressed", shows);
      button.setAttribute("aria-pressed", String(shows));
      this.#showGroups();
    });
    return button;
  }

  #draw(): void {
    // The page is hidden in the other environments: nothing to draw then.
    if (this.#parent.clientWidth > 0) {
      this.#controls.update();
      this.#renderer.render(this.#scene, this.#camera);
    }
  }

  resize(): void {
    const { clientWidth: width, clientHeight: height } = this.#parent;
    if (width === 0 || height === 0) {
      return;
    }
    this.#renderer.setSize(width, height, false);
    this.#camera.aspect = width / height;
    this.#camera.updateProjectionMatrix();
  }

  /** Draws the model. The voxels go: they were made from the model as it was before. */
  drawModel(elements: readonly ShownElement[], look: { readonly fromItsFront: boolean }): void {
    disposeMeshes(this.#model);
    disposeMeshes(this.#voxels);
    for (const { triangles, color } of elements) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(triangles, 3));
      geometry.computeVertexNormals();
      this.#model.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide })));
    }
    this.#showGroups();
    if (look.fromItsFront) {
      this.#lookAtModel();
    }
  }

  drawVoxels(parts: readonly PieceMeshMaterial[], colorOf: (material: string) => THREE.Color): void {
    disposeMeshes(this.#voxels);
    for (const part of parts) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(part.positions, 3));
      geometry.setIndex(new THREE.BufferAttribute(part.indices, 1));
      geometry.computeVertexNormals();
      this.#voxels.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: colorOf(part.name), roughness: 0.9 })));
    }
    this.#showGroups();
  }

  clearVoxels(): void {
    disposeMeshes(this.#voxels);
    this.#showGroups();
  }

  #showGroups(): void {
    this.#model.visible = this.#showsModel;
    this.#voxels.visible = this.#showsVoxels;
    const isCompared = this.#showsVoxels && this.#voxels.children.length > 0;
    for (const { material } of meshesOf(this.#model)) {
      material.transparent = isCompared;
      material.opacity = isCompared ? COMPARED_OPACITY : 1;
      material.depthWrite = !isCompared;
      material.needsUpdate = true;
    }
  }

  #lookAtModel(): void {
    const box = new THREE.Box3().setFromObject(this.#model);
    if (box.isEmpty()) {
      return;
    }
    const size = box.getSize(new THREE.Vector3()).length();
    const center = box.getCenter(new THREE.Vector3());
    this.#controls.target.copy(center);
    this.#camera.position.copy(center).add(new THREE.Vector3(0.7, 0.5, 0.9).multiplyScalar(Math.max(size, 2)));
    this.#camera.near = Math.max(0.01, size / 1000);
    this.#camera.far = Math.max(1000, size * 20);
    this.#camera.updateProjectionMatrix();
  }
}

/** The meshes of a group of this view: they all have a standard material. */
function meshesOf(group: THREE.Group): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] {
  return group.children.filter((child) => child instanceof THREE.Mesh);
}

function disposeMeshes(group: THREE.Group): void {
  for (const mesh of meshesOf(group)) {
    group.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
}
