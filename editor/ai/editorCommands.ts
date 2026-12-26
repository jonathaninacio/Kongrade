/**
 * The editor driven by an AI, without its window:
 * the mod of a session file (.bnzsession), opened, changed and saved as Create does it, its .bnzmap checked
 * and exported as Export does it. The AI can do only what the window lets the user do ("no super power for the AI"): each command is one of the window's actions, through the same functions (editor/viewer/), with the same
 * refusals. The session file is the editor's own: the user opens it in the editor to see the mod.
 *
 * Files: the AI names them; a file that exists is never written over, except the open session's own (Save).
 */

import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { Worker } from "node:worker_threads";
import { readUserFile } from "../../core/app/readUserFile.ts";
import { withCameraChanged } from "../viewer/aiCameras.ts";
import { readAppSettings } from "../viewer/appSettings.ts";
import { EMPTY_CATALOGUE, readCatalogue, type AssetCatalogue, type CatalogueAsset } from "../viewer/assetCatalogue.ts";
import { readBuildsFile } from "../buildsStore.ts";
import { BUILDS_FILE_NAME, type Build } from "../viewer/myBuilds.ts";
import { BUILT_IN_CARDS, modelCardsOf, SOLID_CARDS, type PlacingCard } from "../viewer/assetPlacing.ts";
import {
  blockerText,
  cardList,
  clipboardOf,
  documentView,
  withBlockChanged,
  withCardPlaced,
  withClipboardPasted,
  presentInView,
  withDetailsChanged,
  withElementChanged,
  withElementPinned,
  withElementsGrouped,
  withBlocksApart,
  withRainChoice,
  withBlocksBaked,
  bakedApartAnswer,
  withElementsRemoved,
  withElementsAdded,
  withGroupEnded,
  withElementRenamed,
  withWorldLimitSet,
  withWorldResetChanged,
  withWaterChanged,
  withBarrelChanged,
  withRainChanged,
  withRegionChanged,
  regionElementsView,
  type Clipboard,
  type ElementChange,
} from "../viewer/aiCommands.ts";
import { askedPictures, cardPictures, WINDOW_ONLY } from "../viewer/aiCapture.ts";
import { recorded, redone, startHistory, undone, type EditHistory } from "../viewer/editHistory.ts";
import { readSession, SESSION_EXTENSION, sessionText, type EditorSession } from "../viewer/editorSession.ts";
import { exportPackageBytes, type ExportPackage } from "../viewer/exportPackage.ts";
import { exportChecks } from "../viewer/exportChecks.ts";
import { scriptChecks } from "../viewer/scriptChecks.ts";
import type { ExportCheck, TestInstallResult } from "../viewer/exportCheckTypes.ts";
import { withBakedKept } from "../viewer/bakeTogether.ts";
import { topOfBlock } from "../viewer/barrelTargets.ts";
import { customRainOf, gameLayerScenarios, isCustomRain, modAssetOf, newSublayer, withFrozenIdKey, withRoundedNumbers, withTidiedPlacements, withUsedAssetsOnly, type GameLayerDocument, type ModDocument, type ModPlacement } from "../viewer/modDocument.ts";
import { modPatch, type AppVersions } from "../viewer/modExport.ts";
import { placementAsset } from "../viewer/placementAsset.ts";
import { appDataFolder, EDITOR_FOLDER_NAME, localSettingsPath } from "../../core/app/settingsPlace.ts";
import { openGameInstallation } from "../../core/game/gameInstallation.ts";
import { readInstalledVersions } from "../../core/game/installedVersions.ts";
import { RomfsReader } from "../../core/game/RomfsReader.ts";
import { readScenePaletteKeys } from "../../core/voxel/voxelMaterials.ts";
import { materialList, paletteSceneOf, withMaterialChosen, type MaterialReader } from "../viewer/aiMaterials.ts";
import { withScriptChanged } from "../viewer/aiScripts.ts";
import { dialogueOffer, textsFileForAi, withNameChanged, withNpcTextsChanged } from "../viewer/aiDialogue.ts";
import { withTextsFileImported } from "../viewer/modTexts.ts";
import { newGameName, type GameNameKind } from "../viewer/gameName.ts";
import { nameKindOfAsset } from "../viewer/gameNameKinds.ts";
import { newDialogue } from "../viewer/npcDialogue.ts";
import { gameNameTexts, npcTexts } from "../viewer/npcTexts.ts";
import { GAME_NPCS, GAME_NPCS_VERSION } from "../viewer/gameNpcList.ts";
import { ViewerSession } from "../viewer/viewerSession.ts";
import { TEXTURE_LEVEL } from "../textureCache.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";

