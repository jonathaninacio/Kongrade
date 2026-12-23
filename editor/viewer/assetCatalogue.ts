/**
 * The asset catalogue: elements of the game's maps that the user captured (right-click, "Capture") to
 * reuse them in a mod. A captured asset is a reference, never a game file: the element's own data as the map has it
 * (pack name, class, settings, links), where it comes from (map, scenario, Id), and its dependencies, the elements its
 * links lead to, followed from link to link (an object without its dependencies can crash the game: the barrel cannon). A link holds a whole copy of its target: a target that exists only there (the cannon's "DemoRegister")
 * is kept as a linked target, and the links inside its copy are followed too. The switches its links read or write are
 * kept by their Id. What they need besides (camera tickets, preload lines, texts, banana list lines) is read from the
 * game's files (editor/viewer/captureResources.ts), and the placed elements are kept as the map writes them.
 *
 * Several elements selected together are captured as one asset, a group (an object made of several pieces): its first
 * element and its other parts are copied together, keeping their places relative to each other.
 *
 * The user files assets under categories of their own (right click on a card): a category is a name; an asset is in
 * one category or none.
 *
 * The catalogue is kept by the main process in the user's own folder (app data), never in the project: its pictures are
 * drawn from the game's models.
 */

import type { CapturedResources } from "./captureResourceTypes.ts";
import type { SceneLink, SceneObject, Vec3 } from "./sceneData.ts";

export const CATALOGUE_VERSION = 1;

/** An element as the map has it (the editor's own marks, such as "added by the mod", are left out). */
export interface CapturedElement {
  readonly id: string;
  readonly list: string;
  readonly className: string;
  readonly unitName: string;
  readonly label: string;
  readonly position: Vec3;
  /** In degrees. */
  readonly rotation: Vec3;
  readonly scale: Vec3;
  readonly modelName: string | null;
  readonly links: readonly SceneLink[];
  readonly fields: Readonly<Record<string, unknown>>;
}

/** A picture of an asset: `frames` views side by side in one image, turning around it (the first one is shown still). */
export interface AssetPicture {
  /** A data URL (image/webp or image/png). */
  readonly image: string;
  readonly frames: number;
}

/** A target that exists only as the copy a link holds (in no list of the map). */
export interface LinkedTarget {
  readonly id: string;
  readonly unitName: string;
  readonly className: string;
  readonly label: string;
  /** The name of the link that holds it. */
  readonly link: string;
}

export interface CatalogueAsset {
    /**
   * The asset's own key: "<map>|<scenario>|<Id>|<capture time>|<n>". Each capture is a new asset, also of an element
   * already captured (a cart with its dependencies for a ride, the same cart alone for decoration).
   */
  readonly key: string;
  readonly stage: string;
  readonly scenario: number;
  readonly element: CapturedElement;
  /** The other elements of a group, captured with `element` as one asset (none for a single element). */
  readonly parts: readonly CapturedElement[];
  /**
   * Captured with its dependencies ("Capture with dependencies"), or alone ("Capture": the placed elements its links
   * lead to are left out; the targets that exist only inside its links come anyway, being part of its own data).
   */
  readonly withDependencies: boolean;
  /** The elements its links lead to, link after link, in the order they are found (none when captured alone). */
  readonly dependencies: readonly CapturedElement[];
  /** The targets that exist only inside links, link after link. */
  readonly linkedTargets: readonly LinkedTarget[];
  /** The switches its links (and its dependencies' links) read or write, by Id. */
  readonly switches: readonly string[];
  /** Links whose target is not in the map (another map, or not read by the editor): their target Ids. */
  readonly missingTargets: readonly string[];
  readonly picture: AssetPicture | null;
  /** What the element and its dependencies need besides their links (null: not read, an asset of an older catalogue). */
  readonly resources: CapturedResources | null;
  /** The element and its placed dependencies as the map writes them (tagged JSON, by Id); null: not kept. */
  readonly objects: Readonly<Record<string, unknown>> | null;
  /** ISO date and time. */
  readonly capturedAt: string;
  /** The category it is filed under (one of the catalogue's), or null: none. */
  readonly category: string | null;
  /**
   * The game's links (by name) its copies go without: only for a character of the "NPCs" category
   * (editor/viewer/gameNpcList.ts), so that a copy changes nothing in the game. Absent for a captured asset.
   */
  readonly leftOutLinks?: readonly string[];
}

export interface AssetCatalogue {
  readonly version: typeof CATALOGUE_VERSION;
  /** The user's categories, in the order they were made. */
  readonly categories: readonly string[];
  readonly assets: readonly CatalogueAsset[];
}

export const EMPTY_CATALOGUE: AssetCatalogue = { version: CATALOGUE_VERSION, categories: [], assets: [] };

/** The longest name a category may have. */
export const CATEGORY_NAME_MAX = 60;

/** A category's name as kept: spaces at the ends removed, at most `CATEGORY_NAME_MAX` characters; null when empty. */
export function categoryName(typed: string): string | null {
  const name = typed.trim().slice(0, CATEGORY_NAME_MAX);
  return name === "" ? null : name;
}

