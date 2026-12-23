/**
 * What the viewer window receives: the objects of one scenario of a map, the switches that tie them together, and the
 * meshes of the voxel pieces. Plain data only (no game format types), so that it can cross from the main process to
 * the window, and so that this file can be used on both sides.
 */

import type { AiApp, AiAppsView } from "./aiAppTypes.ts";
import type { ExportView } from "./exportTypes.ts";
import type { NpcPoseData } from "./npcPoseData.ts";
import type { VoxelMaterialLook, VoxelMaterialPresets, VoxelMaterialSheet } from "../../core/voxel/voxelMaterialTypes.ts";
export type { VoxelMaterialLook, VoxelMaterialPresets, VoxelMaterialShine } from "../../core/voxel/voxelMaterialTypes.ts";
import type { MaterialDecor } from "../../core/voxel/materialDecorTypes.ts";
export type { MaterialDecor, MaterialDecorPlacement } from "../../core/voxel/materialDecorTypes.ts";
import type { PreviewJob } from "./terrainPreview.ts";
import type { AssetCatalogue, CatalogueAsset } from "./assetCatalogue.ts";
import type { Build } from "./myBuilds.ts";
import type { GameNameKind } from "./gameName.ts";
import type { GameNpc } from "./gameNpcList.ts";
import type { EditorSession } from "./editorSession.ts";
import type { AiLinkAnswer, AiLinkCommand } from "./aiLinkTypes.ts";
import type { RailGraph } from "./railGraph.ts";
import type { CapturedResources, ResourceOwner } from "./captureResourceTypes.ts";
import type { HeightRange, Sublayer } from "./sublayers.ts";
import type { ExportCheck, InGameTestState, TestInstallProgress, TestInstallResult } from "./exportCheckTypes.ts";
import type { InterfaceSettings, SettingsView } from "./appSettings.ts";
import type { ClearablePart, StorageView } from "./storageTypes.ts";
import type { MaterialChangeRule } from "../../core/voxel/materialChange.ts";
import type { TransformEdit } from "../../core/bnzon/transformEdit.ts";
import type { GameWorld } from "../../core/game/gameWorldTypes.ts";
import type { VoxelFieldMesh } from "../../core/voxel/voxelFieldTypes.ts";
import type { ModifierTerrainPart } from "./modifierTerrain.ts";

export type Vec3 = readonly [number, number, number];

/** What a link points to: an object of the map's lists, a switch (it lives only in links), or anything else. */
export type LinkTargetKind = "object" | "switch" | "other";

export interface SceneLink {
  /** The link's name, such as "SwitchSaveAppear" or "KeyMoveNext". */
  readonly name: string;
  readonly targetId: string;
  /** "Read", "Write" or "Normal", as the map says. */
  readonly linkType: string;
  readonly targetKind: LinkTargetKind;
  /** Something readable about the target: its comment, or its class. */
  readonly targetLabel: string;
  /**
   * A link holds a whole copy of its target (its pack name, class, place, its own links…): some targets exist only
   * there, in no list of the map (the barrel cannon's "DemoRegister", the points of "KeyMoveNext").
   */
  readonly targetUnit: string;
  readonly targetClass: string;
  /** The links inside the target's copy. */
  readonly targetLinks: readonly SceneLink[];
}