/** What the editor's window would also have: the game, its versions, the Parameters, the catalogue. */
export interface Workspace {
  readonly game: RomfsReader | null;
  readonly versions: AppVersions;
  /** The Parameters' risky mode (the cards only it shows). */
  readonly riskyMode: boolean;
  readonly historySteps: number;
  readonly catalogue: AssetCatalogue;
  /** The catalogue's "My builds" (absent: none). */
  readonly builds?: readonly Build[];
  /** Why the game could not be read; null: it was, or no install folder is chosen. */
  readonly gameProblem: string | null;
  readonly installFolder: string | null;
  /** The mandatory mod Kongrade Patcher ships (the project's patcher/modatory), for the test install. */
  readonly modatoryFolder: string;
  /** The game's characters of the "NPCs" category as the editor keeps them (absent: read from the game). */
  readonly gameNpcsFile?: string | null;
}

/** How long a test install may take before it is stopped (as the editor's). */
const TEST_INSTALL_TIMEOUT_MS = 5 * 60_000;

const CATALOGUE_FILE_NAME = "asset-catalogue.json";
/** Where the editor keeps the game's characters once read (editor/main.ts). */
const GAME_NPCS_FILE_NAME = "game-npcs.json";

/**
 * The workspace of the editor as the user set it up: the install folder and the Parameters from the project's
 * local-settings.json, the catalogue from the editor's app folder (or BNZ_VIEWER_CATALOGUE_FILE, as the editor).
 */
export function userWorkspace(projectRoot: string, environment: NodeJS.ProcessEnv = process.env): Workspace {
  const settingsPath = localSettingsPath(projectRoot, environment);
  const stored: Record<string, unknown> = existsSync(settingsPath) ? { ...(JSON.parse(readFileSync(settingsPath, "utf-8")) as object) } : {};
  const settings = readAppSettings(stored);
  const forChecks = environment["BNZ_VIEWER_CATALOGUE_FILE"];
  const appData = appDataFolder(environment);
  const cataloguePath =
    forChecks !== undefined && forChecks !== "" ? resolve(forChecks) : appData === null ? null : join(appData, EDITOR_FOLDER_NAME, CATALOGUE_FILE_NAME);
  let catalogue = EMPTY_CATALOGUE;
  if (cataloguePath !== null && existsSync(cataloguePath)) {
    try {
      catalogue = readCatalogue(JSON.parse(readFileSync(cataloguePath, "utf-8")));
    } catch {
      catalogue = EMPTY_CATALOGUE;
    }
  }
  const folder = typeof stored["recompInstallFolder"] === "string" ? stored["recompInstallFolder"] : null;
  const common = {
    riskyMode: settings.riskyMode,
    historySteps: settings.historySteps,
    catalogue,
    builds: cataloguePath === null ? [] : readBuildsFile(join(dirname(cataloguePath), BUILDS_FILE_NAME)),
    installFolder: folder,
    modatoryFolder: join(projectRoot, "patcher", "modatory"),
    gameNpcsFile: cataloguePath === null ? null : join(dirname(cataloguePath), GAME_NPCS_FILE_NAME),
  };
  if (folder === null) {
    return { ...common, game: null, versions: { recompVersion: null, gameVersion: null }, gameProblem: null };
  }
  const installation = openGameInstallation(folder);
  if ("problem" in installation) {
    return { ...common, game: null, versions: { recompVersion: null, gameVersion: null }, gameProblem: installation.problem };
  }
  try {
    const versions = readInstalledVersions(installation.installFolder);
    return { ...common, game: new RomfsReader(installation), versions, gameProblem: null };
  } catch (error: unknown) {
    return { ...common, game: null, versions: { recompVersion: null, gameVersion: null }, gameProblem: error instanceof Error ? error.message : String(error) };
  }
}

