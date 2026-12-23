/**
 * An NPC's dialogue in a mod: the lines its kind of conversation has, each in every language of
 * the game, and for the lines that change, the switch that changes them. Plain data, without dependencies: the window
 * and the tests use it. The texts themselves (languages, tokens, the file of texts) are editor/viewer/gameTexts.ts's.
 *
 * A copy of a game NPC that talks may also give a banana: the patcher makes its dialogue, settings
 * and actor on the player's computer (core/patcher/bananaDialogue.ts); the Dialogue tab gives its three lines and the
 * banana's name.
 *
 * The simple balloons (the "SimpleBalloon_…" conversations, about 1,000 of the game's 1,797 NPCs):
 *   - one balloon: "TalkBalloon", then "TalkBalloon_SwitchOn" once its switch is on;
 *   - two balloons: "TalkBalloon", "TalkBalloon_SwitchLow" (first switch), "TalkBalloon_SwitchHigh" (second switch);
 *   - three balloons: "TalkBalloon", "TalkBalloon_BreakOn" (when: unknown), "TalkBalloon_SwitchOn".
 *
 * A balloon has 1 or 2 lines (a line break between them), each at most BALLOON_LINE_LENGTH[language] characters, the
 * tokens not counted: the longest lines of the game's own balloons in that language (read from all
 * of them; the true limit is the balloon's width in pixels, which the characters only approach).
 */

import {
  BALLOON_LINE_LENGTH as PATCH_BALLOON_LINE_LENGTH,
  CONVERSATION_LINE_LENGTH,
  CONVERSATION_PAGE_LINES,
  CONVERSATION_PAGES_MAX,
} from "../../core/bnzon/balloonLength.ts";
import type { CatalogueAsset } from "./assetCatalogue.ts";
import { OWN_DIALOGUE_ACTOR } from "../../core/bnzon/bananaGivers.ts";
import { BANANA_NAME_SHAPE } from "./bananaName.ts";
import { DEFAULT_SCENE_SHOT, readSceneShot, type SceneShot } from "./sceneShot.ts";
import {
  GAME_LANGUAGES,
  fitsShape,
  importedInto,
  pagesFromTokens,
  readLanguageTexts,
  withLanguageText,
  type GameLanguage,
  type LanguageTexts,
  type TextOwner,
  type TextShape,
} from "./gameTexts.ts";

/**
 * The dialogues an NPC of the mod may have: simple balloons (one, two or three), a conversation (DK talks to the NPC,
 * who turns to the camera: pages of text on the screen; proven in game), a conversation that then
 * shows a scene while its script plays ("scene"), or one in which it gives a banana ("banana"),
 * both proven in game.
 */
export const DIALOGUE_KINDS = ["balloon", "balloon2", "balloon3", "conversation", "scene", "banana"] as const;
export type DialogueKind = (typeof DIALOGUE_KINDS)[number];

/**
 * The event file of each kind (the NPC's "EventFileParamPath": how it talks). None for a banana giver and a scene: the
 * patcher makes their own and names it (core/patcher/bananaParameterFile.ts, core/patcher/sceneDialogue.ts).
 */
export const DIALOGUE_EVENT_FILES: Readonly<Record<DialogueKind, string | null>> = {
  balloon: "SimpleBalloon_Balloon",
  balloon2: "SimpleBalloon_2Balloon",
  balloon3: "SimpleBalloon_3Balloon",
  conversation: "SimpleLookCameraTalk_LookCameraTalk",
  scene: null,
  banana: null,
};

/**
 * The kinds an NPC may be given (the Dialogue tab's Type), its own first: one balloon and a conversation for any NPC
 * that talks; two or three balloons only for an NPC made so (their switches and the "break" come with it); "Shows a
 * scene" when `sceneOffered` (canShowScene); "Gives a banana" when `bananaOffered` (canGiveBanana, and a sublayer: its
 * banana is one of its floor's).
 */
export function dialogueKindsFor(own: DialogueKind, bananaOffered = false, sceneOffered = false): DialogueKind[] {
  return [...new Set<DialogueKind>([own, "balloon", "conversation", ...(sceneOffered ? (["scene"] as const) : []), ...(bananaOffered ? (["banana"] as const) : [])])];
}

/**
 * True when a copy of a game NPC (its actor and class) can give a banana: any NPC that talks (it has a dialogue the
 * editor knows), but those that play their own dialogue (Grumpy).
 */
