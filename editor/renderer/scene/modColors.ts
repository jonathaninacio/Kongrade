/**
 * The colours that tell what a mod changed from what comes from the game.
 */

import * as THREE from "three";
import { EDIT_MODES, type EditMode } from "../../viewer/gameMap/editModes.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { labelLayer } from "../labels/labelLayer.ts";
import { THEME_3D } from "../theme.ts";
import { windowState } from "../window/windowState.ts";
import { ditherOf, withDither } from "./dither.ts";
import { ADDED_COLOR, ADDED_GLOW } from "./lookOpacity.ts";
import { track } from "./looks.ts";
import { materialColor } from "./materialColors.ts";

/** Red for the mod, blue for the game. */
export const MOD_COLOR = THEME_3D.mod;
export const ORIGINAL_COLOR = THEME_3D.original;

type Side = "mod" | "original";

const SIDES: readonly Side[] = ["mod", "original"];

interface SideLook {
  readonly color: number;
  /** How much a marker shines in this colour. */
  readonly markerGlow: number;
  /** How opaque the veil is, in the mode of the element and in the others. */
  readonly solid: { readonly active: number; readonly other: number };
  readonly area: { readonly active: number; readonly other: number };
}

/** The game's side is paler, so that the mod stands out. */
const SIDE_LOOKS: Readonly<Record<Side, SideLook>> = {
  mod: { color: MOD_COLOR, markerGlow: 0.7, solid: { active: 0.5, other: 0.25 }, area: { active: 0.25, other: 0.07 } },
  original: { color: ORIGINAL_COLOR, markerGlow: 0.45, solid: { active: 0.4, other: 0.2 }, area: { active: 0.2, other: 0.06 } },
};

const veilMaterials: Readonly<Record<Side, ReadonlyMap<EditMode, THREE.MeshBasicMaterial>>> = {
  mod: makeVeilMaterials(MOD_COLOR),
  original: makeVeilMaterials(ORIGINAL_COLOR),
};
/** The objects without a texture of the ground. They shine instead of taking a veil. */
export const markerMaterialsBySide: Readonly<Record<Side, Set<THREE.MeshStandardMaterial>>> = { mod: new Set(), original: new Set() };

/** The plain materials of the ground, by name. They are kept from one map to the next. */
const pieceMaterials = new Map<string, THREE.MeshStandardMaterial>();

/** Whether the mod adds or changes the element. */
export function isModded(object: SceneObject): boolean {
  return object.addedByPatch || object.changedByPatch;
}

function makeVeilMaterials(color: number): ReadonlyMap<EditMode, THREE.MeshBasicMaterial> {
  return new Map(EDIT_MODES.map((mode) => [mode, makeVeilMaterial(color)]));
}

/** The veil takes the pixels that the see-through ground leaves free, so neither hides the other. */
function makeVeilMaterial(color: number): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({
    color,
    depthWrite: false,
    // The veil is exactly on its shape. This draws it just in front.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    visible: false,
  });
  return withDither(material, false, true);
}

/** The veil of an element: the same shape again, in the colour of its side. A click goes through it. */
export function veilOf(geometry: THREE.BufferGeometry, mode: EditMode, object: SceneObject): THREE.Mesh {
  return asVeil(new THREE.Mesh(geometry, veilMaterialOf(mode, object)));
}

/** The same veil for an object that is drawn many times. */
export function veilOfInstances(mesh: THREE.InstancedMesh, mode: EditMode, object: SceneObject): THREE.InstancedMesh {
  const veil = new THREE.InstancedMesh(mesh.geometry, veilMaterialOf(mode, object), mesh.count);
  veil.instanceMatrix = mesh.instanceMatrix;
  return asVeil(veil);
}

function veilMaterialOf(mode: EditMode, object: SceneObject): THREE.MeshBasicMaterial | undefined {
  return veilMaterials[isModded(object) ? "mod" : "original"].get(mode);
}

function asVeil<M extends THREE.Mesh>(veil: M): M {
  veil.raycast = () => {};
  veil.renderOrder = 1;
  return veil;
}

export function isVeilMaterial(material: THREE.Material): boolean {
  return SIDES.some((side) => [...veilMaterials[side].values()].some((veil) => veil === material));
}

/** Cuts the veils of the ground with the slice. Null: they are whole again. */
export function cutVeils(planes: THREE.Plane[] | null): void {
  for (const side of SIDES) {
    const material = veilMaterials[side].get("scene");
    if (material !== undefined) {
      material.clippingPlanes = planes;
      material.needsUpdate = true;
    }
  }
}

/** Shows or hides the two colours, as the "Mod highlight" button says. */
export function updateVeil(): void {
  const { modShown, currentMode } = windowState;
  for (const side of SIDES) {
    const { color, markerGlow, solid, area } = SIDE_LOOKS[side];
    for (const [mode, material] of veilMaterials[side]) {
      material.visible = modShown && (mode !== "area" || currentMode === "area");
      const dither = ditherOf(material);
      if (dither !== undefined) {
        const opacity = mode === "area" ? area : solid;
        dither.value = mode === currentMode ? opacity.active : opacity.other;
      }
    }
    for (const material of markerMaterialsBySide[side]) {
      material.emissive.setHex(modShown ? color : 0x000000);
      material.emissiveIntensity = modShown ? markerGlow : 0;
    }
  }
  labelLayer.classList.toggle("show-mod", modShown);
}

/** The plain material of the ground of that name: one colour for each name. */
export function pieceMaterial(name: string, isAdded: boolean, mode: EditMode = "scene"): THREE.MeshStandardMaterial {
  const key = [name, isAdded, mode].join("|");
  const known = pieceMaterials.get(key);
  if (known !== undefined) {
    return known;
  }
  const material = withDither(new THREE.MeshStandardMaterial({ color: materialColor(name), roughness: 0.9, metalness: 0 }));
  if (isAdded) {
    material.emissive = new THREE.Color(ADDED_COLOR);
    material.emissiveIntensity = ADDED_GLOW;
  }
  pieceMaterials.set(key, material);
  return track(material, "piece", mode, { isKept: true });
}
