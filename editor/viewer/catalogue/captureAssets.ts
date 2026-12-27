/**
 * Captures elements of a map of the game: makes assets of them.
 *
 * What an asset needs besides its links is read later, from the files of the game (`gameMap/captureResources.ts`).
 */

import type { SceneLink, SceneObject } from "../gameMap/mapTypes.ts";
import type { CapturedElement, CatalogueAsset, FollowedLinks, LinkedTarget } from "./capturedAsset.ts";

export interface Capture {
  /** The map that is open. */
  readonly stage: string;
  readonly scenario: number;
  readonly objectsById: ReadonlyMap<string, SceneObject>;
  /** The date and the time, in the ISO format. */
  readonly capturedAt: string;
  /** False to leave out the elements that the links lead to. The targets that only a link holds are always kept. */
  readonly withDependencies: boolean;
}

/** One asset for each element. */
export function captureAssets(chosen: readonly SceneObject[], capture: Capture): CatalogueAsset[] {
  return chosen.map((object, index) => newAsset(object, [], capture, index));
}

/** One asset for all the elements. The first one gives its name and its place. */
export function captureGroup([first, ...others]: readonly SceneObject[], capture: Capture): CatalogueAsset {
  if (first === undefined) {
    throw new Error("An asset needs at least one element.");
  }
  return newAsset(first, others, capture, 0);
}

function newAsset(first: SceneObject, others: readonly SceneObject[], capture: Capture, index: number): CatalogueAsset {
  const { stage, scenario, capturedAt, withDependencies } = capture;
  return {
    key: assetKey({ stage, scenario, id: first.id, capturedAt, index }),
    stage,
    scenario,
    element: capturedElement(first),
    parts: others.map(capturedElement),
    withDependencies,
    ...followLinks([first, ...others], capture),
    picture: null,
    resources: null,
    objects: null,
    capturedAt,
    category: null,
  };
}

interface AssetOrigin extends Pick<Capture, "stage" | "scenario" | "capturedAt"> {
  readonly id: string;
  /** Its number among the assets of the same capture. */
  readonly index: number;
}

/**
 * The key says when the asset was captured. So the user can capture the same element twice, alone and with its
 * dependencies.
 */
export function assetKey({ stage, scenario, id, capturedAt, index }: AssetOrigin): string {
  return `${stage}|${scenario}|${id}|${capturedAt}|${index}`;
}

/** The element without what the editor adds to it. */
function capturedElement({ id, list, className, unitName, label, position, rotation, scale, modelName, links, fields }: SceneObject): CapturedElement {
  return { id, list, className, unitName, label, position, rotation, scale, modelName, links, fields };
}

/** What the links of these elements lead to. None of these elements is a dependency of the others. */
function followLinks(starts: readonly SceneObject[], { objectsById, withDependencies }: Capture): FollowedLinks {
  const seen = new Set(starts.map(({ id }) => id));
  const dependencies: CapturedElement[] = [];
  const linkedTargets: LinkedTarget[] = [];
  const switches = new Set<string>();
  const missingTargets = new Set<string>();

  /** Notes the target of a link, and gives the links that the target has itself. */
  function linksBehind(link: SceneLink): readonly SceneLink[] {
    const { targetId } = link;
    if (link.targetKind === "switch") {
      switches.add(targetId);
      return [];
    }
    if (seen.has(targetId)) {
      return [];
    }
    const target = objectsById.get(targetId);
    if (target !== undefined && !withDependencies) {
      return [];
    }
    if (target === undefined && link.targetUnit === "") {
      missingTargets.add(targetId);
      return [];
    }
    seen.add(targetId);
    if (target === undefined) {
      linkedTargets.push({ id: targetId, unitName: link.targetUnit, className: link.targetClass, label: link.targetLabel, link: link.name });
      return link.targetLinks;
    }
    dependencies.push(capturedElement(target));
    return target.links;
  }

  let links = starts.flatMap((start) => start.links);
  while (links.length > 0) {
    links = links.flatMap(linksBehind);
  }
  return { dependencies, linkedTargets, switches: [...switches], missingTargets: [...missingTargets] };
}