export function canGiveBanana(unitName: string, className: string): boolean {
  return !OWN_DIALOGUE_ACTOR.test(unitName) && !OWN_DIALOGUE_ACTOR.test(className);
}

/** True when a copy of a game NPC can show a scene: the same NPCs, for the same reason (the patcher makes its dialogue). */
export const canShowScene = canGiveBanana;

/** The kind of an NPC's conversation, from its "EventFileParamPath"; null for the kinds not handled yet. */
export function dialogueKindOf(eventPath: unknown): DialogueKind | null {
  switch (eventPath) {
    case "SimpleBalloon_Balloon":
      return "balloon";
    case "SimpleBalloon_2Balloon":
      return "balloon2";
    case "SimpleBalloon_3Balloon":
      return "balloon3";
    case "SimpleLookCameraTalk_LookCameraTalk":
      return "conversation";
    default:
      return null;
  }
}

/**
 * The kind of conversation a copy of an NPC starts with: its own, or one balloon for a character of the "NPCs" category
 * (editor/viewer/gameNpcList.ts) that talks its own way in the game: without the game's links, our dialogue takes the
 * place of its own. Null: a kind not handled.
 */
export function dialogueKindOfAsset(asset: Pick<CatalogueAsset, "element" | "leftOutLinks">): DialogueKind | null {
  if (!asset.element.className.startsWith("Npc")) {
    return null;
  }
  return dialogueKindOf(asset.element.fields["EventFileParamPath"]) ?? (asset.leftOutLinks === undefined ? null : "balloon");
}

export type LineKey =
  | "TalkBalloon"
  | "TalkBalloon_SwitchOn"
  | "TalkBalloon_SwitchLow"
  | "TalkBalloon_SwitchHigh"
  | "TalkBalloon_BreakOn"
  | "TalkMessage"
  | "TalkMessage_SwitchOn"
  | "BananaOffer"
  | "BananaGiving"
  | "BananaAlreadyGiven";

/** The lines of each kind, in order (each a message labelled "<NPC Id>_<key>"). */
export const DIALOGUE_LINES: Readonly<Record<DialogueKind, readonly LineKey[]>> = {
  balloon: ["TalkBalloon", "TalkBalloon_SwitchOn"],
  balloon2: ["TalkBalloon", "TalkBalloon_SwitchLow", "TalkBalloon_SwitchHigh"],
  balloon3: ["TalkBalloon", "TalkBalloon_BreakOn", "TalkBalloon_SwitchOn"],
  conversation: ["TalkMessage", "TalkMessage_SwitchOn"],
  // The same lines; then the view goes to its camera.
  scene: ["TalkMessage", "TalkMessage_SwitchOn"],
  // A banana giver: its offer, the line it says as it gives the banana, the one once DK has it (the patch's "line",
  // "afterSwitch" and "thirdLine").
  banana: ["BananaOffer", "BananaGiving", "BananaAlreadyGiven"],
};

/** The lines of a banana giver: the game says them, no switch. */
const BANANA_LINES: readonly LineKey[] = DIALOGUE_LINES.banana;

/** True for a conversation's lines (pages on the screen), false for a balloon's. */
export function isConversationLine(key: LineKey): boolean {
  return key.startsWith("TalkMessage") || BANANA_LINES.includes(key);
}

/**
 * When a line is said: at first, once its switch is on, or once DK has hit the NPC ("BreakOn", seen in game). A banana giver's
 * lines are said as the game says (no switch to choose): "always".
 */
export function lineCondition(key: LineKey): "always" | "switch" | "unknown" {
  return key === "TalkBalloon" || key === "TalkMessage" || BANANA_LINES.includes(key) ? "always" : key === "TalkBalloon_BreakOn" ? "unknown" : "switch";
}

/**
 * A switch a line listens to: one of the mod's own (by its id), or one of the game's saved switches (by its Id only:
 * the game's comment on it is not kept; the editor explains it from what it does, editor/viewer/gameSwitchExplanation.ts).
 */
export type SwitchRef = { readonly kind: "mod"; readonly id: string } | { readonly kind: "game"; readonly id: string };

export interface DialogueLine {
  readonly key: LineKey;
  /** The line in each language (a language without its text: empty, to fill). */
  readonly texts: LanguageTexts;
  /** For a line that changes with a switch: its switch (null: none chosen, the line is not said). */
  readonly switch: SwitchRef | null;
}