/** One AI editor: one session open at a time, its history as the window's Undo and Redo. */
export class AiEditor {
  private sessionPath: string | null = null;
  private session: EditorSession | null = null;
  private history: EditHistory<ModDocument> | null = null;
  /** Copy's clipboard (kept across sessions opened, as the window's). */
  private clipboard: Clipboard | null = null;

  private readonly workspace: Workspace;

  constructor(workspace: Workspace) {
    this.workspace = workspace;
  }

  /** What the editor has: the game, the Parameters, the session open. */
  status(): object {
    return {
      mode: "file",
      installFolder: this.workspace.installFolder,
      gameProblem: this.workspace.gameProblem,
      recompVersion: this.workspace.versions.recompVersion,
      gameVersion: this.workspace.versions.gameVersion,
      riskyMode: this.workspace.riskyMode,
      catalogueAssets: this.workspace.catalogue.assets.length,
      session: this.sessionPath,
    };
  }

  private document(): ModDocument {
    if (this.history === null) {
      throw new Error("No mod is open: use new_mod or open_mod first.");
    }
    return this.history.present;
  }

  /** As the window's `setModDocument`: places kept to a millimetre, the mod's identity kept, the step recorded. */
  private edit(next: ModDocument): void {
    const before = this.document();
    let document = withBakedKept(withTidiedPlacements(next), before);
    const idKey = before.info?.idKey;
    if (document.info !== undefined && document.info.idKey === undefined && idKey !== undefined) {
      document = { ...document, info: { ...document.info, idKey } };
    }
    this.history = recorded(this.history ?? startHistory(before), document, this.workspace.historySteps);
  }

  private checkedPath(path: unknown, extension: string): string {
    if (typeof path !== "string" || path.trim() === "") {
      throw new Error("A file path is needed.");
    }
    const full = resolve(path);
    // A share of another computer ("\\server\…"): only opening it would give that computer the user's Windows sign-in.
    // Looked for in the name as given too: elsewhere than on Windows, it would make a file of that odd name here.
    if ([path, full].some((name) => /^[\\/]{2}/.test(name))) {
      throw new Error("The file must be on this computer: a network share cannot be named here.");
    }
    if (extname(full).toLowerCase() !== `.${extension}`) {
      throw new Error(`The file must end in .${extension}.`);
    }
    return full;
  }

  private write(path: string, data: string | Uint8Array): void {
    const temporary = `${path}.saving`;
    writeFileSync(temporary, data);
    renameSync(temporary, path);
  }

  /** "New" in Create: a new sublayer mod, saved at once as a new session file (never over a file that exists). */
  newMod(path: unknown): object {
    const full = this.checkedPath(path, SESSION_EXTENSION);
    if (existsSync(full)) {
      throw new Error(`${full} exists already: give another file.`);
    }
    this.session = { view: { map: null, camera: null }, create: { document: null, camera: null } };
    this.history = startHistory(withRoundedNumbers(newSublayer()));
    this.sessionPath = full;
    this.save();
    return this.describe();
  }

  /** "Open" a session file: its mod (it must have one). */
  openMod(path: unknown): object {
    const full = this.checkedPath(path, SESSION_EXTENSION);
    const session = readSession(readUserFile(full).toString("utf-8"));
    if (session.create.document === null) {
      throw new Error("This session has no mod in Create.");
    }
    this.session = session;
    this.history = startHistory(session.create.document);
    this.sessionPath = full;
    return this.describe();
  }

  /** "Save": the session written over its own file, its other parts (View, Export, the picture) as they were. */
  save(): object {
    if (this.session === null || this.sessionPath === null) {
      throw new Error("No mod is open.");
    }
    // Only the assets its copies still place, as the window saves it.
    const session: EditorSession = { ...this.session, create: { ...this.session.create, document: withUsedAssetsOnly(this.document()) } };
    this.write(this.sessionPath, sessionText(session));
    this.session = session;
    return { saved: this.sessionPath };
  }

