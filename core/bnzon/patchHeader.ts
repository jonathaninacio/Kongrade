/**
 * Changes what the author says of a mod in the text of its patch: its name, its description, its website…
 *
 * Only these values are written again. The rest of the file stays exactly as its author wrote it, so changing a detail
 * never changes the look of the file.
 */

import { parseJson } from "../formats/json.ts";
import { indentAt, type JsonMember, lineStartOf, membersOf, newlineOf } from "../formats/jsonText.ts";
import { parseBnzon } from "./parseBnzon.ts";
import type { PatchDetails } from "./patchTypes.ts";
import { sublayerNamesOf } from "./sublayerShared.ts";

/** What the author can change in the editor. An empty text is the same as null: the patch does not give it. */
export interface EditedDetails extends PatchDetails {
  readonly name: string;
  readonly author: string;
}

/** The keys in the order they have in a file. A new key is written after the ones that come before it here. */
const KEYS_IN_ORDER = [
  "name",
  "author",
  "map",
  "scenario",
  "layerCount",
  "sublayerNames",
  "version",
  "description",
  "contact",
  "website",
  "releaseNotes",
] as const;

type HeaderKey = (typeof KEYS_IN_ORDER)[number];

/** The new values of some keys. A key with `undefined` is taken out of the file. */
type HeaderChanges = Partial<Record<HeaderKey, string | number | readonly string[] | undefined>>;

/** Writes the details in the text of a patch. A change that would make a patch that cannot be read is refused. */
export function withPatchDetails(text: string, details: EditedDetails): string {
  return withHeaderChanges(text, {
    name: details.name,
    author: details.author,
    layerCount: details.layerCount,
    sublayerNames: sublayerNamesOf(details),
    version: givenText(details.version),
    description: givenText(details.description),
    contact: givenText(details.contact),
    website: givenText(details.website),
    releaseNotes: givenText(details.releaseNotes),
  });
}

function givenText(text: string | null): string | undefined {
  return text === null || text === "" ? undefined : text;
}

function withHeaderChanges(text: string, changes: HeaderChanges): string {
  parseJson(text);
  let result = text;
  for (const key of KEYS_IN_ORDER) {
    if (key in changes) {
      result = withHeaderChange(result, key, changes[key]);
    }
  }
  parseBnzon(result);
  return result;
}

function withHeaderChange(text: string, key: HeaderKey, value: HeaderChanges[HeaderKey]): string {
  const members = membersOf(text);
  const present = members.get(key);
  if (value === undefined) {
    return present === undefined ? text : withoutMember(text, present);
  }
  const written = JSON.stringify(value);
  if (present !== undefined) {
    return text.slice(0, present.value.start) + written + text.slice(present.value.end);
  }
  const keysBefore = KEYS_IN_ORDER.slice(0, KEYS_IN_ORDER.indexOf(key));
  const previous = keysBefore.map((name) => members.get(name)).findLast((member) => member !== undefined);
  if (previous === undefined) {
    throw new Error(`"${key}" has no place in this patch: it has no "name", no "map" and no "scenario".`);
  }
  return withMemberAfter(text, previous, `${JSON.stringify(key)}: ${written}`);
}

/** Takes a key and its value out of the text, with the comma that separates them from the next key. */
function withoutMember(text: string, member: JsonMember): string {
  const commaAfter = /^\s*,/.exec(text.slice(member.value.end));
  if (commaAfter === null) {
    // It is the last key: the comma to take out is the one before it.
    const before = text.slice(0, member.keyStart).replace(/,\s*$/, "");
    return before + text.slice(member.value.end);
  }
  const end = member.value.end + commaAfter[0].length;
  const lineStart = lineStartOf(text, member.keyStart);
  const restOfLine = /^[ \t]*\r?\n/.exec(text.slice(end));
  const isAloneOnItsLine = restOfLine !== null && text.slice(lineStart, member.keyStart).trim() === "";
  return isAloneOnItsLine ? text.slice(0, lineStart) + text.slice(end + restOfLine[0].length) : text.slice(0, member.keyStart) + text.slice(end);
}

/** Writes a new key on its own line, after another one. */
function withMemberAfter(text: string, previous: JsonMember, written: string): string {
  const newLine = newlineOf(text) + indentAt(text, previous.keyStart) + written;
  const comma = /^\s*,/.exec(text.slice(previous.value.end));
  if (comma === null) {
    return `${text.slice(0, previous.value.end)},${newLine}${text.slice(previous.value.end)}`;
  }
  const at = previous.value.end + comma[0].length;
  return `${text.slice(0, at)}${newLine},${text.slice(at)}`;
}
