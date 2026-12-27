/**
 * The texts of an element in a file, to translate them elsewhere: exported, read back, or all taken away.
 */

import { askConfirm } from "../../../ui/confirmDialog.ts";
import { withoutTexts } from "../../viewer/texts/dialogue/npcDialogue.ts";
import { elementTexts, textsFileName, withTextsFileImported } from "../../viewer/texts/elementTexts.ts";
import { GAME_NAME_KINDS } from "../../viewer/texts/gameNameKinds.ts";
import { textsFileExport } from "../../viewer/texts/textsFile/textsFileExport.ts";
import { modState } from "../create/modState.ts";
import { text } from "../strings.ts";
import { setModDocument } from "../window/actions.ts";
import { statusText } from "../window/pageElements.ts";
import { errorText } from "../window/statusLine.ts";
import { userSettings } from "../window/userSettings.ts";
import { api } from "../window/viewerApi.ts";
import { changeDialogue, changeName } from "./elementTexts.ts";

/** Takes away all the texts of an element, in all the languages, once the user has said yes. */
export function clearAllTexts(id: string): void {
  const placement = modState.modDocument?.placements.find((candidate) => candidate.id === id);
  if (placement === undefined || (placement.dialogue === undefined && GAME_NAME_KINDS.every((kind) => placement[kind.field] === undefined))) {
    return;
  }
  askConfirm(
    {
      title: text.dialogue.clearAllTitle,
      message: text.dialogue.clearAllMessage(placement.label),
      confirm: text.dialogue.clearAllConfirm,
      cancel: text.cancel,
      danger: true,
    },
    (yes) => {
      if (yes) {
        changeDialogue(id, withoutTexts);
        for (const kind of GAME_NAME_KINDS) {
          changeName(id, kind, () => ({ texts: {} }));
        }
        statusText.textContent = text.dialogue.cleared(placement.label);
      }
    },
  );
}

/** Writes the texts of an element to a file that the user chooses. A language without a text has an empty one. */
export function exportTexts(id: string): void {
  const owner = modState.modDocument === null ? null : elementTexts(modState.modDocument, id);
  if (owner === null) {
    statusText.textContent = text.dialogue.nothingToExport;
    return;
  }
  void api
    .exportTexts(textsFileExport(owner, userSettings.dialogueLanguage), textsFileName(owner))
    .then((written) => {
      if (written) {
        statusText.textContent = text.dialogue.exported(owner.label);
      }
    })
    .catch((error: unknown) => {
      statusText.textContent = errorText(error);
    });
}

/** Gives to an element the texts of a file that the user chooses. No other element changes. */
export function importTexts(id: string): void {
  void api
    .importTexts()
    .then((file) => {
      if (file === null || modState.modDocument === null) {
        return;
      }
      const { document, changed, refused } = withTextsFileImported(modState.modDocument, id, file);
      setModDocument(document);
      statusText.textContent = text.dialogue.imported(changed, refused);
    })
    .catch((error: unknown) => {
      statusText.textContent = errorText(error);
    });
}
