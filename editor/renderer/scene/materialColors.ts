/**
 * The colour of each material when the game's own textures are not shown.
 */

import * as THREE from "three";
import { THEME_3D } from "../theme.ts";

// Each material gets a colour that no other one has, so that two materials never look alike. The usual ones get the
// colour that says what they are, such as green for the grass. When all the colours are taken, they come back lighter,
// then darker.
const { fixedMaterials, knownMaterials } = THEME_3D;
const FIXED_COLORS = new Set(fixedMaterials.values());
const FREE_COLORS = THEME_3D.materials.filter((color) => !FIXED_COLORS.has(color));
/** How much a colour that comes back is lighter or darker. */
const LIGHTER = 0.18;
const DARKER = -0.15;
/** The end of the name of a terrain material, such as "_Type_01". */
const VARIANT = /_Type_(\d+)$/;

/** The colours already given. A material keeps its colour as long as the editor runs. */
const givenColors = new Map<string, THREE.Color>();

export function materialColor(name: string): THREE.Color {
  const fixed = fixedMaterials.get(withoutVariant(name));
  if (fixed !== undefined) {
    return new THREE.Color(fixed);
  }
  const color = givenColors.get(name) ?? newColor(name);
  givenColors.set(name, color);
  return color.clone();
}

function withoutVariant(name: string): string {
  return name.replace(VARIANT, "");
}

function newColor(name: string): THREE.Color {
  const used = new Set([...givenColors.values()].map((color) => color.getHex()));
  const isFirstVariant = Number(VARIANT.exec(name)?.[1] ?? 0) === 0;
  const usual = isFirstVariant ? knownMaterials.get(withoutVariant(name)) : undefined;
  const free = [usual, ...FREE_COLORS].find((color) => color !== undefined && !used.has(color));
  if (free !== undefined) {
    return new THREE.Color(free);
  }
  const round = Math.floor(givenColors.size / FREE_COLORS.length);
  const again = FREE_COLORS[givenColors.size % FREE_COLORS.length];
  return new THREE.Color(again).offsetHSL(0, 0, round % 2 === 1 ? LIGHTER : DARKER);
}
