/**
 * The drawing of a RecycleVoxel pair, shared by Create (a pair placed in the mod) and View (the
 * game's pairs, in the scene mode): box A solid, box B see-through (its matter is not there at first), both edged, each
 * with its label on its front face (+Z, still to be checked in the game): its letter and a dot ("A.", "B."), after the
 * pair's number when the window numbers its pairs ("12A.", "12B."). A box is a group at the middle of its base (the
 * game's Translate: seen in View against the game's terrain), turned (Z then Y then X) around it, whose block and edges
 * stand on it, stretched to its size (metres: the game's Scale).
 */

import * as THREE from "three";
import type { PlacementTransform, RecycleBoxName } from "../viewer/modDocument.ts";

const DEGREES = Math.PI / 180;
/** Box B's opacity (30 %); how much of the front face the label covers; how far it stands off the face (never hidden by it). */
export const TARGET_OPACITY = 0.3;
const LABEL_SHARE = 0.7;
const LABEL_GAP = 0.02;
/** A label's picture: twice as wide as high (room for a number before the letter). */
const LABEL_WIDTH = 512;
const LABEL_HEIGHT = 256;

/** What each material of a pair is, for a window that gives its materials a look of its own (View's modes). */
export type RecyclePart = "source" | "target" | "edges" | "label";

/** The colour of each box of a pair. */
export type RecycleColors = Readonly<Record<RecycleBoxName, number>>;

