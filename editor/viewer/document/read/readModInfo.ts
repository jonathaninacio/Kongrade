/**
 * Reads what a mod says about itself.
 */

import type { JsonValue } from "../../../../core/formats/json.ts";
import { fieldsOf, listOf, orNull, textUpTo, wholeNumberIn } from "../../../../core/formats/jsonReaders.ts";
import { withoutUndefined } from "../../../../core/objects.ts";
import type { ModInfo } from "../modInfo.ts";

/** The most layers that a mod can have. */
const LAYERS_MAX = 99;
/** The longest texts, in characters. */
const LONGEST = { name: 200, version: 50, description: 5000, contact: 500, website: 500, releaseNotes: 2000, idKey: 500 } as const;

export function readModInfo(value: JsonValue | undefined, where: string): ModInfo {
  const { read, readIfGiven } = fieldsOf(value, where);
  const readOptionalText = (name: string, longest: number): string | null => readIfGiven(name, orNull(textUpTo(longest))) ?? null;
  return withoutUndefined({
    name: read("name", textUpTo(LONGEST.name)),
    layerCount: read("layerCount", wholeNumberIn([1, LAYERS_MAX])),
    sublayerNames: readIfGiven("sublayerNames", listOf(textUpTo(LONGEST.name), LAYERS_MAX)) ?? [],
    author: read("author", textUpTo(LONGEST.name)),
    version: readOptionalText("version", LONGEST.version),
    description: readOptionalText("description", LONGEST.description),
    contact: readOptionalText("contact", LONGEST.contact),
    website: readOptionalText("website", LONGEST.website),
    releaseNotes: readOptionalText("releaseNotes", LONGEST.releaseNotes),
    idKey: readIfGiven("idKey", textUpTo(LONGEST.idKey)),
  });
}
