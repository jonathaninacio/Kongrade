/**
 * The name of a banana or of a checkpoint, in the language shown.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { type GameNameKind, withGameNameText } from "../../viewer/texts/gameName.ts";
import { LANGUAGE_NAMES } from "../../viewer/texts/languages.ts";
import { mutedText } from "../properties/controls.ts";
import { text } from "../strings.ts";
import { userSettings } from "../window/userSettings.ts";
import { changeName, loadName } from "./elementTexts.ts";
import { hintOf, lineField } from "./textField.ts";
import { textsOverview } from "./textsOverview.ts";

export function nameForm(placement: ModPlacement, kind: GameNameKind): HTMLElement[] {
  const words = text.dialogue.names[kind.field];
  const name = placement[kind.field];
  if (name === undefined) {
    loadName(placement, kind);
    return [mutedText(words.loading)];
  }
  const { nameTitle, tokensHelp } = text.dialogue;
  const language = userSettings.dialogueLanguage;
  const limit = kind.shape.length[language];
  const hint = hintOf(name.texts);
  const { field, row } = lineField({
    value: name.texts[language] ?? "",
    hint: hint === "" ? nameTitle : hint,
    limit,
    about: nameTitle,
    done: () => changeName(placement.id, kind, (current) => withGameNameText(current, language, field.value)),
  });
  const block = makeElement("div", "", "dialogue-line");
  block.append(makeElement("h3", nameTitle), mutedText(words.help), row);
  return [
    block,
    mutedText(words.lengthHelp(limit, LANGUAGE_NAMES[language])),
    mutedText(tokensHelp),
    ...textsOverview([{ title: nameTitle, texts: name.texts, shape: kind.shape }]),
  ];
}
