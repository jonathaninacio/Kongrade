/**
 * Places a copy of a build in a mod.
 */

import type { Vector3 } from "../../../../core/geometry/vector3.ts";
import { ELEMENT_NAME_MAX } from "../../document/elementNames.ts";
import { groupNames, withGroupRenamed } from "../../document/groups.ts";
import { type ImportedModel, modelsOf, withModel } from "../../document/importedModel.ts";
import { withModAsset } from "../../document/modAssets.ts";
import { type ModDocument, type ModSwitch, SWITCH_NAME_MAX } from "../../document/modDocument.ts";
import { withSwitch } from "../../document/modSwitches.ts";
import { pasteAnchor, withPastedPlacements } from "../../document/pastePlacements.ts";
import { placementWithId, withEachPlacement } from "../../document/placementList.ts";
import type { Build } from "./build.ts";
import { withNewIds } from "./buildLinks.ts";

export interface PlacedBuild {
  readonly document: ModDocument;
  /** The ids of the new elements. */
  readonly ids: string[];
  /** The name of the new group. */
  readonly group: string;
}

/**
 * The mod with a copy of the build. The point `at` is under the middle of the copy, at the height of its lowest
 * element.
 */
export function withBuildPlaced(document: ModDocument, build: Build, at: Vector3): PlacedBuild {
  const withAssets = Object.values(build.assets).reduce(withModAsset, document);
  const models = withEachAdded(withAssets, build.models, withModelOnce);
  const switches = withEachAdded(models.document, build.switches, withSwitchOfBuild);
  const [x, y, z] = pasteAnchor(build.placements);
  const pasted = withPastedPlacements(switches.document, build.placements, [at[0] - x, at[1] - y, at[2] - z]);
  const placements = new Map(build.placements.map(({ id }, index) => [id, pasted.ids[index] ?? ""]));
  const ids = { placements, switches: switches.newIds, models: models.newIds };
  const isNew = new Set(pasted.ids);
  const linked = withEachPlacement(pasted.document, (placement) => (isNew.has(placement.id) ? withNewIds(placement, ids) : placement));
  const group = nameNotTaken(build.name, groupNames(document), ELEMENT_NAME_MAX);
  const pastedGroup = placementWithId(linked, pasted.ids[0])?.group;
  return { document: pastedGroup === undefined ? linked : withGroupRenamed(linked, pastedGroup, group), ids: pasted.ids, group };
}

interface Added {
  readonly document: ModDocument;
  readonly id: string;
}

/** The mod with each of these things added, and the id that each one has in the mod, by its id in the build. */
function withEachAdded<Thing extends { readonly id: string }>(
  document: ModDocument,
  things: readonly Thing[],
  add: (document: ModDocument, thing: Thing) => Added,
): { readonly document: ModDocument; readonly newIds: ReadonlyMap<string, string> } {
  const newIds = new Map<string, string>();
  let changed = document;
  for (const thing of things) {
    const added = add(changed, thing);
    changed = added.document;
    newIds.set(thing.id, added.id);
  }
  return { document: changed, newIds };
}

/** The mod with the model of the build, unless the mod has the same model already. */
function withModelOnce(document: ModDocument, { id: _, ...model }: ImportedModel): Added {
  const content = JSON.stringify(model);
  const same = modelsOf(document).find(({ id, ...other }) => JSON.stringify(other) === content);
  return same === undefined ? withModel(document, model) : { document, id: same.id };
}

/** The mod with one more switch. Each copy of a build has switches of its own. */
function withSwitchOfBuild(document: ModDocument, { name, saved }: ModSwitch): Added {
  const takenNames = document.switches.map((other) => other.name);
  const added = withSwitch(document, nameNotTaken(name, takenNames, SWITCH_NAME_MAX));
  const switches = added.document.switches.map((one) => (one.id === added.id ? { ...one, saved } : one));
  return { document: { ...added.document, switches }, id: added.id };
}

/**
 * The name, or the name with the first number that makes it a new one: "Gift bow 2". It is cut when it would be too
 * long.
 */
function nameNotTaken(name: string, taken: readonly string[], longest: number): string {
  let free = name;
  for (let number = 2; taken.includes(free); number++) {
    const end = ` ${number}`;
    free = `${name.slice(0, longest - end.length).trimEnd()}${end}`;
  }
  return free;
}
