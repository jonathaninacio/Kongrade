/**
 * The Region block of Create: a named place of the map, for the person building it and for their
 * AI. "A region only names a place of the map, to tell it from the others. It is no use at export and serves only while building. It also lets the person tell the AI where to change something."
 *
 * A region is a copy of Create (a `ModPlacement` whose card is `REGION_KEY`): its name is the copy's label, its box is
 * centred on the copy's place and its scale is its size in metres (as a RecycleVoxel box, not the game's 10 m per unit:
 * the game never reads it). It is always straight, aligned with the map's axes, so that "what is inside" stays simple.
 * Its own data (`Region`): a colour of `REGION_COLORS`, a description, and a list of tasks ("To do") left for oneself
 * or for the AI.
 *
 * Nothing of a region is exported (editor/viewer/modExport.ts `modPatch` takes them out first): it lives only in the
 * session file (.bnzsession).
 * Plain data: the window, the AI's tools and the tests use it.
 */

import type { ModDocument, ModPlacement, Vec3 } from "./modDocument.ts";

/** The catalogue key of the Region block. */
export const REGION_KEY = "builtin:Region";
/** Its name in the catalogue, and the start of a new region's name ("Region 1", "Region 2"…). */
export const REGION_NAME = "Region";

/**
 * The colours a region can take (its see-through box, its edges, its tag and its square in the list). Data, as the
 * Script block's colours: white bold text stays readable on each (the tag shows the name in white).
 */
export const REGION_COLOR_NAMES = ["blue", "teal", "green", "amber", "red", "pink", "purple", "slate"] as const;
export type RegionColor = (typeof REGION_COLOR_NAMES)[number];
/** Each colour's value, in the order of `REGION_COLOR_NAMES` (the Properties' squares; a new region takes the first free one). */
export const REGION_COLORS: Readonly<Record<RegionColor, string>> = {
  blue: "#2563c9",
  teal: "#0f8a80",
  green: "#2e8540",
  amber: "#b86e00",
  red: "#c8372d",
  pink: "#c2387f",
  purple: "#7b4fc9",
  slate: "#5b6475",
};

/** Whether a value is one of the region colours' names. */
export function isRegionColor(value: unknown): value is RegionColor {
  return REGION_COLOR_NAMES.some((name) => name === value);
}

/** The longest name (characters), as a switch's name. */
export const REGION_NAME_MAX = 60;
/** The longest description (characters): a few paragraphs. */
export const REGION_DESCRIPTION_MAX = 2000;
/** The longest task (characters) and the most tasks a region keeps. */
export const REGION_TASK_MAX = 300;
export const REGION_TASKS_MAX = 100;
/** The smallest and largest side of a region's box (metres): from a doorway to a whole map. */
export const REGION_SIZE_LIMITS = [1, 5000] as const;
/** A new region's box (metres), and how far its bottom is under the point clicked (metres). */
const NEW_REGION_SIZE: Vec3 = [40, 20, 40];
const NEW_REGION_BELOW = 2;

/** A task of a region's "To do" list: its text, and whether it is done (ticked). */
export interface RegionTask {
  readonly text: string;
  readonly done: boolean;
}

/** What a region keeps besides its name (the copy's label), its place and its size. */
export interface Region {
  readonly color: RegionColor;
  readonly description: string;
  readonly tasks: readonly RegionTask[];
}

/** A region's data when it has none (an older file, or a hand-made one): blue, no description, no task. */
export const DEFAULT_REGION: Region = { color: "blue", description: "", tasks: [] };

/** Why a name, a task or a size is refused (the window marks its field; the AI reads the message). */
export type RegionRefusal = "nameEmpty" | "nameLong" | "descriptionLong" | "taskEmpty" | "taskLong" | "tooManyTasks" | "noTask";

/** The refusals in words (the window's tooltips and the AI's errors). */
export const REGION_REFUSALS: Readonly<Record<RegionRefusal, string>> = {
  nameEmpty: "A region needs a name.",
  nameLong: `A region's name has ${REGION_NAME_MAX} characters at most.`,
  descriptionLong: `A region's description has ${REGION_DESCRIPTION_MAX} characters at most.`,
  taskEmpty: "A task needs a text.",
  taskLong: `A task has ${REGION_TASK_MAX} characters at most.`,
  tooManyTasks: `A region keeps ${REGION_TASKS_MAX} tasks at most.`,
  noTask: "The region has no task at this place in its list.",
};

/** Whether a placement is a region. */
export function isRegion(placement: Pick<ModPlacement, "assetKey">): boolean {
  return placement.assetKey === REGION_KEY;
}

/** A region's colour, description and tasks. */
export function regionOf(placement: Pick<ModPlacement, "region">): Region {
  return placement.region ?? DEFAULT_REGION;
}

/** The regions of a document, in its order. */
export function regionsOf(document: ModDocument): ModPlacement[] {
  return document.placements.filter(isRegion);
}

