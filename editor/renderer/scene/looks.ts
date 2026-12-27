/**
 * How visible each material of the 3D view is, in the current mode and with the buttons of the Render menu.
 */

import * as THREE from "three";
import type { EditMode } from "../../viewer/gameMap/editModes.ts";
import { toolGroups } from "../map/mapDrawings.ts";
import { mapState } from "../map/mapState.ts";
import { slice, slicePlanes } from "../slice/slicePlane.ts";
import { userSettings } from "../window/userSettings.ts";
import { windowState } from "../window/windowState.ts";
import { ditherOf } from "./dither.ts";
import { type Look, OPACITY } from "./lookOpacity.ts";

interface MaterialTraits {
  /** The material of a see-through box, that the "Boxes" button hides. */
  readonly isBox?: boolean;
  /** The material of the sky or of a distant view. It is paler while the "Sky" button is off. */
  readonly isSky?: boolean;
  /** The material belongs to the Source mode as well as to its own. */
  readonly isInSourceToo?: boolean;
  /** The slice never cuts it. */
  readonly isNeverCut?: boolean;
  /** The material is still used after the map is closed. */
  readonly isKept?: boolean;
}

interface MaterialLook extends MaterialTraits {
  readonly look: Look;
  /** The mode where the material shows fully. It is paler in the others. */
  readonly mode: EditMode;
}

const lookOfMaterial = new Map<THREE.Material, MaterialLook>();

/** From now on, the material follows the mode, the slice and the buttons of the Render menu. */
export function track<M extends THREE.Material>(material: M, look: Look, mode: EditMode, traits: MaterialTraits = {}): M {
  const materialLook = { ...traits, look, mode };
  lookOfMaterial.set(material, materialLook);
  cut(material, materialLook);
  applyLook(material, materialLook);
  return material;
}

export function forgetMaterial(material: THREE.Material): void {
  lookOfMaterial.delete(material);
  material.dispose();
}

/** Frees the materials of the map that closes. */
export function forgetMaterialsOfMap(): void {
  [...lookOfMaterial].filter(([, { isKept }]) => isKept !== true).forEach(([material]) => forgetMaterial(material));
}

export function trackedMaterials(): readonly THREE.Material[] {
  return [...lookOfMaterial.keys()];
}

/** Gives every material its look again, after a change of the mode, of the selection or of a button. */
export function applyLooks(): void {
  lookOfMaterial.forEach((look, material) => applyLook(material, look));
}

/** Cuts the ground and the objects where the slice is, or stops cutting them. */
export function cutMaterials(): void {
  lookOfMaterial.forEach((look, material) => cut(material, look));
}

function applyLook(material: THREE.Material, materialLook: MaterialLook): void {
  material.visible = windowState.boxesShown || materialLook.isBox !== true;
  const opacity = opacityOf(materialLook);
  const dither = ditherOf(material);
  if (dither !== undefined) {
    // Some of the pixels are left out instead of being blended, so what stands behind stays sharp.
    dither.value = opacity;
    return;
  }
  material.opacity = opacity;
  material.transparent = opacity < 1;
  material.depthWrite = opacity === 1;
  material.needsUpdate = true;
}

function opacityOf({ look, mode, isInSourceToo, isSky }: MaterialLook): number {
  const { currentMode, skyShown } = windowState;
  const { terrainOtherOpacity } = userSettings;
  if (look === "piece" && mapState.selected !== null && toolGroups.has(mapState.selected)) {
    // The volume of the selected tool shows through the ground.
    return terrainOtherOpacity;
  }
  const isActive = mode === currentMode || (currentMode === "source" && isInSourceToo === true);
  const other = isSolid(look) ? terrainOtherOpacity : OPACITY[look].other;
  const opacity = isActive ? OPACITY[look].active : other;
  return isSky === true && !skyShown ? Math.min(opacity, terrainOtherOpacity) : opacity;
}

/** The ground and the objects, as opposed to the boxes. */
function isSolid(look: Look): boolean {
  return look === "piece" || look === "marker";
}

/**
 * An object is closed, so its back faces show the hatched inside of the cut.
 *
 * The pieces of the ground go through each other, so a flat cap on the slice shows their inside instead.
 */
function cut(material: THREE.Material, { look, isNeverCut }: MaterialLook): void {
  if (!isSolid(look) || isNeverCut === true) {
    return;
  }
  material.clippingPlanes = slice.isShown ? slicePlanes : null;
  material.side = slice.isShown && look === "marker" ? THREE.DoubleSide : THREE.FrontSide;
  material.needsUpdate = true;
}
