/**
 * Writing the moves of the editor (move, turn, stretch) into a creation's .bnzon text: each changed axis of an element's
 * Translate, Rotate or Scale is one "setField" operation for the scenario shown, at the end of the operations. An
 * element moved again changes the value of its operation (its "expected", the value before the first move, stays); an
 * element moved back to where it was loses its operation. Like the details (patchHeader.ts), only the operations
 * concerned are rewritten: the rest of the file stays as its author wrote it. The result is checked.
 *
 * It works the same for an element of the game and for one the creation adds: the operations run in order, so a
 * "setField" at the end finds the added element (its Id is computed from its seed).
 */

import { parseBnzon } from "./parseBnzon.ts";
import type { TransformEdit } from "./transformEdit.ts";

export { AXES, TRANSFORM_FIELDS, type Axis, type TransformEdit, type TransformField } from "./transformEdit.ts";

/** The shortest decimal text that is the same 32-bit float (the game keeps these values as 32-bit floats). */
export function float32Text(value: number): string {
  const wanted = Math.fround(value);
  for (let digits = 1; digits <= 9; digits++) {
    const text = String(Number(wanted.toPrecision(digits)));
    if (Math.fround(Number(text)) === wanted) {
      return text;
    }
  }
  return String(wanted);
}

/** Skips a JSON value from `index`; returns the index just after it. */
function endOfValue(text: string, index: number): number {
  let depth = 0;
  let position = index;
  while (position < text.length) {
    const character = text[position];
    if (character === '"') {
      position++;
      while (position < text.length && text[position] !== '"') {
        position += text[position] === "\\" ? 2 : 1;
      }
      position++;
      if (depth === 0) {
        return position;
      }
      continue;
    }
    if (character === "{" || character === "[") {
      depth++;
    } else if (character === "}" || character === "]") {
      if (depth === 0) {
        return position;
      }
      depth--;
      if (depth === 0) {
        return position + 1;
      }
    } else if (depth === 0 && (character === "," || /\s/.test(character ?? ""))) {
      return position;
    }
    position++;
  }
  return position;
}

function skipSpace(text: string, index: number): number {
  let position = index;
  while (position < text.length && /\s/.test(text[position] ?? "")) {
    position++;
  }
  return position;
}

/** The text range of the "operations" array of the top-level object, and the range of each of its elements. */
function operationRanges(text: string): { open: number; close: number; elements: { start: number; end: number }[] } {
  let index = skipSpace(text, text.indexOf("{") + 1);
  while (text[index] === '"') {
    const keyEnd = endOfValue(text, index);
    const key = JSON.parse(text.slice(index, keyEnd)) as string;
    const valueStart = skipSpace(text, skipSpace(text, keyEnd) + 1);
    const valueEnd = endOfValue(text, valueStart);
    if (key === "operations" && text[valueStart] === "[") {
      const elements: { start: number; end: number }[] = [];
      let position = skipSpace(text, valueStart + 1);
      while (text[position] !== "]" && position < valueEnd) {
        const end = endOfValue(text, position);
        elements.push({ start: position, end });
        position = skipSpace(text, end);
        if (text[position] === ",") {
          position = skipSpace(text, position + 1);
        }
      }
      return { open: valueStart, close: valueEnd - 1, elements };
    }
    index = skipSpace(text, valueEnd);
    if (text[index] === ",") {
      index = skipSpace(text, index + 1);
    }
  }
  throw new Error('This .bnzon file has no "operations" list.');
}

/** The indentation of the line that holds `index`. */
function indentAt(text: string, index: number): string {
  const lineStart = text.lastIndexOf("\n", index - 1) + 1;
  return /^[ \t]*/.exec(text.slice(lineStart))?.[0] ?? "";
}

