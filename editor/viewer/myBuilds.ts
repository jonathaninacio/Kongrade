/**
 * The user's own builds (the catalogue's "My builds"): a group of a mod (blocks baked together, or
 * any group) kept to be placed again, in this mod or another one. A build is the group's elements as the mod has them,
 * with all they need: the mod's own copies of the game's assets, its imported models, its switches.
 *
 * What an element says of another one (a script's targets and camera, a scene's camera) is kept when both are in the
 * group; what it says of an element left out is emptied, to be chosen again. Each copy placed has its own switches.
 *
 * The main process keeps the builds in the user's own folder (app data), beside the catalogue; the file is outside data:
 * it is read with the same checks as a session.
 */

import type { AssetPicture, CatalogueAsset } from "./assetCatalogue.ts";
import {
  copiedPlacements,
  ELEMENT_NAME_MAX,
  elementName,
  groupMembers,
  groupNames,
  isFixedPlacement,
  MODEL_KEY_PREFIX,
  modelKey,
  modelsOf,
  newSublayer,
  pasteAnchor,
  readModDocument,
  SWITCH_NAME_MAX,
  TUNNEL_IN_KEY,
  TUNNEL_OUT_KEY,
  withGroupRenamed,
  withModAsset,
  withModel,
  withPastedPlacements,
  withSwitch,
  type ImportedModel,
  type ModDocument,
  type ModPlacement,
  type ModSwitch,
  type Vec3,
} from "./modDocument.ts";
import { withEachScriptTarget } from "./scriptBlock.ts";

export const BUILDS_VERSION = 1;
/** The builds' file, beside the catalogue's. */
export const BUILDS_FILE_NAME = "my-builds.json";

export interface Build {
  /** What it is among the cards. */
  readonly build: true;
  readonly key: string;
  /** The group's name when it was added; its copies are groups of this name. */
  readonly name: string;
  /** The group's elements, where they were (a copy keeps their places relative to each other). */
  readonly placements: readonly ModPlacement[];
  readonly switches: readonly ModSwitch[];
  readonly models: readonly ImportedModel[];
  readonly assets: Readonly<Record<string, CatalogueAsset>>;
  readonly picture: AssetPicture | null;
  /** ISO date and time. */
  readonly addedAt: string;
}

/** True when a build is one piece: blocks baked together. */
export function isBakedBuild(build: Build): boolean {
  return build.placements.every((placement) => placement.baked === true);
}

// ---------- What an element says of others ----------

/** What the elements of a build are now called: each map gives the new id of an old one (none: it was left out). */
interface NewIds {
  readonly placements: ReadonlyMap<string, string>;
  readonly switches: ReadonlyMap<string, string>;
  readonly models: ReadonlyMap<string, string>;
}

/** The imported models an element uses: the one it places, or the one it has the form of. */
function modelIdsOf(placement: ModPlacement): string[] {
  return [
    ...(placement.assetKey.startsWith(MODEL_KEY_PREFIX) ? [placement.assetKey.slice(MODEL_KEY_PREFIX.length)] : []),
    ...(placement.solid?.model === undefined ? [] : [placement.solid.model]),
  ];
}

/** The mod's switches an element uses: in its slots, and for its lines. */
function switchIdsOf(placement: ModPlacement): string[] {
  return [
    ...Object.values(placement.switchLinks ?? {}),
    ...(placement.dialogue?.lines ?? []).flatMap((line) => (line.switch?.kind === "mod" ? [line.switch.id] : [])),
  ];
}

