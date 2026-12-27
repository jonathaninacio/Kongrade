/**
 * The texts of an element of a mod: what a character says, the name of a banana or of a checkpoint.
 */

import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { withPlacementDialogue, withPlacementName } from "../../viewer/document/placementSettings.ts";
import { type DialogueKind, dialogueKindOfAsset, dialogueOffer } from "../../viewer/texts/dialogue/dialogueKinds.ts";
import { newDialogue, type NpcDialogue } from "../../viewer/texts/dialogue/npcDialogue.ts";
import { type GameName, type GameNameKind, newGameName } from "../../viewer/texts/gameName.ts";
import { nameKindOfAsset } from "../../viewer/texts/gameNameKinds.ts";
import { setCreateInfoTab } from "../create/createTabs.ts";
import { assetOfPlacement } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { text } from "../strings.ts";
import { setModDocument } from "../window/actions.ts";
import { createDialogueTabButton, statusText } from "../window/pageElements.ts";
import { errorText } from "../window/statusLine.ts";
import { api } from "../window/viewerApi.ts";

/** The elements whose texts are being read from the game, so that none is asked twice. */
const dialoguesLoading = new Set<string>();

/**
 * How a character talks in the game. Null when the element does not talk, or in a way that the editor cannot change.
 */
export function dialogueKindOfPlacement(placement: ModPlacement): DialogueKind | null {
  const asset = assetOfPlacement(placement);
  return asset === undefined ? null : dialogueKindOfAsset(asset);
}

/**
 * Tells whether a character talks in a way of its own, as Cranky does. The editor cannot change its lines. It can only
 * make it give a banana.
 */
export function ownDialogueOffered(placement: ModPlacement): boolean {
  return modState.modDocument !== null && dialogueOffer(assetOfPlacement(placement), modState.modDocument.kind)?.own === null;
}

/** Which name an element has in the game: that of a banana or of a checkpoint. Null when it has none. */
export function nameKindOfPlacement(placement: ModPlacement): GameNameKind | null {
  return nameKindOfAsset(assetOfPlacement(placement));
}

/** Shows the button of the tab when the selected element has texts, and tells whether it has. */
export function updateDialogueTabButton(placement: ModPlacement | undefined): boolean {
  const named = placement !== undefined && nameKindOfPlacement(placement) !== null;
  const shown = placement !== undefined && (named || dialogueKindOfPlacement(placement) !== null || ownDialogueOffered(placement));
  createDialogueTabButton.hidden = !shown;
  createDialogueTabButton.textContent = named ? text.dialogue.nameTab : text.dialogueTab;
  if (!shown && modState.createInfoTab === "dialogue") {
    setCreateInfoTab(modState.selectedCopy === null ? "list" : "properties");
  }
  return shown;
}

/** Reads from the game what a character says, in all the languages, and gives it to the element. */
export function loadDialogue(placement: ModPlacement, kind: DialogueKind): void {
  const asset = assetOfPlacement(placement);
  if (asset === undefined || dialoguesLoading.has(placement.id)) {
    return;
  }
  dialoguesLoading.add(placement.id);
  void api
    .npcTexts(asset.stage, asset.element.id)
    .then((texts) => {
      if (modState.modDocument !== null &&
        modState.modDocument.placements.some((candidate) => candidate.id === placement.id && candidate.dialogue === undefined)) {
        setModDocument(withPlacementDialogue(modState.modDocument, placement.id, newDialogue(kind, texts, asset.element.links)));
      }
    })
    .catch((error: unknown) => {
      statusText.textContent = errorText(error);
    })
    .finally(() => dialoguesLoading.delete(placement.id));
}

/** Reads from the game the name of a banana or of a checkpoint, in all the languages, and gives it to the element. */
export function loadName(placement: ModPlacement, kind: GameNameKind): void {
  const asset = assetOfPlacement(placement);
  if (asset === undefined || dialoguesLoading.has(placement.id)) {
    return;
  }
  dialoguesLoading.add(placement.id);
  void api
    .gameNameTexts(asset.stage, asset.element.id, kind.field)
    .then((texts) => {
      if (modState.modDocument !== null &&
        modState.modDocument.placements.some((candidate) => candidate.id === placement.id && candidate[kind.field] === undefined)) {
        setModDocument(withPlacementName(modState.modDocument, placement.id, kind, newGameName(kind, texts)));
      }
    })
    .catch((error: unknown) => {
      statusText.textContent = errorText(error);
    })
    .finally(() => dialoguesLoading.delete(placement.id));
}

/** Changes what a character says. */
export function changeDialogue(id: string, change: (dialogue: NpcDialogue) => NpcDialogue): void {
  const dialogue = modState.modDocument?.placements.find((candidate) => candidate.id === id)?.dialogue;
  if (modState.modDocument !== null && dialogue !== undefined) {
    setModDocument(withPlacementDialogue(modState.modDocument, id, change(dialogue)));
  }
}

/** Changes the name of a banana or of a checkpoint. */
export function changeName(id: string, kind: GameNameKind, change: (name: GameName) => GameName): void {
  const name = modState.modDocument?.placements.find((candidate) => candidate.id === id)?.[kind.field];
  if (modState.modDocument !== null && name !== undefined) {
    setModDocument(withPlacementName(modState.modDocument, id, kind, change(name)));
  }
}