export interface NpcDialogue {
  readonly kind: DialogueKind;
  readonly lines: readonly DialogueLine[];
  /** A banana giver's banana: its name in each language (the game's banana collection shows it). Only for "banana". */
  readonly bananaName?: LanguageTexts;
  /** What a conversation that shows a scene shows, and for how long. Only for "scene". */
  readonly scene?: SceneShot;
}

/** A link of the captured NPC, as much as the dialogue needs. */
export interface DialogueLink {
  readonly name: string;
  readonly targetId: string;
  readonly targetLabel: string;
  readonly targetUnit: string;
}

/** The links that change a line, by line (the "Save" variants read a saved switch; the old names do the same). */
const SWITCH_LINKS: Readonly<Record<LineKey, readonly string[]>> = {
  TalkBalloon: [],
  TalkBalloon_SwitchOn: ["NewSwitchEventChangeSave", "NewSwitchEventChange", "SwitchEventChangeSave", "SwitchEventChange"],
  TalkBalloon_SwitchLow: ["NewSwitchEventChangeSave", "NewSwitchEventChange"],
  TalkBalloon_SwitchHigh: ["NewSwitchEventChange2Save", "NewSwitchEventChange2"],
  TalkBalloon_BreakOn: [],
  TalkMessage: [],
  TalkMessage_SwitchOn: ["SwitchEventChangeSave", "SwitchEventChange", "NewSwitchEventChangeSave", "NewSwitchEventChange"],
  BananaOffer: [],
  BananaGiving: [],
  BananaAlreadyGiven: [],
};

/**
 * A new dialogue for a copy of a game NPC: its lines with the game's texts (`gameTexts`: by language, by line key), and
 * for each line that changes, the game switch the NPC listened to (when it was a saved one: a map's own switch means
 * nothing in a mod).
 */
export function newDialogue(
  kind: DialogueKind,
  gameTexts: Readonly<Partial<Record<GameLanguage, Readonly<Record<string, string>>>>>,
  links: readonly DialogueLink[],
): NpcDialogue {
  return {
    kind,
    ...(kind === "banana" ? { bananaName: {} } : {}),
    ...(kind === "scene" ? { scene: DEFAULT_SCENE_SHOT } : {}),
    lines: DIALOGUE_LINES[kind].map((key) => {
      const texts: Partial<Record<GameLanguage, string>> = {};
      for (const language of GAME_LANGUAGES) {
        const found = gameTexts[language]?.[key];
        if (found !== undefined) {
          // A conversation's pages as the editor holds them (an empty line between two).
          texts[language] = isConversationLine(key) ? pagesFromTokens(found) : found;
        }
      }
      const link = links.find((candidate) => SWITCH_LINKS[key].includes(candidate.name) && candidate.targetUnit === "StageSwitchSave");
      return { key, texts, switch: link === undefined ? null : { kind: "game", id: link.targetId } };
    }),
  };
}

/** The dialogue with every line emptied, in every language ("Clear all"), and a banana giver's banana name; the switches stay. */
export function withoutTexts(dialogue: NpcDialogue): NpcDialogue {
  return { ...dialogue, lines: dialogue.lines.map((line) => ({ ...line, texts: {} })), ...(dialogue.bananaName === undefined ? {} : { bananaName: {} }) };
}

/** A banana giver's dialogue with its banana's name changed in one language (an empty text removes it). */
export function withGivenBananaName(dialogue: NpcDialogue, language: GameLanguage, value: string): NpcDialogue {
  return { ...dialogue, bananaName: withLanguageText(dialogue.bananaName ?? {}, language, value) };
}

/** The dialogue of an NPC that shows a scene, with what it shows changed (another kind stays as it is). */
export function withDialogueScene(dialogue: NpcDialogue, scene: SceneShot): NpcDialogue {
  return dialogue.kind === "scene" ? { ...dialogue, scene } : dialogue;
}

/** The dialogue with one line's text changed in one language (an empty text removes it). */
export function withLineText(dialogue: NpcDialogue, key: LineKey, language: GameLanguage, value: string): NpcDialogue {
  return { ...dialogue, lines: dialogue.lines.map((line) => (line.key === key ? { ...line, texts: withLanguageText(line.texts, language, value) } : line)) };
}

/** The dialogue with the switch of one line changed (null: none). */
export function withLineSwitch(dialogue: NpcDialogue, key: LineKey, chosen: SwitchRef | null): NpcDialogue {
  return { ...dialogue, lines: dialogue.lines.map((line) => (line.key === key ? { ...line, switch: chosen } : line)) };
}

