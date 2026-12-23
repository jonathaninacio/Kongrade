/**
 * The texts of one element of a mod as its Dialogue or Name tab's Export texts and Import texts handle them
 * (editor/viewer/gameTexts.ts, the file of texts): an NPC's dialogue, a game banana's or checkpoint's name. Each element
 * has a file of its own, never the whole mod's texts together (2026-12-22, user). The window and the AI use the same ones.
 */

import { gameNameOwner, withGameNameImported } from "./gameName.ts";
import { GAME_NAME_KINDS } from "./gameNameKinds.ts";
import { readTextsFile, type TextOwner } from "./gameTexts.ts";
import { withPlacementDialogue, withPlacementName, type ModDocument } from "./modDocument.ts";
import { dialogueOwner, withTextsImported } from "./npcDialogue.ts";

/** One element's texts as the file of texts shows them; null when it has none (yet). */
export function elementTexts(document: Pick<ModDocument, "placements">, id: string): TextOwner | null {
  const placement = document.placements.find((candidate) => candidate.id === id);
  if (placement === undefined) {
    return null;
  }
  if (placement.dialogue !== undefined) {
    return dialogueOwner(placement.id, placement.label, placement.dialogue);
  }
  for (const kind of GAME_NAME_KINDS) {
    const name = placement[kind.field];
    if (name !== undefined) {
      return gameNameOwner(kind, placement.id, placement.label, name);
    }
  }
  return null;
}

/** The name proposed for an element's file of texts: its name and its id (one file per element), in plain letters. */
export function textsFileName(owner: Pick<TextOwner, "id" | "label">): string {
  const plain = `${owner.label} ${owner.id}`
    .normalize("NFD")
    .replace(/[^\w .-]+/g, (other) => (/^\p{M}+$/u.test(other) ? "" : " "))
    .replace(/ +/g, " ")
    .trim();
  return plain.length > 80 ? plain.slice(-80).trim() : plain;
}

/**
 * The mod with a file of texts put into one element (only non-empty texts; the switches never change), whatever else the
 * file holds: `changed` counts the texts that differ from before, `refused` the new ones left out past their shape.
 * Throws when the text is not a file of texts, or is the file of another element.
 */
export function withTextsFileImported(document: ModDocument, id: string, file: string): { document: ModDocument; changed: number; refused: number } {
  const placement = document.placements.find((candidate) => candidate.id === id);
  if (placement === undefined) {
    throw new Error(`The mod has no element ${id}.`);
  }
  const imported = readTextsFile(file).get(id);
  if (imported === undefined) {
    throw new Error(`This file is not the one of ${placement.label} (${id}): each element has its own file, from its own Export texts.`);
  }
  if (placement.dialogue !== undefined) {
    const result = withTextsImported(placement.dialogue, imported);
    return { document: result.changed === 0 ? document : withPlacementDialogue(document, id, result.dialogue), changed: result.changed, refused: result.refused };
  }
  for (const kind of GAME_NAME_KINDS) {
    const name = placement[kind.field];
    if (name !== undefined) {
      const result = withGameNameImported(kind, name, imported);
      return { document: result.changed === 0 ? document : withPlacementName(document, id, kind, result.name), changed: result.changed, refused: result.refused };
    }
  }
  throw new Error(`${placement.label} has no texts yet.`);
}
