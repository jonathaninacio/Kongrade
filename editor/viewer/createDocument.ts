/**
 * The Create environment's work: copies of catalogue assets placed in one map and scenario. It is
 * turned into a .bnzon patch, the patcher's own format (core/bnzon/), which the editor applies in memory to show it (as a
 * mod), and which can be saved as a mod:
 *
 *   - each copied element (the asset's element, and its placed dependencies when it was captured with them) is a
 *     "copyObject" from the map it was captured in, with an Id seed of its own ("<placement>/<original Id>": new uuid5
 *     Ids, as the patcher makes them). A link to another copied element gets that element's seed ("linkIdSeeds"), so
 *     the copies point to each other, not to the originals. The copies keep their places around the element: the
 *     element goes where it was placed, the others move by the same offset. The patcher copies their camera tickets;
 *   - the asset's preload lines are added to the map's preload list ("addPreloadEntries"; a line the list has is not
 *     added twice).
 *
 * Not handled yet: texts and banana list lines (they need their own operations), turning a placed copy.
 */

import type { CapturedElement, CatalogueAsset } from "./assetCatalogue.ts";
import type { Vec3 } from "./sceneData.ts";

export interface Placement {
  /** The placement's own seed ("p1", "p2"…), unique in the document. */
  readonly id: string;
  readonly asset: CatalogueAsset;
  /** Where the asset's element goes. */
  readonly position: Vec3;
}

export interface CreateDocument {
  readonly map: string;
  readonly scenario: number;
  readonly placements: readonly Placement[];
}

/** What a .bnzon header says of who made it and for which game (the app knows the versions). */
export interface CreationHeader {
  readonly name: string;
  readonly author: string;
  readonly recompVersion: string;
  readonly gameVersion: string;
  readonly idNamespace: string;
}

/**
 * The elements a placement copies: the asset's element, the other parts of a group, then its placed dependencies when
 * captured with them (all moved by the same offset: a group keeps its shape).
 */
export function copiedElements(asset: CatalogueAsset): CapturedElement[] {
  return [asset.element, ...asset.parts, ...(asset.withDependencies ? asset.dependencies : [])];
}

/** The seed of a copied element's new Id. */
export function copySeed(placement: Placement, originalId: string): string {
  return `${placement.id}/${originalId}`;
}

function point(vector: Vec3): { X: number; Y: number; Z: number } {
  return { X: vector[0], Y: vector[1], Z: vector[2] };
}

/** The .bnzon operations of a document, in order (copies, then the preload lines). */
export function creationOperations(document: CreateDocument): object[] {
  const operations: object[] = [];
  const preload = new Set<string>();
  for (const placement of document.placements) {
    const copied = copiedElements(placement.asset);
    const copiedIds = new Set(copied.map((element) => element.id));
    const origin = placement.asset.element.position;
    const offset: Vec3 = [placement.position[0] - origin[0], placement.position[1] - origin[1], placement.position[2] - origin[2]];
    for (const element of copied) {
      // A link to another copied element points to its copy: "Links.<name>.<index>" gets that copy's seed.
      const linkIdSeeds: Record<string, string> = {};
      const indexOfName = new Map<string, number>();
      for (const link of element.links) {
        const index = indexOfName.get(link.name) ?? 0;
        indexOfName.set(link.name, index + 1);
        if (copiedIds.has(link.targetId)) {
          linkIdSeeds[`Links.${link.name}.${index}`] = copySeed(placement, link.targetId);
        }
      }
      operations.push({
        operation: "copyObject",
        fromMap: placement.asset.stage,
        fromScenario: placement.asset.scenario,
        fromList: element.list,
        objectId: element.id,
        toMap: document.map,
        scenarios: [document.scenario],
        toList: element.list,
        idSeed: copySeed(placement, element.id),
        linkIdSeeds,
        moveTo: point([element.position[0] + offset[0], element.position[1] + offset[1], element.position[2] + offset[2]]),
      });
    }
    for (const line of placement.asset.resources?.preloadPaths ?? []) {
      preload.add(line);
    }
  }
  if (preload.size > 0) {
    operations.push({ operation: "addPreloadEntries", map: document.map, scenarios: [document.scenario], entries: [...preload] });
  }
  return operations;
}

/** The document as a .bnzon patch (text). */
export function creationBnzon(document: CreateDocument, header: CreationHeader): string {
  return `${JSON.stringify(
    {
      format: "bnzon",
      formatVersion: 1,
      recompVersion: header.recompVersion,
      game: "Donkey Kong Bananza",
      gameVersion: header.gameVersion,
      tool: "Kongrade Editor",
      name: header.name,
      author: header.author,
      idNamespace: header.idNamespace,
      map: document.map,
      scenario: document.scenario,
      layerCount: 1,
      operations: creationOperations(document),
    },
    null,
    2,
  )}\n`;
}