  /** The mod: its details, its tunnels, its elements (Create's list), and whether Undo and Redo can be used. */
  describe(): object {
    return {
      mode: "file",
      session: this.sessionPath,
      ...documentView(this.document(), this.assetOf),
      canUndo: (this.history?.past.length ?? 0) > 0,
      canRedo: (this.history?.future.length ?? 0) > 0,
    };
  }

  /** The cards Create offers: the Essentials (the risky ones in the risky mode only), the W / E / D blocks, the mod's models, the catalogue. */
  private cards(): PlacingCard[] {
    return [
      ...BUILT_IN_CARDS.filter((card) => card.riskyOnly !== true || this.workspace.riskyMode),
      ...SOLID_CARDS,
      ...modelCardsOf(this.history === null ? null : this.document()),
      ...(this.workspace.builds ?? []),
      ...this.gameNpcCards(),
      ...this.workspace.catalogue.assets,
    ];
  }

  /** The game's characters of the "NPCs" category (read once): those the editor keeps, else read from the game. */
  private npcCards: readonly CatalogueAsset[] | null = null;
  private gameNpcCards(): readonly CatalogueAsset[] {
    if (this.npcCards !== null || this.workspace.game === null) {
      return this.npcCards ?? [];
    }
    const file = this.workspace.gameNpcsFile ?? null;
    let found: readonly CatalogueAsset[] = [];
    if (file !== null && existsSync(file)) {
      try {
        const kept = JSON.parse(readFileSync(file, "utf-8")) as { version?: unknown; gameVersion?: unknown; catalogue?: unknown };
        found = kept.version === GAME_NPCS_VERSION && kept.gameVersion === this.workspace.versions.gameVersion ? readCatalogue(kept.catalogue).assets : [];
      } catch {
        found = [];
      }
    }
    if (found.length === 0) {
      const viewer = this.gameViewer();
      found = GAME_NPCS.flatMap(({ unit }) => viewer.gameNpc(unit)?.asset ?? []);
    }
    this.npcCards = found;
    return found;
  }

  /** The cards, with a search on their names (as the catalogue's search field), each its key and name. */
  catalogue(search: unknown): object {
    return cardList(this.cards(), search);
  }

  /** The pictures the catalogue shows on its cards (an element of a map is drawn by the window only). */
  showPictures(input: Readonly<Record<string, unknown>>): object {
    const asked = askedPictures(input);
    if (asked.elements.length > 0) {
      throw new Error(WINDOW_ONLY);
    }
    return { pictures: cardPictures(this.cards(), asked.cards) };
  }

  /** The tools of View: the game's maps are read and drawn by the window. */
  inView(): never {
    throw new Error(WINDOW_ONLY);
  }

  /** A card placed at a point (a click in the view), with the same refusals. */
  addElement(key: unknown, position: unknown): object {
    const placed = withCardPlaced(this.document(), this.cards(), key, position);
    this.edit(placed.document);
    return { ...placed.made, elements: this.document().placements.length };
  }

  /** An element moved, turned or stretched (the Properties' fields), or a sublayer's own tunnel ("arrival", "exit"). */
  transformElement(id: unknown, change: ElementChange): object {
    this.edit(withElementChanged(this.document(), id, change));
    return { changed: id };
  }

  /** Delete: the elements given (not a sublayer's floor boxes nor its intro camera, which it always has). */
  removeElements(ids: unknown): object {
    this.edit(withElementsRemoved(this.document(), ids));
    return { removed: ids, elements: this.document().placements.length };
  }

  /** A Write / Erase / Dig block's Properties. */
  setBlock(id: unknown, change: Readonly<Record<string, unknown>>): object {
    this.edit(withBlockChanged(this.document(), id, change));
    return { changed: id };
  }

  /** The world limit's Properties: its place and its size. */
  setWorldLimit(change: Readonly<Record<string, unknown>>): object {
    const changed = withWorldLimitSet(this.document(), change);
    this.edit(changed.document);
    return changed.told;
  }

  /** A World mood block's Properties. */
  setWorldReset(id: unknown, change: Readonly<Record<string, unknown>>): object {
    this.edit(withWorldResetChanged(this.document(), id, change));
    return { changed: id };
  }

