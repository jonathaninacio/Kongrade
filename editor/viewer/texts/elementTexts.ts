/**
 * The texts of an element of a mod, in a file of texts: what a character says, or the name of a banana or of a
 * checkpoint. Each element has its own file.
 */

import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { withPlacementDialogue, withPlacementName } from "../document/placementSettings.ts";
import { dialogueOwner, withTextsImported } from "./dialogue/dialogueInTextsFile.ts";
import { gameNameOwner, withGameNameImported } from "./gameName.ts";
import { GAME_NAME_KINDS } from "./gameNameKinds.ts";
import type { FilledTexts, ImportCounts, TextOwner } from "./textsFile/fileTexts.ts";
import { readTextsFile } from "./textsFile/readTextsFile.ts";

/** The longest name of a file, in characters. */
const FILE_NAME_MAX = 80;

type ImportedDocument = ImportCounts & { readonly document: ModDocument };

/** The texts of an element. Null when it has none yet. */
export function elementTexts({ placements }: Pick<ModDocument, "placements">, id: string): TextOwner | null {
  const placement = placements.find((candidate) => candidate.id === id);
  if (placement?.dialogue !== undefined) {
    return dialogueOwner(id, placement.label, placement.dialogue);
  }
  for (const kind of GAME_NAME_KINDS) {
    const name = placement?.[kind.field];
    if (placement !== undefined && name !== undefined) {
      return gameNameOwner(kind, id, placement.label, name);
    }
  }
  return null;
}

/** The name of the file of an element: its name and its id, in plain letters. */
export function textsFileName({ id, label }: Pick<TextOwner, "id" | "label">): string {
  const plain = `${label} ${id}`
    // An accent becomes a character of its own, and is then taken out.
    .normalize("NFD")
    .replace(/[^\w .-]+/g, (other) => (/^\p{M}+$/u.test(other) ? "" : " "))
    .replace(/ +/g, " ")
    .trim();
  // The id is at the end, so the end is kept.
  return plain.slice(-FILE_NAME_MAX).trim();
}

/** The mod with the texts of a file in one of its elements. The file must be the one of this element. */
export function withTextsFileImported(document: ModDocument, id: string, file: string): ImportedDocument {
  const placement = document.placements.find((candidate) => candidate.id === id);
  if (placement === undefined) {
    throw new Error(`The mod has no element ${id}.`);
  }
  const imported = readTextsFile(file).get(id);
  if (imported === undefined) {
    throw new Error(`This file is not the one of ${placement.label} (${id}). Each element has its own file, made with its own Export texts.`);
  }
  const result = withElementTexts(document, placement, imported);
  if (result === null) {
    throw new Error(`${placement.label} has no texts yet.`);
  }
  return result.changed === 0 ? { ...result, document } : result;
}

/** Null when the element has no texts yet. */
function withElementTexts(document: ModDocument, placement: ModPlacement, imported: FilledTexts): ImportedDocument | null {
  if (placement.dialogue !== undefined) {
    const { dialogue, changed, refused } = withTextsImported(placement.dialogue, imported);
    return { document: withPlacementDialogue(document, placement.id, dialogue), changed, refused };
  }
  for (const kind of GAME_NAME_KINDS) {
    const old = placement[kind.field];
    if (old !== undefined) {
      const { name, changed, refused } = withGameNameImported(kind, old, imported);
      return { document: withPlacementName(document, placement.id, kind, name), changed, refused };
    }
  }
  return null;
}
