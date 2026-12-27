/**
 * Finds where the keys and the values of a JSON text start and end.
 *
 * With these places, one value can be changed in the text and everything else stays as its author wrote it: the order,
 * the spaces and the line breaks. The text must be valid JSON: whoever calls these functions parses it first.
 */

import { parseJson } from "./json.ts";

/** A part of a text: from the character `start`, up to the character before `end`. */
export interface TextRange {
  readonly start: number;
  readonly end: number;
}

/** A key of an object, with its value. */
export interface JsonMember {
  readonly keyStart: number;
  readonly value: TextRange;
}

/**
 * The keys of the object that the text holds. A key written twice counts once, with its last value, as for JSON.parse.
 */
export function membersOf(text: string): ReadonlyMap<string, JsonMember> {
  const members = new Map<string, JsonMember>();
  let position = skipSpace(text, text.indexOf("{") + 1);
  while (text[position] === '"') {
    const keyStart = position;
    const keyEnd = endOfString(text, keyStart);
    const colon = skipSpace(text, keyEnd);
    const start = skipSpace(text, colon + 1);
    const end = endOfValue(text, start);
    members.set(String(parseJson(text.slice(keyStart, keyEnd))), { keyStart, value: { start, end } });
    position = nextValue(text, end);
  }
  return members;
}

/** The values of the list that starts at `list.start`. */
export function elementsOf(text: string, list: TextRange): TextRange[] {
  const elements: TextRange[] = [];
  let position = skipSpace(text, list.start + 1);
  while (position < list.end && text[position] !== "]") {
    const end = endOfValue(text, position);
    elements.push({ start: position, end });
    position = nextValue(text, end);
  }
  return elements;
}

/** The spaces at the start of the line that holds this character. */
export function indentAt(text: string, position: number): string {
  return /^[ \t]*/.exec(text.slice(lineStartOf(text, position)))?.[0] ?? "";
}

export function lineStartOf(text: string, position: number): number {
  return text.lastIndexOf("\n", position - 1) + 1;
}

/** The line break that the text uses: the one of Windows, or the one of every other system. */
export function newlineOf(text: string): string {
  return text.includes("\r\n") ? "\r\n" : "\n";
}

/** The first character after the spaces. */
function skipSpace(text: string, start: number): number {
  let position = start;
  while (/\s/.test(text[position] ?? "")) {
    position++;
  }
  return position;
}

/** The start of the next key or value, after the comma. Without a comma, it is the end of the object or of the list. */
function nextValue(text: string, end: number): number {
  const next = skipSpace(text, end);
  return text[next] === "," ? skipSpace(text, next + 1) : next;
}

function endOfValue(text: string, start: number): number {
  const first = text[start];
  if (first === '"') {
    return endOfString(text, start);
  }
  return first === "{" || first === "[" ? endOfContainer(text, start) : endOfWord(text, start);
}

function endOfString(text: string, start: number): number {
  let position = start + 1;
  while (position < text.length && text[position] !== '"') {
    // A character after a backslash belongs to the string, even when it is a quotation mark.
    position += text[position] === "\\" ? 2 : 1;
  }
  return position + 1;
}

/** The end of an object or of a list, with everything it holds. */
function endOfContainer(text: string, start: number): number {
  let depth = 0;
  let position = start;
  while (position < text.length) {
    const character = text[position] ?? "";
    if (character === '"') {
      position = endOfString(text, position);
      continue;
    }
    if ("{[".includes(character)) {
      depth++;
    } else if ("}]".includes(character)) {
      depth--;
    }
    position++;
    if (depth === 0) {
      return position;
    }
  }
  return position;
}

/** The end of a number, of true, of false or of null. */
function endOfWord(text: string, start: number): number {
  let position = start;
  while (position < text.length && !/[\s,}\]]/.test(text[position] ?? "")) {
    position++;
  }
  return position;
}
