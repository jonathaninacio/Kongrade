/**
 * The colours of the 3D view (design charter, docs/DESIGN.md), read from the page's tokens (style.css, `:root`): one
 * source for the page and the view. The game is violet-blue, the mods red, what a mod adds orange. Read once, when the
 * page starts (the stylesheet is loaded before the scripts run).
 */

/** A colour token of style.css, as a number for three.js. */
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
  throw new Error(`The colour token ${name} is missing from style.css (it reads "${value}").`);
}

/** A token of style.css as the page writes it (for a canvas, which takes no CSS variables). */
export function cssToken(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

const materials = Array.from({ length: 16 }, (_, index) => token(`--material-${String(index + 1).padStart(2, "0")}`));
const material = (number: number): number => materials[number - 1] ?? 0x888888;

export const THEME_3D = {
  /** The view's background and light: a neutral sky, a white sky light over a warm ground, a soft sun. */
  background: token("--scene-background"),
  skyLight: token("--scene-sky-light"),
  groundLight: token("--scene-ground-light"),
  sun: token("--scene-sun"),

  /** The game, the mods, what a mod adds (as the page). */
  original: token("--original"),
  mod: token("--mod"),
  added: token("--added"),
  /** A barrel's shot when DK flies straight (a curve: the mods' red, the game's violet-blue). */
  straightShot: token("--shot-straight"),

  /** Objects without their game look: the models in blocks of colour, and the markers of each kind. */
  model: token("--scene-model"),
  markers: {
    scene: token("--marker-scene"),
    npc: token("--marker-npc"),
    banana: token("--marker-banana"),
    action: token("--marker-action"),
    area: token("--marker-area"),
    source: token("--marker-source"),
  },
  /** Terrain shapes: those that add matter, those that dig. */
  shapeAdd: token("--shape-add"),
  shapeDig: token("--shape-dig"),
  /** Create's Dig blocks (orange; its Erase blocks take the red of `shapeDig`). */
  solidDig: token("--solid-dig"),
  solidBaked: token("--solid-baked"),
  /** The game's RecycleVoxel pairs (View, scene mode): box A, box B. */
  recycle: { source: token("--recycle-source"), target: token("--recycle-target") },
  /** The see-through shaft under a sinkhole's peg. */
  shaft: token("--sinkhole-shaft"),

  /** Links: a switch written, read, or another link. */
  links: { Write: token("--link-write"), Read: token("--link-read"), Normal: token("--link-other") },

  /** A minecart's rails: the rail, its nodes, its forks and merges, its stations. */
  rail: {
    rail: token("--rail"),
    railGlow: token("--rail-glow"),
    node: token("--rail-node"),
    junction: token("--rail-junction"),
    junctionGlow: token("--rail-junction-glow"),
    station: token("--rail-station"),
  },

  /** The teapot of the terrain detail's preview (Parameters). */
  previewTeapot: token("--preview-teapot"),

  /** The slice's tool red. */
  slice: token("--slice"),

  /**
   * The terrain's material colours (data: they tell materials apart), and the one each usual material takes when it
   * is still free (Grass green, Rock orange…). The fixed ones are always those of their material, every variant alike.
   */
  materials,
  fixedMaterials: { Snow: token("--material-snow"), Money: material(1) } as Readonly<Record<string, number>>,
  knownMaterials: {
    Grass: material(11),
    Rock: material(3),
    BaseRock: material(2),
    Crystal: material(13),
    Mud: material(12),
    Seal: material(10),
    Sand: material(6),
    Lava: material(5),
    Iron: material(7),
  } as Readonly<Record<string, number>>,
};
