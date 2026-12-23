/**
 * Texts of a mod in every language of the game, whatever they are for: an NPC's lines (editor/viewer/npcDialogue.ts), a
 * banana's name (editor/viewer/bananaName.ts). Plain data: the window and the tests use it.
 *
 * A text keeps the game's control codes as tokens, "[[group.type]]" or "[[group.type:parameters in hex]]" (colours,
 * pauses, icons): they are written back as they were. A text's shape (how many lines, how many characters a line holds
 * in each language, the tokens not counted) is the one of the game's own texts of that kind.
 *
 * One element's texts are exported to a file and imported back (`textsFileExport`, `readTextsFile`): a text file with its own
 * guide, which the user may hand to whoever (or whatever) fills the missing languages. The app itself calls no outside
 * service.
 */

import { textCodeProblem, withoutTextCodes } from "../../core/formats/textCodes.ts";
import { withoutUnsafeCharacters } from "../../core/formats/unsafeCharacters.ts";

/** The languages of the game's texts ("Mals/<language>.Product.<version>.sarc.zs"). */
export const GAME_LANGUAGES = [
  "USen", "EUen", "USfr", "EUfr", "USes", "EUes", "EUde", "EUit", "EUnl", "EUpl", "EUru", "USpt", "JPja", "KRko", "CNzh", "TWzh", "THth",
] as const;
export type GameLanguage = (typeof GAME_LANGUAGES)[number];

export const LANGUAGE_NAMES: Readonly<Record<GameLanguage, string>> = {
  USen: "English (America)",
  EUen: "English (Europe)",
  USfr: "French (Canada)",
  EUfr: "French (France)",
  USes: "Spanish (Latin America)",
  EUes: "Spanish (Spain)",
  EUde: "German",
  EUit: "Italian",
  EUnl: "Dutch",
  EUpl: "Polish",
  EUru: "Russian",
  USpt: "Portuguese (Brazil)",
  JPja: "Japanese",
  KRko: "Korean",
  CNzh: "Chinese (simplified)",
  TWzh: "Chinese (traditional)",
  THth: "Thai",
};

export const DEFAULT_LANGUAGE: GameLanguage = "USen";

export function isGameLanguage(value: unknown): value is GameLanguage {
  return typeof value === "string" && (GAME_LANGUAGES as readonly string[]).includes(value);
}

/** A text in some languages (a language without its text: empty, to fill). */
export type LanguageTexts = Readonly<Partial<Record<GameLanguage, string>>>;

/** The shape of a kind of text: how many lines at most, and how many characters a line holds in each language. */
export interface TextShape {
  /** The lines at most (of each page, for a text with pages). */
  readonly lines: number;
  readonly length: Readonly<Record<GameLanguage, number>>;
  /** A text of pages (a conversation): how many at most, separated by an empty line ("\n\n"). Absent: one page. */
  readonly pages?: number;
}

/** In the file of texts, a page break of a conversation: this token alone on its line (the game's own page code). */
export const PAGE_TOKEN = "[[0.4]]";

/** A text with its page tokens ([[0.4]], the game's page code) made empty lines, as the editor holds pages. */
export function pagesFromTokens(text: string): string {
  return text.replace(/\n*\[\[0\.4\]\]\n*/g, "\n\n");
}

/** A text cut at its [[…]] tokens, which are kept: every second part is a token. */
const AT_TOKENS = /(\[\[[^[\]]*\]\])/;

/** The characters of a line that show (the [[…]] tokens not counted; a character beyond U+FFFF counts once). */
export function visibleLength(line: string): number {
  return [...withoutTextCodes(line)].length;
}

/** A line cut to `length` shown characters at most (from its end; its tokens all kept). */
export function clipLine(line: string, length: number): string {
  let kept = "";
  let shown = 0;
  for (const part of line.split(AT_TOKENS)) {
    if (part.startsWith("[[") && part.endsWith("]]")) {
      kept += part;
      continue;
    }
    for (const character of part) {
      if (shown < length) {
        kept += character;
        shown++;
      }
    }
  }
  return kept;
}

