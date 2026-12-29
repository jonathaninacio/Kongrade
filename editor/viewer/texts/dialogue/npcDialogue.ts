/**
 * What a character of a mod says.
 */

import type { GameLanguage, TextsByLanguage } from "../../../../core/bnzon/gameLanguages.ts";
import { DEFAULT_SCENE_SHOT, type SceneShot } from "../../blocks/cameras/sceneShot.ts";
import type { TextsOfGame } from "../../characters/textsOfGame.ts";
import type { SceneLink } from "../../gameMap/mapTypes.ts";
import { textsFrom, withLanguageText } from "../languageTexts.ts";
import { withPageBreaks } from "../textShape.ts";
import type { DialogueKind } from "./dialogueKinds.ts";
import { DIALOGUE_LINES, isConversationLine, type LineKey } from "./dialogueLines.ts";

/** A switch of the mod, by its id, or a saved switch of the game, by its Id. */
export type SwitchRef = {
  readonly kind: "mod" | "game";
  readonly id: string;
};

export type DialogueLine = {
  readonly key: LineKey;
  readonly texts: TextsByLanguage;
  /**
   * The switch that makes the character say the line. Null when there is none: a line that waits for a switch is then
   * never said.
   */
  readonly switch: SwitchRef | null;
};

export type NpcDialogue = {
  readonly kind: DialogueKind;
  readonly lines: readonly DialogueLine[];
  /** The name of the banana that the character gives. */
  readonly bananaName?: TextsByLanguage;
  readonly scene?: SceneShot;
};

/**
 * The kind of a switch that the game keeps in the save of the player. The other ones belong to their map, so they mean
 * nothing in a mod.
 */
const SAVED_SWITCH = "StageSwitchSave";

/**
 * The links of a character that make it say another line. The game has several names for the same link. With two
 * switches, the "high" line follows the link without a number.
 */
const FIRST_SWITCH_LINKS = ["NewSwitchEventChangeSave", "NewSwitchEventChange"] as const;
const SECOND_SWITCH_LINKS = ["NewSwitchEventChange2Save", "NewSwitchEventChange2"] as const;
const OLD_SWITCH_LINKS = ["SwitchEventChangeSave", "SwitchEventChange"] as const;
const SWITCH_LINKS: Readonly<Partial<Record<LineKey, readonly string[]>>> = {
  TalkBalloon_SwitchOn: [...FIRST_SWITCH_LINKS, ...OLD_SWITCH_LINKS],
  TalkBalloon_SwitchLow: SECOND_SWITCH_LINKS,
  TalkBalloon_SwitchHigh: FIRST_SWITCH_LINKS,
  TalkMessage_SwitchOn: [...OLD_SWITCH_LINKS, ...FIRST_SWITCH_LINKS],
};

/** The dialogue of a new copy of a character: it says what the character says in the game. */
export function newDialogue(kind: DialogueKind, gameTexts: TextsOfGame, links: readonly Pick<SceneLink, "name" | "targetId" | "targetUnit">[]): NpcDialogue {
  const lines = DIALOGUE_LINES[kind].map((key): DialogueLine => {
    const texts = textsFrom((language) => {
      const text = gameTexts[language]?.[key];
      return text !== undefined && isConversationLine(key) ? withPageBreaks(text) : text;
    });
    const link = links.find(({ name, targetUnit }) => SWITCH_LINKS[key]?.includes(name) === true && targetUnit === SAVED_SWITCH);
    return { key, texts, switch: link === undefined ? null : { kind: "game", id: link.targetId } };
  });
  return dialogueOfKind(kind, lines);
}

/** A dialogue with the parts that only its kind has: the name of the banana, or the scene. */
export function dialogueOfKind(kind: DialogueKind, lines: readonly DialogueLine[]): NpcDialogue {
  switch (kind) {
    case "banana":
      return { kind, bananaName: {}, lines };
    case "scene":
      return { kind, scene: DEFAULT_SCENE_SHOT, lines };
    default:
      return { kind, lines };
  }
}

/** The dialogue with no text in any language. */
export function withoutTexts(dialogue: NpcDialogue): NpcDialogue {
  const lines = dialogue.lines.map((line) => ({ ...line, texts: {} }));
  return dialogue.bananaName === undefined ? { ...dialogue, lines } : { ...dialogue, lines, bananaName: {} };
}

export function withLineText(dialogue: NpcDialogue, key: LineKey, language: GameLanguage, text: string): NpcDialogue {
  return { ...dialogue, lines: dialogue.lines.map((line) => (line.key === key ? { ...line, texts: withLanguageText(line.texts, language, text) } : line)) };
}

export function withGivenBananaName(dialogue: NpcDialogue, language: GameLanguage, name: string): NpcDialogue {
  return { ...dialogue, bananaName: withLanguageText(dialogue.bananaName ?? {}, language, name) };
}

/** Only a dialogue that shows a scene changes. */
export function withDialogueScene(dialogue: NpcDialogue, scene: SceneShot): NpcDialogue {
  return dialogue.kind === "scene" ? { ...dialogue, scene } : dialogue;
}
