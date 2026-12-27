/**
 * Reads the file of the editor. The file can come from anyone, so everything in it is checked. An error says where the
 * problem is.
 */

import { isJsonObject, type JsonObject, type JsonValue, parseJson } from "../../../../core/formats/json.ts";
import { fieldsOf, type JsonReader, orNull, readThreeNumbers, textLike, wholeNumberIn } from "../../../../core/formats/jsonReaders.ts";
import { unsafeCharacter, withoutUnsafeCharacters } from "../../../../core/formats/unsafeCharacters.ts";
import { withoutUndefined } from "../../../../core/objects.ts";
import { withBakedKept } from "../../bake/keepBaked.ts";
import {
  type CreateSession,
  type EditorSession,
  type OpenedMap,
  SESSION_FORMAT,
  SESSION_FORMAT_VERSION,
  type SessionCamera,
  type ViewSession,
} from "../editorSession.ts";
import { readModDocument } from "./readModDocument.ts";

/** The first sessions had another format name. */
const FORMATS: readonly JsonValue[] = [SESSION_FORMAT, "dkb-editor-session"];

/** The highest number of a scenario or of a sublayer. */
const NUMBER_MAX = 99;
const readMapName = textLike(/^[A-Za-z0-9_]{1,64}$/, "a map name");
const readBase64 = textLike(/^[A-Za-z0-9+/]*={0,2}$/, "the bytes of a file in base64");

export function readSession(text: string): EditorSession {
  const { view, create, modPreview, format, formatVersion } = readSessionObject(text);
  if (!FORMATS.includes(format ?? null)) {
    throw new Error("The file is not a session of the editor.");
  }
  if (formatVersion !== SESSION_FORMAT_VERSION) {
    throw new Error(`This session is of format version ${String(formatVersion)}; this editor reads version ${SESSION_FORMAT_VERSION}.`);
  }
  return withoutUndefined({
    view: readView(view, "view"),
    create: readCreate(create, "create"),
    modPreview: modPreview === undefined ? undefined : readBase64(modPreview, "modPreview"),
  });
}

function readSessionObject(text: string): JsonObject {
  let json: JsonValue;
  try {
    json = readSafeJson(text);
  } catch {
    throw new Error("The file is not a session of the editor (not JSON).");
  }
  if (!isJsonObject(json)) {
    throw new Error("The file is not a session of the editor.");
  }
  return json;
}

/**
 * Reads a JSON text, and takes the unsafe characters out of its texts. They can be written as they are, or with a code
 * such as "\u202e".
 */
function readSafeJson(text: string): JsonValue {
  const canBeUnsafe = unsafeCharacter(text) !== null || /\\[ubf]/.test(text);
  if (!canBeUnsafe) {
    return parseJson(text);
  }
  const json: JsonValue = JSON.parse(text, (_name, value: JsonValue) => (typeof value === "string" ? withoutUnsafeCharacters(value) : value));
  return json;
}

/** For a part of the session that can be missing or null. */
function orNothing<Value>(reader: JsonReader<Value>): JsonReader<Value | null> {
  return (value, where) => (value === undefined ? null : orNull(reader)(value, where));
}

function readView(value: JsonValue | undefined, where: string): ViewSession {
  const { read } = fieldsOf(value, where);
  return { map: read("map", orNothing(readOpenedMap)), camera: read("camera", orNothing(readCamera)) };
}

function readCreate(value: JsonValue | undefined, where: string): CreateSession {
  const { read } = fieldsOf(value, where);
  const document = read("document", orNothing(readModDocument));
  return { document: document === null ? null : withBakedKept(document), camera: read("camera", orNothing(readCamera)) };
}

function readOpenedMap(value: JsonValue | undefined, where: string): OpenedMap {
  const { read } = fieldsOf(value, where);
  return {
    stage: read("stage", readMapName),
    key: read("key", readMapName),
    scenario: read("scenario", wholeNumberIn([1, NUMBER_MAX])),
    sublayer: read("sublayer", orNull(wholeNumberIn([1, NUMBER_MAX]))),
  };
}

function readCamera(value: JsonValue | undefined, where: string): SessionCamera {
  const { read } = fieldsOf(value, where);
  return { position: read("position", readThreeNumbers), target: read("target", readThreeNumbers) };
}