/** An element that says of the others what it said, by their new ids; what it said of one left out is emptied. */
function withNewIds(placement: ModPlacement, ids: NewIds): ModPlacement {
  const other = (id: string): string => ids.placements.get(id) ?? "";
  const { switchLinks, script, dialogue, solid, ...rest } = placement;
  const links = Object.entries(switchLinks ?? {}).flatMap(([slot, id]) => {
    const now = ids.switches.get(id);
    return now === undefined ? [] : [[slot, now] as const];
  });
  const model = placement.assetKey.startsWith(MODEL_KEY_PREFIX) ? ids.models.get(placement.assetKey.slice(MODEL_KEY_PREFIX.length)) : undefined;
  const form = solid?.model === undefined ? undefined : ids.models.get(solid.model);
  return {
    ...rest,
    ...(model === undefined ? {} : { assetKey: modelKey(model) }),
    ...(solid === undefined ? {} : { solid: form === undefined ? solid : { ...solid, model: form } }),
    ...(links.length === 0 ? {} : { switchLinks: Object.fromEntries(links) }),
    ...(script === undefined ? {} : { script: withEachScriptTarget(script, other) }),
    ...(dialogue === undefined
      ? {}
      : {
          dialogue: {
            ...dialogue,
            lines: dialogue.lines.map((line) => {
              if (line.switch?.kind !== "mod") {
                return line;
              }
              const now = ids.switches.get(line.switch.id);
              return { ...line, switch: now === undefined ? null : { kind: "mod" as const, id: now } };
            }),
            ...(dialogue.scene === undefined ? {} : { scene: { ...dialogue.scene, camera: other(dialogue.scene.camera) } }),
          },
        }),
  };
}

// ---------- Add to the catalogue ----------

/** The group's elements a build keeps: not a sublayer's own blocks nor a tunnel (one only, whatever is placed). */
function keptPlacements(document: ModDocument, group: string): ModPlacement[] {
  return copiedPlacements(document, groupMembers(document, group)).filter((placement) => placement.assetKey !== TUNNEL_IN_KEY && placement.assetKey !== TUNNEL_OUT_KEY);
}

/** A group of the mod as a build, without its picture; null when it has nothing to keep (no such group). */
export function buildOfGroup(document: ModDocument, group: string, addedAt: string): Build | null {
  const kept = keptPlacements(document, group);
  // One element is no group.
  if (kept.length < 2) {
    return null;
  }
  const same = (ids: readonly string[]): ReadonlyMap<string, string> => new Map(ids.map((id) => [id, id]));
  const models = modelsOf(document).filter((model) => kept.some((placement) => modelIdsOf(placement).includes(model.id)));
  const switches = document.switches.filter((one) => kept.some((placement) => switchIdsOf(placement).includes(one.id)));
  const ids: NewIds = { placements: same(kept.map((placement) => placement.id)), switches: same(switches.map((one) => one.id)), models: same(models.map((model) => model.id)) };
  const keys = new Set(kept.map((placement) => placement.assetKey));
  return {
    build: true,
    key: `build:${addedAt}`,
    name: group,
    placements: kept.map((placement) => ({ ...withNewIds(placement, ids), pinned: false })),
    switches,
    models,
    assets: Object.fromEntries(Object.entries(document.assets ?? {}).filter(([key]) => keys.has(key))),
    picture: null,
    addedAt,
  };
}

/** The builds with one more at the end (each is a new card, never a replacement; a key already there gets a suffix). */
export function withBuild(builds: readonly Build[], build: Build): readonly Build[] {
  let key = build.key;
  for (let copy = 2; builds.some((other) => other.key === key); copy++) {
    key = `${build.key}#${copy}`;
  }
  return [...builds, key === build.key ? build : { ...build, key }];
}

/** The builds without the one of this key. */
export function withoutBuild(builds: readonly Build[], key: string): readonly Build[] {
  return builds.filter((build) => build.key !== key);
}

// ---------- Place a copy ----------

/** `name`, or with the first number free after it ("Gift bow 2") when it is taken; never longer than `longest`. */
function freeName(name: string, taken: readonly string[], longest: number): string {
  let free = name;
  for (let number = 2; taken.includes(free); number++) {
    const end = ` ${number}`;
    free = `${name.slice(0, longest - end.length).trimEnd()}${end}`;
  }
  return free;
}

/**
 * The mod with a copy of the build at `at` (as Paste puts copies under the pointer: their middle across, their lowest
 * place on the point), a group of the build's name, still baked when the build is. Its models and assets are added
 * unless the mod has them; its switches are new ones.
 */
