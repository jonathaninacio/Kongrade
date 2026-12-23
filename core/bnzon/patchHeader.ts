/**
 * Changing the details of a creation in its .bnzon text: its name, its number of layers, its author, its version, its
 * description, its contact and its website; and its remix credit (`withRemix`). Only these header values are rewritten; everything else (the operations above all) stays exactly
 * as the author wrote it, so a change of a detail never reformats the file.
 */

import { parseBnzon } from "./parseBnzon.ts";
import type { BnzonPatch, RemixCredit } from "./bnzonTypes.ts";
import { sublayerNamesOf } from "./sublayerShared.ts";

/** The details an author may change in the editor. */
export interface PatchDetails {
  readonly name: string;
  readonly layerCount: number;
  /** The layers' names, one per layer (empty texts: not named), in the patch's "sublayerNames". */
  readonly sublayerNames: readonly string[];
  readonly author: string;
  /** Null or empty: the key is taken out of the file (the same for the description, the contact and the website). */
  readonly version: string | null;
  readonly description: string | null;
  readonly contact: string | null;
  readonly website: string | null;
  /** What changed in this version (Kongrade Patcher shows it at an update). */
  readonly releaseNotes: string | null;
}

/** The text range of each top-level value of a JSON object: key → [start, end) of its value. */
function topLevelValues(text: string): Map<string, { readonly keyStart: number; readonly start: number; readonly end: number }> {
  const values = new Map<string, { keyStart: number; start: number; end: number }>();
  let index = text.indexOf("{");
  if (index < 0) {
    throw new Error("A .bnzon file must hold one JSON object.");
  }
  index++;
  const skipSpace = (): void => {
    while (index < text.length && /\s/.test(text[index] ?? "")) {
      index++;
    }
  };
  const skipString = (): void => {
    index++;
    while (index < text.length && text[index] !== '"') {
      index += text[index] === "\\" ? 2 : 1;
    }
    index++;
  };
  const skipValue = (): void => {
    let depth = 0;
    while (index < text.length) {
      const character = text[index];
      if (character === '"') {
        skipString();
        if (depth === 0) {
          return;
        }
        continue;
      }
      if (character === "{" || character === "[") {
        depth++;
      } else if (character === "}" || character === "]") {
        if (depth === 0) {
          return;
        }
        depth--;
        if (depth === 0) {
          index++;
          return;
        }
      } else if (depth === 0 && (character === "," || /\s/.test(character ?? ""))) {
        return;
      }
      index++;
    }
  };
  for (;;) {
    skipSpace();
    if (text[index] !== '"') {
      break;
    }
    const keyStart = index;
    skipString();
    const key = JSON.parse(text.slice(keyStart, index)) as string;
    skipSpace();
    index++; // the ":"
    skipSpace();
    const start = index;
    skipValue();
    values.set(key, { keyStart, start, end: index });
    skipSpace();
    if (text[index] !== ",") {
      break;
    }
    index++;
  }
  return values;
}

/**
 * The .bnzon text with these details. A value already in the file is replaced where it is; a new one is written after
 * the header value before it (name, author, …, scenario, layerCount, version, description, contact, website). The result is checked:
 * a change never gives a broken patch.
 */