  /** A Water block's Properties. */
  setWater(id: unknown, change: Readonly<Record<string, unknown>>): object {
    this.edit(withWaterChanged(this.document(), id, change));
    return { changed: id };
  }

  /** A Barrel's Properties: its landing and its shot's settings. */
  setBarrel(id: unknown, change: Readonly<Record<string, unknown>>): object {
    this.edit(withBarrelChanged(this.document(), id, change, (element) => topOfBlock(this.document(), element)));
    return { changed: id };
  }

  /** A camera's Properties: where it stands, what it looks at, its name. */
  setCamera(id: unknown, change: Readonly<Record<string, unknown>>): object {
    this.edit(withCameraChanged(this.document(), id, change));
    return { changed: id };
  }

  /** A region's Properties: its name, colour, description and To do list. */
  setRegion(id: unknown, change: Readonly<Record<string, unknown>>): object {
    this.edit(withRegionChanged(this.document(), id, change));
    return { changed: id };
  }

  /** A region's "Inside" list: the elements of the mod inside it. */
  regionElements(id: unknown): object {
    return regionElementsView(this.document(), id);
  }

  /** The game read as the window reads it, for the materials (made once, when first needed). */
  private viewer: ViewerSession | null = null;

  private gameViewer(): ViewerSession {
    const game = this.workspace.game;
    if (game === null) {
      throw new Error(this.workspace.gameProblem ?? "The install folder must be chosen in the editor's Parameters: the materials are read from the game.");
    }
    this.viewer ??= new ViewerSession(game, null);
    return this.viewer;
  }

  /** What the material window reads from the game. */
  private materialReader(): MaterialReader {
    const viewer = this.gameViewer();
    return {
      palettes: () => Promise.resolve(viewer.voxelPalettes()),
      sheet: (material) => Promise.resolve(viewer.voxelMaterialSheet(material)),
      look: (material) => Promise.resolve(viewer.voxelMaterialLook(material)),
      texture: (name) => Promise.resolve(viewer.colorTexture(name, TEXTURE_LEVEL)),
    };
  }

  /** The palettes the mod's scene holds already (the window's `modScenePalettes`). */
  private scenePalettes(document: ModDocument): string[] {
    const { stage, scenario } = paletteSceneOf(document);
    return [...new Set(Object.values(this.gameViewer().scenePalettes(stage, scenario)))];
  }

  /** The material window's lists: the palettes, or a palette's slots with their sheets. */
  listMaterials(palette: unknown, type: unknown): Promise<object> {
    return materialList(this.materialReader(), palette, type, this.history === null ? [] : this.scenePalettes(this.document()));
  }

  /** A copy's voxel piece slots, as its Properties list them; null: it has no voxel piece. */
  private pieceSlotsOf(placement: ModPlacement): readonly string[] | null {
    const asset = this.assetOf(placement);
    if (asset === undefined) {
      return null;
    }
    const viewer = this.gameViewer();
    const { list, className, unitName, fields } = asset.element;
    const piece = viewer.assetShapes(asset.stage, asset.scenario, [{ list, className, unitName, fields }]).shapes[0]?.pieceGeometry ?? null;
    return piece === null ? null : viewer.pieceSlots(piece);
  }

  /** An NPC's texts (the Dialogue tab); a copy without its dialogue yet starts from the game's lines. */
  setNpcTexts(id: unknown, change: Readonly<Record<string, unknown>>): object {
    const document = this.document();
    const placement = document.placements.find((candidate) => candidate.id === id);
    const asset = placement === undefined ? undefined : this.assetOf(placement);
    const offer = dialogueOffer(asset, document.kind);
    const own = offer?.own ?? null;
    let game = null;
    if (placement?.dialogue === undefined && own !== null && asset !== undefined) {
      if (this.workspace.game === null) {
        throw new Error(this.workspace.gameProblem ?? "The install folder must be chosen in the editor's Parameters: an NPC's lines are read from the game.");
      }
      game = newDialogue(own, npcTexts(this.workspace.game, asset.stage, asset.element.id), asset.element.links);
    }
    const made = withNpcTextsChanged(document, id, change, offer, game);
    this.edit(made.document);
    return { changed: id, dropped: made.dropped };
  }

