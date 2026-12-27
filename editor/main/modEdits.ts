/**
 * Reads the changes that the page makes to a mod: its details, and the moves of its elements. The text of the mod is
 * then read again once it is rewritten, so only the kinds of values are checked here.
 */

import type { EditedDetails } from "../../core/bnzon/patchHeader.ts";
import { AXES, TRANSFORM_FIELDS, type TransformEdit } from "../../core/bnzon/transformEdit.ts";
import { isJsonList, type JsonValue } from "../../core/formats/json.ts";
import { requireJsonList, requireJsonObject, requireOneOf } from "../../core/formats/readJson.ts";
import { readElementId, readName, readScenario } from "./requestValues.ts";

const MOST_MOVES = 100_000;
/** In metres, degrees or times the size. Nothing of a map is this far, or this large. */
const FARTHEST = 1e7;

export function readModDetails(value: JsonValue | undefined): EditedDetails {
  const { name, author, layerCount, sublayerNames, version, description, contact, website, releaseNotes } = requireJsonObject(
    value,
    "The details",
    "an object",
  );
  if (typeof name !== "string" || name.trim() === "" || typeof author !== "string" || author.trim() === "") {
    throw new Error("A mod needs a name and an author.");
  }
  if (typeof layerCount !== "number" || !Number.isInteger(layerCount) || layerCount < 1) {
    throw new Error("The number of layers must be a whole number, 1 or more.");
  }
  return {
    name,
    author,
    layerCount,
    sublayerNames: readLayerNames(sublayerNames),
    version: textOrNull(version),
    description: textOrNull(description),
    contact: textOrNull(contact),
    website: textOrNull(website),
    releaseNotes: textOrNull(releaseNotes),
  };
}

function readLayerNames(value: JsonValue | undefined): string[] {
  const isText = (name: JsonValue): name is string => typeof name === "string";
  if (!isJsonList(value) || !value.every(isText)) {
    throw new Error("The layers' names must be texts.");
  }
  return [...value];
}

function textOrNull(value: JsonValue | undefined): string | null {
  return typeof value === "string" ? value : null;
}

export function readMoves(value: JsonValue | undefined): TransformEdit[] {
  const moves = requireJsonList(value, "The moves", "a list");
  if (moves.length > MOST_MOVES) {
    throw new Error(`There are too many moves (${MOST_MOVES} at most).`);
  }
  return moves.map(readMove);
}

function readMove(value: JsonValue, index: number): TransformEdit {
  const where = `move ${index}`;
  const move = requireJsonObject(value, where, "an object");
  return {
    map: readName(move["map"], "a map"),
    scenario: readScenario(move["scenario"]),
    list: readName(move["list"], "a list"),
    objectId: readElementId(move["objectId"]),
    field: requireOneOf(TRANSFORM_FIELDS, move["field"], `${where}.field`),
    axis: requireOneOf(AXES, move["axis"], `${where}.axis`),
    expected: readMoveNumber(move["expected"]),
    value: readMoveNumber(move["value"]),
  };
}

function readMoveNumber(value: JsonValue | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > FARTHEST) {
    throw new Error("A move has a value that is not a number.");
  }
  return value;
}