export interface SceneObject {
  readonly id: string;
  /** The list of the map that holds it, such as "ObjectList", "AreaList" or "VoxelObjList". */
  readonly list: string;
  readonly className: string;
  readonly unitName: string;
  /** Its comment when there is one, else its class. */
  readonly label: string;
  readonly position: Vec3;
  /** In degrees. */
  readonly rotation: Vec3;
  readonly scale: Vec3;
  /** The voxel geometry it shows, or null. */
  readonly pieceGeometry: string | null;
  /** A terrain piece whose shape the game makes itself (no geometry file), or null. */
  readonly piecePrimitive: PiecePrimitive | null;
  /** The 3D model it shows (its actor's "ModelArcName", see editor/viewer/objectModels.ts), or null. */
  readonly modelName: string | null;
  /** True for one of the game's voxel people: its model is only a skeleton, the game dresses it (`voxelNpcModel`). */
  readonly voxelNpc?: boolean;
  /**
   * True when the game does not read it because the map's terrain is precomputed (every field of its "VoxelField" list
   * has its "Voxel/Const/<scene>/<field>/" files): a shape or a tool of the voxel list (all but the wet zones: their
   * effect is already in the precomputed terrain), or a terrain piece of the voxel list ("VoxelFixMapParts") whose
   * "IsCreateActor" is not true (it is already in the precomputed terrain). It goes to the "source" mode
   * (editor/viewer/editModes.ts), view only.
   */
  readonly ignoredByGame: boolean;
  /** True for an object that the applied patch added. */
  readonly addedByPatch: boolean;
  /** True for an object of the game that the applied patch changed (a field or a link). */
  readonly changedByPatch: boolean;
  /** A voxel piece marked `IsEraser`: it digs into the pieces it overlaps; it is not drawn itself. */
  readonly isEraser: boolean;
  /** The erasers (their Ids) that dig into this piece: its mesh is then its own (`carvedPieceMesh`). */
  readonly carvedBy: readonly string[];
  /**
   * What it turns into what, when it is a material change piece (core/voxel/materialChange.ts): it is drawn, visually
   * only, in one material of its outputs (the first, unless its Properties choose another); else null.
   */
  readonly materialChange: MaterialChangeRule | null;
  readonly links: readonly SceneLink[];
  /** All its other fields, as tagged JSON (numbers keep their type: { "$f32": 1.5 }). */
  readonly fields: Readonly<Record<string, unknown>>;
  /** A minecart's rails and stations, from its links (editor/viewer/railGraph.ts); absent or null for other objects. */
  readonly rail?: RailGraph | null;
  /**
   * A RecycleVoxel's box B: the place, turn (degrees) and size (its Scale, metres) of the copy its
   * "RecycleTarget" link holds; the element itself is box A. Absent or null for other objects.
   */
  readonly recycleTarget?: BoxPlacement | null;
  /** Where one of the game's barrels shoots DK (editor/viewer/viewerSession.ts `gameShotIn`); absent or null for other objects. */
  readonly shot?: GameShot | null;
}

/** The shot of one of the game's barrels: from its barrel to where DK lands (or to the next barrel), and its arc. */
export interface GameShot {
  readonly from: Vec3;
  readonly landing: Vec3;
  /** The game's `ParabolaHeight`, in metres. */
  readonly arcHeight: number;
  /** The game's `IsDirect`. */
  readonly straight: boolean;
}

/** Where a box is (its centre), how it is turned (degrees) and its size. */
export interface BoxPlacement {
  readonly position: Vec3;
  readonly rotation: Vec3;
  readonly scale: Vec3;
}

/** A switch, with the objects that turn it on ("Write") and the ones that use it ("Read"). */
export interface SceneSwitch {
  readonly id: string;
  readonly label: string;
  readonly saved: boolean;
  readonly writers: readonly string[];
  readonly readers: readonly string[];
}

export interface SceneData {
  readonly stage: string;
  /** Numbered from 1, as in .bnzon patches. */
  readonly scenario: number;
  readonly scenarioCount: number;
  readonly objects: readonly SceneObject[];
  readonly switches: readonly SceneSwitch[];
  /** The name of the applied patch, or null when the map is shown as the game has it. */
  readonly patchName: string | null;
  readonly patchReport: readonly string[];
  readonly warnings: readonly string[];
  /** The terrain material presets of this scenario (see core/voxel/voxelMaterials.ts). */
  readonly materialPresets: VoxelMaterialPresets;
}


