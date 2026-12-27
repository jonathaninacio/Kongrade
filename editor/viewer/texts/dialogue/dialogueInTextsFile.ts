/**
 * What a character says, in a file of texts: how the file shows it, and how it comes back.
 */

import { BANANA_NAME_SHAPE } from "../bananaName.ts";
import type { FilledTexts, ImportCounts, TextOwner } from "../textsFile/fileTexts.ts";
import { importedInto } from "../textsFile/importedTexts.ts";
import { lineCondition, type LineCondition, type LineKey, lineShape } from "./dialogueLines.ts";
import type { NpcDialogue } from "./npcDialogue.ts";

const ABOUT_CONDITION: Readonly<Record<LineCondition, string>> = {
  always: "shown at first",
  switch: "shown once its switch is on",
  hit: "shown once DK has hit the NPC",
};
const ABOUT_BANANA_LINE: Readonly<Partial<Record<LineKey, string>>> = {
  BananaOffer: "said when DK talks to the NPC, who offers him its banana",
  BananaGiving: "said as the NPC gives its banana",
  BananaAlreadyGiven: "said once DK has the NPC's banana",
};
/** The name of the given banana has this key in the file. */
const BANANA_NAME_KEY = "BananaName";
const ABOUT_BANANA_NAME = "the name of the banana the NPC gives, as the game's banana collection shows it";

export function dialogueOwner(id: string, label: string, { lines, bananaName }: NpcDialogue): TextOwner {
  const said = lines.map(({ key, texts }) => ({ key, about: ABOUT_BANANA_LINE[key] ?? ABOUT_CONDITION[lineCondition(key)], shape: lineShape(key), texts }));
  const named = bananaName === undefined ? [] : [{ key: BANANA_NAME_KEY, about: ABOUT_BANANA_NAME, shape: BANANA_NAME_SHAPE, texts: bananaName }];
  return { kind: "NPC", id, label, texts: [...said, ...named] };
}

/** The dialogue with the texts of a file. Its switches do not change. */
export function withTextsImported(dialogue: NpcDialogue, imported: FilledTexts | undefined): ImportCounts & { readonly dialogue: NpcDialogue } {
  const lines = dialogue.lines.map((line) => ({ line, result: importedInto(line.texts, imported?.get(line.key), lineShape(line.key)) }));
  const name = dialogue.bananaName === undefined ? undefined : importedInto(dialogue.bananaName, imported?.get(BANANA_NAME_KEY), BANANA_NAME_SHAPE);
  const results = [...lines.map(({ result }) => result), ...(name === undefined ? [] : [name])];
  const changed = results.reduce((sum, result) => sum + result.changed, 0);
  const refused = results.reduce((sum, result) => sum + result.refused, 0);
  if (changed === 0) {
    return { dialogue, changed, refused };
  }
  const withLines = { ...dialogue, lines: lines.map(({ line, result }) => ({ ...line, texts: result.texts })) };
  return { dialogue: name === undefined ? withLines : { ...withLines, bananaName: name.texts }, changed, refused };
}