/** A size kept within `REGION_SIZE_LIMITS` on each side (the scale tool and the fields can ask for anything). */
export function regionSize(size: Vec3): Vec3 {
  const [low, high] = REGION_SIZE_LIMITS;
  const kept = (value: number): number => (Number.isFinite(value) ? Math.min(high, Math.max(low, Math.abs(value))) : low);
  return [kept(size[0]), kept(size[1]), kept(size[2])];
}

/** The first "Region n" no region of the document is named yet. */
export function nextRegionName(document: ModDocument): string {
  const used = new Set(regionsOf(document).map((placement) => placement.label));
  let number = 1;
  while (used.has(`${REGION_NAME} ${number}`)) {
    number++;
  }
  return `${REGION_NAME} ${number}`;
}

/** The first colour no region of the document has; when all are taken, the next one in turn. */
export function nextRegionColor(document: ModDocument): RegionColor {
  const regions = regionsOf(document);
  const used = new Set(regions.map((placement) => regionOf(placement).color));
  return REGION_COLOR_NAMES.find((color) => !used.has(color)) ?? REGION_COLOR_NAMES[regions.length % REGION_COLOR_NAMES.length] ?? "blue";
}

/** A new region over `at` (the point clicked): its next name and colour, its bottom a little under the point. */
export function newRegionPlacement(document: ModDocument, at: Vec3): Omit<ModPlacement, "id" | "pinned"> {
  return {
    assetKey: REGION_KEY,
    label: nextRegionName(document),
    position: [at[0], at[1] - NEW_REGION_BELOW + NEW_REGION_SIZE[1] / 2, at[2]],
    rotation: [0, 0, 0],
    scale: NEW_REGION_SIZE,
    region: { color: nextRegionColor(document), description: "", tasks: [] },
  };
}

/** A region's box: its lowest and highest corners (metres). */
export function regionBox(placement: Pick<ModPlacement, "position" | "scale">): { readonly min: Vec3; readonly max: Vec3 } {
  const [x, y, z] = placement.position;
  const [width, height, depth] = placement.scale;
  return {
    min: [x - Math.abs(width) / 2, y - Math.abs(height) / 2, z - Math.abs(depth) / 2],
    max: [x + Math.abs(width) / 2, y + Math.abs(height) / 2, z + Math.abs(depth) / 2],
  };
}

/** Whether a point is inside a region's box (its faces included). */
export function isInsideRegion(point: Vec3, region: Pick<ModPlacement, "position" | "scale">): boolean {
  const { min, max } = regionBox(region);
  const [x, y, z] = point;
  return x >= min[0] && x <= max[0] && y >= min[1] && y <= max[1] && z >= min[2] && z <= max[2];
}

/** An element of the mod inside a region: its id ("arrival" and "exit" for a sublayer's own tunnels) and its name. */
export interface ElementInside {
  readonly id: string;
  readonly name: string;
}

/**
 * The elements of the mod inside a region ("Inside" in its Properties, and the AI's `list_region_elements`): those
 * whose place is in its box, in the list's order (a sublayer's own tunnels first). Regions are places, not elements: no
 * region is listed inside another.
 */
export function elementsInside(document: ModDocument, regionId: string): ElementInside[] {
  const region = document.placements.find((placement) => placement.id === regionId && isRegion(placement));
  if (region === undefined) {
    return [];
  }
  const tunnels: ElementInside[] =
    document.kind === "sublayer"
      ? ([
          ["arrival", "Tunnel IN", document.arrival.position],
          ["exit", "Tunnel OUT", document.exit.position],
        ] as const)
          .filter(([, , at]) => isInsideRegion(at, region))
          .map(([id, name]) => ({ id, name }))
      : [];
  const copies = document.placements.filter((placement) => !isRegion(placement) && isInsideRegion(placement.position, region)).map((placement) => ({ id: placement.id, name: placement.label }));
  return [...tunnels, ...copies];
}

/** The mod's elements by region (Create's list "By region"): each region with the ids inside it, then those inside none. */
export interface ElementsByRegion {
  readonly regions: readonly { readonly id: string; readonly inside: readonly string[] }[];
  readonly outside: readonly string[];
}

/**
 * The mod's elements by region, in the document's order: each region with the elements inside it (`elementsInside`:
 * an element in two regions is in both), then the elements inside no region (a sublayer's tunnels "arrival" and "exit"
 * included). The regions themselves are not elements.
 */
export function elementsByRegion(document: ModDocument): ElementsByRegion {
  const regions = regionsOf(document).map((region) => ({ id: region.id, inside: elementsInside(document, region.id).map((element) => element.id) }));
  const placed = new Set(regions.flatMap((region) => region.inside));
  const all = [...(document.kind === "sublayer" ? ["arrival", "exit"] : []), ...document.placements.filter((placement) => !isRegion(placement)).map((placement) => placement.id)];
  return { regions, outside: all.filter((id) => !placed.has(id)) };
}

/** Why a name is refused (trimmed first), or null. */
export function regionNameRefusal(name: string): RegionRefusal | null {
  const trimmed = name.trim();
  return trimmed === "" ? "nameEmpty" : trimmed.length > REGION_NAME_MAX ? "nameLong" : null;
}