/** A texture kept compressed for the window (BC7, which the graphics card reads itself): its levels, largest first. */
export interface CompressedTexture {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly levels: readonly Uint8Array[];
}

/** A texture decoded for the window: RGBA, 8 bits per channel, sRGB. */
export interface DecodedTexture {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
}

/**
 * A terrain piece that the game shapes itself ("InitShapeType: Primitive"): a cube or an upright cylinder, one unit
 * across, centered on the object and stretched by its scale; and its material slot ("Crystal_Type_01").
 */
export interface PiecePrimitive {
  readonly kind: "cube" | "cylinder";
  readonly slot: string;
}

export interface PieceMeshMaterial {
  /** The material slot, such as "Rock_Type_00". */
  readonly name: string;
  readonly positions: Float32Array;
  readonly indices: Uint32Array;
}

/** A piece of Create's terrain preview: the copy it comes from, its mesh, and what the painter did (editor/viewer/terrainPreview.ts). */
export interface PreviewPieceMesh extends PieceMeshData {
  readonly placementId: string;
  readonly drops: number;
  readonly hits: number;
}

export interface PieceMeshData {
  readonly geometry: string;
  readonly materials: readonly PieceMeshMaterial[];
  /** The block size used to read the voxels (1 = full resolution). */
  readonly reduction: number;
  /** Why some or all of the piece could not be shown, or null. */
  readonly problem: string | null;
}

/** One shape of a game model, in the rest pose, in the model's frame. */
export interface ObjectModelPart {
  readonly shape: string;
  readonly material: string;
  readonly positions: Float32Array;
  /** Unit length, or null when the shape has none. */
  readonly normals: Float32Array | null;
  /** u, v per vertex (the first set, "_u0"), or null when the shape has none. */
  readonly textureCoordinates: Float32Array | null;
  /** Its material's colour texture (a name for `colorTexture`), or null when it has none the game holds. */
  readonly colorTexture: string | null;
  /** Its material's opacity texture ("_o0": opacity in red, green and blue), or null. */
  readonly opacityTexture: string | null;
  /**
   * How its material draws ("gsys_render_state_mode"): "opaque" (with an opacity texture, the see-through pixels are
   * cut out), "translucent" (blended with what is behind) or "custom" (skies and special effects).
   */
  readonly renderMode: "opaque" | "translucent" | "custom";
  /** Which faces its material draws ("gsys_render_state_display_face"). */
  readonly faces: "front" | "back" | "both";
  /**
   * True when its material takes the look of a terrain material (samplers "_va0", "_vn0", "_vc0" with the game's dummy
   * textures): the one that the object's own "MaterialType" and "MaterialTypeSlotId" pick in its preset.
   */
  readonly terrainMaterial: boolean;
  /** The game's terrain material it takes whatever the object says (a voxel NPC's body and legs), or null. */
  readonly gameMaterial: string | null;
  readonly indices: Uint32Array;
}

/** The 3D model of a game object (editor/viewer/objectModels.ts). */
export interface ObjectModelData {
  readonly name: string;
  readonly parts: readonly ObjectModelPart[];
  /** Why the model could not be shown, or null. */
  readonly problem: string | null;
}

/** A captured element, as `assetShapes` needs it to find its look. */
export interface ShapeRequest {
  readonly list: string;
  readonly className: string;
  readonly unitName: string;
  /** Its fields, as tagged JSON (core/bnzon/taggedValue.ts). */
  readonly fields: Readonly<Record<string, unknown>>;
}

/** How an element looks: its voxel geometry, the primitive the game shapes, or its model (at most one; none: a marker). */
export interface ElementShape {
  readonly pieceGeometry: string | null;
  readonly piecePrimitive: PiecePrimitive | null;
  readonly modelName: string | null;
  /** True for one of the game's voxel people (see `SceneObject.voxelNpc`). */
  readonly voxelNpc?: boolean;
}