/** A box's label ("12A.", or "A.") drawn into a picture, as large as its width allows. */
function labelTexture(label: string, color: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = LABEL_WIDTH;
  canvas.height = LABEL_HEIGHT;
  const context = canvas.getContext("2d");
  if (context !== null) {
    let size = 180;
    context.font = `600 ${size}px system-ui, sans-serif`;
    const width = context.measureText(label).width;
    if (width > LABEL_WIDTH * 0.94) {
      size = Math.floor((size * LABEL_WIDTH * 0.94) / width);
      context.font = `600 ${size}px system-ui, sans-serif`;
    }
    context.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(label, LABEL_WIDTH / 2, LABEL_HEIGHT / 2 + size * 0.05);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Puts one box of a pair where it says: its group at the middle of its base, turned; its block and edges standing on
 * it, stretched to its size; its label in the middle of the front face (+Z), as large as the face allows, never
 * stretched.
 */
export function placeRecycleBox(node: THREE.Object3D, box: PlacementTransform): void {
  node.position.set(...box.position);
  node.rotation.set(box.rotation[0] * DEGREES, box.rotation[1] * DEGREES, box.rotation[2] * DEGREES, "ZYX");
  node.scale.set(1, 1, 1);
  const [width, height, depth] = box.scale;
  for (const part of [node.getObjectByName("box"), node.getObjectByName("edges")]) {
    part?.scale.set(width, height, depth);
    part?.position.set(0, height / 2, 0);
  }
  const label = node.getObjectByName("label");
  if (label !== undefined) {
    const labelHeight = Math.min(width / 2, height) * LABEL_SHARE;
    label.scale.set(labelHeight * 2, labelHeight, 1);
    label.position.set(0, height / 2, depth / 2 + LABEL_GAP);
  }
}

/** The materials and geometries of pairs of one look (shared by all its pairs). */
export class RecycleLook {
  // One box of 1 × 1 × 1 around its centre, stretched to each box's size and lifted onto its base.
  private readonly geometry = new THREE.BoxGeometry(1, 1, 1);
  private readonly edgeGeometry = new THREE.EdgesGeometry(this.geometry);
  private readonly labelGeometry = new THREE.PlaneGeometry(1, 1);
  private readonly colors: RecycleColors;
  private readonly adopt: <M extends THREE.Material>(material: M, part: RecyclePart) => M;
  private readonly materials: Record<RecycleBoxName, THREE.Material>;
  private readonly edgeMaterials: Record<RecycleBoxName, THREE.Material>;
  /** The labels without a number, shared; the numbered ones, one per box, kept to be freed. */
  private readonly plainLabels: Record<RecycleBoxName, THREE.MeshBasicMaterial>;
  private readonly numberedLabels: THREE.MeshBasicMaterial[] = [];

  /**
   * `colors`: one colour for both boxes, or each box's. `adopt` gives a material the window's look (View's see-through
   * modes); it returns the material to use.
   */
  constructor(colors: number | RecycleColors, adopt: <M extends THREE.Material>(material: M, part: RecyclePart) => M = (material) => material) {
    for (const geometry of [this.geometry, this.edgeGeometry, this.labelGeometry]) {
      geometry.userData["shared"] = true;
    }
    this.colors = typeof colors === "number" ? { source: colors, target: colors } : colors;
    this.adopt = adopt;
    const { source, target } = this.colors;
    this.materials = {
      source: adopt(new THREE.MeshStandardMaterial({ color: source, roughness: 0.6 }), "source"),
      target: adopt(new THREE.MeshStandardMaterial({ color: target, roughness: 0.6, transparent: true, opacity: TARGET_OPACITY, depthWrite: false }), "target"),
    };
    this.edgeMaterials = {
      source: adopt(new THREE.LineBasicMaterial({ color: source }), "edges"),
      target: adopt(new THREE.LineBasicMaterial({ color: target }), "edges"),
    };
    this.plainLabels = { source: this.label("A.", "source"), target: this.label("B.", "target") };
  }

  /** A label's material: white on A's solid face; in B's colour on its see-through face. */
  private label(label: string, box: RecycleBoxName): THREE.MeshBasicMaterial {
    const color = box === "source" ? 0xffffff : this.colors.target;
    return this.adopt(new THREE.MeshBasicMaterial({ map: labelTexture(label, color), transparent: true, depthWrite: false }), "label");
  }

  /**
   * Frees the geometries and the labels (their pictures and materials); the boxes' and edges' materials too when
   * `materialsToo` (not when a window adopted them and frees them itself, as View with each scene).
   */
  dispose(materialsToo: boolean): void {
    for (const geometry of [this.geometry, this.edgeGeometry, this.labelGeometry]) {
      geometry.dispose();
    }
    for (const material of [...Object.values(this.plainLabels), ...this.numberedLabels]) {
      material.map?.dispose();
      material.dispose();
    }
    this.numberedLabels.length = 0;
    if (materialsToo) {
      for (const material of [...Object.values(this.materials), ...Object.values(this.edgeMaterials)]) {
        material.dispose();
      }
    }
  }

  /**
   * A pair's drawing: a group holding "recycle-source" (A) and "recycle-target" (B); its blocks are named "box". With a
   * `number`, its labels are "<number>A." and "<number>B." (their pictures made for this pair, freed with the look).
   */
  pair(source: PlacementTransform, target: PlacementTransform, number: number | null = null): THREE.Group {
    const pair = new THREE.Group();
    for (const [name, box] of [
      ["source", source],
      ["target", target],
    ] as const) {
      const node = new THREE.Group();
      node.name = `recycle-${name}`;
      const block = new THREE.Mesh(this.geometry, this.materials[name]);
      block.name = "box";
      const edges = new THREE.LineSegments(this.edgeGeometry, this.edgeMaterials[name]);
      edges.name = "edges";
      let labelMaterial = this.plainLabels[name];
      if (number !== null) {
        labelMaterial = this.label(`${number}${name === "source" ? "A" : "B"}.`, name);
        this.numberedLabels.push(labelMaterial);
      }
      const label = new THREE.Mesh(this.labelGeometry, labelMaterial);
      label.name = "label";
      for (const part of [block, edges, label]) {
        part.userData["drawing"] = true;
      }
      node.add(block, edges, label);
      placeRecycleBox(node, box);
      pair.add(node);
    }
    pair.userData["drawing"] = true;
    return pair;
  }

  /** The blocks of a pair's drawing (what a click can hit). */
  static blocks(pair: THREE.Object3D): THREE.Mesh[] {
    const blocks: THREE.Mesh[] = [];
    pair.traverse((node) => {
      if (node instanceof THREE.Mesh && node.name === "box") {
        blocks.push(node);
      }
    });
    return blocks;
  }
}
