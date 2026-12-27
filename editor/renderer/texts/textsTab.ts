/**
 * The tab for the texts of the selected element: "Dialogue" for a character, "Name" for a banana or a checkpoint.
 */

import { GAME_LANGUAGES } from "../../../core/bnzon/gameLanguages.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { LANGUAGE_NAMES } from "../../viewer/texts/languages.ts";
import { selectedPlacement } from "../create/modElements.ts";
import { menu, mutedText } from "../properties/controls.ts";
import { text } from "../strings.ts";
import { createDialogue } from "../window/pageElements.ts";
import { userSettings } from "../window/userSettings.ts";
import { dialogueForm, firstTypeRow } from "./dialogueForm.ts";
import { dialogueKindOfPlacement, loadDialogue, nameKindOfPlacement, ownDialogueOffered, updateDialogueTabButton } from "./elementTexts.ts";
import { nameForm } from "./nameForm.ts";
import { clearAllTexts, exportTexts, importTexts } from "./textsFile.ts";

/** Fills the tab again. */
export function showDialogue(): void {
  const placement = selectedPlacement();
  const hasTexts = updateDialogueTabButton(placement);
  createDialogue.replaceChildren(...(hasTexts && placement !== undefined ? tabOf(placement) : []));
}

function tabOf(placement: ModPlacement): HTMLElement[] {
  const title = makeElement("h2", placement.label);
  const named = nameKindOfPlacement(placement);
  if (named !== null) {
    return [fileButtons(placement.id), title, languageRow(), ...nameForm(placement, named)];
  }
  const kind = dialogueKindOfPlacement(placement);
  const { dialogue } = placement;
  // Some characters of the game talk in a way that the editor cannot change. They can only be asked to give a banana.
  const talksItsOwnWay = kind === null && ownDialogueOffered(placement);
  if (dialogue === undefined && talksItsOwnWay) {
    return [title, firstTypeRow(placement.id)];
  }
  if (dialogue === undefined || (kind === null && !talksItsOwnWay)) {
    if (kind !== null) {
      loadDialogue(placement, kind);
    }
    return [fileButtons(placement.id), title, languageRow(), mutedText(text.dialogue.loading)];
  }
  const { type, lines } = dialogueForm(placement, dialogue, kind);
  return [fileButtons(placement.id), title, type, languageRow(), ...lines];
}

/** Export, Import and "Clear all", for the texts of this element only. */
function fileButtons(id: string): HTMLElement {
  const words = text.dialogue;
  const tools = makeElement("div", "", "dialogue-tools");
  tools.append(
    fileButton(words.export, words.exportHelp, () => exportTexts(id)),
    fileButton(words.import, words.importHelp, () => importTexts(id)),
    fileButton(words.clearAll, words.clearAllHelp, () => clearAllTexts(id)),
  );
  return tools;
}

function fileButton(name: string, help: string, run: () => void): HTMLButtonElement {
  const button = makeElement("button", name);
  button.type = "button";
  button.title = help;
  button.addEventListener("click", run);
  return button;
}

/** The language of the texts shown. */
function languageRow(): HTMLElement {
  const languages = GAME_LANGUAGES.map((language) => [language, LANGUAGE_NAMES[language]] as const);
  const choose = (language: (typeof GAME_LANGUAGES)[number]): void => {
    userSettings.dialogueLanguage = language;
    showDialogue();
  };
  const row = makeElement("label", "", "dialogue-language-row");
  row.append(makeElement("span", text.dialogue.language, "muted"), menu(languages, userSettings.dialogueLanguage, choose, "dialogue-language"));
  return row;
}