// ---------- the size of a balloon ----------

/** The lines of a balloon, at most (none of the game's balloons has more, in any language). */
export const BALLOON_LINES_MAX = 2;

/** The characters a balloon's line holds, at most, by language: the patcher's own (core/bnzon/bnzonTypes.ts). */
export const BALLOON_LINE_LENGTH: Readonly<Record<GameLanguage, number>> = PATCH_BALLOON_LINE_LENGTH;

export const BALLOON_SHAPE: TextShape = { lines: BALLOON_LINES_MAX, length: BALLOON_LINE_LENGTH };

/** A conversation: pages of a few lines (core/bnzon/balloonLength.ts, the game's own longest). */
export const CONVERSATION_SHAPE: TextShape = { lines: CONVERSATION_PAGE_LINES, length: CONVERSATION_LINE_LENGTH, pages: CONVERSATION_PAGES_MAX };

/** The shape of a line of a dialogue. */
export function lineShape(key: LineKey): TextShape {
  return isConversationLine(key) ? CONVERSATION_SHAPE : BALLOON_SHAPE;
}

/**
 * The lines in the same place in each kind: the first (a banana giver's offer too), and the one after a switch. A line
 * of another kind takes the texts of the line in its place.
 */
const SAME_PLACES: readonly (readonly LineKey[])[] = [
  ["TalkBalloon", "TalkMessage", "BananaOffer"],
  ["TalkBalloon_SwitchOn", "TalkMessage_SwitchOn"],
];

function samePlace(one: LineKey, other: LineKey): boolean {
  return SAME_PLACES.some((place) => place.includes(one) && place.includes(other));
}

/**
 * The dialogue made another kind (the Dialogue tab's Type): each line keeps the texts and switch of the line in the
 * same place (the first, the one after a switch); a text that does not have the new line's shape (a conversation's long
 * page in a balloon) is left out and counted. A banana giver's lines take no switch; its banana's names, gone with the
 * kind, are counted too.
 */
export function withDialogueKind(dialogue: NpcDialogue, kind: DialogueKind): { dialogue: NpcDialogue; dropped: number } {
  if (kind === dialogue.kind) {
    return { dialogue, dropped: 0 };
  }
  let dropped = 0;
  const lines = DIALOGUE_LINES[kind].map((key): DialogueLine => {
    const before = dialogue.lines.find((line) => line.key === key) ?? dialogue.lines.find((line) => samePlace(line.key, key));
    const texts: Partial<Record<GameLanguage, string>> = {};
    for (const language of GAME_LANGUAGES) {
      const value = before?.texts[language];
      if (value === undefined || value === "") {
        continue;
      }
      if (fitsShape(value, language, lineShape(key))) {
        texts[language] = value;
      } else {
        dropped++;
      }
    }
    return { key, texts, switch: lineCondition(key) === "always" ? null : (before?.switch ?? null) };
  });
  if (kind !== "banana") {
    dropped += Object.values(dialogue.bananaName ?? {}).filter((name) => name !== undefined && name !== "").length;
  }
  return { dialogue: { kind, lines, ...(kind === "banana" ? { bananaName: {} } : {}), ...(kind === "scene" ? { scene: DEFAULT_SCENE_SHOT } : {}) }, dropped };
}

/** A balloon's text as its two lines (the second empty for a one-line balloon; any further line joins the second). */
export function balloonLines(text: string): [string, string] {
  const [first = "", ...rest] = text.split("\n");
  return [first, rest.join(" ")];
}

/** A balloon's text from its two lines (a lone second line moves up). */
export function balloonText(first: string, second: string): string {
  return first === "" ? second : second === "" ? first : `${first}\n${second}`;
}

/** True when a text fits a balloon in a language: at most BALLOON_LINES_MAX lines of its BALLOON_LINE_LENGTH. */
export function fitsBalloon(text: string, language: GameLanguage): boolean {
  return fitsShape(text, language, BALLOON_SHAPE);
}

// ---------- in the file of texts (editor/viewer/gameTexts.ts) ----------

/** What the file says of when a line shows. */
const LINE_WHEN: Readonly<Record<"always" | "switch" | "unknown", string>> = {
  always: "shown at first",
  switch: "shown once its switch is on",
  unknown: "shown when: unknown",
};

