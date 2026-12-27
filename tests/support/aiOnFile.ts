/**
 * The tools of the AI on a session file, called by their names as an AI app does, without the game.
 */

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { JsonObject } from "../../core/formats/json.ts";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { fileHost } from "../../editor/ai/fileHost.ts";
import type { Workspace } from "../../editor/ai/workspace.ts";
import { type ElementView, modView, type ModView } from "../../editor/viewer/aiActions/describe/modView.ts";
import type { AiHost } from "../../editor/viewer/aiTools/aiHost.ts";
import { runTool } from "../../editor/viewer/aiTools/allTools.ts";
import { EMPTY_CATALOGUE } from "../../editor/viewer/catalogue/assetCatalogue.ts";

/** An editor with nothing: no game, no catalogue. */
export const EMPTY_WORKSPACE: Workspace = {
  game: null,
  versions: { recompVersion: null, gameVersion: null },
  gameProblem: null,
  riskyMode: false,
  historySteps: 100,
  installFolder: null,
  catalogue: EMPTY_CATALOGUE,
  builds: [],
  models: [],
  gameNpcs: [],
  modatoryFolder: "",
};

export const WRITE = "builtin:VoxelSolid/write";
export const ERASE = "builtin:VoxelSolid/erase";
export const DIG = "builtin:VoxelSolid/dig";
export const SCRIPT = "builtin:Script";

export class AiOnFile {
  readonly host: AiHost;

  constructor(workspace: Workspace = EMPTY_WORKSPACE) {
    this.host = fileHost(workspace);
  }

  use(tool: string, input: JsonObject = {}): Promise<JsonObject> {
    return runTool(this.host, tool, input);
  }

  async refuses(tool: string, input: JsonObject, reason: RegExp): Promise<void> {
    await assert.rejects(this.use(tool, input), reason, `${tool} ${JSON.stringify(input)}`);
  }

  /** What describe_mod says of the mod. */
  view(): ModView {
    return modView(this.host.session.mod(), (placement) => this.host.game.assetOf(placement));
  }

  element(id: string): ElementView {
    const element = this.view().elements.find((candidate) => candidate.id === id);
    assert.ok(element !== undefined, `no element ${id}`);
    return element;
  }

  /** The Id of the first element made from this card. */
  idOf(card: string): string {
    const element = this.view().elements.find((candidate) => candidate.card === card);
    assert.ok(element !== undefined, `no ${card}`);
    return element.id;
  }

  /** Places a card, and gives the Id of the new element. */
  async place(card: string, position: Vector3 = [0, 0, 0]): Promise<string> {
    const { added } = await this.use("add_element", { card, position });
    assert.ok(typeof added === "string");
    return added;
  }

  /** Groups elements, and gives the name of the group. */
  async group(ids: readonly string[], tool: "group_elements" | "bake_together" = "group_elements"): Promise<string> {
    const { group } = await this.use(tool, { ids });
    assert.ok(typeof group === "string");
    return group;
  }
}

export async function withFolder(run: (folder: string) => Promise<void>): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), "kongrade-ai-"));
  try {
    await run(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** Runs a test on a new sublayer mod. */
export function withNewMod(run: (ai: AiOnFile) => Promise<void>, workspace: Workspace = EMPTY_WORKSPACE): Promise<void> {
  return withFolder(async (folder) => {
    const ai = new AiOnFile(workspace);
    await ai.use("new_mod", { path: join(folder, "mod.bnzsession") });
    await run(ai);
  });
}