/**
 * True when a text has the shape in a language: at most its lines, each of at most its length, and no [[…]] token but the
 * game's own codes (core/formats/textCodes.ts).
 */
export function fitsShape(text: string, language: GameLanguage, shape: TextShape): boolean {
  const pages = shape.pages === undefined ? [text] : text.split("\n\n");
  return (
    textCodeProblem(text) === null &&
    pages.length <= (shape.pages ?? 1) &&
    pages.every((page) => {
      const lines = page.split("\n");
      return lines.length <= shape.lines && lines.every((line) => visibleLength(line) <= shape.length[language]);
    })
  );
}

/** The texts with one language's changed (an empty text removes it). */
export function withLanguageText(texts: LanguageTexts, language: GameLanguage, value: string): LanguageTexts {
  const changed: Partial<Record<GameLanguage, string>> = { ...texts };
  if (value === "") {
    delete changed[language];
  } else {
    changed[language] = value;
  }
  return changed;
}

/** The texts given in every language (none empty), as the patch writes them. */
export function filledTexts(texts: LanguageTexts): Record<string, string> {
  return Object.fromEntries(Object.entries(texts).filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1] !== ""));
}

/** A sentence's end: ".", "!" or "?" (and their full-width forms); an ellipsis ("...", "…") is not one. */
const SENTENCE_END = /[.!?！？。]/u;

/**
 * An imported text cleaned (2026-12-04, user): runs of spaces made one, the spaces at the start and end of each line
 * taken out, empty lines taken out, and a capital letter at the start of each sentence: the text's first letter, and
 * the first after ".", "!" or "?" and a space or a line break. A second line is not a sentence of its own: it starts
 * with a capital only after such an end. The [[…]] tokens are kept as they are and skipped; only lowercase letters
 * change (nothing is ever lowered), so German nouns and languages without capitals stay as they are. The characters no
 * text of a mod may hold (core/formats/unsafeCharacters.ts) are taken out first: the file comes back from outside.
 */
export function cleanedText(text: string): string {
  const lines = withoutUnsafeCharacters(text)
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line) => line !== "");
  let result = "";
  let atStart = true;
  let ended = false;
  for (const part of lines.join("\n").split(AT_TOKENS)) {
    if (part.startsWith("[[") && part.endsWith("]]")) {
      result += part;
      continue;
    }
    const characters = [...part];
    characters.forEach((character, index) => {
      if (/[\p{L}\p{N}]/u.test(character)) {
        const upper = character.toUpperCase();
        result += atStart && upper !== character && [...upper].length === 1 ? upper : character;
        atStart = false;
        ended = false;
        return;
      }
      result += character;
      if (/\s/u.test(character)) {
        if (ended) {
          atStart = true;
          ended = false;
        }
      } else if (SENTENCE_END.test(character) && !(character === "." && (characters[index - 1] === "." || characters[index + 1] === "."))) {
        ended = true;
      }
    });
  }
  return result;
}

// ---------- the file of texts: exported, filled elsewhere, imported back ----------

export const TEXTS_FILE_VERSION = 1;
/** The first line of a text file of texts (with its version). Only for reading: the app does not need it. */
export const TEXTS_FILE_TITLE = "BNZ TEXTS · Kongrade Editor · version";
const TEXTS_END = "==== END ====";
/** The longest text taken from an imported file (the game's longest texts are far shorter). */
export const TEXT_MAX = 2000;

/** What owns texts in the file: a character (its lines), a banana or a checkpoint (its name). */
export type TextOwnerKind = "NPC" | "BANANA" | "CHECKPOINT";

/** One text of an owner, as the file shows it. */
export interface FileText {
  readonly key: string;
  /** When or where it shows, for the reader. */
  readonly about: string;
  readonly shape: TextShape;
  readonly texts: LanguageTexts;
}

/** A placement with texts, as the file needs it. */
export interface TextOwner {
  readonly kind: TextOwnerKind;
  readonly id: string;
  readonly label: string;
  readonly texts: readonly FileText[];
}

