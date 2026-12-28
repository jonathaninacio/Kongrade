/**
 * A session file, for the tools of the AI, when the editor's window is not open.
 */

import { writeWholeFile } from "../../core/app/writeWholeFile.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { JsonObject, JsonValue } from "../../core/formats/json.ts";
import { runTestInstall } from "../runTestInstall.ts";
import type { Clipboard } from "../viewer/aiActions/clipboard.ts";
import type { AiClipboard, AiExporter, AiHost } from "../viewer/aiTools/aiHost.ts";
import { BUILT_IN_CARDS, modelCardsOf, SOLID_CARDS } from "../viewer/catalogue/blockCards.ts";
import type { CatalogueAsset } from "../viewer/catalogue/capturedAsset.ts";
import type { PlacingCard } from "../viewer/catalogue/placeCard.ts";
import { exportChecks } from "../viewer/checks/exportChecks.ts";
import type { ExportCheck, TestInstallResult } from "../viewer/checks/exportCheckTypes.ts";
import type { ModPatch } from "../viewer/export/exportTypes.ts";
import { type ExportPackage, exportPackageBytes, packageFileName } from "../viewer/package/exportPackage.ts";
import { newFileNamedByAi } from "./fileNamedByAi.ts";
import { GameWithoutWindow } from "./gameWithoutWindow.ts";
import { SessionFile } from "./sessionFile.ts";
import type { Workspace } from "./workspace.ts";

export function fileHost(workspace: Workspace): AiHost {
  const session = new SessionFile(workspace.historySteps);
  const game = new GameWithoutWindow(workspace, () => session.mod());
  let gameNpcs = workspace.gameNpcs;
  return {
    session,
    game,
    status: () => statusOf(workspace, session),
    cards: async () => {
      gameNpcs = gameNpcs.length > 0 ? gameNpcs : game.readNpcs();
      return cardsOf(workspace, session, gameNpcs);
    },
    clipboard: newClipboard(),
    exporter: new FileExporter(workspace, session),
    window: null,
  };
}

function statusOf({ installFolder, gameProblem, versions, riskyMode, catalogue }: Workspace, session: SessionFile): JsonObject {
  const { recompVersion, gameVersion } = versions;
  return { mode: "file", installFolder, gameProblem, recompVersion, gameVersion, riskyMode, catalogueAssets: catalogue.assets.length, session: session.path };
}

/** The same cards as the catalogue of the window. */
function cardsOf({ riskyMode, models, builds, catalogue }: Workspace, session: SessionFile, gameNpcs: readonly CatalogueAsset[]): readonly PlacingCard[] {
  return [
    ...BUILT_IN_CARDS.filter((card) => riskyMode || card.riskyOnly !== true),
    ...SOLID_CARDS,
    ...modelCardsOf(models, session.isOpen() ? session.mod() : null),
    ...builds,
    ...gameNpcs,
    ...catalogue.assets,
  ];
}

/** What is copied stays when another session is opened, as in the window. */
function newClipboard(): AiClipboard {
  let copied: Clipboard | null = null;
  return {
    copied: () => copied,
    copy: (clipboard) => {
      copied = clipboard;
    },
  };
}

class FileExporter implements AiExporter {
  readonly #workspace: Workspace;
  readonly #session: SessionFile;

  constructor(workspace: Workspace, session: SessionFile) {
    this.#workspace = workspace;
    this.#session = session;
  }

  async checks(made: ModPatch): Promise<readonly ExportCheck[]> {
    // An error of this reader is an error that the patcher would have.
    parseBnzon(made.text);
    const { game, versions } = this.#workspace;
    const toExport = this.#packageOf(made);
    return exportChecks({ exported: toExport, size: exportPackageBytes(toExport).length, game, installedGameVersion: versions.gameVersion });
  }

  async testInstall(made: ModPatch): Promise<TestInstallResult> {
    const { installFolder, modatoryFolder, game } = this.#workspace;
    if (installFolder === null || game === null) {
      throw new Error("The install folder must be chosen in the editor's Parameters.");
    }
    const toInstall = this.#packageOf(made);
    return await runTestInstall({ installFolder, modatoryFolder, bytes: exportPackageBytes(toInstall), fileName: packageFileName(toInstall), inGame: false });
  }

  async write(made: ModPatch, path: JsonValue | undefined): Promise<JsonObject> {
    const file = newFileNamedByAi(path, "bnzmap");
    const bytes = exportPackageBytes(this.#packageOf(made));
    writeWholeFile(file, bytes);
    this.#session.freezeIdentity();
    return { exported: file, bytes: bytes.length };
  }

  #packageOf({ text, assets }: ModPatch): ExportPackage {
    const picture = this.#session.modPreview();
    return { patchText: text, assets, ...(picture === undefined ? {} : { preview: new Uint8Array(Buffer.from(picture, "base64")) }) };
  }
}