export function withBuildPlaced(document: ModDocument, build: Build, at: Vec3): { document: ModDocument; ids: string[]; group: string } {
  let made = Object.values(build.assets).reduce(withModAsset, document);
  const models = new Map<string, string>();
  for (const { id, ...model } of build.models) {
    const there = modelsOf(made).find(({ id: _, ...other }) => JSON.stringify(other) === JSON.stringify(model));
    if (there !== undefined) {
      models.set(id, there.id);
      continue;
    }
    const added = withModel(made, model);
    made = added.document;
    models.set(id, added.id);
  }
  const switches = new Map<string, string>();
  for (const one of build.switches) {
    const added = withSwitch(made, freeName(one.name, made.switches.map((other) => other.name), SWITCH_NAME_MAX));
    made = { ...added.document, switches: added.document.switches.map((other) => (other.id === added.id ? { ...other, saved: one.saved } : other)) };
    switches.set(one.id, added.id);
  }
  const from = pasteAnchor(build.placements);
  const pasted = withPastedPlacements(made, build.placements, [at[0] - from[0], at[1] - from[1], at[2] - from[2]]);
  const ids: NewIds = { placements: new Map(build.placements.map((placement, index) => [placement.id, pasted.ids[index] ?? ""])), switches, models };
  const placed = new Set(pasted.ids);
  made = { ...pasted.document, placements: pasted.document.placements.map((placement) => (placed.has(placement.id) ? withNewIds(placement, ids) : placement)) };
  const group = freeName(build.name, groupNames(document), ELEMENT_NAME_MAX);
  const given = made.placements.find((placement) => placement.id === pasted.ids[0])?.group;
  return { document: given === undefined ? made : withGroupRenamed(made, given, group), ids: pasted.ids, group };
}

// ---------- Reading (the builds' file is outside data: everything is checked) ----------

/** A picture as the editor draws them, and nothing else (it goes into the card's style). */
const PICTURE_URL = /^data:image\/(?:webp|png);base64,[A-Za-z0-9+/]+=*$/;

function readPicture(value: unknown): AssetPicture | null {
  if (typeof value !== "object" || value === null || !("image" in value) || !("frames" in value)) {
    return null;
  }
  const { image, frames } = value;
  return typeof image === "string" && PICTURE_URL.test(image) && typeof frames === "number" && Number.isInteger(frames) && frames >= 1 && frames <= 64 ? { image, frames } : null;
}

/** One build of the file; throws when it is not one. */
function readBuild(value: unknown): Build {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("A build must be an object.");
  }
  const { key, name, placements, switches, models, assets, picture, addedAt } = value as Record<string, unknown>;
  if (typeof key !== "string" || !/^build:[0-9TZ:.#-]{1,64}$/.test(key) || typeof addedAt !== "string" || addedAt.length > 64) {
    throw new Error("A build must have its key and its date.");
  }
  if (typeof name !== "string" || elementName(name) !== name) {
    throw new Error("A build must have a group's name.");
  }
  // Read as a mod's: the same checks, field by field (the sublayer's own blocks the reader adds are left out again).
  const read = readModDocument({ ...newSublayer(), placements, switches, models, assets }, `build ${name}`);
  const kept = read.placements.filter((placement) => !isFixedPlacement(placement));
  if (kept.length < 2 || new Set(kept.map((placement) => placement.id)).size !== kept.length || kept.some((placement) => placement.group !== kept[0]?.group || placement.group === undefined)) {
    throw new Error("A build must be one group.");
  }
  return { build: true, key, name, placements: kept, switches: read.switches, models: modelsOf(read), assets: read.assets ?? {}, picture: readPicture(picture), addedAt };
}

/** The builds of a file's content, those that can be read; `left`: how many could not (another version's, damaged). */
export function readBuilds(value: unknown): { readonly builds: readonly Build[]; readonly left: number } {
  const listed = typeof value === "object" && value !== null && "version" in value && value.version === BUILDS_VERSION && "builds" in value && Array.isArray(value.builds) ? (value.builds as unknown[]) : null;
  if (listed === null) {
    return { builds: [], left: 1 };
  }
  const builds: Build[] = [];
  let left = 0;
  for (const one of listed) {
    try {
      const build = readBuild(one);
      if (!builds.some((other) => other.key === build.key)) {
        builds.push(build);
      }
    } catch {
      left += 1;
    }
  }
  return { builds, left };
}

/** The builds as their file keeps them. */
export function buildsFile(builds: readonly Build[]): string {
  return JSON.stringify({ version: BUILDS_VERSION, builds });
}
