/**
 * Puts a banana in the hands of the character that gives it.
 *
 * In the game, such a banana is not in the map: it is in a link of the character.
 */

import { fieldOf, itemsOf, listValue, objectsOf, withFields } from "../../formats/byml/bymlEdits.ts";
import { type BymlHash, type BymlValue, isBymlArray, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { computeUuid5 } from "../../identity/uuid5.ts";
import { objectIdOf } from "./bymlFields.ts";
import { listOf, replaceScenarios, stageMapOf, withList } from "./mapObjects.ts";
import type { PatchRun } from "./patchRun.ts";

/** The link of a character that has its banana. */
const GIVEN_BANANA_LINK = "BananamondSub";
/** The fields of a linked object that say how it is linked. */
const LINK_SETTINGS = ["LinkType", "LinkLabel"] as const;
/**
 * A map where a character of the game gives a banana. It shows how to write the link, for a map that has no such
 * character.
 */
const REFERENCE_MAP = "RaceLevelStage";

/** A banana of the patch that a character of the patch gives. */
export interface GivenBanana {
  readonly map: string;
  readonly bananaId: string;
  readonly bananaName: string;
  /** The idSeed of the character. */
  readonly giverSeed: string;
}

/** Moves the banana from the list of the map to the link of its character, in each scenario that has them. */
export function giveToCharacter(run: PatchRun, given: GivenBanana): void {
  const { map, bananaName, giverSeed } = given;
  const giverId = computeUuid5(run.idNamespace, `${giverSeed}/id`);
  if (!run.createdNodes.has(giverId)) {
    throw new Error(`banana "${bananaName}": no earlier operation of this patch added a character with the seed "${giverSeed}".`);
  }
  let holder: BymlHash | undefined;
  const scenarios = stageMapOf(run, map).scenarios.map((scenario, position) => {
    const items = listOf(scenario, "ObjectList")?.items ?? [];
    const pair = bananaAndGiver(items, given, giverId, position + 1);
    if (pair === null) {
      return scenario;
    }
    const { banana, giver } = pair;
    const holding = withGivenBanana(run, map, giver, banana, giverSeed);
    holder = holding;
    return withList(scenario, "ObjectList", items.filter((item) => item !== banana).map((item) => (item === giver ? holding : item)));
  });
  if (holder === undefined) {
    throw new Error(`banana "${bananaName}": the character "${giverSeed}" is not in map "${map}".`);
  }
  replaceScenarios(run, map, scenarios);
  // The next operations link to the character that has the banana.
  run.createdNodes.set(giverId, holder);
  run.givenBananaGivers.add(giverSeed);
}

/** The banana and its character in a scenario. Null when the scenario has neither. */
function bananaAndGiver(
  items: readonly BymlValue[],
  { map, bananaId, bananaName, giverSeed }: GivenBanana,
  giverId: string,
  scenarioNumber: number,
): { readonly banana: BymlHash; readonly giver: BymlHash } | null {
  const banana = items.find((item) => objectIdOf(item) === bananaId);
  const giver = items.find((item) => objectIdOf(item) === giverId);
  if (banana === undefined && giver === undefined) {
    return null;
  }
  if (!isBymlHash(banana) || !isBymlHash(giver)) {
    throw new Error(
      `banana "${bananaName}" and the character "${giverSeed}" that gives it must be in the same scenarios ` +
        `(scenario ${scenarioNumber} of map "${map}" has only one of them).`,
    );
  }
  return { banana, giver };
}

/**
 * The character with the banana in its link.
 *
 * A copy of a character that gives a banana already has one. The new banana replaces it, and takes its links: its
 * switch, for example.
 */
function withGivenBanana(run: PatchRun, map: string, giver: BymlHash, banana: BymlHash, giverSeed: string): BymlHash {
  const links = giver.entries.get("Links");
  if (links !== undefined && !isBymlHash(links)) {
    throw new Error(`the links of the character "${giverSeed}" are not an object.`);
  }
  const held = fieldOf(links, GIVEN_BANANA_LINK);
  if (itemsOf(held).length > 1 || (held !== undefined && !isBymlArray(held))) {
    throw new Error(`the character "${giverSeed}" holds more than one banana; the game's banana givers hold one.`);
  }
  const [previous] = objectsOf(held);
  const settings = previous === undefined ? bananaLinkSettings(run, map) : fieldsThatExist(previous, [...LINK_SETTINGS, "Links"]);
  const newLinks = withFields(links ?? { kind: "hash", entries: new Map() }, [[GIVEN_BANANA_LINK, listValue([withFields(banana, settings)])]]);
  return withFields(giver, [["Links", newLinks]]);
}

function fieldsThatExist({ entries }: BymlHash, names: readonly string[]): [string, BymlValue][] {
  return names.flatMap((name): [string, BymlValue][] => {
    const value = entries.get(name);
    return value === undefined ? [] : [[name, value]];
  });
}

/**
 * How the game writes the link of a character to its banana. It is read from a character of the map, or of
 * `REFERENCE_MAP`.
 */
function bananaLinkSettings(run: PatchRun, map: string): [string, BymlValue][] {
  for (const searched of [map, REFERENCE_MAP]) {
    const objects = stageMapOf(run, searched).scenarios.flatMap((scenario) => [...scenario.entries.values()].flatMap(objectsOf));
    for (const object of objects) {
      const [banana] = objectsOf(fieldOf(object.entries.get("Links"), GIVEN_BANANA_LINK));
      if (banana !== undefined && LINK_SETTINGS.every((name) => typeof banana.entries.get(name) === "string")) {
        return fieldsThatExist(banana, LINK_SETTINGS);
      }
    }
  }
  throw new Error(`no banana giver of the game shows how a banana is linked (searched "${map}" and "${REFERENCE_MAP}").`);
}
