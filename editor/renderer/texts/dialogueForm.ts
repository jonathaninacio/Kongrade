/**
 * What a character says: how it talks, then each of its lines in the language shown.
 */

import { BALLOON_LINE_LENGTH } from "../../../core/bnzon/balloonLength.ts";
import type { TextsByLanguage } from "../../../core/bnzon/gameLanguages.ts";
import { makeElement, makeOption } from "../../../ui/makeElement.ts";
import { DEFAULT_SCENE_SHOT } from "../../viewer/blocks/cameras/sceneShot.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { withPlacementDialogue } from "../../viewer/document/placementSettings.ts";
import { newSceneShot } from "../../viewer/scripts/sceneOfScript.ts";
import { BANANA_NAME_SHAPE } from "../../viewer/texts/bananaName.ts";
import { withDialogueKind } from "../../viewer/texts/dialogue/changeDialogueKind.ts";
import { type DialogueKind, dialogueOffer } from "../../viewer/texts/dialogue/dialogueKinds.ts";
import {
  balloonLines,
  balloonText,
  CONVERSATION_SHAPE,
  DIALOGUE_LINES,
  isConversationLine,
  lineCondition,
  type LineKey,
  lineShape,
} from "../../viewer/texts/dialogue/dialogueLines.ts";
import { newDialogue, type NpcDialogue, withDialogueScene, withGivenBananaName, withLineText } from "../../viewer/texts/dialogue/npcDialogue.ts";
import { LANGUAGE_NAMES } from "../../viewer/texts/languages.ts";
import { changeMod } from "../create/changeMod.ts";
import { assetOfPlacement } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { menu, mutedText } from "../properties/controls.ts";
import { text } from "../strings.ts";
import { statusText } from "../window/pageElements.ts";
import { userSettings } from "../window/userSettings.ts";
import { sceneBlock } from "./dialogueScene.ts";
import { changeDialogue } from "./elementTexts.ts";
import { saidWhen } from "./saidWhen.ts";
import { conversationField, hintOf, lineField } from "./textField.ts";
import { textsOverview } from "./textsOverview.ts";

export interface DialogueForm {
  /** The menu of the ways to talk. */
  readonly type: HTMLElement;
  readonly lines: readonly HTMLElement[];
}

/** `ownKind` is how the character talks in the game. Null when the editor cannot change that. */
export function dialogueForm(placement: ModPlacement, dialogue: NpcDialogue, ownKind: DialogueKind | null): DialogueForm {
  return {
    type: typeRow(placement, dialogue, ownKind),
    lines: [
      mutedText(text.dialogue.kinds[dialogue.kind]),
      ...DIALOGUE_LINES[dialogue.kind].map((key) => lineBlock(placement, key, textsOf(dialogue, key))),
      ...(dialogue.kind === "banana" ? [givenBananaBlock(placement.id, dialogue)] : []),
      ...(dialogue.kind === "scene" ? [sceneBlock(placement.id, dialogue.scene ?? DEFAULT_SCENE_SHOT)] : []),
      mutedText(limitsHelp(dialogue.kind)),
      mutedText(text.dialogue.tokensHelp),
      ...allLanguages(dialogue),
    ],
  };
}

function textsOf(dialogue: NpcDialogue, key: LineKey): TextsByLanguage {
  return dialogue.lines.find((line) => line.key === key)?.texts ?? {};
}

function limitsHelp(kind: DialogueKind): string {
  const language = userSettings.dialogueLanguage;
  if (kind === "conversation" || kind === "scene" || kind === "banana") {
    return text.dialogue.conversationHelp(
      CONVERSATION_SHAPE.pages ?? 1,
      CONVERSATION_SHAPE.lines,
      CONVERSATION_SHAPE.length[language],
      LANGUAGE_NAMES[language],
    );
  }
  return text.dialogue.lengthHelp(BALLOON_LINE_LENGTH[language], LANGUAGE_NAMES[language]);
}

function allLanguages(dialogue: NpcDialogue): HTMLElement[] {
  const { lines, bananaName } = dialogue;
  return textsOverview([
    ...lines.map(({ key, texts }) => ({ title: text.dialogue.lines[key], texts, shape: lineShape(key) })),
    ...(bananaName === undefined ? [] : [{ title: text.dialogue.givenBanana, texts: bananaName, shape: BANANA_NAME_SHAPE }]),
  ]);
}

// ---------- How the character talks ----------

function typeRow(placement: ModPlacement, dialogue: NpcDialogue, ownKind: DialogueKind | null): HTMLElement {
  const words = text.dialogue;
  const choices = kindsFor(placement, dialogue, ownKind).map((kind) =>
    [kind, kind === ownKind ? words.ownKind(words.kindNames[kind]) : words.kindNames[kind]] as const);
  const kinds = menu(choices, dialogue.kind, (kind) => chooseKind(placement.id, dialogue, kind), "dialogue-language");
  kinds.title = words.typeHelp;
  return captionedType(kinds);
}