  /** A game banana's or checkpoint's name (its Name tab); a copy without its name yet starts from the game's names. */
  setName(kind: GameNameKind, id: unknown, change: Readonly<Record<string, unknown>>): object {
    const document = this.document();
    const placement = document.placements.find((candidate) => candidate.id === id);
    const asset = placement === undefined ? undefined : this.assetOf(placement);
    const own = nameKindOfAsset(asset);
    let game = null;
    if (placement?.[kind.field] === undefined && own === kind && asset !== undefined) {
      if (this.workspace.game === null) {
        throw new Error(this.workspace.gameProblem ?? "The install folder must be chosen in the editor's Parameters: the names are read from the game.");
      }
      game = newGameName(kind, gameNameTexts(this.workspace.game, asset.stage, asset.element.id, kind));
    }
    this.edit(withNameChanged(document, id, change, kind, own, game));
    return { changed: id };
  }

  /** An element's Export texts: the file of its texts only (the game's Japanese left empty). */
  exportTexts(id: unknown, source: unknown): object {
    return { file: textsFileForAi(this.document(), id, source ?? "USen") };
  }

  /** An element's Import texts, from its file given back. */
  importTexts(id: unknown, file: unknown): object {
    if (typeof file !== "string") {
      throw new Error("file must be the file of texts, as text.");
    }
    const made = withTextsFileImported(this.document(), String(id), file);
    this.edit(made.document);
    return { changed: made.changed, refused: made.refused };
  }

  /** A Script block's Properties. */
  setScript(id: unknown, change: Readonly<Record<string, unknown>>): object {
    this.edit(withScriptChanged(this.document(), this.assetOf, id, change));
    return { changed: id };
  }

  /** A custom rain's Properties. */
  setRain(id: unknown, change: Readonly<Record<string, unknown>>): object {
    const document = this.document();
    // The "Falls on" list (the window's `customRainTargets`): the slots of the mod's pieces, as they are now, and those
    // the mod's rains leave. Without the game, the pieces' slots are unknown.
    const slots = new Set<string>();
    for (const placement of document.placements) {
      if (isCustomRain(placement)) {
        slots.add(customRainOf(placement).material);
        continue;
      }
      if (this.workspace.game !== null) {
        for (const slot of this.pieceSlotsOf(placement) ?? []) {
          slots.add(placement.materials?.[slot] ?? slot);
        }
      }
    }
    this.edit(withRainChanged(document, id, change, [...slots].sort((a, b) => a.localeCompare(b))));
    return { changed: id };
  }

  /** The material window's Choose, from the Properties of a Write block, a custom rain, a copy's slot or a model's element. */
  setMaterial(id: unknown, input: Readonly<Record<string, unknown>>): object {
    const viewer = this.gameViewer();
    const document = this.document();
    const chosen = withMaterialChosen(document, id, input, {
      palettes: viewer.voxelPalettes(),
      scene: this.scenePalettes(document),
      pieceSlots: (placement) => this.pieceSlotsOf(placement),
      assetOf: this.assetOf,
      ownPaletteOf: this.paletteOf,
    });
    this.edit(chosen.document);
    return { changed: chosen.changed, material: chosen.material, ...(chosen.warning === null ? {} : { warning: chosen.warning }) };
  }

  /** Properties' "Not affected by rain". */
  setNotAffectedByRain(input: Readonly<Record<string, unknown>>): object {
    const made = withRainChoice(this.document(), input, (placement) => this.assetOf(placement)?.element.list === "VoxelObjList" && this.pieceSlotsOf(placement) !== null);
    this.edit(made.document);
    return { changed: made.changed, notAffected: input["notAffected"] };
  }

  /** Properties' pin. */
  pinElement(id: unknown, pinned: unknown): object {
    this.edit(withElementPinned(this.document(), id, pinned));
    return { pinned };
  }

  /** Create's right-click "Group". */
  groupElements(ids: unknown): object {
    const made = withElementsGrouped(this.document(), ids);
    this.edit(made.document);
    return { group: made.name, members: made.members };
  }

  /** Create's right-click "Bake together". */
  bakeTogether(input: Readonly<Record<string, unknown>>): object {
    const made = withBlocksBaked(this.document(), input);
    this.edit(made.document);
    return { group: made.name, members: made.members, pieces: 1 };
  }