/** What the file says of a banana giver's lines, and of its banana's name (its key in the file: GIVEN_BANANA_NAME_KEY). */
const BANANA_ABOUT: Readonly<Partial<Record<LineKey, string>>> = {
  BananaOffer: "said when DK talks to the NPC, who offers him its banana",
  BananaGiving: "said as the NPC gives its banana",
  BananaAlreadyGiven: "said once DK has the NPC's banana",
};
export const GIVEN_BANANA_NAME_KEY = "BananaName";
const GIVEN_BANANA_NAME_ABOUT = "the name of the banana the NPC gives, as the game's banana collection shows it";

/** An NPC's dialogue as the file of texts shows it (a banana giver's banana name after its lines). */
export function dialogueOwner(id: string, label: string, dialogue: NpcDialogue): TextOwner {
  return {
    kind: "NPC",
    id,
    label,
    texts: [
      ...dialogue.lines.map((line) => ({ key: line.key, about: BANANA_ABOUT[line.key] ?? LINE_WHEN[lineCondition(line.key)], shape: lineShape(line.key), texts: line.texts })),
      ...(dialogue.bananaName === undefined ? [] : [{ key: GIVEN_BANANA_NAME_KEY, about: GIVEN_BANANA_NAME_ABOUT, shape: BANANA_NAME_SHAPE, texts: dialogue.bananaName }]),
    ],
  };
}

/**
 * A dialogue with the texts of an imported file put in (only its own lines, only non-empty texts; the switches never
 * change); `changed` counts the texts that differ from before, `refused` the new ones left out because they do not fit
 * a balloon (more than 2 lines, or a line too long for its language).
 */
export function withTextsImported(
  dialogue: NpcDialogue,
  imported: ReadonlyMap<string, Partial<Record<GameLanguage, string>>> | undefined,
): { dialogue: NpcDialogue; changed: number; refused: number } {
  let changed = 0;
  let refused = 0;
  const lines = dialogue.lines.map((line) => {
    const result = importedInto(line.texts, imported?.get(line.key), lineShape(line.key));
    changed += result.changed;
    refused += result.refused;
    return result.changed === 0 ? line : { ...line, texts: result.texts };
  });
  let bananaName = dialogue.bananaName;
  if (bananaName !== undefined) {
    const result = importedInto(bananaName, imported?.get(GIVEN_BANANA_NAME_KEY), BANANA_NAME_SHAPE);
    changed += result.changed;
    refused += result.refused;
    bananaName = result.texts;
  }
  return { dialogue: changed === 0 ? dialogue : { ...dialogue, lines, ...(bananaName === undefined ? {} : { bananaName }) }, changed, refused };
}

// ---------- reading (a session file is outside data: everything is checked) ----------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readSwitchRef(value: unknown, where: string): SwitchRef | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (!isRecord(value) || typeof value["id"] !== "string" || value["id"] === "" || value["id"].length > 64) {
    throw new Error(`${where} must be a switch, or null.`);
  }
  if (value["kind"] === "mod") {
    return { kind: "mod", id: value["id"] };
  }
  // Sessions saved before 2026-12-03 also hold the game's comment ("label"): read, then left out.
  if (value["kind"] === "game") {
    return { kind: "game", id: value["id"] };
  }
  throw new Error(`${where}.kind must be "mod" or "game".`);
}

/** An NPC's dialogue from parsed JSON (a session file); throws with the faulty field's path. */
export function readDialogue(value: unknown, where: string): NpcDialogue {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  const kind = DIALOGUE_KINDS.find((candidate) => candidate === value["kind"]);
  if (kind === undefined) {
    throw new Error(`${where}.kind must be one of ${DIALOGUE_KINDS.join(", ")}.`);
  }
  const lines = value["lines"];
  if (!Array.isArray(lines)) {
    throw new Error(`${where}.lines must be a list.`);
  }
  return {
    kind,
    ...(kind === "banana" ? { bananaName: readLanguageTexts(value["bananaName"]) } : {}),
    ...(kind === "scene" ? { scene: value["scene"] === undefined ? DEFAULT_SCENE_SHOT : readSceneShot(value["scene"], `${where}.scene`) } : {}),
    lines: DIALOGUE_LINES[kind].map((key) => {
      const line: unknown = lines.find((candidate) => isRecord(candidate) && candidate["key"] === key);
      return {
        key,
        texts: isRecord(line) ? readLanguageTexts(line["texts"]) : {},
        switch: isRecord(line) ? readSwitchRef(line["switch"], `${where}.lines.${key}.switch`) : null,
      };
    }),
  };
}