/** The looks of an asset's elements, and the presets of the map they were captured in (each slot's game material). */
export interface AssetShapes {
  readonly shapes: readonly ElementShape[];
  readonly materialPresets: VoxelMaterialPresets;
  /** The palettes the map's scene declares: key → the game's preset name ({ Default: "RaceLevel00" }). */
  readonly paletteKeys: Readonly<Record<string, string>>;
}

/** What the window can ask the main process (see editor/preload.cts). */
export interface ViewerApi {
  status(): Promise<ViewerStatus>;
  /** The maps of the game: the worlds in its order, then the other kinds of map (each with its scenarios). */
  worlds(): Promise<GameWorld[]>;
  /** The sinkholes of the scene last opened: each peg and the hole under it. */
  sinkholes(): Promise<SinkholeShape[]>;
  /** The precomputed terrain of the scene last opened, one mesh per field (core/voxel/voxelConst.ts). */
  voxelFields(heights: HeightRange | null): Promise<VoxelFieldMesh[]>;
  /**
   * What captured elements need besides their links (editor/viewer/captureResources.ts), in the scene last opened, and the
   * placed elements among them as the map writes them (tagged JSON, with their links and the copies they hold).
   */
  captureResources(owners: readonly ResourceOwner[]): Promise<{ resources: CapturedResources; objects: Record<string, unknown> }>;
  /** The sublayers of a scenario of a game map, without opening it (editor/viewer/sublayers.ts). */
  sublayers(stage: string, scenario: number): Promise<Sublayer[]>;
  /** The terrain the area shapes of the scene last opened make (editor/viewer/modifierTerrain.ts). */
  modifierTerrain(): Promise<ModifierTerrainPart[]>;
  /** The app's parameters (editor/viewer/appSettings.ts). */
  settings(): Promise<SettingsView>;
  /** Changes interface choices (only to listed values; never a folder); answers the parameters as they now are. */
  changeSettings(change: Partial<InterfaceSettings>): Promise<SettingsView>;
  /** The space Kongrade takes on the computer, part by part (the Parameters' "Storage"). */
  storage(): Promise<StorageView>;
  /** Clears one of the two caches; answers the space as it now is. */
  clearStorage(part: ClearablePart): Promise<StorageView>;
  chooseInstallFolder(): Promise<ViewerStatus>;
  /** The AI apps the Parameters' "AI assistant" links to the editor, and the settings for any other (editor/ai/aiAppLinks.ts). */
  aiApps(): Promise<AiAppsView>;
  /** Links (true) or unlinks (false) one of them; answers them as they now are. */
  linkAiApp(app: AiApp, link: boolean): Promise<AiAppsView>;
  /** Puts the settings for another AI app on the clipboard. */
  copyAiSettings(): Promise<void>;
  /** Opens the project's page (core/about/about.ts, `PROJECT_PAGE`) in the user's browser. */
  openProjectPage(): Promise<void>;
  /** Asks the user for a mod file; null when they cancel. */
  choosePatch(): Promise<PatchSummary | null>;
  /**
   * Writes into the file of a mod the user opened its details (name, layers, author, version, description…) and the
   * moves of its elements (one setField per changed axis, see core/bnzon/transformEdits.ts).
   */
  saveMod(path: string, details: ModDetails, moves: readonly TransformEdit[]): Promise<PatchSummary>;
  openScene(request: OpenSceneRequest): Promise<SceneData>;
  pieceMesh(geometry: string): Promise<PieceMeshData>;
  /** Create's terrain preview: the copied pieces with the mod's rains painted, meshed (only to see; nothing is written). */
  terrainPreview(jobs: readonly PreviewJob[]): Promise<PreviewPieceMesh[]>;
  /** How far the terrain preview being baked is (0 to 1), told while the main process paints. */
  onBakeProgress(listener: (share: number) => void): void;
  /** How captured elements look (Create draws its copies with them), read from the game; see `ViewerSession.assetShapes`. */
  assetShapes(stage: string, scenario: number, elements: readonly ShapeRequest[]): Promise<AssetShapes>;
  /** The characters of the "NPCs" category kept on the user's PC for this game, with their pictures (none yet: []). */
  keptGameNpcs(): Promise<CatalogueAsset[]>;
  /** Keeps them there (editor/viewer/gameNpcList.ts). */
  keepGameNpcs(assets: readonly CatalogueAsset[]): Promise<void>;
  /** One character of the category read from the user's game; null: not in it (DK Island is add-on content). */
  gameNpc(unit: string): Promise<GameNpc | null>;
  /** An NPC's lines in every language of the game, by language then line (editor/viewer/npcTexts.ts). */
  npcTexts(stage: string, npcId: string): Promise<Partial<Record<string, Record<string, string>>>>;
  /** A banana's or a checkpoint's names in every language of the game, by language then key (editor/viewer/npcTexts.ts). */
  gameNameTexts(stage: string, id: string, field: GameNameKind["field"]): Promise<Partial<Record<string, Record<string, string>>>>;
  /**
   * An NPC's skeleton posed as an animation starts (null: the wait its row's "WaitAnim" gives), with the animations it
   * has (editor/viewer/npcPose.ts).
   */
  npcPose(actor: string, waitAnim: number | null, animation: string | null): Promise<NpcPoseData>;
  /** The decor the game puts on one of its materials (core/voxel/materialDecor.ts). */
  materialDecor(material: string): Promise<MaterialDecor>;
  /** What a game piece's voxel file weighs (bytes, compressed) made again on cells of `cellSize` metres, before any rain. */
  pieceFileSize(piece: string, cellSize: number): Promise<number>;
  /**
   * The decor a level of the game placed ahead inside an area (core/voxel/placedDecor.ts), by model, the most first; null
   * when the game has none for that level and scenario.
   */
  decorUnder(
    stage: string,
    scenario: number,
    area: { readonly model: string; readonly center: Vec3; readonly rotation: Vec3; readonly scale: Vec3 },
  ): Promise<readonly { readonly model: string; readonly count: number }[] | null>;
  /** Writes a file of texts the user chooses (false: cancelled; editor/viewer/gameTexts.ts). */
  exportTexts(text: string, name: string): Promise<boolean>;
  /** Reads a file of texts the user chooses (null: cancelled). */
  importTexts(): Promise<string | null>;
  /** A game model (by its name, "ModelArcName"), at one level of detail (0: the most detailed). */
  objectModel(name: string, level: number): Promise<ObjectModelData>;
  /** One of the game's voxel people, whole, as it looks in a map (editor/viewer/voxelNpcModel.ts). */
  voxelNpcModel(actor: string, stage: string): Promise<ObjectModelData>;
  /** The mesh of a piece of the scene last opened that erasers dig into (by its Id). */
  carvedPieceMesh(objectId: string): Promise<PieceMeshData>;
  /** How a material of the game looks (its texture's name and average colour). */
  voxelMaterialLook(material: string): Promise<VoxelMaterialLook>;
  /** What the game says of a material: its type and how it behaves (its sheet in the material picker). */
  voxelMaterialSheet(material: string): Promise<VoxelMaterialSheet>;
  /** Every palette of the game (a material preset, by its game name), each type's materials in order. */
  voxelPalettes(): Promise<VoxelMaterialPresets>;
  /** The materials of the game's palettes that DK eats when he breaks them. */
  edibleMaterials(): Promise<readonly string[]>;
  /** The moods a sublayer may borrow: each level's environment and its profiles. */
  environmentMoods(): Promise<readonly { readonly environment: string; readonly profiles: readonly string[] }[]>;
  /** The values a level's profile starts with, for the settings a mood changes by hand (by hash). */
  moodValues(environment: string, profile: string): Promise<Record<string, number | readonly number[]>>;
  /** The palettes a scenario's scene declares: key → the game's preset name. */
  scenePalettes(stage: string, scenario: number): Promise<Record<string, string>>;
  /** A colour texture of the game's terrain, decoded (or read from the user's cache); null when it cannot be read. */
  colorTexture(texture: string): Promise<DecodedTexture | null>;
  /** A packed texture of the terrain ("_Pnrm"), kept in BC7, half size and smaller; null when it cannot be read. */
  voxelPackedTexture(texture: string): Promise<CompressedTexture | null>;
  /** The asset catalogue (editor/viewer/assetCatalogue.ts), kept in the user's own folder; empty at first. */
  catalogue(): Promise<AssetCatalogue>;
  /** Keeps the catalogue (only assets of the expected shape); answers it as it was written. */
  saveCatalogue(catalogue: AssetCatalogue): Promise<AssetCatalogue>;
  /** The user's own builds (editor/viewer/myBuilds.ts, the catalogue's "My builds"), kept beside the catalogue. */
  builds(): Promise<readonly Build[]>;
  /** Keeps the builds (only those of the expected shape); answers them as they were written. */
  saveBuilds(builds: readonly Build[]): Promise<readonly Build[]>;
  /**
   * Saves the session (editor/viewer/editorSession.ts, checked again by the main process) in the session file opened or
   * saved last, or in a file the user chooses (the first time, or always with `saveAs`); null when they cancel.
   */
  saveSession(text: string, saveAs: boolean): Promise<SessionFile | null>;
  /** The autosave: saves the session into its own file, never asking; null while the session has no file yet. */
  autosaveSession(text: string): Promise<SessionFile | null>;
  /** Asks the user for a session file and reads it; null when they cancel. */
  openSession(): Promise<SessionFile | null>;
  /** Forgets the session file (after "New", the next Save asks for one). */
  forgetSession(): Promise<void>;
  /** Export: asks the user for a .bnzmap and imports it as the package being prepared; null when they cancel. */
  exportImport(): Promise<ExportView | null>;
  /** Export: the package being prepared (null: none), after a session was opened. */
  exportCurrent(): Promise<ExportView | null>;
  /** Export: the package with its patch's details changed (kept in the session when it is saved). */
  exportDetails(details: ModDetails): Promise<ExportView>;
  /** Export: the bytes of one of the package's files, by its name in the package (null: no such file). */
  exportFile(name: string): Promise<Uint8Array | null>;
  /** Export: the preview (its PNG) of what Export shows, the .bnzmap imported's or the session's mod's; null: none. */
  exportPreview(): Promise<Uint8Array | null>;
  /** Export: asks for a picture on disk; answers it as a PNG with its size (null: cancelled). */
  exportReadPicture(): Promise<{ png: Uint8Array; width: number; height: number } | null>;
  /** Export: makes this PNG of 275 × 154 the preview of what Export shows. */
  exportSetPreview(bytes: Uint8Array): Promise<void>;
  /** Export: takes the preview away. */
  exportRemovePreview(): Promise<void>;
  /**
   * Export: writes a .bnzmap where the user chooses, to share: the session's mod, made of `patchText` (its patch.bnzon), or with null the
   * .bnzmap imported. Answers its file name (null: cancelled).
   */
  /** Writes the session's mod (its patch and its own files, by their path below "assets/") or the .bnzmap imported (null). */
  exportBnzmap(patchText: string | null, assets: ReadonlyMap<string, Uint8Array>): Promise<string | null>;
  /** Export: the checks before export of the same package (editor/viewer/exportChecks.ts), the errors first. */
  exportChecks(patchText: string | null, assets: ReadonlyMap<string, Uint8Array>): Promise<ExportCheck[]>;
  /** Export: installs the same package in a test with Kongrade Patcher's code (editor/installTestWorker.ts). */
  exportTestInstall(patchText: string | null, assets: ReadonlyMap<string, Uint8Array>): Promise<TestInstallResult>;
  /** Export's test in game: the mod installed in place of the user's "mods" folder, the game launched (main.ts). */
  exportTestInGame(patchText: string | null, assets: ReadonlyMap<string, Uint8Array>): Promise<void>;
  /** Where the test in game is (asked when Export opens). */
  inGameTestState(): Promise<InGameTestState>;
  /** Puts the user's "mods" folder back now (the game closed). */
  inGameTestRestore(): Promise<void>;
  /** Each step of the test in game. */
  onInGameTest(listener: (state: InGameTestState) => void): void;
  /** Export: how far the test install is, while it runs. */
  onTestInstallProgress(listener: (progress: TestInstallProgress) => void): void;
  /** A tool call of the AI linked to the editor (editor/viewer/aiLinkTypes.ts), for the window to run. */
  onAiCommand(listener: (command: AiLinkCommand) => void): void;
  /** The window's answer to a tool call of the AI. */
  aiAnswer(answer: AiLinkAnswer): Promise<void>;
}

