/**
 * The file of the editor (`.bnzsession`). It has everything that the user had open: the map of View, the mod of Create,
 * its picture and the places of the cameras. `read/readSession.ts` reads it.
 */

import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { ModDocument } from "./modDocument.ts";

export const SESSION_FORMAT = "bnz-editor-session";
export const SESSION_FORMAT_VERSION = 1;
export const SESSION_EXTENSION = "bnzsession";
/** The first sessions had another extension. The editor can still open them. */
export const OLD_SESSION_EXTENSION = "dkbsession";

/** `target` is the point that the camera turns around. */
export interface SessionCamera {
  readonly position: Vector3;
  readonly target: Vector3;
}

export interface OpenedMap {
  readonly stage: string;
  /** The key of the world of the map, or the name of the map. */
  readonly key: string;
  readonly scenario: number;
  /** Null: all the sublayers. */
  readonly sublayer: number | null;
}

export interface ViewSession {
  readonly map: OpenedMap | null;
  readonly camera: SessionCamera | null;
}

export interface CreateSession {
  readonly document: ModDocument | null;
  readonly camera: SessionCamera | null;
}

export interface EditorSession {
  readonly view: ViewSession;
  readonly create: CreateSession;
  /** The picture of the mod of Create, in base64. The main program adds it when it saves. */
  readonly modPreview?: string | undefined;
}

/** The text of the file. */
export function sessionText(session: EditorSession): string {
  return `${JSON.stringify({ format: SESSION_FORMAT, formatVersion: SESSION_FORMAT_VERSION, ...session }, null, 2)}\n`;
}