/** The texts of an imported file: by owner id, then by text key, then by language. */
export type ImportedTexts = Map<string, Map<string, Partial<Record<GameLanguage, string>>>>;

/** What the file says of its element's kind: what its texts are, their lines, their tone, and its marker line. */
const OWNER_GUIDE: Readonly<Record<TextOwnerKind, { readonly what: readonly string[]; readonly lines: string; readonly tone: string; readonly marker: string }>> = {
  NPC: {
    what: ["What one character (NPC) of a mod for the video game Donkey Kong Bananza says in speech balloons, exported by", "Kongrade Editor."],
    lines: "A speech balloon may break its line where it reads naturally; a short text may stay on one line.",
    tone: "Keep the tone of the original: a character talking (jokes, accents, stammers, music marks).",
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

/**
 * The file of texts of one element, a text file (UTF-8, every language): a guide for whoever fills it (a person or an
 * AI), then the element's texts, each with all the languages (the missing ones empty, to be filled). One element a file,
 * never the whole mod. The app reads back
 * only the marker lines and the texts under them (`readTextsFile`), so the guide may be changed or deleted:
 *   - "==== NPC <id> ====", "==== BANANA <id> ====" or "==== CHECKPOINT <id> ====" starts the element (its name may follow);
 *   - "---- <text key> ----" starts one of its texts (what it is may follow);
 *   - ">> <language code>" starts a text in that language, written on the lines below it (its limits may follow);
 *   - "==== END ====" ends the texts (what follows is not read).
 */
export function textsFileExport(owner: TextOwner, source: GameLanguage): string {
  const about = OWNER_GUIDE[owner.kind];
  const paged = owner.texts.some((text) => text.shape.pages !== undefined);
  const guide = [
    `${TEXTS_FILE_TITLE} ${TEXTS_FILE_VERSION}`,
    "",
    "WHAT THIS FILE IS",
    ...about.what,
    "Each text is given in every language of the game; the empty ones are to be filled.",
    "",
    "WHAT TO DO",
    `Translate each text into every language that is empty, from the ${LANGUAGE_NAMES[source]} text (${source}), or from`,
    "another filled one when that one is empty. Leave the texts already filled as they are. Give the whole file back,",
    "with every marker line (see below) unchanged.",
    "",
    "RULES",
    "1. Each text has a number of lines at most and a number of characters per line in each language: both are given on",
    "   the marker line of each text. Spaces and punctuation count. If a translation is too long, say it more briefly:",
    "   never cut a word, never overflow. A text that is too long is refused when the file is read back.",
    `2. ${about.lines}`,
    ...(paged ? [`   A conversation has pages: ${PAGE_TOKEN} alone on a line starts the next page; keep as many pages as the original`, "   when you can."] : []),
    "3. Tokens written [[...]] are the game's codes (colours, pauses, icons): copy each one exactly, in the place that",
    "   matches the meaning. They do not count as characters.",
    `4. ${about.tone}`,
    "5. Write each text on the lines just under its \">>\" marker line, never on the marker line itself. Leave no empty",
    "   line inside a text.",
    "",
    "MARKER LINES",
    "Kongrade Editor reads back only these lines and the texts under them; this guide may be changed or deleted.",
    "Do not add, remove or change marker lines (what follows the code on them is only for reading).",
    about.marker,
    "  ---- <text> ----         starts one of its texts",
    "  >> <language>            starts the text in that language",
    "  ==== END ====            ends the file",
    "",
  ];
  const body = [
    "",
    `==== ${owner.kind} ${owner.id} ==== ${owner.label}`,
    ...owner.texts.flatMap((text) => [
      "",
      `---- ${text.key} ---- ${text.about}`,
      ...GAME_LANGUAGES.flatMap((language) => [
        `>> ${language} · ${LANGUAGE_NAMES[language]} · at most ${text.shape.pages === undefined ? "" : `${text.shape.pages} pages of `}${text.shape.lines} ${text.shape.lines === 1 ? "line" : "lines"} of ${text.shape.length[language]} characters`,
        ...(text.texts[language] ?? "")
          .replace(/\n\n/g, `\n${PAGE_TOKEN}\n`)
          .split("\n")
          .filter((line) => line !== ""),
      ]),
    ]),
  ];
  return [...guide, ...body, "", TEXTS_END, ""].join("\n");
}

const OWNER_MARKER = /^====\s*(?:NPC|BANANA|CHECKPOINT)\s+(\S+)/;
const TEXT_MARKER = /^----\s*(\S+)/;
const LANGUAGE_MARKER = /^>>\s*([A-Za-z]{4})(?![A-Za-z])/;
const END_MARKER = /^====\s*END\b/;
/** A code fence ("```"), which a chat often wraps a file in: never part of a text. */
const FENCE = /^\s*```/;

/**
 * The texts of an imported file, by owner id and text key, read from its marker lines only (see `textsFileExport`):
 * only texts of a known language, up to TEXT_MAX characters, each cleaned (`cleanedText`); throws when the file has no
 * owner.
 */
export function readTextsFile(text: string): ImportedTexts {
  const found: ImportedTexts = new Map();
  let keys: Map<string, Partial<Record<GameLanguage, string>>> | null = null;
  let texts: Partial<Record<GameLanguage, string>> | null = null;
  let language: GameLanguage | null = null;
  let gathered: string[] = [];
  const close = (): void => {
    if (texts !== null && language !== null) {
      const value = gathered.join("\n");
      // An empty language is one still to fill: nothing to read.
      if (value !== "" && value.length <= TEXT_MAX) {
        texts[language] = cleanedText(value);
      }
    }
    language = null;
    gathered = [];
  };
  for (const raw of text.replace(/^﻿/, "").split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (END_MARKER.test(line)) {
      break;
    }
    const owner = OWNER_MARKER.exec(line);
    if (owner !== null) {
      close();
      keys = new Map();
      texts = null;
      found.set(owner[1] ?? "", keys);
      continue;
    }
    const key = TEXT_MARKER.exec(line);
    if (key !== null && keys !== null) {
      close();
      texts = {};
      keys.set(key[1] ?? "", texts);
      continue;
    }
    const code = LANGUAGE_MARKER.exec(line);
    if (code !== null && texts !== null) {
      close();
      const named = GAME_LANGUAGES.find((known) => known.toLowerCase() === (code[1] ?? "").toLowerCase());
      language = named ?? null;
      continue;
    }
    if (language !== null && line.trim() !== "" && !FENCE.test(line)) {
      gathered.push(line.trim());
    }
  }
  close();
  if (found.size === 0) {
    throw new Error(`The file is not a file of texts: it has no "==== NPC <id> ====", "==== BANANA <id> ====" or "==== CHECKPOINT <id> ====" line.`);
  }
  return found;
}

/**
 * Texts with an imported file's put in (only non-empty texts that differ): `changed` counts them, `refused` the new ones
 * left out because they do not have the text's shape.
 */
export function importedInto(
  texts: LanguageTexts,
  imported: Readonly<Partial<Record<GameLanguage, string>>> | undefined,
  shape: TextShape,
): { texts: LanguageTexts; changed: number; refused: number } {
  let result = texts;
  let changed = 0;
  let refused = 0;
  for (const [language, read] of Object.entries(imported ?? {})) {
    // A conversation's pages: its page tokens made empty lines again.
    const value = shape.pages === undefined ? read : pagesFromTokens(read);
    if (!isGameLanguage(language) || value === "" || result[language] === value) {
      continue;
    }
    if (fitsShape(value, language, shape)) {
      result = withLanguageText(result, language, value);
      changed++;
    } else {
      refused++;
    }
  }
  return { texts: result, changed, refused };
}

/** Texts by language from parsed JSON (a session file): only known languages and texts up to TEXT_MAX characters. */
export function readLanguageTexts(value: unknown): LanguageTexts {
  const texts: Partial<Record<GameLanguage, string>> = {};
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    for (const [language, text] of Object.entries(value)) {
      if (isGameLanguage(language) && typeof text === "string" && text.length <= TEXT_MAX) {
        texts[language] = text;
      }
    }
  }
  return texts;
}