/** A session file saved or opened: its name (not its path) and the session as it was read or written. */
export interface SessionFile {
  readonly name: string;
  readonly session: EditorSession;
}

export interface ViewerStatus {
  /** The recomp install folder in use, or null when none is found yet. */
  readonly installFolder: string | null;
  readonly problem: string | null;
  /** The maps of the game, by name. */
  readonly stages: readonly string[];
  /**
   * What the command line asks to open first ("--stage=<map>", "--scenario=<n>", and a .bnzmap or .bnzon file), or
   * null for each thing it does not say.
   */
  readonly start: { readonly stage: string | null; readonly scenario: number | null; readonly patch: PatchSummary | null };
}

/** A mod file the user chose: what the window needs to open it. */
export interface PatchSummary {
  readonly path: string;
  /** The mod's name, from its patch. */
  readonly name: string;
  /** The one map the mod changes, and the scenario to open. */
  readonly map: string;
  readonly scenario: number;
  /** What the Properties tab shows when nothing is selected: from the patch's header. */
  readonly author: string;
  readonly version: string | null;
  readonly description: string | null;
  readonly contact: string | null;
  readonly website: string | null;
  readonly releaseNotes: string | null;
  /** How many layers ("strates") the creation makes. */
  readonly layerCount: number;
  /** The layers' names (its patch's "sublayerNames"; none: empty). */
  readonly sublayerNames: readonly string[];
  /** A mod that changes the game's own content (its patch's `risky`): the window warns before opening it. */
  readonly risky: boolean;
}