/** One "setField" operation, written as the examples are: one key per line, the values on one line. */
function operationText(edit: TransformEdit, expected: number, indent: string, unit: string, newline: string): string {
  const inner = indent + unit;
  const lines = [
    `"operation": "setField"`,
    `"map": ${JSON.stringify(edit.map)}`,
    `"scenarios": [${edit.scenario}]`,
    `"list": ${JSON.stringify(edit.list)}`,
    `"objectId": ${JSON.stringify(edit.objectId)}`,
    `"field": "${edit.field}.${edit.axis}"`,
    `"expected": { "$f32": ${float32Text(expected)} }`,
    `"value": { "$f32": ${float32Text(edit.value)} }`,
  ];
  return `{${newline}${lines.map((line) => inner + line).join(`,${newline}`)}${newline}${indent}}`;
}

/** Whether an operation of the file is the editor's operation for this axis of this element in this scenario. */
function isOperationOf(operation: unknown, edit: TransformEdit): boolean {
  if (typeof operation !== "object" || operation === null) {
    return false;
  }
  const entry = operation as Record<string, unknown>;
  const scenarios = entry["scenarios"];
  return (
    entry["operation"] === "setField" &&
    entry["map"] === edit.map &&
    entry["list"] === edit.list &&
    entry["objectId"] === edit.objectId &&
    entry["field"] === `${edit.field}.${edit.axis}` &&
    Array.isArray(scenarios) &&
    scenarios.length === 1 &&
    scenarios[0] === edit.scenario
  );
}

/** The value of an operation's "expected" when it is a 32-bit float ({ "$f32": n }). */
function expectedOf(operation: unknown): number | null {
  const expected = (operation as Record<string, unknown>)["expected"];
  if (typeof expected === "object" && expected !== null) {
    const value = (expected as Record<string, unknown>)["$f32"];
    return typeof value === "number" ? value : null;
  }
  return null;
}

/** The .bnzon text with these moves written in. */
export function withTransformEdits(text: string, edits: readonly TransformEdit[]): string {
  if (edits.length === 0) {
    return text;
  }
  const newline = text.includes("\r\n") ? "\r\n" : "\n";
  const operations = (JSON.parse(text) as { operations?: unknown[] }).operations ?? [];
  const ranges = operationRanges(text);
  const outerIndent = indentAt(text, ranges.close);
  const firstElement = ranges.elements[0];
  const indent = firstElement !== undefined ? indentAt(text, firstElement.start) : `${outerIndent}  `;
  const unit = indent.length > outerIndent.length ? indent.slice(outerIndent.length) : "  ";
  // Operations already in the file: their new text, or null to take them out.
  const replaced = new Map<number, string | null>();
  const added: string[] = [];
  for (const edit of edits) {
    const position = operations.findIndex((operation) => isOperationOf(operation, edit));
    const expected = position >= 0 ? (expectedOf(operations[position]) ?? edit.expected) : edit.expected;
    const unchanged = Math.fround(expected) === Math.fround(edit.value);
    if (position >= 0) {
      replaced.set(position, unchanged ? null : operationText(edit, expected, indent, unit, newline));
    } else if (!unchanged) {
      added.push(operationText(edit, expected, indent, unit, newline));
    }
  }
  // The kept operations, in their order, as text (unchanged ones exactly as written), then the new ones.
  const pieces: string[] = [];
  ranges.elements.forEach((range, position) => {
    const replacement = replaced.get(position);
    if (replacement === undefined) {
      pieces.push(text.slice(range.start, range.end));
    } else if (replacement !== null) {
      pieces.push(replacement);
    }
  });
  pieces.push(...added);
  // Between the brackets: the elements one per line, as the file had them (or empty).
  const body = pieces.length === 0 ? "" : `${newline}${pieces.map((piece) => indent + piece).join(`,${newline}`)}${newline}${outerIndent}`;
  // Leading spaces of each kept piece are in `indent` already; the slice starts at the element itself.
  const result = text.slice(0, ranges.open + 1) + body + text.slice(ranges.close);
  parseBnzon(result);
  return result;
}
