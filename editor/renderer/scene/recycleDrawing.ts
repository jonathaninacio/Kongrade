/**
 * The drawing of a Recycle voxel: the box that DK breaks (A), and the box that appears then (B).
 *
 * Create draws the ones of the mod, and View the ones of the game, in other colours.
 */

import * as THREE from "three";
import type { Placement } from "../../../core/geometry/affine.ts";
import { DEGREES } from "../../../core/geometry/angles.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { recycleBox, type RecycleBoxName, type RecyclePair } from "../../viewer/blocks/recycleVoxel.ts";
import { shareGeometry } from "./geometries.ts";

/** Box B is see-through, because it is not there at first. */
export const TARGET_OPACITY = 0.3;
const LETTERS: Readonly<Record<RecycleBoxName, string>> = { source: "A", target: "B" };
const BOX_NAMES = ["source", "target"] as const satisfies readonly RecycleBoxName[];

/** How much of the front of its box a letter covers. */
const LETTER_SHARE = 0.7;
/** The letter is a little in front of its box, so that the box never hides it, in metres. */
const LETTER_GAP = 0.02;
/** The picture of a letter, in pixels. It is wide, because a number may come before the letter. */
const LETTER_PICTURE = { width: 512, height: 256, textSize: 180, widestText: 480 } as const;

/** The parts of the drawing that have a material of their own. */
export type RecyclePart = "source" | "target" | "edges";
export type RecycleColors = Readonly<Record<RecycleBoxName, number>>;
type Adopt = (material: THREE.Material, part: RecyclePart) => void;

/** The colours and the shapes that all the pairs share. */
export class RecycleLook {
  /** One metre wide, around its middle. The size of a box stretches it. */
  readonly #box = shareGeometry(new THREE.BoxGeometry(1, 1, 1));
  readonly #edges = shareGeometry(new THREE.EdgesGeometry(this.#box));
  readonly #letter = shareGeometry(new THREE.PlaneGeometry(1, 1));
  readonly #colors: RecycleColors;
  readonly #boxMaterials: Readonly<Record<RecycleBoxName, THREE.Material>>;
  readonly #edgeMaterials: Readonly<Record<RecycleBoxName, THREE.Material>>;
  readonly #letterMaterials = new Map<string, THREE.MeshBasicMaterial>();

  /** `adopt` receives each material of the boxes and of their edges, for a view that changes how visible they are. */
  constructor(colors: RecycleColors, adopt: Adopt = () => {}) {
    this.#colors = colors;
    const { source, target } = colors;
    this.#boxMaterials = {
      source: new THREE.MeshStandardMaterial({ color: source, roughness: 0.6 }),
      target: new THREE.MeshStandardMaterial({ color: target, roughness: 0.6, transparent: true, opacity: TARGET_OPACITY, depthWrite: false }),
    };
    this.#edgeMaterials = { source: new THREE.LineBasicMaterial({ color: source }), target: new THREE.LineBasicMaterial({ color: target }) };
    for (const name of BOX_NAMES) {
      adopt(this.#boxMaterials[name], name);
      adopt(this.#edgeMaterials[name], "edges");
    }
  }

  /** The two boxes of a pair, at their places. With a number, their letters are "12A." and "12B.". */
  pair(source: Placement, target: Placement, number: number | null = null): THREE.Group {
    const boxes = { source, target };
    return new THREE.Group().add(...BOX_NAMES.map((name) => this.#drawBox(name, boxes[name], number)));
  }

  #drawBox(name: RecycleBoxName, place: Placement, number: number | null): THREE.Object3D {
    const box = new THREE.Mesh(this.#box, this.#boxMaterials[name]);
    box.name = "box";
    const edges = new THREE.LineSegments(this.#edges, this.#edgeMaterials[name]);
    edges.name = "edges";
    const letter = new THREE.Mesh(this.#letter, this.#letterMaterial(name, `${number ?? ""}${LETTERS[name]}.`));
    letter.name = "label";
    const drawing = new THREE.Group().add(box, edges, letter);
    drawing.name = `recycle-${name}`;
    placeRecycleBox(drawing, place);
    return drawing;
  }

  /** The letter is white on the solid box. On the see-through one, it has the colour of the box. */
  #letterMaterial(name: RecycleBoxName, letter: string): THREE.MeshBasicMaterial {
    const known = this.#letterMaterials.get(letter);
    if (known !== undefined) {
      return known;
    }
    const map = letterTexture(letter, name === "source" ? 0xffffff : this.#colors.target);
    const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
    this.#letterMaterials.set(letter, material);
    return material;
  }

  /** Frees the shapes and the letters. The view that adopted the other materials frees them itself. */
  dispose(): void {
    [this.#box, this.#edges, this.#letter].forEach((geometry) => geometry.dispose());
    for (const material of this.#letterMaterials.values()) {
      material.map?.dispose();
      material.dispose();
    }
    this.#letterMaterials.clear();
  }
}

/** The parts of a pair that a click can reach. */
export function recycleBlocks(pair: THREE.Object3D): THREE.Mesh[] {
  const blocks: THREE.Mesh[] = [];
  pair.traverse((node) => {
    if (node instanceof THREE.Mesh && node.name === "box") {
      blocks.push(node);
    }
  });
  return blocks;
}

/** Puts the two boxes of a Recycle voxel where the mod says. */
export function placeRecycleBoxes(drawing: THREE.Object3D, pair: RecyclePair): void {
  for (const name of BOX_NAMES) {
    const box = drawing.getObjectByName(`recycle-${name}`);
    if (box !== undefined) {
      placeRecycleBox(box, recycleBox(pair, name));
    }
  }
}

/** The place of a box is the middle of its base. */
function placeRecycleBox(drawing: THREE.Object3D, { position, rotation, scale }: Placement): void {
  drawing.position.set(...position);
  drawing.rotation.set(rotation[0] * DEGREES, rotation[1] * DEGREES, rotation[2] * DEGREES, "ZYX");
  const [width, height, depth] = scale;
  for (const part of [drawing.getObjectByName("box"), drawing.getObjectByName("edges")]) {
    part?.scale.set(width, height, depth);
    part?.position.set(0, height / 2, 0);
  }
  // The letter is as large as the front of the box allows, and is never stretched.
  const letter = drawing.getObjectByName("label");
  const letterHeight = Math.min(width / 2, height) * LETTER_SHARE;
  letter?.scale.set(letterHeight * 2, letterHeight, 1);
  letter?.position.set(0, height / 2, depth / 2 + LETTER_GAP);
}

/** Shows or hides the box B of every pair in a drawing. */
export function showRecycleTargets(drawing: THREE.Object3D, isShown: boolean): void {
  drawing.traverse((node) => {
    if (node.name === "recycle-target") {
      node.visible = isShown;
    }
  });
}

/** Writes a letter in a picture. The text is made smaller when it is too wide. */
function letterTexture(letter: string, color: number): THREE.Texture {
  const { width, height, textSize, widestText } = LETTER_PICTURE;
  const canvas = makeElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context !== null) {
    const setSize = (size: number): void => {
      context.font = `600 ${size}px system-ui, sans-serif`;
    };
    setSize(textSize);
    const size = Math.floor(textSize * Math.min(1, widestText / context.measureText(letter).width));
    setSize(size);
    context.fillStyle = `#${new THREE.Color(color).getHexString()}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    // A capital letter is a little above the middle of its line.
    context.fillText(letter, width / 2, height / 2 + size * 0.05);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