/** The catalogue with this category (unchanged when it already has it). */
export function withCategory(catalogue: AssetCatalogue, name: string): AssetCatalogue {
  return catalogue.categories.includes(name) ? catalogue : { ...catalogue, categories: [...catalogue.categories, name] };
}

/**
 * The catalogue with a category renamed, in its place in the order, its assets following it; refused when the new name
 * is another category's (renaming to the same name changes nothing).
 */
export function withCategoryRenamed(catalogue: AssetCatalogue, from: string, to: string): AssetCatalogue {
  if (!catalogue.categories.includes(from)) {
    throw new Error(`The catalogue has no category "${from}".`);
  }
  if (to === from) {
    return catalogue;
  }
  if (catalogue.categories.includes(to)) {
    throw new Error(`The catalogue already has a category "${to}".`);
  }
  return {
    ...catalogue,
    categories: catalogue.categories.map((name) => (name === from ? to : name)),
    assets: catalogue.assets.map((asset) => (asset.category === from ? { ...asset, category: to } : asset)),
  };
}

/** The catalogue with this asset filed under `category` (null: under none); a category it lacks is refused. */
export function withAssetFiled(catalogue: AssetCatalogue, key: string, category: string | null): AssetCatalogue {
  if (category !== null && !catalogue.categories.includes(category)) {
    throw new Error(`The catalogue has no category "${category}".`);
  }
  return { ...catalogue, assets: catalogue.assets.map((asset) => (asset.key === key ? { ...asset, category } : asset)) };
}

/** The key of a new asset (see `CatalogueAsset.key`); `index` tells apart the assets of one capture. */
export function assetKey(stage: string, scenario: number, id: string, capturedAt: string, index: number): string {
  return `${stage}|${scenario}|${id}|${capturedAt}|${index}`;
}

function capturedElement(object: SceneObject): CapturedElement {
  return {
    id: object.id,
    list: object.list,
    className: object.className,
    unitName: object.unitName,
    label: object.label,
    position: object.position,
    rotation: object.rotation,
    scale: object.scale,
    modelName: object.modelName,
    links: object.links,
    fields: object.fields,
  };
}

/** What the links of some elements lead to, link after link (see `CatalogueAsset`); the elements themselves are left out. */
function followLinks(
  starts: readonly SceneObject[],
  objectsById: ReadonlyMap<string, SceneObject>,
  withDependencies: boolean,
): Pick<CatalogueAsset, "dependencies" | "linkedTargets" | "switches" | "missingTargets"> {
  const seen = new Set<string>(starts.map((start) => start.id));
  const dependencies: CapturedElement[] = [];
  const linkedTargets: LinkedTarget[] = [];
  const switches = new Set<string>();
  const missing = new Set<string>();
  // Lists of links to follow: a placed element's own, or those inside the copy a link holds.
  const queue: (readonly SceneLink[])[] = starts.map((start) => start.links);
  for (let links = queue.shift(); links !== undefined; links = queue.shift()) {
    for (const link of links) {
      if (link.targetKind === "switch") {
        switches.add(link.targetId);
        continue;
      }
      if (seen.has(link.targetId)) {
        continue;
      }
      const target = objectsById.get(link.targetId);
      if (target !== undefined) {
        // Alone, a placed target is not taken (nor what its own links lead to).
        if (withDependencies) {
          seen.add(target.id);
          dependencies.push(capturedElement(target));
          queue.push(target.links);
        }
      } else if (link.targetUnit !== "") {
        seen.add(link.targetId);
        linkedTargets.push({ id: link.targetId, unitName: link.targetUnit, className: link.targetClass, label: link.targetLabel, link: link.name });
        queue.push(link.targetLinks);
      } else {
        missing.add(link.targetId);
      }
    }
  }
  return { dependencies, linkedTargets, switches: [...switches], missingTargets: [...missing] };
}

function newAsset(
  members: readonly SceneObject[],
  objectsById: ReadonlyMap<string, SceneObject>,
  stage: string,
  scenario: number,
  capturedAt: string,
  withDependencies: boolean,
  index: number,
): CatalogueAsset {
  const [first, ...others] = members;
  if (first === undefined) {
    throw new Error("An asset needs at least one element.");
  }
  return {
    key: assetKey(stage, scenario, first.id, capturedAt, index),
    stage,
    scenario,
    element: capturedElement(first),
    parts: others.map(capturedElement),
    withDependencies,
    ...followLinks(members, objectsById, withDependencies),
    picture: null,
    resources: null,
    objects: null,
    capturedAt,
    category: null,
  };
}

/**
 * The assets of the chosen elements (one each), with their dependencies: the targets of their links, then of those
 * targets' links, and so on (each element once; a chosen element is not its own dependency).
 */
export function captureAssets(
  chosen: readonly SceneObject[],
  objectsById: ReadonlyMap<string, SceneObject>,
  stage: string,
  scenario: number,
  capturedAt: string,
  withDependencies = true,
): CatalogueAsset[] {
  return chosen.map((object, index) => newAsset([object], objectsById, stage, scenario, capturedAt, withDependencies, index));
}