  /** Create's right-click "Bake apart". */
  bakeApart(group: unknown): object {
    const made = withBlocksApart(this.document(), group);
    this.edit(made.document);
    return bakedApartAnswer(made);
  }

  /** Create's right-click "Rename…". */
  rename(input: Readonly<Record<string, unknown>>): object {
    const renamed = withElementRenamed(this.document(), input);
    this.edit(renamed.document);
    return { renamed: renamed.from, name: renamed.name };
  }

  /** Create's right-click "Add to group…". */
  addToGroup(ids: unknown, group: unknown): object {
    const joined = withElementsAdded(this.document(), ids, group);
    this.edit(joined.document);
    return { group: joined.name, members: joined.members };
  }

  /** Create's right-click "Ungroup". */
  ungroup(group: unknown): object {
    this.edit(withGroupEnded(this.document(), group));
    return { ungrouped: group };
  }

  /** Copy (Ctrl+C): kept while the AI works, as the window's clipboard. */
  copyElements(ids: unknown): object {
    this.clipboard = clipboardOf(this.document(), ids);
    return { copied: this.clipboard.placements.map((placement) => placement.id) };
  }

  /** Paste (Ctrl+V), moved by `offset` (absent: beside the copied ones). */
  paste(offset: unknown): object {
    const made = withClipboardPasted(this.document(), this.clipboard, offset);
    this.edit(made.document);
    return { pasted: made.ids };
  }

  /** The mod's details form: the texts given change, the others stay. */
  setDetails(change: Readonly<Record<string, unknown>>): object {
    const scenarios = (mod: GameLayerDocument): readonly number[] =>
      this.gameViewer().listWorlds().find((world) => world.stage === mod.stage)?.scenarios.map((entry) => entry.number) ?? gameLayerScenarios(mod);
    this.edit(withDetailsChanged(this.document(), change, scenarios));
    return { details: this.document().info, ...presentInView(this.document()) };
  }

  undo(): object {
    const back = this.history === null ? null : undone(this.history);
    if (back === null) {
      throw new Error("Nothing to undo.");
    }
    this.history = back;
    return { undone: true };
  }

  redo(): object {
    const again = this.history === null ? null : redone(this.history);
    if (again === null) {
      throw new Error("Nothing to redo.");
    }
    this.history = again;
    return { redone: true };
  }

  /** The asset a copy places (the mod's own copy of it), as the window's `assetOfPlacement`. */
  private assetOf = (placement: ModPlacement): CatalogueAsset | undefined => {
    const asset = modAssetOf(this.document(), placement.assetKey);
    return asset === undefined ? undefined : placementAsset(asset, placement);
  };

  /** The palette an element of an asset takes its materials from in the map it was captured in (the window's `ownPaletteOf`). */
  private palettesOfScene = new Map<string, Readonly<Record<string, string>>>();
  private paletteOf = (asset: CatalogueAsset, element = asset.element): string | undefined => {
    const game = this.workspace.game;
    if (game === null) {
      return undefined;
    }
    const scene = `${asset.stage}|${asset.scenario}`;
    let keys = this.palettesOfScene.get(scene);
    if (keys === undefined) {
      try {
        keys = readScenePaletteKeys(game, asset.stage, asset.scenario);
      } catch {
        keys = {};
      }
      this.palettesOfScene.set(scene, keys);
    }
    const key = element.fields["MaterialPresetKeyName"];
    return keys[typeof key === "string" && key !== "" ? key : "Default"];
  };

  /** The .bnzmap's package as Export makes it, with what keeps it from being exported. */
  private exportDraft(): { package: ExportPackage | null; blocker: string | null; pending: readonly object[] } {
    const made = modPatch(this.document(), this.assetOf, this.workspace.versions, this.paletteOf);
    const blocker = blockerText(made.blocker);
    if (blocker !== null) {
      return { package: null, blocker, pending: made.pending };
    }
    // Checked as the patcher will read it (the editor's main process does it before its checks).
    parseBnzon(made.text);
    const preview = this.session?.modPreview;
    return {
      package: { patchText: made.text, assets: made.assets, ...(preview === undefined ? {} : { preview: new Uint8Array(Buffer.from(preview, "base64")) }) },
      blocker,
      pending: made.pending,
    };
  }

