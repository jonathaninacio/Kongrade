/**
 * Writes the file of the texts of one element: a guide, then the texts.
 *
 * The guide is for the person or the AI that fills the file. The editor only reads the marker lines, and the texts
 * under them (`readTextsFile.ts`). So the guide can be changed or taken away.
 */

import { GAME_LANGUAGES, type GameLanguage } from "../../../../core/bnzon/gameLanguages.ts";
import { LANGUAGE_NAMES } from "../languages.ts";
import { PAGE_CODE, type TextShape, withPageCodes } from "../textShape.ts";
import type { FileText, TextOwner, TextOwnerKind } from "./fileTexts.ts";

const FILE_TITLE = "BNZ TEXTS · Kongrade Editor · version 1";
const END_LINE = "==== END ====";

/** What the guide says about each kind of element. */
interface OwnerGuide {
  readonly what: readonly string[];
  readonly lines: string;
  readonly tone: string;
  readonly marker: string;
}

const OWNER_GUIDES: Readonly<Record<TextOwnerKind, OwnerGuide>> = {
  NPC: {
    what: ["What one character (NPC) of a mod for the video game Donkey Kong Bananza says in speech balloons, exported by", "Kongrade Editor."],
    lines: "In a speech balloon, break the line where it reads naturally. A short text can stay on one line.",
    tone: "Keep the tone of the original. A character is talking, with jokes, accents, stammers and music marks.",
    marker: "  ==== NPC <id> ====       starts the character",
  },
  BANANA: {
    what: ["The name of one banana of a mod for the video game Donkey Kong Bananza (shown in the game's banana collection),", "exported by Kongrade Editor."],
    lines: "The name is always one line.",
    tone: "Keep the tone of the original: a short and playful name.",
    marker: "  ==== BANANA <id> ====    starts the banana",
  },
  CHECKPOINT: {
    what: ["The name of one checkpoint of a mod for the video game Donkey Kong Bananza (a place, shown on the game's map),", "exported by Kongrade Editor."],
    lines: "The name is always one line.",
    tone: "Keep the tone of the original: the name of a place.",
    marker: "  ==== CHECKPOINT <id> ==== starts the checkpoint",
  },
};

const PAGES_RULE = [`   A conversation has pages. ${PAGE_CODE} alone on a line starts the next page. Keep the same number of pages when you can.`];

/** The file of an element. `source` is the language to translate from. */
export function textsFileExport(owner: TextOwner, source: GameLanguage): string {
  const hasPages = owner.texts.some(({ shape }) => shape.pages !== undefined);
  return [
    ...guideLines(OWNER_GUIDES[owner.kind], source, hasPages ? PAGES_RULE : []),
    "",
    `==== ${owner.kind} ${owner.id} ==== ${owner.label}`,
    ...owner.texts.flatMap(textLines),
    "",
    END_LINE,
    "",
  ].join("\n");
}

function guideLines(owner: OwnerGuide, source: GameLanguage, pagesRule: readonly string[]): string[] {
  return [
    FILE_TITLE,
    "",
    "WHAT THIS FILE IS",
    ...owner.what,
    "Each text has a place for every language of the game. Fill the empty ones.",
    "",
    "WHAT TO DO",
    `Translate each text into every language that is empty. Start from the ${LANGUAGE_NAMES[source]} text (${source}).`,
    "If it is empty, start from another one that is filled. Leave the texts that are filled as they are.",
    "Give the whole file back. Do not change its marker lines, which are explained below.",
    "",
    "RULES",
    "1. Each text has a limit of lines, and a limit of characters on each line. They depend on the language, and the marker",
    "   line of each text gives them. Spaces and punctuation count. If a translation is too long, say it more briefly.",
    "   Never cut a word. A text that is too long is refused when the file is read back.",
    `2. ${owner.lines}`,
    ...pagesRule,
    "3. The [[...]] marks are codes of the game, for colours, pauses and icons. Copy each one exactly, in the place that",
    "   matches the meaning. They do not count as characters.",
    `4. ${owner.tone}`,
    "5. Write each text just under its \">>\" marker line, never on the marker line itself. Leave no empty line inside a",
    "   text.",
    "",
    "MARKER LINES",
    "Kongrade Editor only reads these lines and the texts under them. You can change or delete this guide.",
    "Do not add, remove or change marker lines. What follows the code on them is only there to help you.",
    owner.marker,
    "  ---- <text> ----         starts one of its texts",
    "  >> <language>            starts the text in that language",
    "  ==== END ====            ends the file",
    "",
  ];
}

/** A text in all the languages. The missing ones have only their marker line. */
function textLines({ key, about, shape, texts }: FileText): string[] {
  const languages = GAME_LANGUAGES.flatMap((language) => [
    `>> ${language} · ${LANGUAGE_NAMES[language]} · at most ${sizeOf(shape, language)}`,
    ...withPageCodes(texts[language] ?? "").split("\n").filter((line) => line !== ""),
  ]);
  return ["", `---- ${key} ---- ${about}`, ...languages];
}

function sizeOf({ pages, lines, length }: TextShape, language: GameLanguage): string {
  const page = `${lines} ${lines === 1 ? "line" : "lines"} of ${length[language]} characters`;
  return pages === undefined ? page : `${pages} pages of ${page}`;
}
