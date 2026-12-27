/**
 * Writes the moves of the editor into the text of a patch.
 *
 * Moving, turning or stretching an element changes numbers of the game: its place, its turn or its size along X, Y or
 * Z. Each number changed is one "setField" operation, for the scenario shown, at the end of the patch's operations. It
 * works the same for an object of the game and for one that the mod adds: the operations run in order, so the object is
 * there
 * when its "setField" comes.
 *
 * An element moved a second time changes the operation it already has. An element moved back to where it was loses it.
 * The other operations stay exactly as their author wrote them.
 */

import { isJsonList, isJsonObject, type JsonObject, type JsonValue, parseJson } from "../formats/json.ts";
import { elementsOf, indentAt, membersOf, newlineOf, type TextRange } from "../formats/jsonText.ts";
import { parseBnzon } from "./parseBnzon.ts";
import type { TransformEdit } from "./transformEdit.ts";

/** A 32-bit float never needs more digits than this to be written. */
const FLOAT32_DIGITS_MAX = 9;

/** The shortest text for a number, as the game keeps it: on 32 bits. */
export function float32Text(value: number): string {
  const wanted = Math.fround(value);
  for (let digits = 1; digits < FLOAT32_DIGITS_MAX; digits++) {
    const text = String(Number(wanted.toPrecision(digits)));
    if (Math.fround(Number(text)) === wanted) {
      return text;
    }
  }
  return String(Number(wanted.toPrecision(FLOAT32_DIGITS_MAX)));
}

/** The operations of a patch: their values, and where they are in the text. */
interface OperationList {
  readonly range: TextRange;
  readonly values: readonly JsonValue[];
  readonly elements: readonly TextRange[];
}

/** How the text is laid out: its line break, the indentation of an operation, and the one of a key inside it. */
interface Layout {
  readonly newline: string;
  readonly listIndent: string;
  readonly indent: string;
  readonly keyIndent: string;
}

/** Writes these moves into the text of a patch. A change that would make a patch that cannot be read is refused. */
export function withTransformEdits(text: string, edits: readonly TransformEdit[]): string {
  if (edits.length === 0) {
    return text;
  }
  const operations = operationsOf(text);
  const layout = layoutOf(text, operations);
  const written = operations.elements.map((range) => text.slice(range.start, range.end));
  // An operation taken out is `null` until the end, so that the others keep their number.
  const kept: (string | null)[] = [...written];
  for (const edit of edits) {
    const position = operations.values.findIndex((operation) => isOperationOf(operation, edit));
    const expected = expectedOf(operations.values[position]) ?? edit.expected;
    const isBack = Math.fround(expected) === Math.fround(edit.value);
    const operation = isBack ? null : operationText(edit, expected, layout);
    if (position >= 0) {
      kept[position] = operation;
    } else {
      kept.push(operation);
    }
  }
  const lines = kept.filter((operation) => operation !== null).map((operation) => layout.indent + operation);
  const list = lines.length === 0 ? "[]" : `[${layout.newline}${lines.join(`,${layout.newline}`)}${layout.newline}${layout.listIndent}]`;
  const result = text.slice(0, operations.range.start) + list + text.slice(operations.range.end);
  parseBnzon(result);
  return result;
}

function operationsOf(text: string): OperationList {
  const patch = parseJson(text);
  const values = isJsonObject(patch) ? patch["operations"] : undefined;
  const range = membersOf(text).get("operations")?.value;
  if (!isJsonList(values) || range === undefined) {
    throw new Error('This .bnzon file has no "operations" list.');
  }
  return { range, values, elements: elementsOf(text, range) };
}

/** The layout of the operations that the text already has. Without any, each level is two spaces further. */
function layoutOf(text: string, operations: OperationList): Layout {
  const listIndent = indentAt(text, operations.range.end - 1);
  const [first] = operations.elements;
  const indent = first === undefined ? `${listIndent}  ` : indentAt(text, first.start);
  const step = indent.length > listIndent.length ? indent.slice(listIndent.length) : "  ";
  return { newline: newlineOf(text), listIndent, indent, keyIndent: indent + step };
}

/** Whether an operation of the patch is the one that the editor wrote for this number of this element. */
function isOperationOf(operation: JsonValue, edit: TransformEdit): operation is JsonObject {
  if (!isJsonObject(operation)) {
    return false;
  }
  const scenarios = operation["scenarios"];
  return (
    operation["operation"] === "setField" &&
    operation["map"] === edit.map &&
    operation["list"] === edit.list &&
    operation["objectId"] === edit.objectId &&
    operation["field"] === `${edit.field}.${edit.axis}` &&
    isJsonList(scenarios) &&
    scenarios.length === 1 &&
    scenarios[0] === edit.scenario
  );
}

/** The number that an operation expects to find in the game: the one from before the first move. */
function expectedOf(operation: JsonValue | undefined): number | undefined {
  const expected = isJsonObject(operation) ? operation["expected"] : undefined;
  const value = isJsonObject(expected) ? expected["$f32"] : undefined;
  return typeof value === "number" ? value : undefined;
}

/** The operation of a move, with one key per line. */
function operationText(edit: TransformEdit, expected: number, layout: Layout): string {
  const lines = [
    `"operation": "setField"`,
    `"map": ${JSON.stringify(edit.map)}`,
    `"scenarios": [${edit.scenario}]`,
    `"list": ${JSON.stringify(edit.list)}`,
    `"objectId": ${JSON.stringify(edit.objectId)}`,
    `"field": "${edit.field}.${edit.axis}"`,
    `"expected": { "$f32": ${float32Text(expected)} }`,
    `"value": { "$f32": ${float32Text(edit.value)} }`,
  ].map((line) => layout.keyIndent + line);
  return `{${layout.newline}${lines.join(`,${layout.newline}`)}${layout.newline}${layout.indent}}`;
}