/** The details of a mod that its author can change in the editor. */
export interface ModDetails {
  readonly name: string;
  readonly layerCount: number;
  /** The layers' names, one per layer (empty texts: not named), in the patch's "sublayerNames". */
  readonly sublayerNames: readonly string[];
  readonly author: string;
  readonly version: string | null;
  readonly description: string | null;
  readonly contact: string | null;
  readonly website: string | null;
  /** What changed in this version (Kongrade Patcher shows it at an update). */
  readonly releaseNotes: string | null;
}

export interface OpenSceneRequest {
  readonly stage: string;
  readonly scenario: number;
  /** A .bnzmap or .bnzon file to apply in memory first, or null. */
  readonly patchPath: string | null;
  /** Or a .bnzon patch as text (the Create environment's work, editor/viewer/createDocument.ts), checked by its parser. */
  readonly patchText?: string | null;
}

/** A sinkhole: its peg (a SinkholeGenerator, broken to open it) and its hole (the "Sinkhole" in the peg’s links). */
export interface SinkholeShape {
  readonly pegId: string;
  readonly pegPosition: Vec3;
  /** The hole’s Translate (the top of its shaft) and Scale (5 m of radius per unit of the larger of X and Z; 5 m of depth per unit of Y). */
  readonly position: Vec3;
  readonly scale: Vec3;
}
