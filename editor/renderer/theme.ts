/**
 * The colours of the 3D view. They are the tokens of the style sheets, so the page and the view have the same ones.
 *
 * They are read once, when the page starts. The style sheets are loaded before the scripts run.
 */

/** A colour token, as a number for three.js. */
function token(name: string): number {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const long = /^#([0-9a-f]{6})$/i.exec(value);
  if (long !== null) {
    return Number.parseInt(long[1] ?? "0", 16);
  }
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(value);
  if (short !== null) {
    return Number.parseInt(`${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`, 16);
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(value);
  if (rgb !== null) {
    return (Number(rgb[1]) << 16) | (Number(rgb[2]) << 8) | Number(rgb[3]);
  }
  throw new Error(`The colour token ${name} is missing from the style sheets (it reads "${value}").`);
}

/** A token as the page writes it. The canvas of a picture needs it, because it does not know the tokens. */
export function cssToken(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** The style sheets have the colours "--material-01" to "--material-16". */
const MATERIAL_COLOURS = 16;

function material(number: number): number {
  return token(`--material-${String(number).padStart(2, "0")}`);
}

const materials = Array.from({ length: MATERIAL_COLOURS }, (_, index) => material(index + 1));

export const THEME_3D = {
  /** The background is a neutral sky. The light is white from above, warm from the ground, and the sun is soft. */
  background: token("--scene-background"),
  skyLight: token("--scene-sky-light"),
  groundLight: token("--scene-ground-light"),
  sun: token("--scene-sun"),

  /** The colours of the game, of the mods, and of what a mod adds. The page has the same ones. */
  original: token("--original"),
  mod: token("--mod"),
  added: token("--added"),
  /** The straight shot of a barrel. The curved ones have the colour of the mods or of the game. */
  straightShot: token("--shot-straight"),

  /**
   * The elements that are not drawn with the look of the game: the models as blocks of colour, and a marker for each
   * kind of element.
   */
  model: token("--scene-model"),
  markers: {
    scene: token("--marker-scene"),
    npc: token("--marker-npc"),
    banana: token("--marker-banana"),
    action: token("--marker-action"),
    area: token("--marker-area"),
    source: token("--marker-source"),
  },
  /** The shapes that make the ground: the ones that add some, and the ones that dig. */
  shapeAdd: token("--shape-add"),
  shapeDig: token("--shape-dig"),
  /** The Dig blocks of Create. The Erase blocks have the red of `shapeDig`. */
  solidDig: token("--solid-dig"),
  solidBaked: token("--solid-baked"),
  /** The two boxes of a RecycleVoxel, in the mode scene of View. */
  recycle: { source: token("--recycle-source"), target: token("--recycle-target") },
  /** The hole under the peg of a sinkhole. It is see-through. */
  shaft: token("--sinkhole-shaft"),

  /** The links: one that turns a switch on, one that reads a switch, and any other. */
  links: { Write: token("--link-write"), Read: token("--link-read"), Normal: token("--link-other") },

  /** The rails of the minecarts, with their nodes, their junctions and their stations. */
  rail: {
    rail: token("--rail"),
    railGlow: token("--rail-glow"),
    node: token("--rail-node"),
    junction: token("--rail-junction"),
    junctionGlow: token("--rail-junction-glow"),
    station: token("--rail-station"),
  },

  /** The teapot of the Parameters, which shows the detail of the ground. */
  previewTeapot: token("--preview-teapot"),

  /** The view of the Voxelize page. */
  voxelizeView: {
    background: token("--voxelize-background"),
    groundLight: token("--voxelize-ground-light"),
    floor: token("--voxelize-floor"),
    floorMiddle: token("--voxelize-floor-middle"),
  },

  /** The red of the slice. */
  slice: token("--slice"),

  /**
   * The colours of the materials of the ground, which tell them apart.
   * A few materials always have the same colour, in all their variants. The usual ones have a favourite colour, when no
   * other material has taken it: green for the grass, orange for the rock…
   */
  materials,
  fixedMaterials: new Map([["Snow", token("--material-snow")], ["Money", material(1)]]),
  knownMaterials: new Map([
    ["Grass", material(11)],
    ["Rock", material(3)],
    ["BaseRock", material(2)],
    ["Crystal", material(13)],
    ["Mud", material(12)],
    ["Seal", material(10)],
    ["Sand", material(6)],
    ["Lava", material(5)],
    ["Iron", material(7)],
  ]),
};
