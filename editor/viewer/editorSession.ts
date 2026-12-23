/**
 * The editor's own file (`.bnzsession`): the whole session, to take it up again later. For now: the map open in View
 * (map, scenario, sublayer) and its camera, the mod open in Create and its camera, the .bnzmap prepared in Export. Later it will hold more (Create will
 * open several parts of a mod, such as the maps of the challenges placed in it). Plain data, without dependencies.
 */

import { withBakedKept } from "./bakeTogether.ts";
import { unsafeCharacter, withoutUnsafeCharacters } from "../../core/formats/unsafeCharacters.ts";
import { readModDocument, readVec3, type ModDocument, type Vec3 } from "./modDocument.ts";

export const SESSION_FORMAT = "bnz-editor-session";
/** The format's name before "BNZ" named the game (2026-12-04): still read. */
export const OLD_SESSION_FORMAT = "dkb-editor-session";
export const SESSION_FORMAT_VERSION = 1;
export const SESSION_EXTENSION = "bnzsession";
/** The extension before "BNZ" named the game (2026-12-04): such files still open. */
export const OLD_SESSION_EXTENSION = "dkbsession";

/** Where a camera is and the point it turns around. */
export interface SessionCamera {
  readonly position: Vec3;
  readonly target: Vec3;
}

/** The View environment: the map loaded (null: none) and the camera. */
export interface ViewSession {
  readonly map: { readonly stage: string; readonly key: string; readonly scenario: number; readonly sublayer: number | null } | null;
  readonly camera: SessionCamera | null;
}

/** The Create environment: the mod open (null: none) and the camera. */
export interface CreateSession {
  readonly document: ModDocument | null;
  readonly camera: SessionCamera | null;
}

/**
 * The Export environment: the .bnzmap imported (its file's name), with its details as changed since: its patch's text
 * and its author's files (by their path below "assets/", their bytes in base64). The main process fills it when it
 * saves and takes it when it opens (the window never holds the bytes); the patch itself is checked there.
 */
export interface ExportSession {
  readonly name: string;
  readonly patchText: string;
  readonly assets: Readonly<Record<string, string>>;
  /** The package's preview ("preview.png"), in base64; absent: none. */
  readonly preview?: string;
}

export interface EditorSession {
  readonly view: ViewSession;
  readonly create: CreateSession;
  /** Absent: nothing imported in Export. */
  readonly export?: ExportSession;
  /** The picture of the session's own mod (its .bnzmap's "preview.png"), in base64; absent: none. */
  readonly modPreview?: string;
}

/** The file's text (JSON, indented). */
export function sessionText(session: EditorSession): string {
  return `${JSON.stringify({ format: SESSION_FORMAT, formatVersion: SESSION_FORMAT_VERSION, ...session }, null, 2)}\n`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readCamera(value: unknown, where: string): SessionCamera | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object or null.`);
  }
  return { position: readVec3(value["position"], `${where}.position`), target: readVec3(value["target"], `${where}.target`) };
}

const STAGE_PATTERN = /^[A-Za-z0-9_]{1,64}$/;

function readViewMap(value: unknown, where: string): ViewSession["map"] {
  if (value === null || value === undefined) {
    return null;
  }
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object or null.`);
  }
  const { stage, key, scenario, sublayer } = value;
  if (typeof stage !== "string" || !STAGE_PATTERN.test(stage)) {
    throw new Error(`${where}.stage must be a map name.`);
  }
  if (typeof key !== "string" || !STAGE_PATTERN.test(key)) {
    throw new Error(`${where}.key must be a world key or a map name.`);
  }
  if (typeof scenario !== "number" || !Number.isInteger(scenario) || scenario < 1) {
    throw new Error(`${where}.scenario must be a scenario number from 1.`);
  }
  if (sublayer !== null && (typeof sublayer !== "number" || !Number.isInteger(sublayer) || sublayer < 1)) {
    throw new Error(`${where}.sublayer must be a sublayer number from 1, or null (all).`);
  }
  return { stage, key, scenario, sublayer };
}

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;
/** A path below "assets/": plain names, "/" between them, no "..". */
const ASSET_PATH = /^[0-9A-Za-z_.-]+(\/[0-9A-Za-z_.-]+)*$/;

function readExportSession(value: unknown, where: string): ExportSession | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object or null.`);
  }
  const { name, patchText, assets } = value;
  if (typeof name !== "string" || name.length > 260 || typeof patchText !== "string" || !isRecord(assets)) {
    throw new Error(`${where} must have a name, a patchText and assets.`);
  }
  const read: Record<string, string> = {};
  for (const [path, data] of Object.entries(assets)) {
    if (!ASSET_PATH.test(path) || path.split("/").some((part) => /^\.+$/.test(part)) || typeof data !== "string" || !BASE64.test(data)) {
      throw new Error(`${where}.assets["${path}"] must be a file's path below "assets/" and its bytes in base64.`);
    }
    read[path] = data;
  }
  const preview = value["preview"];
  if (preview !== undefined && (typeof preview !== "string" || !BASE64.test(preview))) {
    throw new Error(`${where}.preview must be a picture's bytes in base64.`);
  }
  return { name, patchText, assets: read, ...(preview === undefined ? {} : { preview }) };
}

/** A session from a file's text; throws, saying what is wrong, when the text is not a session this version reads. */
export function readSession(text: string): EditorSession {
  let json: unknown;
  try {
    // A session can come from anyone: its texts are kept without the characters that hide or deceive (those are written
    // as they are, or as "\u202e", "\b" or "\f": without any of these, nothing is to be taken out).
    json = unsafeCharacter(text) !== null || /\\[ubf]/.test(text) ? JSON.parse(text, (_key, value: unknown) => (typeof value === "string" ? withoutUnsafeCharacters(value) : value)) : JSON.parse(text);
  } catch {
    throw new Error("The file is not a session of the editor (not JSON).");
  }
  if (!isRecord(json) || (json["format"] !== SESSION_FORMAT && json["format"] !== OLD_SESSION_FORMAT)) {
    throw new Error("The file is not a session of the editor.");
  }
  if (json["formatVersion"] !== SESSION_FORMAT_VERSION) {
    throw new Error(`This session is of format version ${String(json["formatVersion"])}; this editor reads version ${SESSION_FORMAT_VERSION}.`);
  }
  const view = json["view"];
  const create = json["create"];
  if (!isRecord(view) || !isRecord(create)) {
    throw new Error("The session must have a view and a create part.");
  }
  const document = create["document"];
  const exported = readExportSession(json["export"], "export");
  const modPreview = json["modPreview"];
  if (modPreview !== undefined && (typeof modPreview !== "string" || !BASE64.test(modPreview))) {
    throw new Error("modPreview must be a picture's bytes in base64.");
  }
  return {
    view: { map: readViewMap(view["map"], "view.map"), camera: readCamera(view["camera"], "view.camera") },
    create: {
      document: document === null || document === undefined ? null : withBakedKept(readModDocument(document, "create.document")),
      camera: readCamera(create["camera"], "create.camera"),
    },
    ...(exported === undefined ? {} : { export: exported }),
    ...(modPreview === undefined ? {} : { modPreview }),
  };
}