/**
 * One asset of several elements, a group: the first is its element (its place is the group's), the others its parts.
 * Their dependencies are followed from all of them; a member is never a dependency of the group.
 */
export function captureGroup(
  members: readonly SceneObject[],
  objectsById: ReadonlyMap<string, SceneObject>,
  stage: string,
  scenario: number,
  capturedAt: string,
  withDependencies = true,
): CatalogueAsset {
  return newAsset(members, objectsById, stage, scenario, capturedAt, withDependencies, 0);
}

/**
 * The catalogue with these assets: a new one goes at the end, one captured again replaces the old one where it was.
 * Also says how many were new.
 */
/**
 * The catalogue with these assets at its end. Each capture is a new asset, never a replacement; a key already there
 * (two captures in the same millisecond) gets a suffix.
 */
export function withAssets(catalogue: AssetCatalogue, assets: readonly CatalogueAsset[]): AssetCatalogue {
  const keys = new Set(catalogue.assets.map((asset) => asset.key));
  const added = assets.map((asset) => {
    let key = asset.key;
    for (let copy = 2; keys.has(key); copy++) {
      key = `${asset.key}#${copy}`;
    }
    keys.add(key);
    return key === asset.key ? asset : { ...asset, key };
  });
  return { ...catalogue, assets: [...catalogue.assets, ...added] };
}

/** The catalogue without the asset of this key (unchanged when it has none). */
export function withoutAsset(catalogue: AssetCatalogue, key: string): AssetCatalogue {
  return { ...catalogue, assets: catalogue.assets.filter((asset) => asset.key !== key) };
}

/** A catalogue read from a file: kept when it has the expected shape (its assets checked one by one), else empty. */
export function readCatalogue(value: unknown): AssetCatalogue {
  if (typeof value !== "object" || value === null || !("version" in value) || value.version !== CATALOGUE_VERSION) {
    return EMPTY_CATALOGUE;
  }
  const assets = "assets" in value && Array.isArray(value.assets) ? (value.assets as unknown[]) : [];
  // The categories: names, each once (a catalogue of before the categories has none).
  const listed = "categories" in value && Array.isArray(value.categories) ? (value.categories as unknown[]) : [];
  const categories = [...new Set(listed.flatMap((name) => (typeof name === "string" ? (categoryName(name) ?? []) : [])))];
  // An asset of an older catalogue lacks what was added since: it is kept, with these left empty.
  return {
    version: CATALOGUE_VERSION,
    categories,
    assets: assets.filter(isAsset).map((asset) => ({
      ...asset,
      withDependencies: typeof asset.withDependencies === "boolean" ? asset.withDependencies : true,
      parts: Array.isArray(asset.parts) ? asset.parts : [],
      // Filed under a category the catalogue lists, or under none.
      category: typeof asset.category === "string" && categories.includes(asset.category) ? asset.category : null,
      linkedTargets: Array.isArray(asset.linkedTargets) ? asset.linkedTargets : [],
      resources: typeof asset.resources === "object" && asset.resources !== null ? asset.resources : null,
      objects: typeof asset.objects === "object" && asset.objects !== null ? asset.objects : null,
    })),
  };
}

/**
 * An asset as a mod keeps it (its own copy: the catalogue only keeps assets at hand): the same,
 * without the catalogue's own things (its turning picture, its category).
 */
export function modAsset(asset: CatalogueAsset): CatalogueAsset {
  return { ...asset, picture: null, category: null };
}

/** An asset kept by a mod (a session's), read back: as a catalogue's, or null when it is not one. */
export function readModAsset(value: unknown): CatalogueAsset | null {
  if (!isAsset(value)) {
    return null;
  }
  return {
    ...value,
    withDependencies: typeof value.withDependencies === "boolean" ? value.withDependencies : true,
    parts: Array.isArray(value.parts) ? value.parts : [],
    category: null,
    picture: null,
    linkedTargets: Array.isArray(value.linkedTargets) ? value.linkedTargets : [],
    resources: typeof value.resources === "object" && value.resources !== null ? value.resources : null,
    objects: typeof value.objects === "object" && value.objects !== null ? value.objects : null,
  };
}

function isAsset(value: unknown): value is CatalogueAsset {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const asset = value as Partial<Record<keyof CatalogueAsset, unknown>>;
  const element = asset.element as Partial<Record<keyof CapturedElement, unknown>> | null | undefined;
  const picture = asset.picture as Partial<Record<keyof AssetPicture, unknown>> | null | undefined;
  return (
    typeof asset.key === "string" &&
    typeof asset.stage === "string" &&
    typeof asset.scenario === "number" &&
    typeof asset.capturedAt === "string" &&
    Array.isArray(asset.dependencies) &&
    Array.isArray(asset.switches) &&
    Array.isArray(asset.missingTargets) &&
    typeof element === "object" &&
    element !== null &&
    typeof element.id === "string" &&
    typeof element.unitName === "string" &&
    typeof element.label === "string" &&
    (picture === null ||
      (typeof picture === "object" &&
        typeof picture.image === "string" &&
        picture.image.startsWith("data:image/") &&
        typeof picture.frames === "number"))
  );
}