export function withPatchDetails(text: string, details: PatchDetails): string {
  const wanted: [string, unknown][] = [
    ["name", details.name],
    ["author", details.author],
    ["layerCount", details.layerCount],
    // Only the first `layerCount` names; none given: the key is taken out.
    ["sublayerNames", sublayerNamesOf(details)],
    ["version", details.version === null || details.version === "" ? undefined : details.version],
    ["description", details.description === null || details.description === "" ? undefined : details.description],
    ["contact", details.contact === null || details.contact === "" ? undefined : details.contact],
    ["website", details.website === null || details.website === "" ? undefined : details.website],
    ["releaseNotes", details.releaseNotes === null || details.releaseNotes === "" ? undefined : details.releaseNotes],
  ];
  // Where a new key goes: after the last of these that the file has.
  const insertAfter: Readonly<Record<string, readonly string[]>> = {
    layerCount: ["scenario", "map"],
    sublayerNames: ["layerCount", "scenario", "map"],
    version: ["sublayerNames", "layerCount", "scenario", "map"],
    description: ["version", "layerCount", "scenario", "map"],
    contact: ["description", "version", "layerCount", "scenario", "map"],
    website: ["contact", "description", "version", "layerCount", "scenario", "map"],
    releaseNotes: ["website", "contact", "description", "version", "layerCount", "scenario", "map"],
  };
  return withHeaderValues(text, wanted, insertAfter);
}

/**
 * The text with these top-level values: one already there is replaced where it is (undefined: taken out); a new one is
 * written after the first of `insertAfter[key]` the file has. The result is checked: a change never gives a broken patch.
 */
function withHeaderValues(text: string, wanted: readonly [string, unknown][], insertAfter: Readonly<Record<string, readonly string[]>>): string {
  let result = text;
  for (const [key, value] of wanted) {
    const values = topLevelValues(result);
    const found = values.get(key);
    if (value === undefined) {
      if (found !== undefined) {
        // Take out `"key": value` and the comma after it (or the one before it, for the last key).
        let start = found.keyStart;
        let end = found.end;
        const after = /^\s*,/.exec(result.slice(end));
        if (after !== null) {
          end += after[0].length;
          // The key alone on its line: the whole line goes.
          const lineStart = result.lastIndexOf("\n", start - 1) + 1;
          const rest = /^[ \t]*\r?\n/.exec(result.slice(end));
          if (rest !== null && /^[ \t]*$/.test(result.slice(lineStart, start))) {
            start = lineStart;
            end += rest[0].length;
          }
        } else {
          const before = /,\s*$/.exec(result.slice(0, start));
          if (before !== null) {
            start -= before[0].length;
          }
        }
        result = result.slice(0, start) + result.slice(end);
      }
      continue;
    }
    const written = JSON.stringify(value);
    if (found !== undefined) {
      result = result.slice(0, found.start) + written + result.slice(found.end);
      continue;
    }
    const anchor = (insertAfter[key] ?? []).map((name) => values.get(name)).find((entry) => entry !== undefined);
    if (anchor === undefined) {
      throw new Error(`The patch has no "map" or "scenario": "${key}" cannot be placed.`);
    }
    const lineStart = result.lastIndexOf("\n", anchor.keyStart - 1) + 1;
    const indent = result.slice(lineStart, anchor.keyStart).match(/^[ \t]*/)?.[0] ?? "  ";
    const newline = result.includes("\r\n") ? "\r\n" : "\n";
    const comma = result.slice(anchor.end).match(/^\s*,/);
    const at = comma === null ? anchor.end : anchor.end + comma[0].length;
    result =
      comma === null
        ? `${result.slice(0, at)},${newline}${indent}${JSON.stringify(key)}: ${written}${result.slice(at)}`
        : `${result.slice(0, at)}${newline}${indent}${JSON.stringify(key)}: ${written},${result.slice(at)}`;
  }
  parseBnzon(result);
  return result;
}

/**
 * The .bnzon text with its "remix" credit: the creation it was made from (its details as they were, and its own credit
 * when it was a remix already). Written after the details; one already there is replaced.
 */
export function withRemix(text: string, credit: RemixCredit): string {
  return withHeaderValues(text, [["remix", credit]], { remix: ["releaseNotes", "website", "contact", "description", "version", "layerCount", "scenario", "map"] });
}

/** The credit of a creation remixed: its details, and the one it remixed itself. */
export function remixCreditOf(patch: BnzonPatch): RemixCredit {
  const { name, author, version, description, contact, website, remix } = patch;
  return { name, author, version, description, contact, website, remix };
}
