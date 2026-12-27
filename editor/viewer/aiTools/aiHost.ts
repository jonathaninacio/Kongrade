/**
 * What the tools of the AI act on. There are two of them:
 *   - the open window (editor/renderer/ai/windowHost.ts): the user sees each change, and takes turns with the AI;
 *   - a session file, when no window is open (editor/ai/fileHost.ts).
 */

import type { JsonObject, JsonValue } from "../../../core/formats/json.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { Clipboard } from "../aiActions/clipboard.ts";
import type { MaterialReader } from "../aiActions/describe/materialList.ts";
import type { AiPicture } from "../aiActions/pictures.ts";
import type { Build } from "../catalogue/builds/build.ts";
import type { CapturedElement, CatalogueAsset } from "../catalogue/capturedAsset.ts";
import type { PlacingCard } from "../catalogue/placeCard.ts";
import type { TextsOfGame } from "../characters/textsOfGame.ts";
import type { ExportCheck, TestInstallResult } from "../checks/exportCheckTypes.ts";
import type { GameLayerDocument, ModDocument, ModPlacement } from "../document/modDocument.ts";
import type { AppVersions, ModPatch } from "../export/exportTypes.ts";
import type { GameNameKind } from "../texts/gameName.ts";

export interface AiHost {
  /** What the `status` tool answers. */
  status(): JsonObject;
  readonly session: AiSession;
  readonly game: AiGame;
  /** The cards that Create offers. */
  cards(): Promise<readonly PlacingCard[]>;
  readonly clipboard: AiClipboard;
  readonly exporter: AiExporter;
  /** Null when no window is open. */
  readonly window: AiWindow | null;
}

/** The mod that the AI works on, and its file. */
export interface AiSession {
  /** Says where the AI works. It comes first in what `describe_mod` answers. */
  about(): JsonObject;
  /** The mod as it is now. Refused when none is open. */
  mod(): ModDocument;
  isOpen(): boolean;
  /** Starts a new mod. The window chooses its file later, so only a session file needs the `path`. */
  create(path: JsonValue | undefined): void;
  /** Opens a session. The window asks the user which one, and does not wait for the answer. */
  open(path: JsonValue | undefined): "opened" | "asked";
  save(): JsonObject | Promise<JsonObject>;
  /** Puts the changed mod in place, as one step that Undo takes back. `news` is what the user reads about it. */
  change(next: ModDocument, news?: AiNews): void;
  history(): { readonly canUndo: boolean; readonly canRedo: boolean };
  undo(): void;
  redo(): void;
}

/** What the window tells the user about a change of the AI. */
export type AiNews =
  | { readonly did: "placed"; readonly name: string }
  | { readonly did: "deleted"; readonly count: number }
  | { readonly did: "pasted"; readonly ids: readonly string[] }
  | { readonly did: "renamed"; readonly from: string; readonly name: string }
  | { readonly did: "grouped" | "bakedTogether"; readonly name: string; readonly members: readonly string[] }
  | { readonly did: "bakedApart"; readonly name: string; readonly members: readonly string[]; readonly scripts: number }
  | { readonly did: "joinedGroup"; readonly name: string; readonly members: readonly string[]; readonly added: number }
  | { readonly did: "ungrouped"; readonly name: string }
  | { readonly did: "importedTexts"; readonly changed: number; readonly refused: number };

/** What the tools need to know of the game's files. */
export interface AiGame {
  readonly versions: AppVersions;
  /** The asset that an element is a copy of. Undefined for a block that the editor makes. */
  assetOf(placement: ModPlacement): CatalogueAsset | undefined;
  /** The palette that an element of an asset had in the map it was captured in. */
  ownPaletteOf(asset: CatalogueAsset, element: CapturedElement): string | undefined;
  /** Where DK lands on an element. Null when it is not known. */
  topOf(placement: ModPlacement): Vector3 | null;
  /** The material slots of a copied voxel piece. Null when the element has no voxel piece. */
  pieceSlotsOf(placement: ModPlacement): readonly string[] | null;
  readonly materials: MaterialReader;
  /** The palettes that the scene of the mod already holds. */
  scenePalettes(mod: ModDocument): Promise<readonly string[]>;
  npcTexts(asset: CatalogueAsset): Promise<TextsOfGame>;
  gameNameTexts(asset: CatalogueAsset, kind: GameNameKind): Promise<TextsOfGame>;
  /** The scenarios that a game layer can be in. */
  scenariosOf(mod: GameLayerDocument): Promise<readonly number[]>;
  /** The language that `export_texts` translates from, when the AI names none. */
  readonly textLanguage: string;
}

export interface AiClipboard {
  copied(): Clipboard | null;
  copy(clipboard: Clipboard): void;
}

export interface AiExporter {
  checks(made: ModPatch): Promise<readonly ExportCheck[]>;
  testInstall(made: ModPatch): Promise<TestInstallResult>;
  /** Writes the .bnzmap. In the window, the user chooses its file. */
  write(made: ModPatch, path: JsonValue | undefined): Promise<JsonObject>;
}

/** What only the open window can do: it draws, and it reads the maps of the game. */
export interface AiWindow {
  look(mod: ModDocument, input: JsonObject): JsonObject;
  goTo(input: JsonObject): JsonObject;
  bakePreview(mod: ModDocument, input: JsonObject): Promise<JsonObject>;
  listMaps(input: JsonObject): Promise<JsonObject>;
  openMap(input: JsonObject): Promise<JsonObject>;
  listMapElements(input: JsonObject): Promise<JsonObject>;
  captureElements(input: JsonObject): Promise<JsonObject>;
  /** The pictures of elements of the map that is open in View. */
  picturesOfElements(ids: readonly string[]): Promise<readonly AiPicture[]>;
  /** Keeps a group in the user's catalogue. Gives it back with its picture. */
  keepBuild(build: Build): Promise<Build>;
}

/** The refusal of a tool that needs the window. */
const WINDOW_ONLY = "This only works with Kongrade Editor open, because its window reads and draws the maps of the game. Ask the user to open it.";

export function windowOf(host: AiHost): AiWindow {
  if (host.window === null) {
    throw new Error(WINDOW_ONLY);
  }
  return host.window;
}