/** Why a task's text is refused (trimmed first), or null. */
export function regionTaskRefusal(text: string): RegionRefusal | null {
  const trimmed = text.trim();
  return trimmed === "" ? "taskEmpty" : trimmed.length > REGION_TASK_MAX ? "taskLong" : null;
}

/** The document with one region changed by `change` (another copy, or an unknown id, changes nothing). */
function withRegionPlacement(document: ModDocument, id: string, change: (placement: ModPlacement) => ModPlacement): ModDocument {
  return { ...document, placements: document.placements.map((placement) => (placement.id === id && isRegion(placement) ? change(placement) : placement)) };
}

/** The document with a region renamed (the name trimmed), or why not. */
export function withRegionNamed(document: ModDocument, id: string, name: string): ModDocument | RegionRefusal {
  const refusal = regionNameRefusal(name);
  return refusal ?? withRegionPlacement(document, id, (placement) => ({ ...placement, label: name.trim() }));
}

/** The document with a region's colour changed. */
export function withRegionColor(document: ModDocument, id: string, color: RegionColor): ModDocument {
  return withRegionPlacement(document, id, (placement) => ({ ...placement, region: { ...regionOf(placement), color } }));
}

/** The document with a region's description changed (kept as typed; empty: none), or why not. */
export function withRegionDescription(document: ModDocument, id: string, description: string): ModDocument | RegionRefusal {
  if (description.length > REGION_DESCRIPTION_MAX) {
    return "descriptionLong";
  }
  return withRegionPlacement(document, id, (placement) => ({ ...placement, region: { ...regionOf(placement), description } }));
}

/** The document with a task added at the end of a region's list (not done; its text trimmed), or why not. */
export function withRegionTaskAdded(document: ModDocument, id: string, text: string): ModDocument | RegionRefusal {
  const refusal = regionTaskRefusal(text);
  if (refusal !== null) {
    return refusal;
  }
  const region = document.placements.find((placement) => placement.id === id && isRegion(placement));
  if (region !== undefined && regionOf(region).tasks.length >= REGION_TASKS_MAX) {
    return "tooManyTasks";
  }
  return withRegionPlacement(document, id, (placement) => ({ ...placement, region: { ...regionOf(placement), tasks: [...regionOf(placement).tasks, { text: text.trim(), done: false }] } }));
}

/** Whether a region has a task at `index` (from 0). */
function hasTask(document: ModDocument, id: string, index: number): boolean {
  const region = document.placements.find((placement) => placement.id === id && isRegion(placement));
  return region !== undefined && Number.isInteger(index) && index >= 0 && index < regionOf(region).tasks.length;
}

/** The document with a region's task ticked or unticked (by its place in the list, from 0), or why not. */
export function withRegionTaskDone(document: ModDocument, id: string, index: number, done: boolean): ModDocument | RegionRefusal {
  if (!hasTask(document, id, index)) {
    return "noTask";
  }
  return withRegionPlacement(document, id, (placement) => ({
    ...placement,
    region: { ...regionOf(placement), tasks: regionOf(placement).tasks.map((task, at) => (at === index ? { ...task, done } : task)) },
  }));
}

/** The document with a region's task taken away (by its place in the list, from 0), or why not. */
export function withRegionTaskRemoved(document: ModDocument, id: string, index: number): ModDocument | RegionRefusal {
  if (!hasTask(document, id, index)) {
    return "noTask";
  }
  return withRegionPlacement(document, id, (placement) => ({ ...placement, region: { ...regionOf(placement), tasks: regionOf(placement).tasks.filter((_, at) => at !== index) } }));
}

/** The document without its regions: what Export writes (nothing of a region leaves the session). */
export function withoutRegions(document: ModDocument): ModDocument {
  return document.placements.some(isRegion) ? { ...document, placements: document.placements.filter((placement) => !isRegion(placement)) } : document;
}

// ---------- reading (a session file is outside data: everything is checked) ----------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readTask(value: unknown, where: string): RegionTask {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  const { text, done } = value;
  if (typeof text !== "string" || regionTaskRefusal(text) !== null) {
    throw new Error(`${where}.text must be a text of 1 to ${REGION_TASK_MAX} characters.`);
  }
  if (typeof done !== "boolean") {
    throw new Error(`${where}.done must be true or false.`);
  }
  return { text, done };
}

/** A region's data from a session file; throws with the faulty field's path. */
export function readRegion(value: unknown, where: string): Region {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  const { color, description, tasks } = value;
  if (!isRegionColor(color)) {
    throw new Error(`${where}.color must be one of ${REGION_COLOR_NAMES.join(", ")}.`);
  }
  if (typeof description !== "string" || description.length > REGION_DESCRIPTION_MAX) {
    throw new Error(`${where}.description must be a text of ${REGION_DESCRIPTION_MAX} characters at most.`);
  }
  if (!Array.isArray(tasks) || tasks.length > REGION_TASKS_MAX) {
    throw new Error(`${where}.tasks must be a list of ${REGION_TASKS_MAX} tasks at most.`);
  }
  return { color, description, tasks: tasks.map((task: unknown, index) => readTask(task, `${where}.tasks[${index}]`)) };
}