function captionedType(kinds: HTMLSelectElement): HTMLElement {
  const row = makeElement("label", "", "dialogue-language-row");
  row.append(makeElement("span", text.dialogue.type, "muted"), kinds);
  return row;
}

/** The ways to talk that this character can take. The one that it has now is always there. */
function kindsFor(placement: ModPlacement, { kind }: NpcDialogue, ownKind: DialogueKind | null): readonly DialogueKind[] {
  if (ownKind === null) {
    return ["banana"];
  }
  const offered = dialogueOffer(assetOfPlacement(placement), modState.modDocument?.kind ?? "sublayer")?.kinds ?? [];
  return [...new Set([...offered, kind])];
}

function chooseKind(id: string, dialogue: NpcDialogue, kind: DialogueKind): void {
  const words = text.dialogue;
  const { dialogue: made, dropped } = withDialogueKind(dialogue, kind);
  const isNewScene = made.kind === "scene" && dialogue.kind !== "scene";
  // A new scene shows the first Camera of the mod until the user chooses another one.
  changeMod((mod) => withPlacementDialogue(mod, id, isNewScene ? withDialogueScene(made, newSceneShot(mod)) : made));
  statusText.textContent = dropped === 0 ? words.kindChanged(words.kindNames[kind]) : words.kindDropped(words.kindNames[kind], dropped);
}

/** The menu of a character that talks in its own way, before any choice. It can only be asked to give a banana. */
export function firstTypeRow(id: string): HTMLElement {
  const words = text.dialogue;
  const kinds = makeElement("select", "", "dialogue-language");
  kinds.append(makeOption("", words.chooseType, true), makeOption("banana", words.kindNames.banana));
  kinds.value = "";
  kinds.title = words.typeHelp;
  kinds.addEventListener("change", () => {
    changeMod((mod) => withPlacementDialogue(mod, id, newDialogue("banana", {}, [])));
    statusText.textContent = words.kindChanged(words.kindNames.banana);
  });
  return captionedType(kinds);
}

// ---------- The lines ----------

/** A line: when the character says it, then its text. */
function lineBlock(placement: ModPlacement, key: LineKey, texts: TextsByLanguage): HTMLElement {
  const block = makeElement("div", "", "dialogue-line");
  const condition = lineCondition(key);
  block.append(
    makeElement("h3", text.dialogue.lines[key]),
    ...(condition === "switch" ? saidWhen(placement, key) : []),
    ...(condition === "hit" ? [mutedText(text.dialogue.onceHit)] : []),
    ...(isConversationLine(key) ? [conversationLine(placement.id, key, texts)] : balloonFields(placement.id, key, texts)),
  );
  return block;
}

function conversationLine(id: string, key: LineKey, texts: TextsByLanguage): HTMLElement {
  const language = userSettings.dialogueLanguage;
  return conversationField({
    value: texts[language] ?? "",
    hint: hintOf(texts),
    language,
    about: text.dialogue.lines[key],
    done: (value) => changeDialogue(id, (dialogue) => withLineText(dialogue, key, language, value)),
  });
}

/** The two lines of a balloon. Enter goes from the first to the second. */
function balloonFields(id: string, key: LineKey, texts: TextsByLanguage): HTMLElement[] {
  const { line1, line2 } = text.dialogue;
  const language = userSettings.dialogueLanguage;
  const limit = BALLOON_LINE_LENGTH[language];
  const [value1, value2] = balloonLines(texts[language] ?? "");
  const [hint1, hint2] = balloonLines(hintOf(texts));
  const done = (): void => changeDialogue(id, (dialogue) => withLineText(dialogue, key, language, balloonText(first.field.value, second.field.value)));
  const first = lineField({ value: value1, hint: hint1 === "" ? line1 : hint1, limit, about: line1, done });
  const second = lineField({ value: value2, hint: hint2 === "" ? line2 : hint2, limit, about: line2, done });
  first.field.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      second.field.focus();
    }
  });
  return [first.row, second.row];
}

/**
 * The name of the banana that the character gives. This banana comes with the character: it is not placed on the map.
 */
function givenBananaBlock(id: string, { bananaName = {} }: NpcDialogue): HTMLElement {
  const words = text.dialogue;
  const language = userSettings.dialogueLanguage;
  const hint = hintOf(bananaName);
  const { field, row } = lineField({
    value: bananaName[language] ?? "",
    hint: hint === "" ? words.nameTitle : hint,
    limit: BANANA_NAME_SHAPE.length[language],
    about: words.givenBanana,
    done: () => changeDialogue(id, (dialogue) => withGivenBananaName(dialogue, language, field.value)),
  });
  const block = makeElement("div", "", "dialogue-line");
  block.append(makeElement("h3", words.givenBanana), mutedText(words.givenBananaHelp), row);
  return block;
}
