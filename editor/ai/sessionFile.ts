/**
 * The session file (.bnzsession) that the AI works on when the editor's window is not open. It is the editor's own
 * file: the user opens it afterwards to see the mod.
 */

import { readUserFile } from "../../core/app/readUserFile.ts";
import { writeWholeFile } from "../../core/app/writeWholeFile.ts";
import type { JsonObject, JsonValue } from "../../core/formats/json.ts";
import type { AiSession } from "../viewer/aiTools/aiHost.ts";
import { withBakedKept } from "../viewer/bake/keepBaked.ts";
import { withUsedModelsOnly } from "../viewer/catalogue/models/modelsInMod.ts";
import { type EditHistory, recorded, redone, startHistory, undone } from "../viewer/document/editHistory.ts";
import { type EditorSession, SESSION_EXTENSION, sessionText } from "../viewer/document/editorSession.ts";
import { withUsedAssetsOnly } from "../viewer/document/modAssets.ts";
import type { ModDocument } from "../viewer/document/modDocument.ts";
import { withFrozenIdKey } from "../viewer/document/modInfo.ts";
import { withTidiedPlacements } from "../viewer/document/movePlacements.ts";
import { newSublayer } from "../viewer/document/newMod.ts";
import { readSession } from "../viewer/document/read/readSession.ts";
import { withRoundedNumbers } from "../viewer/document/roundedNumbers.ts";
import { fileNamedByAi, newFileNamedByAi } from "./fileNamedByAi.ts";

interface OpenSession {
  readonly path: string;
  /** The parts of the session that the AI does not change: the View and Export pages, the picture of the mod. */
  readonly rest: EditorSession;
  readonly history: EditHistory<ModDocument>;
}

const EMPTY_SESSION: EditorSession = { view: { map: null, camera: null }, create: { document: null, camera: null } };

export class SessionFile implements AiSession {
  #opened: OpenSession | null = null;
  readonly #historySteps: number;

  constructor(historySteps: number) {
    this.#historySteps = historySteps;
  }

  about(): JsonObject {
    return { mode: "file", session: this.path };
  }

  get path(): string | null {
    return this.#opened?.path ?? null;
  }

  isOpen(): boolean {
    return this.#opened !== null;
  }

  mod(): ModDocument {
    return this.#requireOpen().history.present;
  }

  /** The picture of the mod, in base64. Undefined when it has none. */
  modPreview(): string | undefined {
    return this.#opened?.rest.modPreview;
  }

  create(path: JsonValue | undefined): void {
    this.#opened = { path: newFileNamedByAi(path, SESSION_EXTENSION), rest: EMPTY_SESSION, history: startHistory(withRoundedNumbers(newSublayer())) };
    this.save();
  }

  open(path: JsonValue | undefined): "opened" {
    const file = fileNamedByAi(path, SESSION_EXTENSION);
    const session = readSession(readUserFile(file).toString("utf-8"));
    if (session.create.document === null) {
      throw new Error("This session has no mod in Create.");
    }
    this.#opened = { path: file, rest: session, history: startHistory(session.create.document) };
    return "opened";
  }

  /** Only the assets that are still placed are kept, as when the window saves. */
  save(): JsonObject {
    const { path, rest, history } = this.#requireOpen();
    writeWholeFile(path, sessionText({ ...rest, create: { ...rest.create, document: withUsedModelsOnly(withUsedAssetsOnly(history.present)) } }));
    return { saved: path };
  }

  change(next: ModDocument): void {
    const { history } = this.#requireOpen();
    const tidied = withBakedKept(withTidiedPlacements(next), history.present);
    this.#moveTo(recorded(history, withKeptIdentity(tidied, history.present), this.#historySteps));
  }

  /** Keeps the identity of the mod once it is exported. It is not a step of the history. */
  freezeIdentity(): void {
    const { history } = this.#requireOpen();
    this.#moveTo({ ...history, present: withFrozenIdKey(history.present) });
  }

  history(): { readonly canUndo: boolean; readonly canRedo: boolean } {
    const history = this.#opened?.history;
    return { canUndo: (history?.past.length ?? 0) > 0, canRedo: (history?.future.length ?? 0) > 0 };
  }

  undo(): void {
    this.#moveTo(undone(this.#requireOpen().history));
  }

  redo(): void {
    this.#moveTo(redone(this.#requireOpen().history));
  }

  #moveTo(history: EditHistory<ModDocument> | null): void {
    if (history !== null) {
      this.#opened = { ...this.#requireOpen(), history };
    }
  }

  #requireOpen(): OpenSession {
    if (this.#opened === null) {
      throw new Error("No mod is open: use new_mod or open_mod first.");
    }
    return this.#opened;
  }
}

/** The key that the Ids of the mod are made from never changes, even when a change was made from an older document. */
function withKeptIdentity(document: ModDocument, before: ModDocument): ModDocument {
  const idKey = before.info?.idKey;
  return document.info === undefined || document.info.idKey !== undefined || idKey === undefined
    ? document
    : { ...document, info: { ...document.info, idKey } };
}