  /** Export's checks: what keeps the mod from being exported, what it leaves out, the checks before export. */
  check(): object {
    const draft = this.exportDraft();
    const checks: ExportCheck[] =
      draft.package === null
        ? []
        : [
            ...exportChecks(draft.package, exportPackageBytes(draft.package).length, this.workspace.game, this.workspace.versions.gameVersion),
            ...scriptChecks(this.document().placements),
          ];
    return { blocker: draft.blocker, leftOut: draft.pending, checks };
  }

  private testInstalling = false;

  /**
   * Export's "Test install": the .bnzmap installed in a test with Kongrade Patcher's own code, after the mandatory
   * mod, nothing written to the game (editor/installTestWorker.ts). Export's "Test in game" is not offered: it writes
   * the game's mods folder, which only the user does.
   */
  async testInstall(): Promise<object> {
    if (this.workspace.installFolder === null || this.workspace.game === null) {
      throw new Error("The install folder must be chosen in the editor's Parameters.");
    }
    if (this.testInstalling) {
      throw new Error("A test install is already running.");
    }
    const draft = this.exportDraft();
    if (draft.blocker !== null || draft.package === null) {
      throw new Error(draft.blocker ?? "Nothing to install.");
    }
    const bytes = exportPackageBytes(draft.package);
    const fileName = `${parseBnzon(draft.package.patchText).name.replace(/[^0-9A-Za-z _.-]/g, "_")}.bnzmap`;
    this.testInstalling = true;
    try {
      return await new Promise<TestInstallResult>((done) => {
        // From the sources (tests) the worker is a .ts file; in the build (the MCP server) a .js file.
        const workerFile = import.meta.url.endsWith(".ts") ? "../installTestWorker.ts" : "../installTestWorker.js";
        const worker = new Worker(new URL(workerFile, import.meta.url), {
          workerData: { installFolder: this.workspace.installFolder, modatoryFolder: this.workspace.modatoryFolder, bytes, fileName, inGame: false },
        });
        let finished = false;
        const finish = (result: TestInstallResult): void => {
          if (!finished) {
            finished = true;
            clearTimeout(timeout);
            done(result);
            void worker.terminate();
          }
        };
        const timeout = setTimeout(
          () => finish({ ok: false, seconds: TEST_INSTALL_TIMEOUT_MS / 1000, error: `The install did not end within ${TEST_INSTALL_TIMEOUT_MS / 60_000} minutes: it was stopped.` }),
          TEST_INSTALL_TIMEOUT_MS,
        );
        worker.on("message", (message: { result?: TestInstallResult }) => {
          if (message.result !== undefined) {
            finish(message.result);
          }
        });
        worker.on("error", (error) => finish({ ok: false, seconds: 0, error: error.message }));
        worker.on("exit", (code) => finish({ ok: false, seconds: 0, error: `The test install stopped (code ${code}).` }));
      });
    } finally {
      this.testInstalling = false;
    }
  }

  /** "Export the .bnzmap": refused while something keeps it from being exported or a check is an error. */
  exportBnzmap(path: unknown): object {
    const full = this.checkedPath(path, "bnzmap");
    if (existsSync(full)) {
      throw new Error(`${full} exists already: give another file.`);
    }
    const draft = this.exportDraft();
    if (draft.blocker !== null || draft.package === null) {
      throw new Error(draft.blocker ?? "Nothing to export.");
    }
    const bytes = exportPackageBytes(draft.package);
    const error = exportChecks(draft.package, bytes.length, this.workspace.game, this.workspace.versions.gameVersion).find((check) => check.level === "error");
    if (error !== undefined) {
      throw new Error(`The checks before export found an error: ${JSON.stringify(error)}.`);
    }
    this.write(full, bytes);
    // Its identity frozen: renaming it later keeps the Ids, as Export does it (not a step of the history).
    if (this.history !== null) {
      this.history = { ...this.history, present: withFrozenIdKey(this.history.present) };
    }
    return { exported: full, bytes: bytes.length };
  }
}
