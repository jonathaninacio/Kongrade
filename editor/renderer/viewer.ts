/**
 * The editor's window: shows one scenario of a map in 3D, with a mod applied in memory or not, and the mod being made (Create).
 *
 * Four edit modes (scene, source, area, action; see editor/viewer/editModes.ts): only the elements of the current mode can
 * be clicked; the others are drawn see-through or hidden. The scene mode shows what the game draws. Boxes are always
 * see-through, less so in the area mode. The info window
 * (right) shows the clicked element: its fields, its links and the switches that tie it to others, and for a terrain
 * piece its materials. The status bar (bottom) shows the position under the mouse.
 *
 * It reads nothing by itself: everything comes from the main process through `window.viewer` (editor/preload.cts).
 */

import { shownNumber, shownNumbers } from "../../core/formats/numbers.ts";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutlinePass } from "three/addons/postprocessing/OutlinePass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { modesOfPlacement } from "../viewer/placementModes.ts";
import { EDIT_MODES, editModeOf, simpleShapeOf, terrainToolRole, type EditMode, type Environment, type SimpleShape, type TerrainToolRole, isDistantView } from "../viewer/editModes.ts";
import { labelAppearance, MAX_SHOWN_LABELS, placeLabels, type LabelAppearance } from "../viewer/labelLayout.ts";
import { RING_EDGE_ON, stretchArrow, stretched, stretchFactor, turnAlong, turnFurther, turnStart, type TurnDrag } from "../viewer/handleDrag.ts";
import { groupByName } from "../viewer/resultGroups.ts";
import type {
  BoxPlacement,
  ElementShape,
  ModDetails,
  ObjectModelData,
  ObjectModelPart,
  PatchSummary,
  PieceMeshData,
  PiecePrimitive,
  SceneData,
  GameShot,
  SceneObject,
  SceneSwitch,
  Vec3,
  ViewerApi,
  MaterialDecor,
  ViewerStatus,
  VoxelMaterialPresets,
  VoxelMaterialShine,
} from "../viewer/sceneData.ts";
import { chooseVoxelMaterial, presetsOfChosenPalette } from "../viewer/voxelMaterialChoice.ts";
import { materialChangeOf, slotNameOf } from "../../core/voxel/materialChange.ts";
import { rainfallAreaOf, readRainfall } from "../viewer/rainfall.ts";
import { selectionAfter, selectionAfterBox, selectionAfterGroup } from "../viewer/selection.ts";
import { deltaBetween, movedWithGroup } from "../viewer/groupTransform.ts";
import { bakedGroupOf, bakedMembers, bakedNames } from "../viewer/bakedGroups.ts";
import { bakeProblem, bakeProblemText, bakeSelection, groupProblem, joinProblem, scriptsUsing, withBakedApart, withBakedKept, withBakedTogether, type BakeProblem } from "../viewer/bakeTogether.ts";
import { entirelyInside, isBoxDrag, rectBetween, type ScreenCorner, type ScreenPoint } from "../viewer/boxSelection.ts";
import { elementKind } from "../viewer/elementKind.ts";
import { paintersOf, placedPieceBox, type PainterCandidate, type UprightBox } from "../viewer/piecePainters.ts";
import { previewJobs, type PreviewAsset, type PreviewJob } from "../viewer/terrainPreview.ts";
import { canUngroup, placementAsset, withPlacementUngrouped } from "../viewer/placementAsset.ts";
import { DEFAULT_ORBIT, orbitDepth } from "../viewer/orbitDepth.ts";
import { npcPoseSection } from "./npcPosePicture.ts";
import { rainfallPictures } from "./rainfallPictures.ts";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { icon, screwAndNutIcon, tagIcon, texturesIcon, type IconName } from "../../ui/icons.ts";
import { MOOD_HASHES, OWN_MOOD, type MoodValue, type MoodValues } from "../../core/game/moodSettings.ts";
import {
  DISTANCE_RANGE,
  MOOD_CONTROLS,
  exposureOffset,
  pictureNumber,
  withPictureNumber,
  changedSettings,
  colourToHex,
  distanceToSlider,
  MIST_MIN_DISTANCE,
  drawMoodPreview,
  hasClearAir,
  hashesOf,
  hexToColour,
  joinColour,
  numberOf,
  sliderToDistance,
  splitColour,
  withClearAir,
  withExposure,
  withHazeStart,
} from "../viewer/moodControls.ts";
import { MOOD_PRESETS, presetMood, presetOf } from "../viewer/moodPresets.ts";
import { SettingsPage } from "./settingsPage.ts";
import { placedCard } from "../viewer/assetPlacing.ts";
import { buildOfGroup, withBuild, withoutBuild, type Build } from "../viewer/myBuilds.ts";
import {
  blockerText,
  cardList,
  clipboardOf,
  documentView,
  PASTE_STEP,
  vectorOf,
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
  buildToAdd,
  idsOf,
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
} from "../viewer/aiCommands.ts";
import type { AiLinkCommand } from "../viewer/aiLinkTypes.ts";
import { bananasOf, modPatch, scriptTargetOf, type AppVersions } from "../viewer/modExport.ts";
import { setUpExportPage, type ModDraft } from "./exportPage.ts";
import { setUpImportPage } from "./importPage.ts";
import { setUpScriptPage, memoryWords } from "./scriptPage.ts";
import { decodeTriangles, isModelPlacement, modelKey, modelOfPlacement, modelsOf, withModel, type ImportedModel } from "../viewer/modDocument.ts";
import { buildMeshPiece } from "../../core/voxel/meshPiece.ts";
import { ROUNDED_FORMS, SOLID_RELIEF_LIMITS, SOLID_SIDES_LIMITS, type SolidRelief } from "../../core/voxel/solids.ts";
import { buildShapedPieceMesh } from "../viewer/shapedPieceMesh.ts";
import { setUpEnvironmentMenu } from "./environmentMenu.ts";
import {
  isRecyclePair,
  gameLayerScenarios,
  newGameLayer,
  withOtherScenarios,
  type GameLayerDocument,
  newSublayer,
  placementTunnel,
  modAssetOf,
  withUsedAssetsOnly,
  floorBoxOf,
  isFixedPlacement,
  FLOOR_BOX_METRES,
  withWorldLimitChanged,
  withWorldLimitCovered,
  worldLimitOf,
  isIntroCamera,
  isMovingCamera,
  isReturnCamera,
  showsIntroView,
  withReturnCameraSame,
  introCamerasOf,
  withIntroCameras,
  type IntroPart,
  DEFAULT_INTRO_CAMERAS,
  INTRO_DURATION_LIMITS,
  isWorldResetBlock,
  worldResetOf,
  isTakenAway,
  withTakenAway,
  withWorldReset,
  isVoxelSolid,
  voxelSolidOf,
  RELIEF_SIZES,
  RELIEF_STRENGTHS,
  SOLID_ROUNDING_MAX,
  SOLID_ROUNDING_STEP,
  withVoxelSolid,
  withVoxelSolidLabel,
  modelWithPartMaterials,
  VOXEL_SOLID_NAME_MAX,
  type VoxelSolid,
  CUSTOM_RAIN_LIMITS,
  CUSTOM_RAIN_STEPS,
  withCustomRainModel,
  customRainOf,
  isCustomRain,
  withCustomRain,
  isWaterBlock,
  waterOf,
  withWater,
  WATER_LOOKS,
  type WaterType,
  type CustomRain,
  type RainBehaviour,
  type WorldResetMood,
  isReturnCannon,
  RETURN_CANNON_KEY,
  RETURN_CANNON_MODEL,
  RETURN_CANNON_NAME,
  tunnelOfPlacement,
  RECYCLE_VOXEL_NAME,
  recycleBox,
  recycleSize,
  withRecycleBoxChanged,
  withoutPlacements,
  withPlacement,
  withPlacementName,
  withPlacementDialogue,
  withPlacementPinned,
  withNotAffectedByRain,
  withPlacementCellSize,
  withPlacementMaterialChoice,
  withModInfo,
  EMPTY_MOD_INFO,
  withTidiedPlacements,
  withFrozenIdKey,
  type ModInfo,
  withPlacementPriority,
  withPlacementWaitAnim,
  cellSizeOf,
  DEFAULT_PIECE_CELL_SIZE,
  PRIORITY_RANGE,
  withPlacementDigDepth,
  PIECE_CELL_SIZES,
  pieceTypeOf,
  DIG_DEPTH_MAX,
  withSwitch,
  SWITCH_NAME_MAX,
  withPlacementTransformed,
  withTunnelMoved,
  clickedCopies,
  groupMembers,
  copiedPlacements,
  groupOfSelection,
  elementName,
  ELEMENT_NAME_MAX,
  groupNames,
  withAddedToGroup,
  withGroup,
  withGroupRenamed,
  withPlacementRenamed,
  withoutGroup,
  type ModDocument,
  type Tunnel,
  type TunnelName,
  type ModKind,
  type ModPlacement,
  type PlacementTransform,
  type RecycleBoxName,
} from "../viewer/modDocument.ts";
import { readSession, sessionText, type EditorSession, type SessionCamera } from "../viewer/editorSession.ts";
import { BLOCK_MODES, CreatorScene, placeCopy, showRecycleTargets } from "./creatorScene.ts";
import {
  DEFAULT_LANES,
  DEFAULT_SCRIPT,
  isScriptBlock,
  newRuleId,
  scriptOf,
  scriptDoing,
  scriptsActingOn,
  scriptTargets,
  SCRIPT_COLORS,
  SCRIPT_KEY,
  SCRIPT_LIST_MAX,
  SCRIPT_NAME,
  SCRIPT_WAIT_MAX,
  type Script,
  type ScriptAction,
  type ScriptActionKind,
  type ScriptColor,
  type ScriptEvent,
  type ScriptEventKind,
} from "../viewer/scriptBlock.ts";
import { isSwitchAnd, switchConnections, switchInSlot, switchSlotsOf, withSwitchLink, type SwitchSlot } from "../viewer/switchLinks.ts";
import {
  elementsByRegion,
  elementsInside,
  isRegion,
  regionNameRefusal,
  regionOf,
  REGION_COLOR_NAMES,
  REGION_COLORS,
  REGION_DESCRIPTION_MAX,
  REGION_NAME_MAX,
  REGION_REFUSALS,
  REGION_TASK_MAX,
  regionsOf,
  withRegionColor,
  withRegionDescription,
  withRegionNamed,
  withRegionTaskAdded,
  withRegionTaskDone,
  withRegionTaskRemoved,
  type RegionRefusal,
} from "../viewer/regionBlock.ts";
import { DEATH_ZONE_COLOR, isDangerZone, isDeathZone, isSurviveZone, SURVIVE_ZONE_COLOR, WORLD_WALL_COLOR } from "../viewer/dangerZone.ts";
import { isTriggerArea, TRIGGER_AREA_COLOR, TRIGGER_AREA_NAME_MAX, triggerAreaNameRefusal } from "../viewer/triggerArea.ts";
import { inShownOrder } from "../viewer/elementOrder.ts";
import { placeRecycleBox, RecycleLook, TARGET_OPACITY } from "./recycleDrawing.ts";
import { BARREL_ARC_LIMITS, LONE_BARREL_MODEL, barrelOf, barrelReach, flightOf, isBarrel, isCurvedShot, nextBarrels, shotLength, shotTop, withAlone, withBarrel, withBarrelPartMoved, withBarrelsFollowing, withBarrelToElement, withItself, withTarget, type BarrelPart, type BarrelShot } from "../viewer/barrelBlock.ts";
import { canLandOn } from "../viewer/barrelTargets.ts";
import { BARREL_PARTS, BarrelLook, barrelOnBase, placeBarrel, placeShot, ringGripPoint } from "./barrelDrawing.ts";
import { newSceneShot, scriptsOfTalk, talkSeconds, usersOfCamera, withScriptKeepingCamera } from "../viewer/scriptCamera.ts";
import { DEFAULT_SCENE_SHOT, onScreenSeconds, type SceneShot } from "../viewer/sceneShot.ts";
import { cameraMenu, comesBackForm } from "./sceneShotForm.ts";
import { withCameraChanged } from "../viewer/aiCameras.ts";
import { cameraAimOf, CAMERA_DISTANCE_LIMITS, CAMERA_NAME_MAX, isCamera, turnedAim, withCameraName, type AimPart, type CameraAim } from "../viewer/cameraBlock.ts";
import { aimReach, cameraViewAim, cameraViewsOf, hasCameras, withCameraPartMoved, withCameraViewAim, type CameraView } from "../viewer/cameraViews.ts";
import { CAMERA_FOVY, aimThreeCamera, CAMERA_SIDES_NAME, cameraPartOfNode, placeCameras, showCameraCones } from "./cameraDrawing.ts";
import { CameraPicture, drawnWithout, frameInView, pictureFrom } from "./cameraPicture.ts";
import { setUpNewDialog } from "./newDialog.ts";
import { DEFAULT_HISTORY_STEPS, recorded, redone, startHistory, trimmed, undone, type EditHistory } from "../viewer/editHistory.ts";
import { edibleMark, materialFacts, materialOfSlot, materialPicture, setUpMaterialPicker, type MaterialChoice, type MaterialPickerSource } from "./materialPicker.ts";
import { scriptChecks } from "../viewer/scriptChecks.ts";
import { askedLook, askedPlace, framingDistance, lookFrom } from "../viewer/aiLook.ts";
import { askedMap, askedPictures, capturedCard, cardPictures, elementPicture, elementsOfIds, mapElementList, openedMap, mapList } from "../viewer/aiCapture.ts";
import { materialList, paletteSceneOf, scenePaletteCount, withMaterialChosen } from "../viewer/aiMaterials.ts";
import { otherScriptsOf, scriptChoicesOf, scriptCopiesOf, START_EVENT_KINDS, withScriptChanged } from "../viewer/aiScripts.ts";
import { dialogueOffer, textsFileForAi, withNameChanged, withNpcTextsChanged } from "../viewer/aiDialogue.ts";
import { elementTexts, textsFileName, withTextsFileImported } from "../viewer/modTexts.ts";
import type { AssetPicture, CapturedElement, CatalogueAsset } from "../viewer/assetCatalogue.ts";
import { setFoldShut, watchFolds } from "./propertyFolds.ts";
import { SCRIPT_NAME_MAX } from "../viewer/aiScripts.ts";
import { ASSET_DRAG_TYPE, askName, BUILT_IN_ASSETS, CataloguePanel, SOLID_TOOL_ASSETS, isBuiltIn, placeableName, type BuiltInAsset, type Placeable } from "./cataloguePanel.ts";
import { askConfirm } from "../../ui/confirmDialog.ts";
import {
  clipLine,
  DEFAULT_LANGUAGE,
  fitsShape,
  GAME_LANGUAGES,
  isGameLanguage,
  LANGUAGE_NAMES,
  textsFileExport,
  visibleLength,
  type GameLanguage,
  type LanguageTexts,
  type TextShape,
} from "../viewer/gameTexts.ts";
import {
  BALLOON_LINE_LENGTH,
  balloonLines,
  balloonText,
  canGiveBanana,
  CONVERSATION_SHAPE,
  DIALOGUE_LINES,
  dialogueKindOfAsset,
  dialogueKindsFor,
  isConversationLine,
  lineShape,
  withDialogueKind,
  withDialogueScene,
  lineCondition,
  newDialogue,
  withGivenBananaName,
  withLineText,
  withoutTexts,
  type DialogueKind,
  type LineKey,
  type NpcDialogue,
} from "../viewer/npcDialogue.ts";
import { BANANA_NAME, BANANA_NAME_LENGTH, BANANA_NAME_SHAPE } from "../viewer/bananaName.ts";
import { CHECKPOINT_NAME } from "../viewer/checkpointName.ts";
import { newGameName, withGameNameText, type GameName, type GameNameKind } from "../viewer/gameName.ts";
import { GAME_NAME_KINDS, nameKindOfAsset } from "../viewer/gameNameKinds.ts";
import { turnaroundPicture, type PicturePart } from "./assetPictures.ts";
import { GAME_NPCS, isUncapturedNpc, type GameNpc } from "../viewer/gameNpcList.ts";
import { captureAssets, captureGroup, EMPTY_CATALOGUE, withAssets, withoutAsset, type AssetCatalogue } from "../viewer/assetCatalogue.ts";
import { SliceTool, type SliceHandle } from "./sliceTool.ts";
import { FirstPersonCamera, keyNames } from "./firstPerson.ts";
import { MAP_KINDS, type GameWorld, type MapKind } from "../../core/game/gameWorldTypes.ts";
import { inHeights, sublayersOf, type Sublayer } from "../viewer/sublayers.ts";
import type { RailGraph } from "../viewer/railGraph.ts";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { translateStepLabel } from "../viewer/stepLabels.ts";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { AXES, type TransformEdit } from "../../core/bnzon/transformEdit.ts";
import {
  actionOfHotkey,
  clusteredDitherMatrix,
  DEFAULT_HOTKEYS,
  hotkeyLabel,
  hotkeyOf,
  MOUSE_LAYOUT_BUTTONS,
  type DitherSize,
  type MouseDrag,
  type Hotkeys,
  type MenuIconSize,
  type MouseLayout,
  type TerrainDetail,
  type SettingsView,
} from "../viewer/appSettings.ts";
import { text } from "./strings.ts";
import { THEME_3D } from "./theme.ts";

declare global {
  interface Window {
    readonly viewer: ViewerApi;
  }
}

const api = window.viewer;

// ---------- page elements ----------

function element<T extends HTMLElement>(id: string, kind: new () => T): T {
  const found = document.getElementById(id);
  if (!(found instanceof kind)) {
    throw new Error(`The page has no ${kind.name} "${id}".`);
  }
  return found;
}

const openModButton = element("open-mod", HTMLButtonElement);
const saveModButton = element("save-mod", HTMLButtonElement);
const installModButton = element("install-mod", HTMLButtonElement);
const newSessionButton = element("new-session", HTMLButtonElement);
const openSessionButton = element("open-session", HTMLButtonElement);
const saveSessionButton = element("save-session", HTMLButtonElement);
const importBnzmapButton = element("import-bnzmap", HTMLButtonElement);
const undoEditButton = element("undo-edit", HTMLButtonElement);
const redoEditButton = element("redo-edit", HTMLButtonElement);
const exportBnzmapButton = element("export-bnzmap", HTMLButtonElement);
const chooseMapButton = element("choose-map", HTMLButtonElement);
const mapPopover = element("map-popover", HTMLDivElement);
const chooseScenarioButton = element("choose-scenario", HTMLButtonElement);
const chooseSublayerButton = element("choose-sublayer", HTMLButtonElement);
const sublayerPopover = element("sublayer-popover", HTMLDivElement);
const viewLoadButton = element("view-load", HTMLButtonElement);
const bakeButton = element("bake", HTMLButtonElement);
const riskItButton = element("risk-it", HTMLButtonElement);
/** The risky mode (Parameters, About): "Risk it" shows, and risky mods open. */
let riskyMode = false;
/** The planes that cut View to the loaded sublayer's heights (none: all of it). */
let viewClipping: THREE.Plane[] = [];
const orbitButton = element("camera-orbit", HTMLButtonElement);
const firstPersonButton = element("camera-first-person", HTMLButtonElement);
const firstPersonKeys = element("first-person-keys", HTMLElement);
const scenarioPopover = element("scenario-popover", HTMLDivElement);
const settingsButton = element("settings-button", HTMLButtonElement);
const settingsPageElement = element("settings-page", HTMLElement);
const settingsTopics = element("settings-topics", HTMLElement);
const settingsBody = element("settings-body", HTMLDivElement);

const modesBar = element("modes", HTMLElement);
const infoToggle = element("info-toggle", HTMLButtonElement);
const labelsToggle = element("labels-toggle", HTMLButtonElement);
const modToggle = element("mod-toggle", HTMLButtonElement);
const sliceToggle = element("slice-toggle", HTMLButtonElement);
// "Render": the terrain in blocks of colour, or as close as the editor gets to the game's own render.
const renderToggle = element("render-toggle", HTMLButtonElement);
const toolsBar = element("tools", HTMLElement);
const catalogueElement = element("catalogue", HTMLElement);
const contextMenu = element("context-menu", HTMLDivElement);
const view = element("view", HTMLDivElement);
const infoPanel = element("info", HTMLElement);
// Create's own info window (each environment is a tool of its own, with its own menu, tool bar and info window).
const createInfoPanel = element("create-info", HTMLElement);
const createItems = element("create-items", HTMLDivElement);
const createSearch = element("create-search", HTMLInputElement);
const createListSort = element("create-list-sort", HTMLElement);
const createSortName = element("create-sort-name", HTMLButtonElement);
const createSortRegion = element("create-sort-region", HTMLButtonElement);
const createListTab = element("create-tab-list", HTMLElement);
const createPropertiesTab = element("create-tab-properties", HTMLElement);
const createListTabButton = element("create-tab-list-button", HTMLButtonElement);
const createPropertiesTabButton = element("create-tab-properties-button", HTMLButtonElement);
const createDetails = element("create-details", HTMLDivElement);
const createDialogueTab = element("create-tab-dialogue", HTMLElement);
const createDialogueTabButton = element("create-tab-dialogue-button", HTMLButtonElement);
const createDialogue = element("create-dialogue", HTMLDivElement);
const searchInput = element("search", HTMLInputElement);
const results = element("results", HTMLDivElement);
const details = element("details", HTMLDivElement);
// Their titles are accordions (editor/renderer/propertyFolds.ts).
watchFolds(details);
watchFolds(createDetails);
const listTabButton = element("tab-list-button", HTMLButtonElement);
const propertiesTabButton = element("tab-properties-button", HTMLButtonElement);
const listTab = element("tab-list", HTMLElement);
const propertiesTab = element("tab-properties", HTMLElement);
const statusMode = element("status-mode", HTMLElement);
const statusCursor = element("status-cursor", HTMLElement);
const statusText = element("status-text", HTMLElement);
const installPanel = element("install", HTMLDivElement);
const installProblem = element("install-problem", HTMLElement);
const installSettingsButton = element("install-settings", HTMLButtonElement);

document.title = text.title;
for (const node of document.querySelectorAll<HTMLElement>("[data-text]")) {
  const key = node.dataset["text"];
  const value = key === undefined ? undefined : (text as unknown as Record<string, unknown>)[key];
  if (typeof value === "string") {
    node.textContent = value;
  }
}
searchInput.placeholder = text.search;
createSearch.placeholder = text.search;
createListSort.setAttribute("aria-label", text.listSort.label);
createSortName.textContent = text.listSort.name;
createSortRegion.textContent = text.listSort.region;
/** Create's list sorted by region, remembered; only while the mod has a region. */
let listByRegion = recall("listSort") === "region";
function setListByRegion(byRegion: boolean): void {
  listByRegion = byRegion;
  remember("listSort", byRegion ? "region" : "name");
  showModItems();
}
createSortName.addEventListener("click", () => setListByRegion(false));
createSortRegion.addEventListener("click", () => setListByRegion(true));
createListTabButton.textContent = text.listTab;
listTabButton.textContent = text.listTab;
for (const [button, name, title] of [
  [openModButton, "folder", text.open],
  [saveModButton, "save", text.save],
  [installModButton, "install", text.install],
  [newSessionButton, "newFile", text.newSessionHelp],
  [openSessionButton, "folder", text.openSession],
  [saveSessionButton, "save", text.saveSessionHelp],
  [importBnzmapButton, "importMod", text.exportPage.importBnzmap],
  [undoEditButton, "undo", text.undoEdit],
  [redoEditButton, "redo", text.redoEdit],
  [settingsButton, "gear", text.settings],
] as const) {
  button.append(icon(name, 19));
  button.title = title;
}
infoToggle.append(icon("info", 19));
labelsToggle.append(tagIcon(19));
modToggle.append(screwAndNutIcon(19));
sliceToggle.append(icon("slice", 19));
renderToggle.append(texturesIcon(19));
// The environment menu.
const showEnvironment = setUpEnvironmentMenu(element("environment-button", HTMLButtonElement), element("environment-popover", HTMLDivElement), "view", (chosen) =>
  setEnvironment(chosen),
);
document.body.classList.add("env-view");
/** The environment in use: it decides which menu buttons, tools and info window show (`data-env` in index.html). */
let environment: Environment = "view";

/** The info window of the environment in use (hidden by style.css in the other environments). */
function activeInfoPanel(): HTMLElement {
  return environment === "create" ? createInfoPanel : infoPanel;
}

/** Remembers small choices between sessions (mode, info window); the page works without it. */
function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable: nothing to keep then.
  }
}

function recall(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function errorText(error: unknown): string {
  return `${text.error} ${error instanceof Error ? error.message : String(error)}`;
}

// ---------- 3D scene ----------

// The stencil buffer counts, for the slice, whether each pixel of the cut is inside the terrain.
const renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true });
/**
 * The interface size (Parameters) zooms the whole page, and the page's pixel ratio grows with it: at 200 %, the view
 * would be drawn with twice as many pixels on each axis as the screen shows. The view is drawn at the screen's own
 * pixel ratio instead (the page's ratio divided by the zoom): the same picture, at a fraction of the cost.
 */
let interfaceZoom = 1;
function screenPixelRatio(): number {
  return Math.max(1, window.devicePixelRatio / interfaceZoom);
}
renderer.setPixelRatio(screenPixelRatio());
// The slice cuts some materials (their own clipping planes).
renderer.localClippingEnabled = true;
view.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(THEME_3D.background);
/** The view's own angle of view, top to bottom, in degrees. */
const VIEW_FOVY = 50;
const camera = new THREE.PerspectiveCamera(VIEW_FOVY, 1, 0.5, 30000);
camera.position.set(300, 300, 300);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.screenSpacePanning = true;
// The wheel zooms toward the point under the cursor, not toward the middle of the view.
controls.zoomToCursor = true;
// Left drag turns the view, the middle button moves it, the wheel zooms; the right button is kept free for later menus.
// (A left click without moving selects.)
controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: null };
/** The mouse layouts of the Parameters page (editor/viewer/appSettings.ts). */
function mouseButtonsOf(layout: MouseLayout, swapped: boolean): typeof controls.mouseButtons {
  const drag = (what: MouseDrag): THREE.MOUSE | null => {
    const shown = swapped && what === "rotate" ? "pan" : swapped && what === "pan" ? "rotate" : what;
    return shown === "rotate" ? THREE.MOUSE.ROTATE : shown === "pan" ? THREE.MOUSE.PAN : null;
  };
  const { left, middle, right } = MOUSE_LAYOUT_BUTTONS[layout];
  return { LEFT: drag(left), MIDDLE: drag(middle), RIGHT: drag(right) };
}

/**
 * The option "Hold Space to swap turn and move" (Parameters, Mouse): while the space bar is held, the buttons that
 * turn and move the view swap. A drag already started keeps what it does; the next one uses the swapped buttons.
 */
let mouseLayout: MouseLayout = "rotate-left";
let spaceSwapsDrag = false;
let spaceHeld = false;
function updateMouseButtons(): void {
  controls.mouseButtons = mouseButtonsOf(mouseLayout, spaceSwapsDrag && spaceHeld);
}
function setSpaceHeld(held: boolean): void {
  if (held !== spaceHeld) {
    spaceHeld = held;
    updateMouseButtons();
  }
}
scene.add(new THREE.HemisphereLight(THEME_3D.skyLight, THEME_3D.groundLight, 1.9));
const sun = new THREE.DirectionalLight(THEME_3D.sun, 1.9);
sun.position.set(0.5, 1, 0.3);
scene.add(sun);

/** One group per mode, plus the lines of the links and the selection box. */
const modeGroups: Readonly<Record<EditMode, THREE.Group>> = {
  scene: new THREE.Group(),
  source: new THREE.Group(),
  area: new THREE.Group(),
  action: new THREE.Group(),
};
const linkGroup = new THREE.Group();
const selectionGroup = new THREE.Group();
/** Everything View's map draws, under one group: Create hides it whole (it shows its own mod). */
const mapRoot = new THREE.Group();
mapRoot.add(...Object.values(modeGroups), linkGroup, selectionGroup);
scene.add(mapRoot);
/** What the Create environment shows: the mod open, alone (View's map is hidden meanwhile). */
const creatorScene = new CreatorScene();
scene.add(creatorScene.group);

/**
 * How far the picture is moved to the left, in pixels, so that its middle (the point the camera turns around) is the
 * middle of the free part of the view: left of the info window when it is open (it takes a third of the width).
 */
let viewShift = 0;
/** The width left free between the catalogue and the info window, in pixels. */
let viewFreeWidth = 0;

function updateViewCenter(): void {
  const width = view.clientWidth;
  const height = view.clientHeight;
  // The view centres itself between the catalogue (left) and the info window (right), when they are open.
  const viewLeft = view.getBoundingClientRect().left;
  const freeLeft = catalogueElement.hidden ? 0 : Math.max(0, catalogueElement.getBoundingClientRect().right - viewLeft);
  const info = activeInfoPanel();
  const freeRight = info.hidden ? width : Math.min(width, info.getBoundingClientRect().left - viewLeft);
  viewShift = freeRight > freeLeft ? (width - freeLeft - freeRight) / 2 : 0;
  viewFreeWidth = freeRight > freeLeft ? freeRight - freeLeft : width;
  // The camera's two buttons stand at that middle (style.css `#camera-modes`).
  document.body.style.setProperty("--view-middle", `${Math.round(viewLeft + width / 2 - viewShift)}px`);
  if (viewShift !== 0) {
    camera.setViewOffset(width, height, viewShift, 0, width, height);
  } else {
    camera.clearViewOffset();
  }
  camera.updateProjectionMatrix();
}

/**
 * The selected element gets a black outline that follows its shape, in every mode (OutlinePass draws the edges of the
 * selected objects' silhouette; its overlay is switched to normal blending so that the edges can be black).
 */
const composer = new EffectComposer(
  renderer,
  new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, stencilBuffer: true }),
);
composer.setPixelRatio(screenPixelRatio());
composer.addPass(new RenderPass(scene, camera));
const outlinePass = new OutlinePass(new THREE.Vector2(1, 1), scene, camera);
outlinePass.visibleEdgeColor.set(THEME_3D.original);
outlinePass.hiddenEdgeColor.set(THEME_3D.original);
outlinePass.edgeStrength = 6;
outlinePass.edgeThickness = 1;
outlinePass.edgeGlow = 0;
outlinePass.overlayMaterial.blending = THREE.NormalBlending;
composer.addPass(outlinePass);
composer.addPass(new OutputPass());

function resize(): void {
  const width = view.clientWidth;
  const height = view.clientHeight;
  // The screen may have changed (the window moved to another one): its pixel ratio with it.
  renderer.setPixelRatio(screenPixelRatio());
  composer.setPixelRatio(screenPixelRatio());
  renderer.setSize(width, height);
  composer.setSize(width, height);
  camera.aspect = width / Math.max(1, height);
  updateViewCenter();
}
new ResizeObserver(resize).observe(view);
resize();
// ---------- camera: the editor's (turn around a point), or first person (visit the map) ----------

const firstPerson = new FirstPersonCamera(camera, renderer.domElement);
const frameClock = new THREE.Clock();

// Two buttons with their names at the top middle of the 3D view: Orbit, First person.
orbitButton.append(icon("orbit", 17), text.camera.orbit);
firstPersonButton.append(icon("walk", 17), text.camera.firstPerson);
orbitButton.title = text.camera.orbitHelp;
firstPersonButton.title = text.camera.firstPersonHelp;
function showCameraMode(on: boolean): void {
  for (const [button, chosen] of [[orbitButton, !on], [firstPersonButton, on]] as const) {
    button.classList.toggle("selected", chosen);
    button.setAttribute("aria-pressed", String(chosen));
  }
}
showCameraMode(false);

/** The keys of the first person show at the bottom of the window for a moment each time it starts, never longer. */
const KEYS_SHOWN_MILLISECONDS = 10_000;
let keysTimer: number | undefined;
function showFirstPersonKeys(on: boolean): void {
  window.clearTimeout(keysTimer);
  firstPersonKeys.hidden = !on;
  document.body.classList.toggle("first-person-keys-shown", on);
  if (!on) {
    return;
  }
  keysTimer = window.setTimeout(() => showFirstPersonKeys(false), KEYS_SHOWN_MILLISECONDS);
  void keyNames().then((nameOf) => {
    firstPersonKeys.replaceChildren(
      ...text.camera.keys(nameOf).map(([key, does]) => {
        const shown = makeElement("span", "");
        shown.append(makeElement("kbd", key), does);
        return shown;
      }),
    );
  });
}

function setFirstPerson(on: boolean): void {
  showCameraMode(on);
  if (on === firstPerson.isActive) {
    return;
  }
  leaveSeeThrough();
  showFirstPersonKeys(on);
  if (on) {
    controls.enabled = false;
    firstPerson.enter();
  } else {
    firstPerson.leave();
    // The editor's camera turns again around what is in front of where the visit ended (or a point a little ahead);
    // its slowing down from before the visit is dropped.
    controls.target.copy(camera.position).add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(20));
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    setOrbitDepth(orbitDepth(20, depthOf(viewHit()), null));
    controls.enabled = true;
    controls.update();
  }
}

/**
 * The view is drawn only when it may have changed: while the camera moves (dragging, gliding, first person), for a
 * moment after each key, click or wheel turn (what they change shows at once), and when a drawing is asked
 * (`requestRender`). Between these, a still view is drawn again a few times a second only, in case something loaded in
 * the background changed it. A still map then costs almost nothing to the graphics card.
 */
const AFTER_INPUT_MILLISECONDS = 700;
const IDLE_FRAME_MILLISECONDS = 250;
let renderUntil = 0;
let lastFrame = 0;
function requestRender(milliseconds = 0): void {
  renderUntil = Math.max(renderUntil, performance.now() + milliseconds);
}
for (const type of ["pointerdown", "pointermove", "pointerup", "wheel", "keydown", "keyup"] as const) {
  window.addEventListener(type, () => requestRender(AFTER_INPUT_MILLISECONDS), { capture: true, passive: true });
}
new ResizeObserver(() => requestRender(AFTER_INPUT_MILLISECONDS)).observe(view);

renderer.setAnimationLoop(() => {
  const seconds = frameClock.getDelta();
  let moving = false;
  const seen = seenThrough === null ? null : seenAim();
  if (seen !== null) {
    lookThrough(seen);
  } else if (seenThrough !== null) {
    // The camera looked through is gone (deleted, undone, another part chosen).
    leaveSeeThrough();
  } else if (firstPerson.isActive) {
    firstPerson.update(seconds);
    moving = true;
  } else {
    // True while the camera still moves (a drag, or the slowing down after it).
    moving = controls.update();
  }
  const now = performance.now();
  if (!moving && now > renderUntil && now - lastFrame < IDLE_FRAME_MILLISECONDS) {
    return;
  }
  lastFrame = now;
  slice.updateTag(view.clientWidth, view.clientHeight);
  sizeGrips();
  cameraPicture.draw(now);
  // The outline pass costs one more drawing of the scene: only while something is selected.
  if (seenThrough !== null) {
    drawnWithout(editorDrawings(), () => renderer.render(scene, camera));
  } else if (outlinePass.selectedObjects.length > 0) {
    composer.render();
  } else {
    renderer.render(scene, camera);
  }
});

// ---------- Create: what a camera of the mod shows (editor/renderer/cameraPicture.ts) ----------

/** What the game would not show of what Create draws: left out of a camera's picture, and while looking through it. */
function editorDrawings(): THREE.Object3D[] {
  return [copyHandleRoot, modeGroups.area, modeGroups.action, ...creatorScene.editorOnly()];
}

/** The picture in the selected camera's Properties. */
const cameraPicture = new CameraPicture({ renderer, scene, editorOnly: editorDrawings });
/** The camera the view looks through ("See through it"), and the user's own view to go back to. Null: that view. */
let seenThrough: { readonly id: string; readonly before: SessionCamera } | null = null;
/** The game's frame over the view while it looks through a camera; it also keeps the mouse from the view. */
const cameraFrame = document.createElement("div");
cameraFrame.id = "camera-frame";
cameraFrame.hidden = true;
cameraFrame.append(document.createElement("div"));
view.append(cameraFrame);
/** The room left around that frame, in pixels: the menu, the camera's buttons and the tools float at the view's edges,
 *  never over it. */
const FRAME_MARGINS = { width: 128, height: 224 };

/** Where the camera looked through stands and looks now (null: it is gone). */
function seenAim(): CameraAim | null {
  const placement = modDocument?.placements.find((candidate) => candidate.id === seenThrough?.id);
  return editedCamera(placement)?.aim ?? null;
}

/** Puts the view where a camera is, with the game's angle of view inside the frame. */
function lookThrough(aim: CameraAim): void {
  const height = view.clientHeight;
  const frame = frameInView(height, { width: viewFreeWidth - FRAME_MARGINS.width, height: height - FRAME_MARGINS.height });
  camera.fov = frame.fovy;
  camera.updateProjectionMatrix();
  aimThreeCamera(camera, aim.camera, aim.lookAt);
  const shown = cameraFrame.firstElementChild;
  if (shown instanceof HTMLElement) {
    shown.style.width = `${Math.round(frame.width)}px`;
    shown.style.height = `${Math.round(frame.height)}px`;
    // The view's middle is between the floating windows (see `updateViewCenter`).
    shown.style.left = `${Math.round(view.clientWidth / 2 - viewShift)}px`;
  }
}

/** "See through it": the view goes where the selected camera is. */
function startSeeThrough(id: string): void {
  if (firstPerson.isActive) {
    setFirstPerson(false);
  }
  seenThrough = { id, before: cameraNow() };
  controls.enabled = false;
  cameraFrame.hidden = false;
  updateLabels();
  requestRender();
}

/** "Back to my view": the view as it was before looking through a camera. */
function leaveSeeThrough(): void {
  if (seenThrough === null) {
    return;
  }
  const { before } = seenThrough;
  seenThrough = null;
  cameraFrame.hidden = true;
  camera.fov = VIEW_FOVY;
  camera.updateProjectionMatrix();
  controls.enabled = true;
  putCamera(before);
  updateLabels();
  if (selectedCopy !== null) {
    showCopyDetails();
  }
}

/** A camera put at the user's own view: where it looks from, at what is in its middle (else as far as `old` looked). */
function aimOfMyView(id: string, old: CameraAim): CameraAim {
  const ahead = camera.getWorldDirection(new THREE.Vector3());
  raycaster.set(camera.position, ahead);
  const drawn = creatorScene.group.getObjectByName(`placement-${id}`);
  let hit: THREE.Intersection | undefined;
  drawnWithout(drawn === undefined ? [] : [drawn], () => (hit = createHit()));
  const [nearest, farthest] = CAMERA_DISTANCE_LIMITS;
  const distance = Math.min(farthest, Math.max(nearest, hit?.distance ?? aimReach(old).distance));
  return { camera: camera.position.toArray(), lookAt: camera.position.clone().addScaledVector(ahead, distance).toArray() };
}

/**
 * For checks by developers (main process, BNZ_VIEWER_CAPTURE_STATS): what drawing the view costs now: draw calls,
 * triangles, meshes and lines in the scene, and the time of one frame (the average over many frames, each one waited
 * for by the graphics card).
 */
Object.assign(window, {
  bnzRenderStats: (): Record<string, number> => {
    const frames = 30;
    const gl = renderer.getContext();
    const draw = (): void => (outlinePass.selectedObjects.length > 0 ? composer.render() : renderer.render(scene, camera));
    draw();
    gl.finish();
    const { calls, triangles } = renderer.info.render;
    const start = performance.now();
    for (let frame = 0; frame < frames; frame++) {
      draw();
    }
    gl.finish();
    const frameMilliseconds = (performance.now() - start) / frames;
    // What the frame costs without a part of its work: fewer pixels (pixel ratio 1), no models, no terrain.
    const timed = (change: () => () => void): number => {
      const undo = change();
      draw();
      gl.finish();
      const begin = performance.now();
      for (let frame = 0; frame < frames; frame++) {
        draw();
      }
      gl.finish();
      const milliseconds = (performance.now() - begin) / frames;
      undo();
      return Math.round(milliseconds * 100) / 100;
    };
    const hiding = (meshes: readonly THREE.Object3D[]) => (): (() => void) => {
      const shown = meshes.filter((mesh) => mesh.visible);
      shown.forEach((mesh) => (mesh.visible = false));
      return () => shown.forEach((mesh) => (mesh.visible = true));
    };
    const frameAtPixelRatio1 = timed(() => {
      const ratio = renderer.getPixelRatio();
      renderer.setPixelRatio(1);
      composer.setPixelRatio(1);
      resize();
      return () => {
        renderer.setPixelRatio(ratio);
        composer.setPixelRatio(ratio);
        resize();
      };
    });
    const frameWithoutModels = timed(hiding(modelMeshes));
    const frameWithoutTerrain = timed(hiding(pieceMeshes));
    let meshes = 0;
    let visibleMeshes = 0;
    scene.traverse((node) => {
      if (node instanceof THREE.Mesh || node instanceof THREE.LineSegments) {
        meshes++;
        if (node.visible) {
          visibleMeshes++;
        }
      }
    });
    // Triangles held by each mode's drawings (shown or not, before the camera's culling), and by the models.
    const held: Record<string, number> = {};
    const count = (node: THREE.Object3D): number => {
      let total = 0;
      node.traverse((child) => {
        if (child instanceof THREE.Mesh && child.visible && (child.material as THREE.Material).visible) {
          const geometry: THREE.BufferGeometry = child.geometry;
          const triangles = (geometry.index?.count ?? geometry.getAttribute("position").count) / 3;
          total += triangles * (child instanceof THREE.InstancedMesh ? child.count : 1);
        }
      });
      return total;
    };
    for (const [mode, group] of Object.entries(modeGroups)) {
      held[`triangles_${mode}`] = count(group);
    }
    held["triangles_models"] = modelMeshes.reduce((total, mesh) => total + count(mesh), 0);
    held["triangles_terrainPieces"] = pieceMeshes.reduce((total, mesh) => total + count(mesh), 0);
    return { calls, triangles, meshes, visibleMeshes, frameMilliseconds: Math.round(frameMilliseconds * 100) / 100, frameAtPixelRatio1, frameWithoutModels, frameWithoutTerrain, pixelRatio: renderer.getPixelRatio(), ...held };
  },
});

// ---------- looks: colours, and see-through by mode ----------

const ADDED_COLOR = THEME_3D.added;
/**
 * How opaque each kind of drawing is, in its own mode and in the others. The terrain of other modes is dithered (a
 * fixed pattern of see-through pixels) rather than blended: the boxes behind or inside it stay easy to see.
 */
const OPACITY = {
  piece: { active: 1, other: 0.3 },
  marker: { active: 1, other: 0.15 },
  boxFill: { active: 0.12, other: 0.03 },
  boxEdge: { active: 0.9, other: 0.12 },
  // A RecycleVoxel's box B: 30 % in its mode, as in Create (its box A is a marker: solid).
  recycleTarget: { active: TARGET_OPACITY, other: 0.1 },
} as const;
type Look = keyof typeof OPACITY;
/**
 * The game's glass, drawn by three's transmission (a refraction of what is opaque behind it; not the game's own
 * shader): how much light goes through, how it bends (glass), how thick a block reads, how smooth it is. While a glass
 * block is in view, three draws the opaque scene once more for it.
 */
const GLASS = { transmission: 1, ior: 1.5, thickness: 1.5, roughness: 0.05 } as const;
/** Glass with "Glass" off: simply see-through (blended, no refraction, no second drawing). */
const PLAIN_GLASS_OPACITY = 0.3;
/** "Glass" (Parameters → Render): on, refraction (transmission); off, plain see-through glass. */
let glassShown = true;

/** Draws a glass material with refraction, or plainly see-through (see `glassShown`). */
function applyGlass(material: THREE.MeshPhysicalMaterial): void {
  const transmission = glassShown ? GLASS.transmission : 0;
  if (material.transmission !== transmission) {
    material.transmission = transmission;
  }
  material.transparent = !glassShown;
  material.opacity = glassShown ? 1 : PLAIN_GLASS_OPACITY;
  material.depthWrite = glassShown;
  material.needsUpdate = true;
  applyShine(material);
}
/** The terrain's opacity in the other modes: set by "See-through" on the Parameters page. */
let terrainOtherOpacity: number = OPACITY.piece.other;
/**
 * The menu's "Boxes" toggle (every environment and mode): off, the see-through boxes are hidden (the zones of the voxel
 * list and the areas, View's and Create's, rains included; the sinkhole shafts; a RecycleVoxel's box B), with their
 * floating tags; they cannot be clicked then. Their materials say so (`userData.box`).
 */
let boxesShown = recall("boxes") !== "hidden";
/** The "Sky and distant view" toggle: off, they are dithered like another mode's terrain and cannot be clicked. */
let skyShown = false;

/** Every material of the scene, with its look and its mode, so that a change of mode can update them all. */
const lookOfMaterial = new Map<THREE.Material, { look: Look; mode: EditMode }>();
let currentMode: EditMode = "scene";
/** In a material's `userData`: it belongs to the Source mode as well as to its own. */
const IN_SOURCE_TOO = "inSourceToo";

function applyLook(material: THREE.Material, look: Look, mode: EditMode): void {
  // The see-through boxes, hidden by their toggle.
  material.visible = boxesShown || material.userData["box"] !== true;
  // The terrain and the objects are dithered in the other modes, as see-through as the Parameters page says.
  const other = look === "piece" || look === "marker" ? terrainOtherOpacity : OPACITY[look].other;
  // A RecycleVoxel is at home in the Source mode too (`IN_SOURCE_TOO`).
  const active = mode === currentMode || (currentMode === "source" && material.userData[IN_SOURCE_TOO] === true);
  let opacity = active ? OPACITY[look].active : other;
  // While an area is selected, the terrain around it is dithered.
  if (look === "piece" && selected !== null && toolGroups.has(selected)) {
    opacity = terrainOtherOpacity;
  }
  // The sky and the distant views, while their toggle is off.
  if (material.userData["distant"] === true && !skyShown) {
    opacity = Math.min(opacity, terrainOtherOpacity);
  }
  const dither = ditherOf(material);
  if (dither !== undefined) {
    // The terrain is never blended: a 4 × 4 clustered dither keeps whole pixels, so what is behind stays clear.
    dither.value = opacity;
    return;
  }
  material.opacity = opacity;
  material.transparent = opacity < 1;
  material.depthWrite = opacity === 1;
  material.needsUpdate = true;
}

/**
 * The 4 × 4 clustered-dot dither of the terrain: a pixel is drawn when its threshold (from this matrix, repeated over
 * the screen) is below the terrain's opacity. Clustered thresholds grow from the middle of each 4 × 4 cell, so the drawn
 * pixels form small regular clumps instead of noise.
 */
/** The side of the dither pattern, in pixels (4 × 4 by default; set on the Parameters page). */
let ditherSize: DitherSize = 4;
function ditherFragment(size: number): string {
  const matrix = clusteredDitherMatrix(size);
  return `
uniform float ditherOpacity;
const float clusteredDither[${matrix.length}] = float[${matrix.length}](${matrix.map((value) => `${value}.0`).join(", ")});
`;
}
/**
 * The dither test of a fragment. `inverted` uses the pattern the other way round (the last thresholds first): the
 * veils of "Mod highlight" take the pixels that the dithered terrain leaves free, so neither hides the other.
 */
function ditherTest(size: number, inverted = false): string {
  const threshold = inverted
    ? `(${size * size - 1}.0 - clusteredDither[cell.x + cell.y * ${size}])`
    : `clusteredDither[cell.x + cell.y * ${size}]`;
  return `
  if (ditherOpacity < 1.0) {
    ivec2 cell = ivec2(mod(gl_FragCoord.xy, ${size}.0));
    if ((${threshold} + 0.5) / ${size * size}.0 > ditherOpacity) discard;
  }
`;
}

/** The dither opacity of a terrain material (null for the others). */
function ditherOf(material: THREE.Material): { value: number } | undefined {
  const dither: unknown = material.userData["dither"];
  return typeof dither === "object" && dither !== null && "value" in dither ? (dither as { value: number }) : undefined;
}

/**
 * The inside of what the slice cuts: the back faces (only drawn while the slice is shown) are hatched in light grey and
 * anthracite, in diagonal stripes on the screen, like a cut on a drawing.
 */
/** The width of each stripe of the hatching, in screen pixels. */
const HATCH_WIDTH = 20;
function cutHatch(everywhere: boolean): string {
  return `
  if (${everywhere ? "true" : "!gl_FrontFacing"}) {
    // Stripes HATCH_WIDTH pixels wide (measured across them, in screen pixels: the device's pixel ratio counts).
    float stripe = mod(floor((gl_FragCoord.x + gl_FragCoord.y) / ${(HATCH_WIDTH * Math.SQRT2 * screenPixelRatio()).toFixed(2)}), 2.0);
    // In linear colours, then to the output's colours: the same greys with or without the outline pass.
    gl_FragColor = linearToOutputTexel(vec4(mix(vec3(0.507, 0.522, 0.552), vec3(0.133, 0.141, 0.155), stripe), 1.0));
  }
`;
}

/** Gives a material the clustered dither (its opacity is then set with `ditherOf(material).value`). */
function withDither<M extends THREE.Material>(material: M, hatchEverywhere = false, inverted = false): M {
  const dither = { value: 1 };
  material.userData["dither"] = dither;
  material.onBeforeCompile = (shader) => {
    shader.uniforms["ditherOpacity"] = dither;
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `${ditherFragment(ditherSize)}\nvoid main() {`)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\n${ditherTest(ditherSize, inverted)}`)
      .replace("#include <dithering_fragment>", `#include <dithering_fragment>\n${cutHatch(hatchEverywhere)}`);
  };
  material.customProgramCacheKey = () => `clustered-dither-${ditherSize}${hatchEverywhere ? "-hatched" : ""}${inverted ? "-inverted" : ""}`;
  return material;
}

function track<M extends THREE.Material>(material: M, look: Look, mode: EditMode): M {
  lookOfMaterial.set(material, { look, mode });
  if ((look === "piece" || look === "marker") && material.userData["uncut"] !== true) {
    cutBySlice(material, look === "marker");
  }
  applyLook(material, look, mode);
  return material;
}

/**
 * The colours of the terrain's materials while their textures are not shown. Each material met gets a colour of
 * DISTINCT_COLORS that no other material has yet (Kelly's colours of maximum contrast), so that two materials are never
 * close: the usual ones get the colour that says what they are when it is still free (`Grass` green, `Rock` orange…),
 * and their variants (`_Type_01`, `_Type_02`…) another colour of their own. Past the last colour, they come back,
 * lighter, then darker. A material keeps its colour for the whole session. Snow is always white and Money always
 * yellow, every variant alike: no other material takes these two.
 */
// Kelly's colours without the near twins (the second, third and fourth oranges, the second yellow…), plus a cyan and
// a magenta: 16 hues that never look alike.
// (The colours are tokens of the charter: style.css `--material-01` to `--material-16`, read by theme.ts.)
const FIXED_MATERIAL_COLORS = THEME_3D.fixedMaterials;
const DISTINCT_COLORS = THEME_3D.materials.filter((color) => !Object.values(FIXED_MATERIAL_COLORS).includes(color));
const KNOWN_MATERIAL_COLORS = THEME_3D.knownMaterials;
const materialColors = new Map<string, THREE.Color>();
/** The colour of a material: given once, the first time the material is met, then always the same. */
function materialColor(name: string): THREE.Color {
  const known = materialColors.get(name);
  if (known !== undefined) {
    return known.clone();
  }
  const base = name.replace(/_Type_\d+$/, "");
  const fixed = FIXED_MATERIAL_COLORS[base];
  if (fixed !== undefined) {
    return new THREE.Color(fixed);
  }
  const used = new Set([...materialColors.values()].map((color) => color.getHex()));
  const isFirstVariant = !/_Type_\d+$/.test(name) || /_Type_0+$/.test(name);
  const preferred = isFirstVariant ? KNOWN_MATERIAL_COLORS[base] : undefined;
  let hex = preferred !== undefined && !used.has(preferred) ? preferred : DISTINCT_COLORS.find((candidate) => !used.has(candidate));
  let color: THREE.Color;
  if (hex !== undefined) {
    color = new THREE.Color(hex);
  } else {
    // All are taken: the same colours again, lighter, then darker.
    const round = Math.floor(materialColors.size / DISTINCT_COLORS.length);
    hex = DISTINCT_COLORS[materialColors.size % DISTINCT_COLORS.length] ?? 0x888888;
    color = new THREE.Color(hex).offsetHSL(0, 0, round % 2 === 1 ? 0.18 : -0.15);
  }
  materialColors.set(name, color);
  return color.clone();
}

/** What the mod adds or changes: these get the red veil while "Show mod" is on. */
function isModded(object: SceneObject): boolean {
  return object.addedByPatch || object.changedByPatch;
}

/**
 * The colour code of the editor: red for what the mod adds or changes, blue-violet for what comes from the original
 * level (the selection outline, the "Mod highlight" veils, the marks of the terrain materials).
 */
const MOD_COLOR = THEME_3D.mod;
const ORIGINAL_COLOR = THEME_3D.original;

/**
 * "Mod highlight": a see-through copy of each shape drawn just in front of it, red over the mod's elements and
 * blue-violet over the original level's. One material per mode and per side, so that the veil follows its mode
 * (lighter in the other modes, hidden with the boxes); the original level's veil is lighter than the mod's.
 */
const VEIL_OPACITY = {
  mod: { solid: { active: 0.5, other: 0.25 }, area: { active: 0.25, other: 0.07 } },
  original: { solid: { active: 0.4, other: 0.2 }, area: { active: 0.2, other: 0.06 } },
} as const;
type Side = keyof typeof VEIL_OPACITY;
function makeVeilMaterials(color: number): Record<EditMode, THREE.MeshBasicMaterial> {
  return Object.fromEntries(
    EDIT_MODES.map((mode) => [
      mode,
      // Dithered, not blended: each pixel is the veil's colour or what is under it, so the colour stays pure.
      withDither(
        new THREE.MeshBasicMaterial({
          color,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
          visible: false,
        }),
        false,
        true,
      ),
    ]),
  ) as Record<EditMode, THREE.MeshBasicMaterial>;
}
const veilMaterials: Readonly<Record<Side, Record<EditMode, THREE.MeshBasicMaterial>>> = {
  mod: makeVeilMaterials(MOD_COLOR),
  original: makeVeilMaterials(ORIGINAL_COLOR),
};
/** Markers, by side: lit in red or blue-violet while "Mod highlight" is on. */
const markerMaterialsBySide: Readonly<Record<Side, Set<THREE.MeshStandardMaterial>>> = { mod: new Set(), original: new Set() };
let modShown = false;

/** A veil over `geometry` (shared: it stays with its shape), of the element's side; never picked by a click. */
function veilOf(geometry: THREE.BufferGeometry, mode: EditMode, object: SceneObject): THREE.Mesh {
  const veil = new THREE.Mesh(geometry, veilMaterials[isModded(object) ? "mod" : "original"][mode]);
  veil.raycast = () => {};
  veil.renderOrder = 1;
  return veil;
}

function updateVeil(): void {
  for (const side of ["mod", "original"] as const) {
    for (const mode of EDIT_MODES) {
      const material = veilMaterials[side][mode];
      const boxesHidden = mode === "area" && currentMode !== "area";
      material.visible = modShown && !boxesHidden;
      const opacity = mode === "area" ? VEIL_OPACITY[side].area : VEIL_OPACITY[side].solid;
      const dither = ditherOf(material);
      if (dither !== undefined) {
        dither.value = mode === currentMode ? opacity.active : opacity.other;
      }
    }
    for (const material of markerMaterialsBySide[side]) {
      material.emissive.setHex(modShown ? (side === "mod" ? MOD_COLOR : ORIGINAL_COLOR) : 0x000000);
      material.emissiveIntensity = modShown ? (side === "mod" ? 0.7 : 0.45) : 0;
    }
  }
  labelLayer.classList.toggle("show-mod", modShown);
}

/** Terrain materials are kept from one map to the next (one per material name). */
const pieceMaterials = new Map<string, THREE.MeshStandardMaterial>();
/** `mode`: "scene" for the terrain, "source" for the eraser pieces and the pieces already in a precomputed terrain. */
function pieceMaterial(name: string, added: boolean, mode: EditMode = "scene"): THREE.MeshStandardMaterial {
  const key = `${name}|${added ? "added" : ""}|${mode}`;
  let material = pieceMaterials.get(key);
  if (material === undefined) {
    material = withDither(new THREE.MeshStandardMaterial({ color: materialColor(name), roughness: 0.9, metalness: 0 }));
    if (added) {
      material.emissive = new THREE.Color(ADDED_COLOR);
      material.emissiveIntensity = 0.22;
    }
    pieceMaterials.set(key, track(material, "piece", mode));
  }
  return material;
}

/**
 * The game's own look of the terrain (the Render toggle): each piece's material slot is the material of the game
 * that its preset picks (editor/viewer/voxelMaterialChoice.ts), drawn with that material's colour texture, read from the
 * user's game by the main process (never stored in the project). The pieces have no texture coordinates, so the
 * texture is projected along the three axes of the world and blended by the surface's direction ("triplanar").
 */
let gameRenderShown = false;
/** The presets of the scene shown (which material each slot of each piece is). */
let materialPresets: VoxelMaterialPresets = {};
/** The terrain's meshes (not their stencil copies or veils), to switch between colours and textures. */
const pieceMeshes: THREE.Mesh[] = [];
/**
 * How many metres of the world one texture covers, before its material's own "UvScale" (read from the game). The
 * game's base is not in its readable files (its terrain material's texture matrix is the identity: the rest is in its
 * compiled shader), so the user sets it (Parameters → Render).
 */
let textureSize = 4;
/** Each textured material's scale uniform and its material's own "UvScale", to follow the texture size. */
const textureScales = new Map<{ value: THREE.Vector2 }, readonly [number, number]>();
function updateTextureScales(): void {
  for (const [scale, [x, y]] of textureScales) {
    scale.value.set(x / textureSize, y / textureSize);
  }
}

/** Gives a terrain material its texture, projected along the world's axes (`map.value` can change later). */
function withTriplanar<M extends THREE.MeshStandardMaterial>(
  material: M,
  map: { value: THREE.Texture },
  scale: { value: THREE.Vector2 },
  shine: ShineUniforms,
): M {
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms["triplanarMap"] = map;
    shader.uniforms["triplanarScale"] = scale;
    shader.uniforms["packedMap"] = shine.packedMap;
    shader.uniforms["usePackedRoughness"] = shine.usePackedRoughness;
    shader.uniforms["rimColor"] = shine.rimColor;
    shader.uniforms["rimStrength"] = shine.rimStrength;
    shader.uniforms["rimPower"] = shine.rimPower;
    const varyings = "varying vec3 vTriplanarPosition;\nvarying vec3 vTriplanarNormal;";
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${varyings}`)
      .replace(
        "#include <fog_vertex>",
        "#include <fog_vertex>\nvTriplanarPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTriplanarNormal = mat3(modelMatrix) * objectNormal;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nuniform sampler2D triplanarMap;\nuniform vec2 triplanarScale;\nuniform sampler2D packedMap;\nuniform float usePackedRoughness;\nuniform vec3 rimColor;\nuniform float rimStrength;\nuniform float rimPower;\n${varyings}`,
      )
      // The roughness: the material's own, times the blue of its packed texture (projected like the colour).
      .replace(
        "#include <roughnessmap_fragment>",
        `
  float roughnessFactor = roughness;
  if (usePackedRoughness > 0.5) {
    roughnessFactor *= texture2D(packedMap, triplanarAt.zy * triplanarScale).b * triplanarWeights.x
      + texture2D(packedMap, triplanarAt.xz * triplanarScale).b * triplanarWeights.y
      + texture2D(packedMap, triplanarAt.xy * triplanarScale).b * triplanarWeights.z;
  }
`,
      )
      // The material's rim light: its colour on the edges seen at a grazing angle.
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
  totalEmissiveRadiance += rimColor * rimStrength * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), rimPower);`,
      )
      .replace(
        "#include <map_fragment>",
        `
  vec3 triplanarWeights = pow(abs(normalize(vTriplanarNormal)), vec3(4.0));
  triplanarWeights /= triplanarWeights.x + triplanarWeights.y + triplanarWeights.z;
  vec3 triplanarAt = vTriplanarPosition;
  diffuseColor.rgb *= texture2D(triplanarMap, triplanarAt.zy * triplanarScale).rgb * triplanarWeights.x
    + texture2D(triplanarMap, triplanarAt.xz * triplanarScale).rgb * triplanarWeights.y
    + texture2D(triplanarMap, triplanarAt.xy * triplanarScale).rgb * triplanarWeights.z;
`,
      );
  };
  material.customProgramCacheKey = () => `${previousKey.call(material)}-triplanar`;
  return material;
}

/** The shine of a textured material, as uniforms (they change without recompiling). */
interface ShineUniforms {
  readonly packedMap: { value: THREE.Texture };
  readonly usePackedRoughness: { value: number };
  readonly rimColor: { value: THREE.Color };
  readonly rimStrength: { value: number };
  readonly rimPower: { value: number };
}

/** "Shiny materials" (Parameters → Render): materials shine as the game sets them. */
let shinyMaterials = true;
/** Each textured material, its shine uniforms and its game shine (once read). */
const shineOfMaterial = new Map<THREE.MeshStandardMaterial, { uniforms: ShineUniforms; shine: VoxelMaterialShine | null; packed: boolean }>();

/**
 * Something for metals to reflect: a neutral room made by the editor (not the game's sky or light, which are not read
 * yet), made the first time it is needed.
 */
let reflections: THREE.Texture | null = null;
function reflectionsTexture(): THREE.Texture {
  if (reflections === null) {
    const generator = new THREE.PMREMGenerator(renderer);
    reflections = generator.fromScene(new RoomEnvironment(), 0.04).texture;
    generator.dispose();
  }
  return reflections;
}

function applyShine(material: THREE.MeshStandardMaterial): void {
  const entry = shineOfMaterial.get(material);
  if (entry === undefined) {
    return;
  }
  const { uniforms, shine, packed } = entry;
  // The game's glass, drawn as glass: smooth and never metal (no light would go through it), the room's reflections on it.
  if (material.userData["glass"] === true) {
    material.metalness = 0;
    material.roughness = GLASS.roughness;
    uniforms.usePackedRoughness.value = 0;
    uniforms.rimStrength.value = 0;
    if (material.envMap === null) {
      material.envMap = reflectionsTexture();
      material.needsUpdate = true;
    }
    return;
  }
  const shiny = shinyMaterials && shine !== null;
  material.metalness = shiny ? shine.metalness : 0;
  material.roughness = shiny ? (shine.roughness ?? 1) : 0.9;
  uniforms.usePackedRoughness.value = shiny && shine.roughness === null && packed ? 1 : 0;
  uniforms.rimStrength.value = shiny && shine.rim !== null ? shine.rim.strength : 0;
  if (shiny && shine.rim !== null) {
    uniforms.rimColor.value.setRGB(shine.rim.color[0], shine.rim.color[1], shine.rim.color[2], THREE.SRGBColorSpace);
    uniforms.rimPower.value = shine.rim.power;
  }
  const envMap = shiny && shine.metalness > 0 ? reflectionsTexture() : null;
  if (material.envMap !== envMap) {
    material.envMap = envMap;
    material.needsUpdate = true;
  }
}

/** A packed texture ("_Pnrm"), kept in BC7 for the card; null when the card or the game cannot give it. */
const loadedPackedTextures = new Map<string, Promise<THREE.Texture | null>>();
function loadPackedTexture(name: string): Promise<THREE.Texture | null> {
  let loading = loadedPackedTextures.get(name);
  if (loading === undefined) {
    loading = renderer.extensions.has("EXT_texture_compression_bptc")
      ? api.voxelPackedTexture(name).then((packed) => {
          if (packed === null) {
            return null;
          }
          const mipmaps = packed.levels.map((data, level) => ({
            data,
            width: Math.max(1, packed.width >> level),
            height: Math.max(1, packed.height >> level),
          }));
          const texture = new THREE.CompressedTexture(mipmaps, packed.width, packed.height, THREE.RGBA_BPTC_Format);
          texture.wrapS = THREE.RepeatWrapping;
          texture.wrapT = THREE.RepeatWrapping;
          texture.magFilter = THREE.LinearFilter;
          texture.minFilter = THREE.LinearMipmapLinearFilter;
          texture.generateMipmaps = false;
          texture.needsUpdate = true;
          return texture;
        })
      : Promise.resolve(null);
    loadedPackedTextures.set(name, loading);
  }
  return loading;
}

/** White, while a texture loads (or when a material has none: its colour alone then). */
const blankTexture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
blankTexture.needsUpdate = true;
const loadedTextures = new Map<string, Promise<THREE.Texture | null>>();
function loadTexture(name: string): Promise<THREE.Texture | null> {
  let loading = loadedTextures.get(name);
  if (loading === undefined) {
    loading = api.colorTexture(name).then((decoded) => {
      if (decoded === null) {
        return null;
      }
      const texture = new THREE.DataTexture(decoded.rgba, decoded.width, decoded.height, THREE.RGBAFormat);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.magFilter = THREE.LinearFilter;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
      texture.needsUpdate = true;
      return texture;
    });
    loadedTextures.set(name, loading);
  }
  return loading;
}

/** The textured materials, by material of the game (kept from one map to the next, like the colours). */
const texturedMaterials = new Map<string, THREE.MeshStandardMaterial>();
/** Done once a textured material has its game look (its texture, its shine): what is drawn once only waits for it. */
const texturedMaterialLooks = new WeakMap<THREE.Material, Promise<void>>();
/** `mode`: the terrain's ("scene") or the sources'; `look`: "marker" for a model drawn in a terrain material. */
function texturedMaterial(gameMaterial: string, added: boolean, mode: EditMode = "scene", look: Look = "piece"): THREE.MeshStandardMaterial {
  const key = `${gameMaterial}|${added ? "added" : ""}|${mode}|${look}`;
  let material = texturedMaterials.get(key);
  if (material === undefined) {
    const map = { value: blankTexture as THREE.Texture };
    const scale = { value: new THREE.Vector2(1 / textureSize, 1 / textureSize) };
    textureScales.set(scale, [1, 1]);
    const shineUniforms: ShineUniforms = {
      packedMap: { value: blankTexture },
      usePackedRoughness: { value: 0 },
      rimColor: { value: new THREE.Color(0x000000) },
      rimStrength: { value: 0 },
      rimPower: { value: 1 },
    };
    // Glass is known only once its look is read: it is then made again as a physical material (see below).
    const build = (glass: boolean): THREE.MeshStandardMaterial => {
      const base = glass
        ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, ...GLASS, transmission: 0 })
        : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
      const built = withTriplanar(withDither(base), map, scale, shineUniforms);
      built.userData["glass"] = glass;
      shineOfMaterial.set(built, { uniforms: shineUniforms, shine: null, packed: false });
      if (added) {
        built.emissive = new THREE.Color(ADDED_COLOR);
        built.emissiveIntensity = 0.22;
      }
      return track(built, look, mode);
    };
    let made = build(false);
    material = made;
    texturedMaterials.set(key, material);
    const dressed = api.voxelMaterialLook(gameMaterial).then(async (look) => {
      const texture = look.texture === null ? null : await loadTexture(look.texture);
      // Its tint ("BaseColorMulColor"): the texture's colours times it, as the material window's pictures show it.
      const tint = look.tint ?? [1, 1, 1];
      if (texture !== null) {
        map.value = texture;
        textureScales.set(scale, look.uvScale);
        updateTextureScales();
        made.color.setRGB(tint[0], tint[1], tint[2], THREE.SRGBColorSpace);
      } else if (look.average !== null) {
        made.color.setRGB(look.average[0] * tint[0], look.average[1] * tint[1], look.average[2] * tint[2], THREE.SRGBColorSpace);
      }
      const packed = look.packedTexture === null ? null : await loadPackedTexture(look.packedTexture);
      if (packed !== null) {
        shineUniforms.packedMap.value = packed;
      }
      if (look.glass) {
        const glass = build(true);
        glass.color.copy(made.color);
        if (glass instanceof THREE.MeshPhysicalMaterial) {
          applyGlass(glass);
        }
        replaceMaterial(made, glass);
        texturedMaterials.set(key, glass);
        made = glass;
      }
      shineOfMaterial.set(made, { uniforms: shineUniforms, shine: look.shine, packed: packed !== null });
      applyShine(made);
      requestRender();
    });
    texturedMaterialLooks.set(material, dressed);
  }
  return material;
}

/** Puts `next` in place of `old` on every mesh of the scene that draws with it, and forgets `old`. */
function replaceMaterial(old: THREE.Material, next: THREE.Material): void {
  scene.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      if (node.material === old) {
        node.material = next;
      } else if (Array.isArray(node.material) && node.material.includes(old)) {
        node.material = node.material.map((material: THREE.Material) => (material === old ? next : material));
      }
    }
  });
  lookOfMaterial.delete(old);
  shineOfMaterial.delete(old as THREE.MeshStandardMaterial);
  old.dispose();
}

/**
 * The output each material change piece is drawn in (by its Id: a position in its outputs; the first when absent).
 * Visual only: the terrain around is not changed.
 */
const changeOutputs = new Map<string, number>();

/** The slot a piece's part is drawn in: its own, or, for a material change piece, its chosen output. */
function shownSlotOf(object: SceneObject, slot: string): string {
  const change = object.materialChange;
  if (change === null) {
    return slot;
  }
  const output = change.outputs[changeOutputs.get(object.id) ?? 0] ?? change.outputs[0];
  return output === undefined ? slot : slotNameOf(output);
}

/** Gives a part of a piece its colour and its game material (from its slot, or its chosen output). */
function setPieceLook(piece: THREE.Mesh<THREE.BufferGeometry, THREE.Material>, object: SceneObject): void {
  const ownSlot = String(piece.userData["slot"]);
  const slot = shownSlotOf(object, ownSlot);
  const colorMaterial = pieceMaterial(slot, object.addedByPatch, pieceModeOf(object));
  piece.userData["colorMaterial"] = colorMaterial;
  piece.userData["mode"] = pieceModeOf(object);
  piece.userData["gameMaterial"] =
    object.materialChange === null
      ? chooseVoxelMaterial(materialPresets, object.fields, ownSlot)
      : chooseVoxelMaterial(materialPresets, { MaterialPresetKeyName: object.fields["MaterialPresetKeyName"] }, slot);
  piece.material = gameRenderShown ? texturedMaterialOf(piece) : colorMaterial;
}

/** Draws Create's copies of a material change piece in another of its outputs (View's own drawing of it too). */
function showCreateChangeOutput(object: SceneObject, index: number): void {
  // One choice per element: View's drawing of the same element (when its map is open) follows.
  const viewObject = objectsById.get(object.id);
  if (viewObject !== undefined) {
    showChangeOutput(viewObject, index);
  }
  changeOutputs.set(object.id, index);
  for (const piece of createPieceMeshes) {
    if ((piece.userData["createObject"] as SceneObject | undefined)?.id === object.id) {
      setCreatePieceLook(piece);
    }
  }
  // The copies hold the drawings' materials: drawn again.
  showCreatorScene();
  requestRender();
}

/** Draws a material change piece in another of its outputs. */
function showChangeOutput(object: SceneObject, index: number): void {
  changeOutputs.set(object.id, index);
  for (const piece of pieceMeshes) {
    if (pickTargets.get(piece) === object) {
      setPieceLook(piece as THREE.Mesh<THREE.BufferGeometry, THREE.Material>, object);
    }
  }
}

/** A piece's textured material: the game's material its slot shows, or its colour when none is found. */
function texturedMaterialOf(piece: THREE.Mesh): THREE.Material {
  const gameMaterial = piece.userData["gameMaterial"];
  const added = piece.userData["added"] === true;
  const mode = (piece.userData["mode"] as EditMode | undefined) ?? "scene";
  return typeof gameMaterial === "string" ? texturedMaterial(gameMaterial, added, mode) : (piece.userData["colorMaterial"] as THREE.Material);
}

/** The mode a terrain piece is drawn in: the scene's, or the sources' (eraser pieces, pieces already precomputed). */
function pieceModeOf(object: SceneObject): EditMode {
  return modeOfObject.get(object) === "source" ? "source" : "scene";
}

const MARKER_COLORS = THEME_3D.markers;
function markerColor(object: SceneObject, mode: EditMode): number {
  if (object.addedByPatch) {
    return ADDED_COLOR;
  }
  // Characters and bananas keep their own colour, whatever their mode (a model that could not be read, for example).
  if (object.className.startsWith("Npc")) {
    return MARKER_COLORS.npc;
  }
  return object.unitName.includes("Bananamond") ? MARKER_COLORS.banana : MARKER_COLORS[mode];
}

/** Colour of a terrain shape: green writes, red erases or digs, blue for the rest (materials, wetness…). */
function terrainShapeColor(object: SceneObject): number {
  const editMode = object.fields["VoxelEditMode"];
  if (editMode === "Write") {
    return THEME_3D.shapeAdd;
  }
  return editMode === "Erase" || editMode === "Dig" ? THEME_3D.shapeDig : THEME_3D.markers.area;
}

// ---------- loading bar ----------

/**
 * The loading bar of the status bar: while the map itself is read (main process), it waits (a sliding bar); then every
 * piece of work of the load is counted (the terrain pieces, the models, the precomputed terrain, the shapes' terrain,
 * the sinkholes) and the bar fills as they are done. Textures load later, as they are needed, and are not counted. A
 * new load starts the bar again; an older load's work no longer counts.
 */
const loadProgressElement = element("load-progress", HTMLElement);
const loadProgressFill = loadProgressElement.querySelector<HTMLElement>(".fill");
const loadProgressPercent = loadProgressElement.querySelector<HTMLElement>(".percent");
const loadProgress = { number: 0, total: 0, done: 0 };
/** The load whose pieces of work are all counted (its terrain's list is made): once they are done, the map is whole. */
let loadCounted = -1;
/** The map loaded in View is whole: every piece of its load is done ("Risk it" waits for it). */
let sceneComplete = false;

/** Once the load `number` is counted and all its work done, the map is whole: "Risk it" may show. */
function checkLoadComplete(number: number): void {
  if (
    !sceneComplete &&
    number === loadNumber &&
    number === loadCounted &&
    number === loadProgress.number &&
    loadProgress.done >= loadProgress.total
  ) {
    sceneComplete = true;
    showViewButtons();
  }
}

/** The status bar's loading bar at `share` (0 to 1), or sliding back and forth while nothing can be counted (null). */
function showProgressBar(share: number | null): void {
  loadProgressElement.hidden = false;
  loadProgressElement.classList.toggle("waiting", share === null);
  if (loadProgressFill !== null) {
    loadProgressFill.style.width = share === null ? "" : `${Math.round(share * 100)}%`;
  }
  if (loadProgressPercent !== null) {
    loadProgressPercent.textContent = share === null ? "" : `${Math.round(share * 100)} %`;
  }
}

function showLoadProgress(): void {
  const waiting = loadProgress.total === 0;
  showProgressBar(waiting ? null : Math.min(1, loadProgress.done / loadProgress.total));
  if (!waiting && loadProgress.done >= loadProgress.total) {
    loadProgressElement.hidden = bakeShare === null;
    if (bakeShare !== null) {
      showProgressBar(bakeShare);
    }
  }
}

/** Whether a map is loading: its bar comes first. */
function mapLoading(): boolean {
  return loadProgress.number !== -1 && (loadProgress.total === 0 || loadProgress.done < loadProgress.total);
}

/** How far the bake under way is (null: none), shown in the same bar when no map is loading. */
let bakeShare: number | null = null;
/** For checks by developers: when each share of the last bake came (milliseconds since it started). */
const bakeShareTimes: [number, number][] = [];
let bakeStarted = 0;

function showBakeProgress(share: number | null): void {
  bakeShare = share;
  if (share !== null) {
    bakeShareTimes.push([Math.round(performance.now() - bakeStarted), share]);
  }
  if (mapLoading()) {
    return;
  }
  if (share === null) {
    loadProgressElement.hidden = true;
  } else {
    showProgressBar(share);
  }
}
api.onBakeProgress((share) => {
  if (bakeShare !== null) {
    showBakeProgress(share);
  }
});

function startLoadProgress(number: number): void {
  loadProgress.number = number;
  loadProgress.total = 0;
  loadProgress.done = 0;
  showLoadProgress();
}

/** Counts `count` more pieces of work for the load `number`. */
function addLoadWork(number: number, count: number): void {
  if (number === loadProgress.number && count > 0) {
    loadProgress.total += count;
    showLoadProgress();
  }
}

/** One piece of work of the load `number` is done. */
function finishLoadWork(number: number): void {
  if (number === loadProgress.number) {
    loadProgress.done += 1;
    showLoadProgress();
    if (loadProgress.done >= loadProgress.total) {
      hideOutsideSublayer();
    }
  }
  checkLoadComplete(number);
}

/** Counts a piece of work that ends with `work` (done or failed). */
function trackLoadWork(number: number, work: Promise<void>): void {
  addLoadWork(number, 1);
  void work.finally(() => finishLoadWork(number));
}

function stopLoadProgress(): void {
  loadProgress.number = -1;
  // A bake under way keeps the bar.
  if (bakeShare !== null) {
    showProgressBar(bakeShare);
  } else {
    loadProgressElement.hidden = true;
  }
}

// ---------- the open scene ----------

let current: SceneData | null = null;
let objectsById = new Map<string, SceneObject>();
let switchesById = new Map<string, SceneSwitch>();
/** For each clickable 3D object (except markers), the element it shows. */
const pickTargets = new Map<THREE.Object3D, SceneObject>();
const markerObjects = new Map<THREE.InstancedMesh, SceneObject[]>();
const modeOfObject = new Map<SceneObject, EditMode>();
const pieceMaterialNames = new Map<string, string[]>();
const pieceProblems = new Map<string, string | null>();
/** Each piece geometry's box in its own frame (from its mesh), to find the rains that reach it. */
const pieceBoxes = new Map<string, UprightBox>();

function keepPieceBox(name: string, mesh: PieceMeshData): void {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const { positions } of mesh.materials) {
    for (let index = 0; index + 2 < positions.length; index += 3) {
      for (const axis of [0, 1, 2] as const) {
        const value = positions[index + axis] ?? 0;
        min[axis] = Math.min(min[axis], value);
        max[axis] = Math.max(max[axis], value);
      }
    }
  }
  if (min[0] <= max[0]) {
    pieceBoxes.set(name, { min, max });
  }
}
let openMod: PatchSummary | null = null;
let selected: SceneObject | null = null;
/** All the selected elements (Shift+click adds one); `selected`, the last one chosen, is the one the Properties show. */
let selection: SceneObject[] = [];
let loadNumber = 0;

const DEGREES = Math.PI / 180;

/** The game's position, rotation (degrees) and scale of an element, as a 3D transform. */
function placeAt(target: THREE.Object3D, object: SceneObject): void {
  target.position.set(...object.position);
  target.rotation.set(object.rotation[0] * DEGREES, object.rotation[1] * DEGREES, object.rotation[2] * DEGREES, "ZYX");
  target.scale.set(...object.scale);
}

function clearGroup(group: THREE.Group): void {
  for (const child of [...group.children]) {
    group.remove(child);
    child.traverse((node) => {
      if (node instanceof THREE.Mesh || node instanceof THREE.LineSegments) {
        const geometry: THREE.BufferGeometry = node.geometry;
        if (geometry.userData["shared"] !== true) {
          geometry.dispose();
        }
      }
    });
  }
}

/** The unit geometry of a simple shape: `size` across, with its origin where the shape says. */
function unitGeometry(shape: SimpleShape): THREE.BufferGeometry {
  const half = shape.size / 2;
  const geometry =
    shape.kind === "sphere"
      ? new THREE.SphereGeometry(half, 24, 16)
      : shape.kind === "cylinder"
        ? new THREE.CylinderGeometry(half, half, shape.size, 28, 1)
        : new THREE.BoxGeometry(shape.size, shape.size, shape.size);
  if (shape.origin === "bottom") {
    geometry.translate(0, half, 0);
  } else if (shape.origin === "top") {
    geometry.translate(0, -half, 0);
  }
  return geometry;
}

const shapeCache = new Map<string, { fill: THREE.BufferGeometry; edges: THREE.BufferGeometry }>();
function shapeGeometries(shape: SimpleShape): { fill: THREE.BufferGeometry; edges: THREE.BufferGeometry } {
  const key = `${shape.kind}|${shape.size}|${shape.origin}`;
  let cached = shapeCache.get(key);
  if (cached === undefined) {
    const fill = unitGeometry(shape);
    const edges = new THREE.EdgesGeometry(fill, 20);
    fill.userData["shared"] = true;
    edges.userData["shared"] = true;
    cached = { fill, edges };
    shapeCache.set(key, cached);
  }
  return cached;
}

/** Marks a material as a see-through box's, which the "Boxes" toggle hides (see `boxesShown`). */
function boxMaterial<M extends THREE.Material>(material: M): M {
  material.userData["box"] = true;
  return material;
}

/** A see-through shape with its edges: boxes, and the terrain's write and erase shapes. */
function addShape(object: SceneObject, mode: EditMode, shape: SimpleShape): void {
  const color = object.addedByPatch ? ADDED_COLOR : mode === "area" ? MARKER_COLORS.area : terrainShapeColor(object);
  const { fill, edges } = shapeGeometries(shape);
  const group = new THREE.Group();
  // Boxes and areas look the same: see-through volumes with their edges.
  const fillLook: Look = "boxFill";
  const edgeLook: Look = "boxEdge";
  // Only the outer faces: from inside a big box (the camera often is), the view stays clear.
  const mesh = new THREE.Mesh(fill, track(boxMaterial(new THREE.MeshBasicMaterial({ color })), fillLook, mode));
  const lines = new THREE.LineSegments(edges, track(boxMaterial(new THREE.LineBasicMaterial({ color })), edgeLook, mode));
  group.add(mesh, lines);
  const veil = veilOf(fill, mode, object);
  // Its veil (the mod highlight) goes with it.
  veil.userData["boxVeil"] = true;
  veil.visible = boxesShown;
  group.add(veil);
  placeAt(group, object);
  placedDrawings.set(object, group);
  modeGroups[mode].add(group);

  pickTargets.set(mesh, object);
  if (mode === "area") {
    addFloatingLabel(object, group, "area");
  } else {
    // A zone of the voxel list: its volume and its floating icon show in its mode only (source, or area for wet zones).
    toolGroups.set(object, group);
    addFloatingLabel(object, group, mode);
  }
}


/** The volumes of the zones of the voxel list, shown in their mode only. */
const toolGroups = new Map<SceneObject, THREE.Group>();

/** The drawing of each element placed by its own transform (terrain pieces, boxes, areas), to follow its moves. */
const placedDrawings = new Map<SceneObject, THREE.Object3D>();

/**
 * The terrain that the shapes of the voxel list make (editor/viewer/modifierTerrain.ts, computed by the main process): the
 * matter of each shape that adds (CubeWrite, SphereWrite…), dug by the shapes that dig, in its own material. Drawn as
 * terrain in the scene mode but not clickable (the shapes themselves are elements of the source mode). In a map whose terrain is precomputed, the shapes are left out (the game does not read them).
 */
const writeSolids = new Map<SceneObject, THREE.Group>();
let modifierTerrainGroup = new THREE.Group();
/** Always shown (its tool bar toggle was taken away, of no use). */
const modifierTerrainShown = true;

/**
 * The precomputed terrain of the scene (core/voxel/voxelConst.ts): each field of the map's "VoxelField" list, meshed by
 * material in its own frame from its corner, placed at its Translate and Rotate with its middle there (the size is its
 * Scale). Drawn in the scene mode like the pieces, not clickable.
 */
async function loadVoxelFields(number: number): Promise<void> {
  const sublayer = shownSublayer();
  const fields = await api.voxelFields(sublayer === undefined ? null : { bottom: sublayer.bottom, top: sublayer.top });
  if (number !== loadNumber) {
    return;
  }
  for (const field of fields) {
    const group = new THREE.Group();
    group.position.set(...field.position);
    group.rotation.set(field.rotation[0] * DEGREES, field.rotation[1] * DEGREES, field.rotation[2] * DEGREES, "ZYX");
    const inner = new THREE.Group();
    inner.position.set(-field.size[0] / 2, -field.size[1] / 2, -field.size[2] / 2);
    group.add(inner);
    for (const part of field.parts) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(part.positions, 3));
      geometry.setIndex(new THREE.BufferAttribute(part.indices, 1));
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      const colorMaterial = pieceMaterial(part.material, false);
      const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(geometry, colorMaterial);
      mesh.userData["slot"] = part.material;
      mesh.userData["added"] = false;
      mesh.userData["colorMaterial"] = colorMaterial;
      mesh.userData["gameMaterial"] = part.material;
      if (gameRenderShown) {
        mesh.material = texturedMaterialOf(mesh);
      }
      pieceMeshes.push(mesh);
      inner.add(mesh, ...stencilCopiesOf(geometry));
    }
    group.userData["voxelField"] = true;
    modeGroups.scene.add(group);
  }
}

// For checks by developers (main process, BNZ_VIEWER_CAPTURE_ONLY_FIELDS): only the precomputed terrain stays drawn.
(window as unknown as Record<string, unknown>)["bnzShowOnlyVoxelFields"] = (withPieces = false): void => {
  for (const [mode, group] of Object.entries(modeGroups)) {
    group.visible = mode === "scene";
  }
  for (const child of modeGroups.scene.children) {
    child.visible = child.userData["voxelField"] === true || (withPieces && child !== modifierTerrainGroup);
  }
};

/**
 * The sinkholes, in the scene mode: the game takes a hole under each peg (SinkholeGenerator) and digs it only when
 * the peg breaks, so the terrain shows none. Each one is drawn as a see-through shaft under its peg (the peg and the
 * ring around the hole are game models, drawn with the other objects). The size is the one the game computes when it starts a hole: the radius
 * is 5 m per unit of the larger of Scale X and Scale Z, and the depth is 5 m per unit of Scale Y, down from Translate.
 */
const SINKHOLE_METRES_PER_SCALE_UNIT = 5;
const SHAFT_COLOR = THEME_3D.shaft;

async function loadSinkholes(number: number): Promise<void> {
  const sinkholes = await api.sinkholes();
  if (number !== loadNumber) {
    return;
  }
  for (const sinkhole of sinkholes) {
    const largerHorizontalScale = Math.max(Math.abs(sinkhole.scale[0]), Math.abs(sinkhole.scale[2]));
    const radius = Math.max(1, largerHorizontalScale * SINKHOLE_METRES_PER_SCALE_UNIT);
    const depth = Math.max(1, Math.abs(sinkhole.scale[1]) * SINKHOLE_METRES_PER_SCALE_UNIT);
    const group = new THREE.Group();
    group.position.set(...sinkhole.position);
    const shaftGeometry = new THREE.CylinderGeometry(radius, radius, depth, 40, 1, true);
    shaftGeometry.translate(0, -depth / 2, 0);
    const shaft = new THREE.Mesh(shaftGeometry, track(boxMaterial(new THREE.MeshBasicMaterial({ color: SHAFT_COLOR, side: THREE.DoubleSide })), "boxFill", "scene"));
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(shaftGeometry, 20), track(boxMaterial(new THREE.LineBasicMaterial({ color: SHAFT_COLOR })), "boxEdge", "scene"));
    group.add(shaft, edges);
    modeGroups.scene.add(group);
  }
}

/** Draws the area shapes' terrain of the scene just opened (when its load is still the current one). */
async function loadModifierTerrain(number: number): Promise<void> {
  const parts = await api.modifierTerrain();
  if (number !== loadNumber) {
    return;
  }
  modifierTerrainGroup = new THREE.Group();
  modifierTerrainGroup.visible = modifierTerrainShown;
  modeGroups.scene.add(modifierTerrainGroup);
  for (const part of parts) {
    const object = objectsById.get(part.objectId);
    if (object === undefined) {
      continue;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(part.positions, 3));
    geometry.setIndex(new THREE.BufferAttribute(part.indices, 1));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const solid = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(geometry);
    solid.userData["slot"] = part.slot;
    solid.userData["added"] = object.addedByPatch;
    setPieceLook(solid, object);
    pieceMeshes.push(solid);
    writeSolidMeshes.add(solid);
    const group = new THREE.Group();
    group.add(solid, ...stencilCopiesOf(geometry), veilOf(geometry, "scene", object));
    placeTerrainOf(group, object);
    modifierTerrainGroup.add(group);
    writeSolids.set(object, group);
  }
}

/** A shape's terrain is in its own frame, stretched already: only its position and rotation place it. */
function placeTerrainOf(group: THREE.Object3D, object: SceneObject): void {
  placeAt(group, object);
  group.scale.set(1, 1, 1);
}

/** A click on the area shapes' terrain selects all of it at once (it is not an element of its own). */
const MODIFIER_TERRAIN = "modifier-terrain";
const writeSolidMeshes = new Set<THREE.Object3D>();

function selectModifierTerrain(): void {
  select(null);
  outlinePass.selectedObjects = [...writeSolidMeshes];
  outlinePass.visibleEdgeColor.setHex(ORIGINAL_COLOR);
  outlinePass.hiddenEdgeColor.setHex(ORIGINAL_COLOR);
  setInfoTab("properties");
  showModifierTerrainDetails();
}

/** The Properties of the area shapes' terrain: what it is and how many shapes make it. */
function showModifierTerrainDetails(): void {
  details.replaceChildren(makeElement("h2", text.modifierTerrain), makeElement("p", text.modifierTerrainHelp, "muted"));
  const digging = [...objectsById.values()].filter(
    (object) => object.list === "VoxelObjList" && object.pieceGeometry === null && (terrainToolRole(object) === "dig" || /(Erase|Dig)$/.test(object.className)),
  ).length;
  const facts = makeElement("dl");
  facts.append(
    makeElement("dt", text.modifierTerrainAdding),
    makeElement("dd", String(writeSolids.size)),
    makeElement("dt", text.modifierTerrainDigging),
    makeElement("dd", String(digging)),
  );
  details.append(facts);
}

// ---------- floating labels: area numbers (area mode) and terrain tool icons (source mode) ----------
// Boxes often overlap: each one gets a small numbered label floating above it. Terrain tools (adds, digs, material
// zones…) would cover the terrain with big volumes: each one is a small icon at its center instead. A click on a label
// selects its element. The labels never overlap each other or the floating windows (editor/viewer/labelLayout.ts), so
// each one can always be clicked; a thin line ties a label that had to move away to its element.

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const LABEL_SIZES: Readonly<Record<EditMode, { readonly width: number; readonly height: number }>> = {
  // Create's copy tags (View has no labels in the scene mode).
  scene: { width: 28, height: 18 },
  source: { width: 22, height: 22 },
  area: { width: 28, height: 18 },
  action: { width: 22, height: 22 },
};
/** The size of a far label, drawn as a small square of its colour. */
const DOT_SIZE = 8;
/** How far above its element's top a box label floats, in pixels. */
const LABEL_LIFT = 16;
const labelLayer = document.createElement("div");
labelLayer.id = "floating-labels";
const leaderLayer = document.createElementNS(SVG_NAMESPACE, "svg");
labelLayer.append(leaderLayer);
view.append(labelLayer);

// ---------- the slice: a red plane that cuts the terrain pieces and the objects (src: sliceTool.ts) ----------

/** The slice's tags, one at each corner (the first one is "slice-tag", for the checks). */
function makeSliceTag(): HTMLButtonElement {
  const tag = document.createElement("button");
  if (document.getElementById("slice-tag") === null) {
    tag.id = "slice-tag";
  }
  tag.className = "slice-tag";
  tag.title = text.slice;
  tag.append(icon("slice", 15));
  labelLayer.append(tag);
  return tag;
}
const slice = new SliceTool(
  {
    scene,
    camera,
    canvas: renderer.domElement,
    orbit: controls,
    onTagClick: () => selectSlice(),
    onChange: () => {
      placeCap();
      if (slice.isSelected) {
        showSliceDetails();
      }
    },
  },
  makeSliceTag,
);
const slicePlanes = [slice.plane];
/** The map the slice was placed in. */
let slicedStage: string | null = null;

/** Cuts a terrain or object material while the slice is shown (its back faces then show the hatched inside). */
/**
 * Cuts a terrain or object material while the slice is shown. An object (a small closed box) shows its own hatched
 * inside through its back faces; the terrain pieces overlap each other, so their inside is the cap (below) instead.
 */
function cutBySlice(material: THREE.Material, backFacesHatched: boolean): void {
  material.clippingPlanes = slice.isShown ? slicePlanes : null;
  material.side = slice.isShown && backFacesHatched ? THREE.DoubleSide : THREE.FrontSide;
  material.needsUpdate = true;
}

/**
 * The inside of the cut terrain, as one hatched "cap" on the plane: the pieces overlap (a piece through another, a
 * piece in a hole of another), so each piece's own inside would show the other pieces' outsides. Each pixel counts,
 * in the stencil buffer, the back faces (+1) and the front faces (−1) of the cut pieces along its ray: not zero means
 * that the plane is inside the terrain there, and the cap is drawn on that pixel (behind what is in front of it).
 */
function stencilCounter(side: THREE.Side, operation: THREE.StencilOp): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    side,
    colorWrite: false,
    depthWrite: false,
    depthTest: false,
    stencilWrite: true,
    stencilFunc: THREE.AlwaysStencilFunc,
    stencilFail: operation,
    stencilZFail: operation,
    stencilZPass: operation,
    clippingPlanes: slicePlanes,
    visible: false,
  });
}
const stencilBackFaces = stencilCounter(THREE.BackSide, THREE.IncrementWrapStencilOp);
const stencilFrontFaces = stencilCounter(THREE.FrontSide, THREE.DecrementWrapStencilOp);

/** The two counting copies of a piece part (sharing its geometry), drawn before the cap. */
function stencilCopiesOf(geometry: THREE.BufferGeometry): THREE.Mesh[] {
  return [stencilBackFaces, stencilFrontFaces].map((material) => {
    const copy = new THREE.Mesh(geometry, material);
    copy.raycast = () => {};
    copy.renderOrder = 1;
    return copy;
  });
}

const capMaterial = withDither(
  new THREE.MeshBasicMaterial({
    side: THREE.DoubleSide,
    stencilWrite: true,
    stencilRef: 0,
    stencilFunc: THREE.NotEqualStencilFunc,
    stencilFail: THREE.KeepStencilOp,
    stencilZFail: THREE.KeepStencilOp,
    stencilZPass: THREE.KeepStencilOp,
  }),
  true,
);
capMaterial.userData["uncut"] = true;
const cap = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), capMaterial);
cap.raycast = () => {};
cap.renderOrder = 2;
cap.visible = false;
// The count is for this drawing only.
cap.onAfterRender = (drawer) => drawer.clearStencil();
mapRoot.add(cap);

/** Puts the cap on the plane, far wider than the view. */
function placeCap(): void {
  slice.plane.coplanarPoint(cap.position);
  cap.lookAt(cap.position.clone().add(slice.plane.normal));
  cap.scale.setScalar(camera.far * 2);
}

/** Activates or deactivates the slice; `keepPlace` (the "Hide" button) keeps where it is for the next time. */
function setSliceShown(shown: boolean, keepPlace = false): void {
  slice.setShown(shown, controls.target, keepPlace);
  sliceToggle.classList.toggle("pressed", shown);
  for (const [material, { look }] of lookOfMaterial) {
    if ((look === "piece" || look === "marker") && material.userData["uncut"] !== true) {
      cutBySlice(material, look === "marker");
    }
  }
  stencilBackFaces.visible = shown;
  stencilFrontFaces.visible = shown;
  cap.visible = shown;
  placeCap();
  // The veils on the terrain are cut too (they stay one-sided).
  for (const side of ["mod", "original"] as const) {
    veilMaterials[side].scene.clippingPlanes = shown ? slicePlanes : null;
    veilMaterials[side].scene.needsUpdate = true;
  }
  if (!shown) {
    leaveSlice();
  }
  updateTitles();
  updateLabels();
}
sliceToggle.addEventListener("click", () => setSliceShown(!slice.isShown));
track(capMaterial, "piece", "scene");

/** Selects the slice: its handles show (move first), and the tools act on it. */
function selectSlice(): void {
  select(null);
  slice.setSelected(true);
  setTool("select");
  setInfoTab("properties");
  showSliceDetails();
}

/** The slice is no longer selected: no handles, only the selection tool. */
function leaveSlice(): void {
  if (!slice.isSelected) {
    return;
  }
  slice.setSelected(false);
  setTool("select");
}

/** Whether a hit of a click is on the hidden side of the slice (on a material that it cuts). */
function cutAway(hit: THREE.Intersection): boolean {
  if (outsideSublayer(hit.point)) {
    return true;
  }
  const material = (hit.object as THREE.Mesh).material;
  const cut = Array.isArray(material) ? material.some((part) => part.clippingPlanes !== null) : material.clippingPlanes !== null;
  return cut && slice.hides(hit.point);
}

interface FloatingLabel {
  /** What a click on it selects: View's element, or Create's copy (its id). */
  readonly key: SceneObject | string;
  readonly environment: Environment;
  readonly mode: EditMode;
  /** Where the label floats (above the top of a box, at the center of a tool), and the center as a fallback. */
  readonly anchor: THREE.Vector3;
  readonly center: THREE.Vector3;
  readonly lift: number;
  readonly button: HTMLButtonElement;
  readonly leader: SVGLineElement;
  /** Shown in every mode, not only in its own (a region's tag: a place, not a kind of element). */
  readonly everyMode?: boolean;
  /** Kept while the "Boxes" toggle is off: the only way to click what it stands for (edges, a named box). */
  readonly withoutBoxes?: boolean;
  /** Shown only while its copy is selected (the point a camera looks at). */
  readonly onlySelected?: boolean;
  /** Its own size, in pixels (a region's tag, as long as its name); else its mode's (`LABEL_SIZES`). */
  readonly size?: { readonly width: number; readonly height: number };
}
const floatingLabels: FloatingLabel[] = [];
const boxNumbers = new Map<SceneObject, number>();
/** Create's zone numbers, by copy id (as View's, counted among the copies). */
const copyBoxNumbers = new Map<string, number>();

/**
 * A floating label over an area (its number) or a terrain tool (its role's icon), in View and in Create: a click
 * selects `key` (View's element, or Create's copy).
 */
function addFloatingLabel(object: SceneObject, group: THREE.Group, mode: EditMode, key: SceneObject | string = object): void {
  const inCreate = typeof key === "string";
  group.updateMatrixWorld(true);
  const wasVisible = group.visible;
  group.visible = true;
  const bounds = new THREE.Box3().setFromObject(group);
  group.visible = wasVisible;
  const center = bounds.getCenter(new THREE.Vector3());
  const button = document.createElement("button");
  const leader = document.createElementNS(SVG_NAMESPACE, "line");
  button.title = object.label;
  button.addEventListener("click", (event) => (typeof key === "string" ? selectClickedCopy(key, event.shiftKey) : select(key)));
  if (typeof key === "string") {
    // Create: a right click on it opens the copy's menu, as on the copy itself.
    button.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      openCopyMenu(key, event, event);
    });
  }
  let anchor = center;
  let lift = 0;
  if (mode === "area") {
    const number = (inCreate ? copyBoxNumbers.get(key) : undefined) ?? (inCreate ? copyBoxNumbers.size : boxNumbers.size) + 1;
    if (typeof key === "string") {
      copyBoxNumbers.set(key, number);
    } else {
      boxNumbers.set(key, number);
    }
    button.className = object.addedByPatch ? "floating-label added" : "floating-label";
    button.textContent = String(number);
    anchor = new THREE.Vector3(center.x, bounds.max.y, center.z);
    lift = LABEL_LIFT;
  } else {
    const role: TerrainToolRole = terrainToolRole(object);
    button.className = `floating-label tool role-${role}${object.addedByPatch ? " added" : ""}`;
    button.append(icon(role, 15));
    button.title = `${text.toolRoles[role]} · ${object.label}`;
  }
  if (inCreate || isModded(object)) {
    button.classList.add("modded");
  }
  leader.classList.add(mode === "area" ? "area" : "tool");
  leaderLayer.append(leader);
  labelLayer.append(button);
  floatingLabels.push({ key, environment: inCreate ? "create" : "view", mode, anchor, center, lift, button, leader });
}

/** Takes out the labels of one environment (View's when its map is cleared, Create's when its copies are drawn again). */
function clearFloatingLabels(of: Environment = "view"): void {
  const kept = floatingLabels.filter((label) => label.environment !== of);
  for (const label of floatingLabels) {
    if (label.environment === of) {
      label.button.remove();
      label.leader.remove();
    }
  }
  floatingLabels.splice(0, floatingLabels.length, ...kept);
  if (of === "view") {
    boxNumbers.clear();
    toolGroups.clear();
  } else {
    copyBoxNumbers.clear();
  }
}

/** Create's labels: one over each zone of the copies (their numbers in the order of the list), as View's. */
function addCopyLabels(): void {
  clearFloatingLabels("create");
  followingTags.clear();
  // The copies were just drawn again: their places in the map first (each label is measured from its zone's box).
  creatorScene.group.updateMatrixWorld(true);
  for (const placement of modDocument?.placements ?? []) {
    creatorScene.group.getObjectByName(`placement-${placement.id}`)?.traverse((node) => {
      const object = node.userData["labelObject"] as SceneObject | undefined;
      if (node instanceof THREE.Group && node.userData["zone"] === true && object !== undefined) {
        addFloatingLabel(object, node, node.userData["mode"] as EditMode, placement.id);
      }
    });
  }
  // And a tag over each copy that shows without a surface (its number in the mod), in its mode, to select it or
  // right-click it easily; a copied area or zone has its label above already.
  (modDocument?.placements ?? []).forEach((placement, index) => {
    const drawing = creatorScene.group.getObjectByName(`placement-${placement.id}`);
    if (drawing !== undefined && boxColorOf(placement) !== null) {
      addBoxTag(placement, drawing);
    } else if (drawing !== undefined && isBarrel(placement)) {
      addFollowingTag(
        placement,
        (now) => text.barrel.tag(shownNumber(shotLength(flightOf(now).from, flightOf(now).landing))),
        (now) => shotTop(flightOf(now).from, flightOf(now)),
        { straight: (now) => !isCurvedShot(flightOf(now).from, flightOf(now)) },
      );
    } else if (drawing !== undefined && hasCameras(placement)) {
      addCameraTags(placement);
    } else if (drawing !== undefined && tunnelOfPlacement(placement) === null && !hasSurfaceOrZone(drawing)) {
      addCopyTag(placement, drawing, index + 1);
    }
  });
}

/** The widest a region's tag gets, in pixels: a longer name ends with "…" (the whole name is its tooltip). */
const REGION_TAG_MAX_WIDTH = 200;
const tagMeasure = document.createElement("canvas").getContext("2d");

/** A region tag's width: its name's, with its padding and border, set on it (so that the layout and the page agree). */
function regionTagWidth(button: HTMLButtonElement): number {
  const style = getComputedStyle(button);
  let textWidth = 0;
  if (tagMeasure !== null) {
    tagMeasure.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    textWidth = tagMeasure.measureText(button.textContent ?? "").width;
  }
  const sides = [style.paddingLeft, style.paddingRight, style.borderLeftWidth, style.borderRightWidth].reduce((sum, value) => sum + (Number.parseFloat(value) || 0), 0);
  // One pixel more: a name measured to the pixel would end with "…" on some screens.
  const width = Math.min(REGION_TAG_MAX_WIDTH, Math.ceil(textWidth + sides) + 1);
  button.style.setProperty("--tag-width", `${width}px`);
  return width;
}

/** The colour of a see-through box with a name on its tag: a region, a Trigger area, a zone, the world limit (null: none). */
function boxColorOf(placement: ModPlacement): string | null {
  if (isRegion(placement)) {
    return REGION_COLORS[regionOf(placement).color];
  }
  const floorBox = floorBoxOf(placement);
  return isTriggerArea(placement)
    ? TRIGGER_AREA_COLOR
    : isDeathZone(placement) || floorBox === "deathZone"
      ? DEATH_ZONE_COLOR
      : isSurviveZone(placement)
        ? SURVIVE_ZONE_COLOR
        : floorBox === "worldWall"
          ? WORLD_WALL_COLOR
          : null;
}

/**
 * A region's tag, in every mode, or a Trigger area's, in the Area mode: its name on its colour (an area's, in its colour), above the middle
 * of its box's top; a click selects it (its volume lets clicks through), a right click opens its menu.
 */
function addBoxTag(placement: ModPlacement, drawing: THREE.Object3D): void {
  const bounds = new THREE.Box3().setFromObject(drawing);
  if (bounds.isEmpty()) {
    return;
  }
  const center = bounds.getCenter(new THREE.Vector3());
  const button = document.createElement("button");
  const leader = document.createElementNS(SVG_NAMESPACE, "line");
  button.className = isRegion(placement) ? "floating-label region-tag" : "floating-label region-tag area-tag";
  button.textContent = placement.label;
  button.title = placement.label;
  button.style.setProperty("--label-color", boxColorOf(placement) ?? "");
  button.addEventListener("click", (event) => selectClickedCopy(placement.id, event.shiftKey));
  button.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    openCopyMenu(placement.id, event, event);
  });
  leader.classList.add("area");
  leaderLayer.append(leader);
  labelLayer.append(button);
  floatingLabels.push({
    key: placement.id,
    environment: "create",
    mode: modesOfPlacement(placement)?.[0] ?? "scene",
    everyMode: isRegion(placement),
    withoutBoxes: true,
    size: { width: regionTagWidth(button), height: LABEL_SIZES.scene.height },
    anchor: new THREE.Vector3(center.x, bounds.max.y, center.z),
    center,
    lift: LABEL_LIFT,
    button,
    leader,
  });
}

/** A tag that follows a place of its copy (a Barrel's distance, a camera's name), and what it says there. */
interface FollowingTag {
  readonly label: FloatingLabel;
  readonly size: { width: number; height: number };
  readonly words: (placement: ModPlacement) => string;
  readonly at: (placement: ModPlacement) => Vec3;
  /** A Barrel's: whether it shoots straight now (the tag takes its shot's colour). */
  readonly straight?: ((placement: ModPlacement) => boolean) | undefined;
}
/** What a click on the tag selects, whether it only shows while its copy is selected, and its colour. */
interface FollowingTagOptions extends Pick<FollowingTag, "straight"> {
  readonly part?: CopyPart;
  readonly onlySelected?: boolean;
}
/** Those tags, by copy id: moved while the copy is dragged. */
const followingTags = new Map<string, FollowingTag[]>();

/**
 * A tag that follows its copy, in every mode, in the mods' red (DESIGN.md "Barrel", "Camera"): a click selects the copy
 * (`part`: that part of it), a right click opens its menu.
 */
function addFollowingTag(placement: ModPlacement, words: FollowingTag["words"], at: FollowingTag["at"], { part, onlySelected = false, straight }: FollowingTagOptions = {}): void {
  const button = document.createElement("button");
  const leader = document.createElementNS(SVG_NAMESPACE, "line");
  button.className = "floating-label region-tag following-tag";
  button.title = placement.label;
  button.addEventListener("click", (event) => selectClickedCopy(placement.id, event.shiftKey, part));
  button.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    openCopyMenu(placement.id, event, event);
  });
  leader.classList.add("area");
  leaderLayer.append(leader);
  labelLayer.append(button);
  const size = { width: LABEL_SIZES.scene.width, height: LABEL_SIZES.scene.height };
  const label: FloatingLabel = {
    key: placement.id,
    environment: "create",
    mode: "scene",
    everyMode: true,
    onlySelected,
    size,
    anchor: new THREE.Vector3(),
    center: new THREE.Vector3(),
    lift: LABEL_LIFT,
    button,
    leader,
  };
  floatingLabels.push(label);
  followingTags.set(placement.id, [...(followingTags.get(placement.id) ?? []), { label, size, words, at, straight }]);
  updateFollowingTags(placement);
}

/** How far above a camera and above its point their tags' lines start, in metres. */
const CAMERA_TAG_LIFT = { camera: 2.6, lookAt: 1.4 };

/** The tags of a copy's cameras: each one's name, and "Looks at" over its point while the copy is selected. */
function addCameraTags(placement: ModPlacement): void {
  const above = (at: Vec3, metres: number): Vec3 => [at[0], at[1] + metres, at[2]];
  for (const shown of cameraViewsOf(placement)) {
    const place = (now: ModPlacement, part: AimPart): Vec3 => above(cameraViewAim(now, shown)?.[part] ?? now.position, CAMERA_TAG_LIFT[part]);
    addFollowingTag(
      placement,
      (now) => (shown === "shot" ? now.label : text.createInfo.introFraming.tag[shown](now.label)),
      (now) => place(now, "camera"),
      { part: { view: shown, part: "camera" } },
    );
    addFollowingTag(placement, () => text.cameraBlock.looksAt, (now) => place(now, "lookAt"), { part: { view: shown, part: "lookAt" }, onlySelected: true });
  }
}

/** A copy's following tags where it is now, with what they say. */
function updateFollowingTags(placement: ModPlacement): void {
  for (const { label, size, words, at, straight } of followingTags.get(placement.id) ?? []) {
    const place = at(placement);
    label.anchor.set(...place);
    label.center.set(...place);
    label.button.textContent = words(placement);
    label.button.classList.toggle("straight", straight?.(placement) === true);
    size.width = regionTagWidth(label.button);
  }
}

/**
 * Whether a copy's drawing has a surface to click, or a zone (its label selects it): not only edges, hard to click (a
 * World mood block, a floor box, the intro camera, a custom rain).
 */
function hasSurfaceOrZone(drawing: THREE.Object3D): boolean {
  let found = false;
  const visit = (node: THREE.Object3D): void => {
    if (found) {
      return;
    }
    if (node instanceof THREE.Mesh || node.userData["zone"] === true) {
      found = true;
      return;
    }
    node.children.forEach(visit);
  };
  visit(drawing);
  return found;
}

/** Create's tag of a copy (in its mode): above the top of its drawing; a click selects it (with its group), a right click opens its menu. */
function addCopyTag(placement: ModPlacement, drawing: THREE.Object3D, number: number): void {
  const bounds = new THREE.Box3().setFromObject(drawing);
  if (bounds.isEmpty()) {
    return;
  }
  const center = bounds.getCenter(new THREE.Vector3());
  const button = document.createElement("button");
  const leader = document.createElementNS(SVG_NAMESPACE, "line");
  button.className = "floating-label copy-tag modded";
  button.textContent = String(number);
  button.title = placement.label;
  button.addEventListener("click", (event) => selectClickedCopy(placement.id, event.shiftKey));
  button.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    openCopyMenu(placement.id, event, event);
  });
  leader.classList.add("area");
  leaderLayer.append(leader);
  labelLayer.append(button);
  floatingLabels.push({
    key: placement.id,
    environment: "create",
    mode: modesOfPlacement(placement)?.[0] ?? "scene",
    withoutBoxes: true,
    anchor: new THREE.Vector3(center.x, bounds.max.y, center.z),
    center,
    lift: LABEL_LIFT,
    button,
    leader,
  });
}

/** The element or copy a label of the environment in use stands for is selected (the last chosen). */
function labelSelected(label: FloatingLabel): boolean {
  return label.key === (label.environment === "create" ? selectedCopy : selected);
}

/** The keyboard shortcuts (set on the Parameters page). */
let hotkeys: Hotkeys = DEFAULT_HOTKEYS;

/** The tooltips of the modes and the toggles: what a click does, and the key that does it too. */
function updateTitles(): void {
  const key = (action: keyof Hotkeys): string => hotkeyLabel(hotkeys[action]);
  for (const [mode, button] of modeButtons) {
    button.title = text.withKey(text.modeHelp[mode], key(`mode-${mode}`));
  }
  labelsToggle.title = text.withKey(labelsShown ? text.toggles.labels.hide : text.toggles.labels.show, key("labels"));
  renderToggle.title = text.withKey(gameRenderShown ? text.toggles.render.hide : text.toggles.render.show, key("render"));
  infoToggle.title = text.withKey(activeInfoPanel().hidden === false ? text.toggles.info.hide : text.toggles.info.show, key("info"));
}

/** The floating labels can be hidden (the toggle next to the info button): busy maps have hundreds of them. */
let labelsShown = true;

function setLabelsShown(shown: boolean): void {
  labelsShown = shown;
  labelsToggle.classList.toggle("pressed", shown);
  updateTitles();
  remember("labels", shown ? "shown" : "hidden");
  updateLabels();
}
labelsToggle.addEventListener("click", () => setLabelsShown(!labelsShown));

/** "Sky and distant view": off (by default), they are dithered and cannot be clicked; on, drawn and clicked as the rest. */
const skyToggle = element("sky-toggle", HTMLButtonElement);
skyToggle.append(icon("sky", 19));
function setSkyShown(shown: boolean): void {
  skyShown = shown;
  skyToggle.classList.toggle("pressed", shown);
  skyToggle.title = shown ? text.toggles.sky.hide : text.toggles.sky.show;
  remember("sky", shown ? "shown" : "hidden");
  for (const [material, { look, mode }] of lookOfMaterial) {
    applyLook(material, look, mode);
  }
  requestRender();
}
skyToggle.addEventListener("click", () => setSkyShown(!skyShown));
setSkyShown(recall("sky") === "shown");

/** The "Boxes" toggle of the menu (see `boxesShown`): shows or hides the see-through boxes, remembered. */
const boxesToggle = element("boxes-toggle", HTMLButtonElement);
boxesToggle.append(icon("boxes", 19));
function setBoxesShown(shown: boolean): void {
  boxesShown = shown;
  boxesToggle.classList.toggle("pressed", shown);
  boxesToggle.title = shown ? text.toggles.boxes.hide : text.toggles.boxes.show;
  boxesToggle.setAttribute("aria-pressed", String(shown));
  remember("boxes", shown ? "shown" : "hidden");
  for (const [material, { look, mode }] of lookOfMaterial) {
    applyLook(material, look, mode);
  }
  for (const group of Object.values(modeGroups)) {
    group.traverse((node) => {
      if (node.userData["boxVeil"] === true) {
        node.visible = shown;
      }
    });
    showRecycleTargets(group, shown);
  }
  creatorScene.setBoxesShown(shown);
  updateLabels();
  requestRender();
}
boxesToggle.addEventListener("click", () => setBoxesShown(!boxesShown));

/** "Mod highlight": a red veil over what the mod adds or changes, a blue-violet one over the original level (off by default). */
function setModShown(shown: boolean): void {
  modShown = shown;
  modToggle.classList.toggle("pressed", shown);
  updateTitles();
  remember("mod", shown ? "shown" : "hidden");
  updateVeil();
}
modToggle.addEventListener("click", () => setModShown(!modShown));

/** The game's render (its textures on the terrain, for now) instead of one block of colour per material (off by default). */
function setGameRenderShown(shown: boolean): void {
  gameRenderShown = shown;
  renderToggle.classList.toggle("pressed", shown);
  updateTitles();
  remember("render", shown ? "shown" : "hidden");
  for (const piece of pieceMeshes) {
    piece.material = shown ? texturedMaterialOf(piece) : (piece.userData["colorMaterial"] as THREE.Material);
  }
  for (const mesh of modelMeshes) {
    setModelMeshLook(mesh);
  }
  // Create's drawings, then its copies (they hold the drawings' materials).
  for (const piece of createPieceMeshes) {
    piece.material = shown ? texturedMaterialOf(piece) : (piece.userData["colorMaterial"] as THREE.Material);
  }
  for (const mesh of createModelMeshes) {
    setModelMeshLook(mesh);
  }
  showCreatorScene();
}
renderToggle.addEventListener("click", () => setGameRenderShown(!gameRenderShown));

/** Places the labels of the current mode that are in view; the selected element first, then the nearest ones. */
function updateLabels(): void {
  // Nothing over the game's frame while the view looks through a camera.
  const labels = labelsShown && seenThrough === null
    ? floatingLabels.filter(
        (label) =>
          label.environment === environment &&
          (label.everyMode === true || label.mode === currentMode) &&
          (label.onlySelected !== true || labelSelected(label)) &&
          (boxesShown || label.mode === "scene" || label.withoutBoxes === true) &&
          (typeof label.key === "string" ? isolatedCopies === null || isolatedCopies.has(label.key) : isolated === null || isolated.has(label.key)) &&
          // The cut is View's map's: Create's own labels stay while that map is hidden.
          (!mapRoot.visible || !outsideSublayer(label.center)),
      )
    : [];
  for (const label of floatingLabels) {
    label.button.hidden = true;
    label.leader.setAttribute("visibility", "hidden");
  }
  // The layer also holds the slice's tag.
  labelLayer.hidden = labels.length === 0 && !slice.isShown;
  if (labels.length === 0) {
    return;
  }
  const width = view.clientWidth;
  const height = view.clientHeight;
  const onScreen = (point: THREE.Vector3): THREE.Vector3 | null => {
    const projected = point.clone().project(camera);
    return projected.z >= 1 || Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1 ? null : projected;
  };
  // Labels shrink with their distance to the camera and become dots far away; the selected element's label always
  // shows, full size.
  const candidates: { label: FloatingLabel; x: number; y: number; distance: number; look: LabelAppearance }[] = [];
  for (const label of labels) {
    const projected = onScreen(label.anchor) ?? onScreen(label.center);
    if (projected === null) {
      continue;
    }
    const distance = label.anchor.distanceTo(camera.position);
    const look: LabelAppearance = labelSelected(label) ? { kind: "label", scale: 1 } : labelAppearance(distance);
    candidates.push({ label, x: ((projected.x + 1) / 2) * width, y: ((1 - projected.y) / 2) * height, distance, look });
  }
  const firstOf = (entry: { label: FloatingLabel }): number => (labelSelected(entry.label) ? 0 : 1);
  candidates.sort((a, b) => firstOf(a) - firstOf(b) || a.distance - b.distance);
  // Dots are all shown, right on their element, and may overlap; labels never overlap and are placed below.
  for (const { label, x, y, look } of candidates) {
    if (look.kind === "dot") {
      label.button.hidden = false;
      label.button.classList.add("dot");
      label.button.classList.remove("selected");
      label.button.style.transform = "";
      label.button.style.left = `${Math.round(x - DOT_SIZE / 2)}px`;
      label.button.style.top = `${Math.round(y - DOT_SIZE / 2)}px`;
    }
  }
  const inView = candidates.filter(({ look }) => look.kind === "label").slice(0, MAX_SHOWN_LABELS);
  // Places are given from the middle of the view outward (the selected label first): a label that must move slides
  // away from the middle, so zooming keeps each label on the same side of its neighbours.
  const fromMiddle = (entry: { x: number; y: number }): number => Math.hypot(entry.x - (width / 2 - viewShift), entry.y - height / 2);
  inView.sort((a, b) => firstOf(a) - firstOf(b) || fromMiddle(a) - fromMiddle(b));
  // The floating windows cover the view: a label under them could not be clicked.
  const viewBounds = view.getBoundingClientRect();
  const blocked = [element("menu", HTMLElement), toolsBar, infoPanel]
    .filter((floating) => !floating.hidden)
    .map((floating) => {
      const bounds = floating.getBoundingClientRect();
      return {
        left: bounds.left - viewBounds.left,
        top: bounds.top - viewBounds.top,
        right: bounds.right - viewBounds.left,
        bottom: bounds.bottom - viewBounds.top,
      };
    });
  const sizeOf = (look: LabelAppearance, label: FloatingLabel): { width: number; height: number } => {
    const baseSize = label.size ?? LABEL_SIZES[currentMode];
    return look.kind === "dot"
      ? { width: DOT_SIZE, height: DOT_SIZE }
      : { width: Math.round(baseSize.width * look.scale), height: Math.round(baseSize.height * look.scale) };
  };
  const places = placeLabels(
    inView.map(({ label, x, y, look }) => ({ x, y: y - (look.kind === "dot" ? 0 : label.lift * look.scale), ...sizeOf(look, label) })),
    { width, height, blocked, center: { x: width / 2 - viewShift, y: height / 2 } },
  );
  inView.forEach(({ label, x, y, look }, index) => {
    const place = places[index];
    if (place === null || place === undefined) {
      return;
    }
    const size = sizeOf(look, label);
    const lift = look.kind === "dot" ? 0 : label.lift * look.scale;
    label.button.hidden = false;
    label.button.classList.toggle("dot", look.kind === "dot");
    label.button.style.transform = look.kind === "dot" ? "" : `scale(${look.scale})`;
    label.button.style.left = `${place.x}px`;
    label.button.style.top = `${place.y}px`;
    label.button.classList.toggle("selected", labelSelected(label));
    const centerX = place.x + size.width / 2;
    const centerY = place.y + size.height / 2;
    if (Math.hypot(centerX - x, centerY - (y - lift)) > 2) {
      label.leader.setAttribute("x1", String(x));
      label.leader.setAttribute("y1", String(y));
      label.leader.setAttribute("x2", String(centerX));
      label.leader.setAttribute("y2", String(centerY));
      label.leader.setAttribute("visibility", "visible");
    }
  });
}
controls.addEventListener("change", updateLabels);
new ResizeObserver(updateLabels).observe(view);
// The wheel over a label still zooms the view (labels are easy to fly over while zooming).
labelLayer.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    renderer.domElement.dispatchEvent(new WheelEvent(event.type, event));
  },
  { passive: false },
);

const MARKER_SIZE = 1.6;
/** Markers are never smaller than this on screen, so that objects stay visible from far away. */
const MARKER_MIN_PIXELS = 9;

/** The elements without a shape: small boxes, one instanced mesh per mode and colour. */
function buildMarkers(objects: readonly SceneObject[]): void {
  const groups = new Map<string, { mode: EditMode; color: number; modded: boolean; members: SceneObject[] }>();
  for (const object of objects) {
    const mode = modeOfObject.get(object) ?? "action";
    const color = markerColor(object, mode);
    const modded = isModded(object);
    const key = `${mode}|${color}|${modded}`;
    const entry = groups.get(key) ?? { mode, color, modded, members: [] };
    entry.members.push(object);
    groups.set(key, entry);
  }
  const box = new THREE.BoxGeometry(MARKER_SIZE, MARKER_SIZE, MARKER_SIZE);
  const matrix = new THREE.Matrix4();
  for (const { mode, color, modded, members } of groups.values()) {
    // Dithered like the terrain: in the other modes, objects stay clear but never hide what the mode shows.
    const material = track(withDither(new THREE.MeshStandardMaterial({ color, roughness: 0.6 })), "marker", mode);
    markerMaterialsBySide[modded ? "mod" : "original"].add(material);
    if (modded) {
    }
    const markers = new THREE.InstancedMesh(box.clone(), material, members.length);
    members.forEach((object, index) => {
      matrix.makeTranslation(object.position[0], object.position[1] + MARKER_SIZE / 2, object.position[2]);
      markers.setMatrixAt(index, matrix);
    });
    markers.instanceMatrix.needsUpdate = true;
    markers.computeBoundingSphere();
    markerObjects.set(markers, members);
    modeGroups[mode].add(markers);
  }
  box.dispose();
  updateVeil();
  resizeMarkers();
}

/**
 * The objects that have a 3D model in the game (`modelName`): each one is drawn with its model, in the rest pose, at
 * its place: in one plain colour per mode, or with its materials' textures while "Render" is on. The models are asked
 * one by one from the main process and shared by all the objects that show them. An object whose model cannot be read
 * gets a marker instead.
 *
 * Each part follows its material's settings (editor/viewer/objectModels.ts): the faces it draws; an opacity texture cuts
 * out the see-through pixels of an opaque part (leaves, fences) and blends a translucent one (glass, water). A part
 * whose material takes a terrain material's look is drawn, with "Render" on, like the terrain: in the material that
 * the object's own "MaterialType" and "MaterialTypeSlotId" pick in its preset.
 */
const MODEL_COLOR = THEME_3D.model;
/** A translucent part without an opacity texture: as see-through as this. */
const TRANSLUCENT_OPACITY = 0.6;
const CUTOUT_THRESHOLD = 0.5;
/** The models' meshes, to switch between colours and textures. */
const modelMeshes: THREE.Mesh[] = [];
/** The models' materials of the open scene, by everything that makes them differ. */
const modelMaterials = new Map<string, THREE.Material>();

/** What a model part's material needs to know about the part. */
interface ModelPartLook {
  readonly colorTexture: string | null;
  readonly opacityTexture: string | null;
  readonly translucent: boolean;
  readonly side: THREE.Side;
  readonly terrainMaterial: boolean;
  /** The terrain material it takes whatever the object says (a voxel NPC's body), or null. */
  readonly gameMaterial: string | null;
}

function partLookOf(part: ObjectModelPart): ModelPartLook {
  const hasCoordinates = part.textureCoordinates !== null;
  return {
    colorTexture: hasCoordinates ? part.colorTexture : null,
    opacityTexture: hasCoordinates ? part.opacityTexture : null,
    translucent: part.renderMode === "translucent",
    side: part.faces === "both" ? THREE.DoubleSide : part.faces === "back" ? THREE.BackSide : THREE.FrontSide,
    terrainMaterial: part.terrainMaterial,
    gameMaterial: part.gameMaterial,
  };
}

/** The model an object shows in a map: its own, or, for one of the game's voxel people, the whole character. */
function modelOfObject(object: SceneObject, stage: string): Promise<ObjectModelData> {
  return object.voxelNpc === true ? api.voxelNpcModel(object.unitName, stage) : api.objectModel(object.modelName ?? "", 0);
}

/** A field of an object, without its type tag ({ "$i32": 1 } gives 1). */
function plainField(object: SceneObject, key: string): unknown {
  const value = object.fields[key];
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value);
    const first = entries[0];
    if (entries.length === 1 && first !== undefined && first[0].startsWith("$")) {
      return first[1];
    }
  }
  return value;
}

/** The terrain material an object's own "MaterialType" and "MaterialTypeSlotId" pick, or null. */
function terrainMaterialOfObject(object: SceneObject): string | null {
  const type = plainField(object, "MaterialType");
  const slot = plainField(object, "MaterialTypeSlotId");
  if (typeof type !== "string" || type === "" || type === "Invalid") {
    return null;
  }
  return chooseVoxelMaterial(materialPresets, object.fields, `${type}_Type_${String(typeof slot === "number" ? slot : 0).padStart(2, "0")}`);
}

/** Opacity textures hold data, not colours: loaded apart from the colour textures, without colour conversion. */
const loadedDataTextures = new Map<string, Promise<THREE.Texture | null>>();
function loadDataTexture(name: string): Promise<THREE.Texture | null> {
  let loading = loadedDataTextures.get(name);
  if (loading === undefined) {
    loading = api.colorTexture(name).then((decoded) => {
      if (decoded === null) {
        return null;
      }
      const texture = new THREE.DataTexture(decoded.rgba, decoded.width, decoded.height, THREE.RGBAFormat);
      texture.colorSpace = THREE.NoColorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.magFilter = THREE.LinearFilter;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      texture.needsUpdate = true;
      return texture;
    });
    loadedDataTextures.set(name, loading);
  }
  return loading;
}

/** The material of a model part, for one object, in colours or textures. */
function modelMaterialOf(look: ModelPartLook, object: SceneObject, mode: EditMode, textured: boolean): THREE.Material {
  if (textured && look.terrainMaterial) {
    const gameMaterial = look.gameMaterial ?? terrainMaterialOfObject(object);
    if (gameMaterial !== null) {
      return texturedMaterial(gameMaterial, object.addedByPatch, mode, "marker");
    }
  }
  const modded = isModded(object);
  const color = object.addedByPatch ? ADDED_COLOR : mode === "scene" ? MODEL_COLOR : MARKER_COLORS[mode];
  const colorTexture = textured ? look.colorTexture : null;
  const distant = isDistantView(object);
  const key = [colorTexture, look.opacityTexture, look.translucent, look.side, mode, modded, colorTexture === null ? color : "", distant].join("|");
  let material = modelMaterials.get(key);
  if (material === undefined) {
    const made = new THREE.MeshStandardMaterial({
      color: colorTexture === null ? color : 0xffffff,
      roughness: 0.8,
      side: look.side,
      transparent: look.translucent,
      depthWrite: !look.translucent,
      opacity: look.translucent && look.opacityTexture === null ? TRANSLUCENT_OPACITY : 1,
      alphaTest: !look.translucent && look.opacityTexture !== null ? CUTOUT_THRESHOLD : 0,
    });
    if (colorTexture !== null) {
      made.map = blankTexture;
      void loadTexture(colorTexture).then((loaded) => {
        if (loaded !== null) {
          made.map = loaded;
          made.needsUpdate = true;
        }
      });
    }
    if (look.opacityTexture !== null) {
      made.alphaMap = blankTexture;
      void loadDataTexture(look.opacityTexture).then((loaded) => {
        if (loaded !== null) {
          made.alphaMap = loaded;
          made.needsUpdate = true;
        }
      });
    }
    made.userData["distant"] = distant;
    material = track(withDither(made), "marker", mode);
    markerMaterialsBySide[modded ? "mod" : "original"].add(made);
    modelMaterials.set(key, material);
    updateVeil();
  }
  return material;
}

/** Gives a model's mesh its material for the current "Render" choice. */
function setModelMeshLook(mesh: THREE.Mesh): void {
  const look = mesh.userData["look"] as ModelPartLook;
  // An instanced mesh draws several objects that look the same: the first one stands for all.
  const object = (mesh.userData["object"] as SceneObject | undefined) ?? pickTargets.get(mesh);
  if (object !== undefined) {
    mesh.material = modelMaterialOf(look, object, modeOfObject.get(object) ?? "scene", gameRenderShown);
  }
}

async function buildModels(objects: readonly SceneObject[], stage: string, number: number): Promise<void> {
  const byModel = new Map<string, SceneObject[]>();
  for (const object of objects) {
    // The voxel people share a skeleton, not a body: each of their actors is a model of its own.
    const name = object.voxelNpc === true ? `voxel NPC ${object.unitName}` : (object.modelName ?? "");
    byModel.set(name, [...(byModel.get(name) ?? []), object]);
  }
  addLoadWork(number, byModel.size);
  const failed: SceneObject[] = [];
  for (const members of byModel.values()) {
    const sample = members[0];
    if (number !== loadNumber || sample === undefined) {
      return;
    }
    const model = await modelOfObject(sample, stage).finally(() => finishLoadWork(number));
    if (number !== loadNumber) {
      return;
    }
    if (model.parts.length === 0) {
      failed.push(...members);
      continue;
    }
    const geometries = model.parts.map((part) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(part.positions, 3));
      if (part.normals !== null) {
        geometry.setAttribute("normal", new THREE.BufferAttribute(part.normals, 3));
      } else {
        geometry.computeVertexNormals();
      }
      if (part.textureCoordinates !== null) {
        geometry.setAttribute("uv", new THREE.BufferAttribute(part.textureCoordinates, 2));
      }
      geometry.setIndex(new THREE.BufferAttribute(part.indices, 1));
      geometry.computeBoundingSphere();
      geometry.userData["shared"] = true;
      geometry.userData["look"] = partLookOf(part);
      return geometry;
    });
    // The objects that look the same (same mode, same side for the mod's veil, same colour, same terrain material
    // when a part takes one) are drawn together: one instanced mesh per part, one instance per object.
    const usesTerrain = model.parts.some((part) => part.terrainMaterial);
    const lookGroups = new Map<string, SceneObject[]>();
    for (const object of members) {
      const key = [modeOfObject.get(object) ?? "scene", isModded(object), object.addedByPatch, usesTerrain ? (terrainMaterialOfObject(object) ?? "") : "", isDistantView(object)].join("|");
      lookGroups.set(key, [...(lookGroups.get(key) ?? []), object]);
    }
    for (const sameLook of lookGroups.values()) {
      const first = sameLook[0];
      if (first === undefined) {
        continue;
      }
      const mode = modeOfObject.get(first) ?? "scene";
      for (const geometry of geometries) {
        const mesh = new THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>(geometry, undefined, sameLook.length);
        mesh.userData["look"] = geometry.userData["look"];
        mesh.userData["object"] = first;
        setModelMeshLook(mesh);
        // The mod's veil over the same instances (it shares their matrices).
        const veil = new THREE.InstancedMesh(geometry, veilMaterials[isModded(first) ? "mod" : "original"][mode], sameLook.length);
        veil.instanceMatrix = mesh.instanceMatrix;
        veil.raycast = () => {};
        veil.renderOrder = 1;
        veil.userData["isVeil"] = true;
        mesh.userData["veil"] = veil;
        sameLook.forEach((object, index) => {
          instanceSlots.set(object, [...(instanceSlots.get(object) ?? []), { mesh, index }]);
        });
        modelInstances.set(mesh, sameLook);
        modelMeshes.push(mesh);
        modeGroups[mode].add(mesh, veil);
      }
      for (const object of sameLook) {
        placeInstancesOf(object, false);
      }
      refreshInstanceBounds((instanceSlots.get(first) ?? []).map(({ mesh }) => mesh));
    }
  }
  updateVeil();
  if (failed.length > 0) {
    buildMarkers(failed);
  }
}

/**
 * The instanced model meshes (see `buildModels`) and the objects they draw (instance i draws object i); for each object,
 * its instances (one per part of its model).
 */
const modelInstances = new Map<THREE.InstancedMesh, SceneObject[]>();
const instanceSlots = new Map<SceneObject, { readonly mesh: THREE.InstancedMesh; readonly index: number }[]>();
/** The invisible stand-ins of the selected objects' instances, for the outline (see `outlineTargets`). */
const instanceProxies = new Map<SceneObject, { readonly proxy: THREE.Mesh; readonly mesh: THREE.InstancedMesh; readonly index: number }[]>();
const placementHelper = new THREE.Object3D();

/** The matrix of an object's instances: its place, or nothing (scale 0) while another element is isolated. */
function instanceMatrixOf(object: SceneObject, target: THREE.Matrix4): THREE.Matrix4 {
  placeAt(placementHelper, object);
  if (isolated !== null && !isolated.has(object)) {
    placementHelper.scale.setScalar(0);
  }
  placementHelper.updateMatrix();
  return target.copy(placementHelper.matrix);
}

/** The bounds of instanced meshes, after their instances moved (the camera culls them by these). */
function refreshInstanceBounds(meshes: Iterable<THREE.InstancedMesh>): void {
  for (const mesh of meshes) {
    mesh.computeBoundingSphere();
    const veil = mesh.userData["veil"];
    if (veil instanceof THREE.InstancedMesh) {
      veil.computeBoundingSphere();
    }
  }
}

/**
 * Puts an object's instances (and their outline stand-ins) at its place. `refreshBounds` false: the caller places many
 * objects and refreshes the bounds once (`refreshInstanceBounds`).
 */
function placeInstancesOf(object: SceneObject, refreshBounds = true): void {
  const matrix = new THREE.Matrix4();
  const slots = instanceSlots.get(object) ?? [];
  for (const { mesh, index } of slots) {
    mesh.setMatrixAt(index, instanceMatrixOf(object, matrix));
    mesh.instanceMatrix.needsUpdate = true;
  }
  if (refreshBounds) {
    refreshInstanceBounds(slots.map(({ mesh }) => mesh));
  }
  for (const { proxy, mesh, index } of instanceProxies.get(object) ?? []) {
    mesh.getMatrixAt(index, proxy.matrix);
    proxy.updateMatrixWorld(true);
  }
}

/** Grows each marker with its distance to the camera, so that it keeps at least MARKER_MIN_PIXELS on screen. */
function resizeMarkers(): void {
  const worldPerPixel = (2 * Math.tan((camera.fov * DEGREES) / 2)) / Math.max(1, view.clientHeight);
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  for (const [markers, members] of markerObjects) {
    // In the scene, a marker stands for something the game draws in a way the editor does not read yet (a model made of
    // effects only, for example): it keeps its own size there, so that far ones do not cover the view.
    const keepsSize = markers.parent === modeGroups.scene;
    members.forEach((object, index) => {
      position.set(...object.position);
      const size = keepsSize ? MARKER_SIZE : Math.max(MARKER_SIZE, position.distanceTo(camera.position) * worldPerPixel * MARKER_MIN_PIXELS);
      // While an element is isolated, the other markers shrink to nothing.
      scale.setScalar(isolated !== null && !isolated.has(object) ? 0 : size / MARKER_SIZE);
      position.y += size / 2;
      markers.setMatrixAt(index, matrix.compose(position, rotation, scale));
    });
    markers.instanceMatrix.needsUpdate = true;
    markers.computeBoundingSphere();
  }
  // The outline of a selected marker follows its size.
  if (selectedMarker !== null) {
    selectedMarker.markers.getMatrixAt(selectedMarker.index, matrix);
    selectedMarker.proxy.matrix.copy(matrix);
  }
}
controls.addEventListener("change", resizeMarkers);

/**
 * A selected marker is one instance of a shared mesh: the outline needs an object of its own, an invisible box at the
 * same place and size.
 */
let selectedMarker: { readonly markers: THREE.InstancedMesh; readonly index: number; readonly proxy: THREE.Mesh } | null = null;
const markerProxyMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

/** The 3D objects that show an element, to outline it. */
function outlineTargets(object: SceneObject): THREE.Object3D[] {
  const targets = [...pickTargets].filter(([, shown]) => shown === object).map(([target]) => target);
  // An instanced model: an invisible stand-in for each of its instances (the geometry is shared, never disposed).
  const proxies = (instanceSlots.get(object) ?? []).map(({ mesh, index }) => {
    const proxy = new THREE.Mesh(mesh.geometry, markerProxyMaterial);
    proxy.matrixAutoUpdate = false;
    mesh.getMatrixAt(index, proxy.matrix);
    selectionGroup.add(proxy);
    // Its matrix is set by hand (matrixAutoUpdate false): its world matrix must follow at once, for the box of the
    // selection (Box3.expandByObject does not compute it from a hand-set matrix).
    proxy.updateMatrixWorld(true);
    targets.push(proxy);
    return { proxy, mesh, index };
  });
  if (proxies.length > 0) {
    instanceProxies.set(object, proxies);
  }
  for (const [markers, members] of markerObjects) {
    const index = members.indexOf(object);
    if (index < 0) {
      continue;
    }
    // Its own box (the selection group disposes its geometries when the selection changes).
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(MARKER_SIZE, MARKER_SIZE, MARKER_SIZE), markerProxyMaterial);
    proxy.matrixAutoUpdate = false;
    markers.getMatrixAt(index, proxy.matrix);
    selectionGroup.add(proxy);
    selectedMarker = { markers, index, proxy };
    targets.push(proxy);
  }
  return targets;
}

/** The three.js geometries of a piece's mesh, one per material. */
function partsOf(mesh: PieceMeshData, shared: boolean): { name: string; geometry: THREE.BufferGeometry }[] {
  return mesh.materials.map((material) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(material.positions, 3));
    geometry.setIndex(new THREE.BufferAttribute(material.indices, 1));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    geometry.userData["shared"] = shared;
    return { name: material.name, geometry };
  });
}

function addPiece(object: SceneObject, parts: readonly { name: string; geometry: THREE.BufferGeometry }[]): void {
  const group = new THREE.Group();
  for (const part of parts) {
    const piece = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(part.geometry);
    piece.userData["slot"] = part.name;
    piece.userData["added"] = object.addedByPatch;
    setPieceLook(piece, object);
    if (gameRenderShown) {
      piece.material = texturedMaterialOf(piece);
    }
    pieceMeshes.push(piece);
    group.add(piece, ...stencilCopiesOf(part.geometry));
    pickTargets.set(piece, object);
    group.add(veilOf(part.geometry, pieceModeOf(object), object));
  }
  placeAt(group, object);
  placedDrawings.set(object, group);
  modeGroups[pieceModeOf(object)].add(group);
}

/**
 * The unit shapes of the pieces the game shapes itself (a cube, a cylinder, 1 m across, centred): stretched by the
 * element's Scale, which is their size in metres (Wild's walls "10:10:2" have a Scale of about 10 × 10 × 2). The centre
 * as their origin is not checked in game yet.
 */
const primitiveCube = new THREE.BoxGeometry(1, 1, 1);
const primitiveCylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
primitiveCube.userData["shared"] = true;
primitiveCylinder.userData["shared"] = true;

function addPrimitive(object: SceneObject, primitive: PiecePrimitive): void {
  addPiece(object, [{ name: primitive.slot, geometry: primitive.kind === "cylinder" ? primitiveCylinder : primitiveCube }]);
}

/**
 * A minecart's rails (editor/viewer/railGraph.ts), in the scene mode: each edge a tube along its Bézier curve (all of a
 * cart's merged in one mesh), a small ball on each node, a bigger white one on the forks and merges, an orange block on
 * each station. A click on them selects the cart.
 */
const RAIL_RADIUS = 0.35;
const RAIL_SEGMENTS_PER_EDGE = 24;
const railMaterials = {
  rail: track(new THREE.MeshStandardMaterial({ color: THEME_3D.rail.rail, emissive: THEME_3D.rail.railGlow, roughness: 0.5 }), "marker", "scene"),
  node: track(new THREE.MeshStandardMaterial({ color: THEME_3D.rail.node, roughness: 0.6 }), "marker", "scene"),
  junction: track(new THREE.MeshStandardMaterial({ color: THEME_3D.rail.junction, emissive: THEME_3D.rail.junctionGlow, roughness: 0.4 }), "marker", "scene"),
  station: track(new THREE.MeshStandardMaterial({ color: THEME_3D.rail.station, roughness: 0.6 }), "marker", "scene"),
};

function addRail(object: SceneObject, graph: RailGraph): void {
  const group = new THREE.Group();
  const vector = (point: Vec3): THREE.Vector3 => new THREE.Vector3(point[0], point[1], point[2]);
  const tubes = graph.edges.map((edge) => {
    const curve = new THREE.CubicBezierCurve3(
      vector(graph.nodes[edge.from] ?? [0, 0, 0]),
      vector(edge.controls[0]),
      vector(edge.controls[1]),
      vector(graph.nodes[edge.to] ?? [0, 0, 0]),
    );
    return new THREE.TubeGeometry(curve, RAIL_SEGMENTS_PER_EDGE, RAIL_RADIUS, 6, false);
  });
  const balls = (points: readonly Vec3[], radius: number): THREE.BufferGeometry | null => {
    if (points.length === 0) {
      return null;
    }
    return mergeGeometries(points.map((point) => new THREE.SphereGeometry(radius, 10, 8).translate(point[0], point[1], point[2])));
  };
  const parts: [THREE.BufferGeometry | null, THREE.Material][] = [
    [tubes.length > 0 ? mergeGeometries(tubes) : null, railMaterials.rail],
    [balls(graph.nodes.filter((_, index) => !graph.junctions.includes(index)), RAIL_RADIUS * 1.8), railMaterials.node],
    [balls(graph.junctions.map((index) => graph.nodes[index] ?? [0, 0, 0]), RAIL_RADIUS * 4), railMaterials.junction],
    [
      graph.stations.length > 0 ? mergeGeometries(graph.stations.map((point) => new THREE.BoxGeometry(4, 1.5, 4).translate(point[0], point[1] + 0.75, point[2]))) : null,
      railMaterials.station,
    ],
  ];
  for (const [geometry, material] of parts) {
    if (geometry === null) {
      continue;
    }
    const mesh = new THREE.Mesh(geometry, material);
    pickTargets.set(mesh, object);
    group.add(mesh);
  }
  modeGroups.scene.add(group);
}

/** The look of the shots of the game's own barrels, the curves in its violet-blue; made again with each scene. */
let gameShotLook: BarrelLook | null = null;

/**
 * Where a barrel of the game shoots: the curve, the ring where DK
 * lands and the distance on a tag above the curve's top, as Create draws its own barrels' (editor/renderer/barrelDrawing.ts). A click
 * on them selects the barrel.
 */
function addGameShot(object: SceneObject, shot: GameShot): void {
  if (gameShotLook === null) {
    gameShotLook = new BarrelLook(ORIGINAL_COLOR, THEME_3D.straightShot);
    for (const material of gameShotLook.shotMaterials) {
      track(material, "marker", "scene");
    }
  }
  const group = new THREE.Group();
  for (const part of gameShotLook.parts()) {
    pickTargets.set(part, object);
    group.add(part);
  }
  placeShot(group, shot.from, shot);
  modeGroups.scene.add(group);
  const button = document.createElement("button");
  const leader = document.createElementNS(SVG_NAMESPACE, "line");
  button.className = `floating-label region-tag following-tag original${isCurvedShot(shot.from, shot) ? "" : " straight"}`;
  button.title = object.label;
  button.textContent = text.barrel.tag(shownNumber(shotLength(shot.from, shot.landing)));
  button.addEventListener("click", (event) => select(object, false, true, event.shiftKey));
  leaderLayer.append(leader);
  labelLayer.append(button);
  const top = new THREE.Vector3(...shotTop(shot.from, shot));
  floatingLabels.push({
    key: object,
    environment: "view",
    mode: "scene",
    size: { width: regionTagWidth(button), height: LABEL_SIZES.scene.height },
    anchor: top,
    center: top.clone(),
    lift: LABEL_LIFT,
    button,
    leader,
  });
}

/**
 * The game's RecycleVoxel pairs, in the scene mode, drawn as Create draws its own
 * (editor/renderer/recycleDrawing.ts): box A solid pink, box B light blue at 30 %, numbered in the map's order so that the
 * two boxes of a pair are found again ("12A." on A's front face, "12B." on B's: +Z, still to be checked in the game).
 * In the Source mode too (a pair works on the ground), and see-through in the other two, as the
 * scene; a click on either box selects the element (box A: B exists only in its
 * "RecycleTarget" link). The look is made again with each scene.
 */
let recycleLook: RecycleLook | null = null;
let recyclePairCount = 0;

function addRecyclePair(object: SceneObject, target: BoxPlacement): void {
  // The labels keep their own see-through picture (an opaque look would show their empty background).
  recycleLook ??= new RecycleLook(THEME_3D.recycle, (material, part) => {
    if (part === "label") {
      return material;
    }
    material.userData[IN_SOURCE_TOO] = true;
    return track(material, part === "source" ? "marker" : part === "target" ? "recycleTarget" : "boxEdge", "scene");
  });
  recyclePairCount++;
  const pair = recycleLook.pair({ position: object.position, rotation: object.rotation, scale: object.scale }, target, recyclePairCount);
  showRecycleTargets(pair, boxesShown);
  for (const block of RecycleLook.blocks(pair)) {
    pickTargets.set(block, object);
  }
  recyclePairs.push(pair);
  modeGroups[recycleModeNow()].add(pair);
}

/** The pairs drawn: in the Scene mode's drawings, or in the Source mode's while it is on (clicks go by those). */
const recyclePairs: THREE.Object3D[] = [];
function recycleModeNow(): "scene" | "source" {
  return currentMode === "source" ? "source" : "scene";
}

/** Whether an element of the map belongs to `mode`: its own, and Source too for a RecycleVoxel. */
function belongsTo(object: SceneObject, mode: EditMode): boolean {
  return modeOfObject.get(object) === mode || (mode === "source" && object.recycleTarget !== undefined && object.recycleTarget !== null);
}

async function buildTerrain(placements: readonly SceneObject[], number: number): Promise<void> {
  // Erasers are not drawn: they dig into the pieces they overlap, which get their own mesh, carved.
  const drawn = placements.filter((object) => !object.isEraser);
  const carved = drawn.filter((object) => object.carvedBy.length > 0);
  trackLoadWork(number, loadModifierTerrain(number));
  trackLoadWork(number, loadVoxelFields(number));
  trackLoadWork(number, loadSinkholes(number));
  const geometries = [...new Set(drawn.filter((object) => object.carvedBy.length === 0).map((object) => object.pieceGeometry ?? ""))];
  const total = geometries.length + carved.length;
  addLoadWork(number, total);
  let done = 0;
  for (const name of geometries) {
    if (number !== loadNumber) {
      return;
    }
    statusText.textContent = text.meshing(done, total);
    const mesh: PieceMeshData = await api.pieceMesh(name).finally(() => finishLoadWork(number));
    done++;
    const parts = partsOf(mesh, true);
    pieceMaterialNames.set(name, parts.map((part) => part.name));
    pieceProblems.set(name, mesh.problem);
    keepPieceBox(name, mesh);
    for (const object of drawn) {
      if (object.pieceGeometry === name && object.carvedBy.length === 0) {
        addPiece(object, parts);
      }
    }
  }
  for (const object of carved) {
    if (number !== loadNumber) {
      return;
    }
    statusText.textContent = text.meshing(done, total);
    const mesh: PieceMeshData = await api.carvedPieceMesh(object.id).finally(() => finishLoadWork(number));
    done++;
    const parts = partsOf(mesh, false);
    if (object.pieceGeometry !== null) {
      pieceMaterialNames.set(object.pieceGeometry, parts.map((part) => part.name));
      pieceProblems.set(object.pieceGeometry, mesh.problem);
    }
    addPiece(object, parts);
  }
  if (selected === null && currentMode === "scene") {
    showDetails(null);
  }
  // The list shows the colours of the pieces' materials, known now.
  if (currentMode === "scene") {
    showResults();
  }
}

function frameOn(points: readonly Vec3[]): void {
  if (points.length === 0) {
    return;
  }
  // The middle 90 % of the points on each axis: a few objects far away (under the map, at the origin) do not count.
  const sorted = [0, 1, 2].map((axis) => points.map((point) => point[axis] ?? 0).sort((a, b) => a - b));
  const at = (axis: number, share: number): number => {
    const values = sorted[axis] ?? [];
    return values[Math.min(values.length - 1, Math.floor(share * values.length))] ?? 0;
  };
  const box = new THREE.Box3(
    new THREE.Vector3(at(0, 0.05), at(1, 0.05), at(2, 0.05)),
    new THREE.Vector3(at(0, 0.95), at(1, 0.95), at(2, 0.95)),
  );
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(30, box.getSize(new THREE.Vector3()).length() / 2);
  controls.target.copy(center);
  camera.position.copy(center).add(new THREE.Vector3(0.8, 0.6, 1).normalize().multiplyScalar(radius * 2.2));
  camera.near = Math.max(0.1, radius / 500);
  camera.far = radius * 200;
  camera.updateProjectionMatrix();
}

/** Forgets the drawings of the previous scene (terrain materials are kept: they are the same from map to map). */
function clearScene(): void {
  isolated = null;
  updateIsolateButton();
  hiddenByIsolation.length = 0;
  linkGroup.visible = true;
  for (const group of [...Object.values(modeGroups), linkGroup, selectionGroup]) {
    clearGroup(group);
  }
  const kept = new Set<THREE.Material>([...pieceMaterials.values(), ...texturedMaterials.values()]);
  pieceMeshes.length = 0;
  modelMeshes.length = 0;
  modelMaterials.clear();
  for (const material of [...lookOfMaterial.keys()]) {
    // Create's drawings are kept for their assets (`assetDrawings`), across maps: their materials stay too.
    if (!kept.has(material) && material.userData["createDrawing"] !== true) {
      material.dispose();
      lookOfMaterial.delete(material);
    }
  }
  pickTargets.clear();
  placedDrawings.clear();
  // Its materials were tracked: freed just above with the scene's other looks.
  recycleLook?.dispose(false);
  recycleLook = null;
  recyclePairCount = 0;
  recyclePairs.length = 0;
  gameShotLook = null;
  writeSolids.clear();
  writeSolidMeshes.clear();
  elementHandles.detach();
  markerObjects.clear();
  modelInstances.clear();
  instanceSlots.clear();
  instanceProxies.clear();
  markerMaterialsBySide.mod.clear();
  markerMaterialsBySide.original.clear();
  clearFloatingLabels();
  modeOfObject.clear();
  pieceProblems.clear();
  pieceMaterialNames.clear();
  selected = null;
  selection = [];
}

async function openScene(stage: string, scenario: number, keepCamera = false): Promise<void> {
  const number = ++loadNumber;
  statusText.textContent = text.loading;
  startLoadProgress(number);
  sceneComplete = false;
  showViewButtons();
  try {
    const data = await api.openScene({ stage, scenario, patchPath: openMod?.path ?? null, patchText: null });
    if (number !== loadNumber) {
      return;
    }
    current = data;
    sublayers = sublayersOf(data.objects);
    applySublayer();
    chooseLoaded();
    materialPresets = data.materialPresets;
    // Another map: the slice goes away.
    if (stage !== slicedStage) {
      slicedStage = stage;
      if (slice.isShown) {
        setSliceShown(false);
      }
    }
    // Moves not saved yet (the map opened again, for example at another terrain detail) are put back.
    for (const object of data.objects) {
      const moved = movedPlacements.get(object.id);
      if (moved !== undefined) {
        Object.assign(object, moved);
      }
    }
    objectsById = new Map(data.objects.map((object) => [object.id, object]));
    switchesById = new Map(data.switches.map((entry) => [entry.id, entry]));
    clearScene();
    const placements: SceneObject[] = [];
    const markers: SceneObject[] = [];
    const modelled: SceneObject[] = [];
    for (const object of data.objects) {
      const mode = editModeOf(object);
      modeOfObject.set(object, mode);
      if (!isLoaded(object)) {
        continue;
      }
      if (object.rail !== undefined && object.rail !== null) {
        addRail(object, object.rail);
      }
      if (object.shot !== undefined && object.shot !== null) {
        addGameShot(object, object.shot);
      }
      if (object.recycleTarget !== undefined && object.recycleTarget !== null) {
        addRecyclePair(object, object.recycleTarget);
        continue;
      }
      const shape = simpleShapeOf(object);
      if (object.pieceGeometry !== null) {
        placements.push(object);
      } else if (object.piecePrimitive !== null) {
        addPrimitive(object, object.piecePrimitive);
      } else if (shape !== null) {
        addShape(object, mode, shape);
      } else if (object.modelName !== null) {
        modelled.push(object);
      } else {
        markers.push(object);
      }
    }
    buildMarkers(markers);
    void buildModels(modelled, stage, number);
    showDetails(null);
    updateLabels();
    const added = data.objects.filter((object) => object.addedByPatch);
    const framed = (added.length > 0 ? added : data.objects).filter(isLoaded);
    if (!keepCamera) {
      frameOn((framed.length > 0 ? framed : data.objects).map((object) => object.position));
    }
    showResults();
    await buildTerrain(placements, number);
    if (number === loadNumber) {
      // Every piece of this load is counted now: when they are all done, the map is whole.
      loadCounted = number;
      checkLoadComplete(number);
      hideOutsideSublayer();
      const summary = [text.ready(data.objects.filter(isLoaded).length, placements.length)];
      if (added.length > 0) {
        summary.push(text.added(added.length));
      }
      statusText.textContent = summary.join(" · ");
    }
  } catch (error: unknown) {
    statusText.textContent = errorText(error);
    if (number === loadNumber) {
      stopLoadProgress();
    }
  }
}

// ---------- modes ----------

const modeButtons = new Map<EditMode, HTMLButtonElement>();
for (const mode of EDIT_MODES) {
  const button = document.createElement("button");
  const name = makeElement("span", text.modes[mode], "mode-name");
  button.append(icon(mode, 17), name);
  button.setAttribute("aria-label", text.modes[mode]);
  button.setAttribute("role", "tab");
  button.addEventListener("click", () => {
    setSettingsOpen(false);
    setMode(mode);
  });
  modeButtons.set(mode, button);
  modesBar.append(button);
}

function setMode(mode: EditMode): void {
  currentMode = mode;
  updateTools();
  // The sources only show in their own mode: elsewhere they would be drawn over the terrain they make (or that
  // already holds them). The scene is always drawn (see-through in the other modes). The areas and the logic likewise
  // show in their own mode only: one element, one mode.
  modeGroups.source.visible = mode === "source";
  modeGroups.area.visible = mode === "area";
  modeGroups.action.visible = mode === "action";
  if (recyclePairs.length > 0) {
    modeGroups[recycleModeNow()].add(...recyclePairs);
  }
  showCreateModes();
  remember("mode", mode);
  for (const [buttonMode, button] of modeButtons) {
    button.classList.toggle("selected", buttonMode === mode);
    button.setAttribute("aria-selected", String(buttonMode === mode));
  }
  for (const [material, { look, mode: materialMode }] of lookOfMaterial) {
    applyLook(material, look, materialMode);
  }
  statusMode.textContent = text.mode(text.modes[mode]);
  updateVeil();
  // The list shows every mode's elements: it stays as it is (an open fold stays open).
  updateLabels();
  if (selected !== null && !belongsTo(selected, mode)) {
    select(null);
  } else if (selected === null) {
    showDetails(null);
  }
  if (selectedCopy === null) {
    showCopyDetails();
  }
}

// ---------- tools: select, and move, turn and stretch the selected element (or the slice) ----------

type Tool = "select" | "move" | "rotate" | "scale";
const TOOL_HANDLES: Readonly<Record<Exclude<Tool, "select">, SliceHandle>> = { move: "translate", rotate: "rotate", scale: "scale" };
const toolButtons = new Map<Tool, HTMLButtonElement>();

for (const tool of ["select", "move", "rotate", "scale"] as const) {
  const button = document.createElement("button");
  button.className = "icon-button";
  button.id = `tool-${tool}`;
  // View's tool bar has the select tool alone; moving, turning and stretching belong to Create.
  if (tool !== "select") {
    button.dataset["env"] = "create";
  }
  button.append(icon(tool, 17));
  button.addEventListener("click", () => setTool(tool));
  toolsBar.append(button);
  toolButtons.set(tool, button);
}
// Below a line, apart from the tools: the isolate toggle (see `setIsolated`).
const toolSeparator = document.createElement("span");
toolSeparator.className = "tool-separator";
const isolateButton = document.createElement("button");
isolateButton.className = "icon-button toggle";
isolateButton.id = "tool-isolate";
isolateButton.append(icon("isolate", 17));
// Create: below a line, the Write / Erase / Dig tools (instead of cards in the catalogue): a click
// on one takes its block, then each click in the view places one (Escape, or a click on the tool again, lets it go).
const solidToolSeparator = document.createElement("span");
solidToolSeparator.className = "tool-separator";
solidToolSeparator.dataset["env"] = "create";
/**
 * The asset whose copies a click in the view places (null: none): a catalogue card, or the W / E / D tool, which is then
 * the tool pressed (the others let go) until Escape or another tool (declared here: the tools read it from the start).
 */
let armedAsset: Placeable | null = null;
const solidToolButtons = new Map<string, HTMLButtonElement>();
toolsBar.append(solidToolSeparator);
for (const asset of SOLID_TOOL_ASSETS) {
  const button = document.createElement("button");
  button.className = "icon-button solid-tool";
  button.id = `tool-solid-${asset.key.slice(asset.key.lastIndexOf("/") + 1)}`;
  button.dataset["env"] = "create";
  button.textContent = asset.name.charAt(0);
  button.title = text.tools.solid(asset.name, asset.detail);
  button.addEventListener("click", () => armAsset(armedAsset?.key === asset.key ? null : asset));
  toolsBar.append(button);
  solidToolButtons.set(asset.key, button);
}
// Not in View's tool bar (select, a line, isolate, a line, the catalogue).
toolsBar.append(toolSeparator, isolateButton);

// Below another line: the "+" that unrolls the asset catalogue (see `captureObjects`).
const catalogueSeparator = document.createElement("span");
catalogueSeparator.className = "tool-separator";
const catalogueButton = document.createElement("button");
// Not a "toggle" (no slash when closed): a "+" crossed out would read as forbidden.
catalogueButton.className = "icon-button";
catalogueButton.id = "tool-catalogue";
toolsBar.append(catalogueSeparator, catalogueButton);
const cataloguePanel = new CataloguePanel(
  catalogueElement,
  catalogueButton,
  () => {
    updateViewCenter();
    updateLabels();
    requestRender();
  },
  (key) => void removeAsset(key),
  (changed) => void keepCatalogue(changed),
  () => void readGameNpcs(),
);

/** Keeps the catalogue after a category was made or an asset filed, and shows it. */
async function keepCatalogue(changed: AssetCatalogue): Promise<void> {
  try {
    catalogue = await api.saveCatalogue(changed);
  } catch (error: unknown) {
    statusText.textContent = errorText(error);
  }
  showCatalogue();
}
setBoxesShown(boxesShown);

/**
 * The catalogue's button: an open book in View, with a "+" in Create (to add copies). Removing assets and filing them
 * under categories work in both environments (managing the catalogue is no creation).
 */
function showCatalogueButton(): void {
  const adds = environment === "create";
  catalogueButton.replaceChildren(icon(adds ? "catalogueAdd" : "catalogue", 17));
  catalogueButton.title = adds ? text.tools.catalogueAdd : text.tools.catalogue;
}
showCatalogueButton();

/**
 * Move, turn and stretch an element: three's handles on an invisible stand-in placed as the selected element; each
 * change of the stand-in moves the element (its drawing follows) for the tool's own value only (Translate, Rotate or
 * Scale). The moves wait in `movedPlacements` until Save writes them into the mod (core/bnzon/transformEdits.ts).
 * Every mode but "action" has the three tools: the game's elements of the voxel, area, object and area modes are all
 * moved, turned on three axes and stretched per axis (read in the 234 maps of the game).
 */
type Placement = { position: Vec3; rotation: Vec3; scale: Vec3 };
const TOOL_FIELDS = { move: "position", rotate: "rotation", scale: "scale" } as const;
const handleStandIn = new THREE.Object3D();
mapRoot.add(handleStandIn);
/**
 * The scale and rotate handles follow the mouse (editor/viewer/handleDrag.ts), not three's own reading of it:
 *   - Scale: three divided where the mouse is by where it was pressed, both from the element's middle, so near the
 *     middle a tiny move made it huge and crossing the middle turned it inside out. The stretch follows how far the
 *     mouse went along the grabbed arrow on screen, outward from the middle: either arrow of an axis, pulled away from
 *     the middle, makes it bigger.
 *   - Rotate: three turned by how far the mouse went across the ring, so going round the ring turned the element there
 *     and back (it seemed stuck at 180°). The turn follows the mouse's angle around the element's middle, counted on and
 *     on: once round is a full turn; a ring seen nearly edge on is slid along instead. Only the free turn (the ball
 *     inside the rings) stays three's.
 * Three's handles skip a move of the mouse that misses their invisible plane (beyond its horizon); the drag follows
 * that move all the same (below the handles), so it never freezes.
 */
const pointerNow = { x: 0, y: 0 };
/** Whether the handles' drag followed the mouse's last move (three's handles skip some, see above). */
let pointerFollowed = false;
for (const type of ["pointerdown", "pointermove"] as const) {
  window.addEventListener(type, (event) => {
    pointerNow.x = event.clientX;
    pointerNow.y = event.clientY;
    pointerFollowed = false;
  }, { capture: true });
}

/** A drag of the scale or rotate handles, from its start: the stand-in as it was, and where the mouse was pressed. */
interface HandleDrag {
  readonly scale: THREE.Vector3;
  readonly quaternion: THREE.Quaternion;
  readonly pointer: ScreenPoint;
  /** Scale: the grabbed arrow on screen, outward (null: the middle cube, or an axis seen end on). */
  readonly arrow: ScreenPoint | null;
  /**
   * Rotate: the turn's axis (the stand-in's own for the X, Y and Z rings; the screen's, in the stand-in's parent, for
   * the outer ring) and which way round the mouse turns it (a turn around an axis pointing at the camera shows
   * counterclockwise). A ring seen nearly edge on is slid along instead: the way its front goes on screen when it turns
   * forward, and its radius on screen (pixels). Null for the scale tool.
   */
  readonly ring: {
    readonly axis: THREE.Vector3;
    readonly own: boolean;
    readonly way: 1 | -1;
    readonly slide: { readonly tangent: ScreenPoint; readonly radius: number } | null;
  } | null;
  turn: TurnDrag;
}
const handleDrags = new WeakMap<TransformControls, HandleDrag>();

/** Where a point of the world shows on the screen (pixels, as the mouse's). */
function onScreen(point: THREE.Vector3): ScreenPoint {
  const rect = renderer.domElement.getBoundingClientRect();
  const projected = point.clone().project(camera);
  return { x: rect.left + ((projected.x + 1) / 2) * rect.width, y: rect.top + ((1 - projected.y) / 2) * rect.height };
}

/**
 * The X, Y and Z rings' radius in three's handles, and how three sizes its handles for the camera (TransformControls'
 * gizmo: the distance times the view's spread, at most its largest, times the handles' size over 4).
 */
const RING_RADIUS = 0.5;
const HANDLE_SPREAD = 1.9;
const HANDLE_SPREAD_MAX = 7;

/** The X, Y and Z rings' radius in the world, at `distance` from the camera, as three draws them. */
function ringRadius(handles: TransformControls, distance: number): number {
  const spread = Math.min((HANDLE_SPREAD * Math.tan((Math.PI * camera.fov) / 360)) / camera.zoom, HANDLE_SPREAD_MAX);
  return (RING_RADIUS * distance * spread * handles.size) / 4;
}

/** The axes a handle of three's names ("X", "XY", "XYZ"…), in the stand-in's own frame: 1 for each axis it holds. */
function axesOf(axis: string): THREE.Vector3 {
  return new THREE.Vector3(axis.includes("X") ? 1 : 0, axis.includes("Y") ? 1 : 0, axis.includes("Z") ? 1 : 0);
}

/**
 * Notes a drag's start when the scale handles or a rotate ring are grabbed (and forgets it when they are let go). The
 * move tool and the free turn are left to three.
 */
function startHandleDrag(handles: TransformControls, standIn: THREE.Object3D, dragging: boolean): void {
  handleDrags.delete(handles);
  const axis = handles.axis;
  if (!dragging || axis === null) {
    return;
  }
  standIn.updateMatrixWorld();
  const middle = standIn.getWorldPosition(new THREE.Vector3());
  const turned = standIn.getWorldQuaternion(new THREE.Quaternion());
  const towardCamera = camera.getWorldPosition(new THREE.Vector3()).sub(middle);
  const distance = towardCamera.length();
  // A point along the axis, near enough to stay in front of the camera.
  const reach = Math.max(distance * 0.1, 1e-3);
  const eye = towardCamera.normalize();
  const pointer = { ...pointerNow };
  const middleOnScreen = onScreen(middle);
  const start = { scale: standIn.scale.clone(), quaternion: standIn.quaternion.clone(), pointer, turn: turnStart(middleOnScreen, pointer) };
  if (handles.mode === "scale") {
    // Along the arrow's axis (a plane's square: along its diagonal), as it shows on screen.
    const along = axesOf(axis).normalize().applyQuaternion(turned).multiplyScalar(reach).add(middle);
    handleDrags.set(handles, { ...start, arrow: axis === "XYZ" ? null : stretchArrow(middleOnScreen, onScreen(along), pointer), ring: null });
  } else if (handles.mode === "rotate" && (axis === "X" || axis === "Y" || axis === "Z")) {
    const own = axesOf(axis);
    const worldAxis = own.clone().applyQuaternion(turned);
    const facing = worldAxis.dot(eye);
    // Seen nearly edge on: the ring's front goes along the axis × the view when it turns forward.
    let slide: { tangent: ScreenPoint; radius: number } | null = null;
    if (Math.abs(facing) < RING_EDGE_ON) {
      const side = onScreen(worldAxis.clone().cross(eye).normalize().multiplyScalar(ringRadius(handles, distance)).add(middle));
      const radius = Math.hypot(side.x - middleOnScreen.x, side.y - middleOnScreen.y);
      slide = radius < 1 ? null : { tangent: { x: (side.x - middleOnScreen.x) / radius, y: (side.y - middleOnScreen.y) / radius }, radius };
    }
    handleDrags.set(handles, { ...start, arrow: null, ring: { axis: own, own: true, way: facing < 0 ? -1 : 1, slide } });
  } else if (handles.mode === "rotate" && axis === "E") {
    const parent = standIn.parent?.getWorldQuaternion(new THREE.Quaternion()) ?? new THREE.Quaternion();
    handleDrags.set(handles, { ...start, arrow: null, ring: { axis: eye.clone().applyQuaternion(parent.invert()), own: false, way: 1, slide: null } });
  }
}

/** Puts the drag's stretch or turn, for where the mouse is now, on the stand-in (in place of three's). */
function followPointer(handles: TransformControls, standIn: THREE.Object3D): void {
  const drag = handleDrags.get(handles);
  const axis = handles.axis;
  if (drag === undefined || axis === null) {
    return;
  }
  pointerFollowed = true;
  if (drag.ring === null) {
    const factor = stretchFactor(drag.pointer, pointerNow, drag.arrow);
    const axes = axesOf(axis);
    standIn.scale.set(
      axes.x === 1 ? stretched(drag.scale.x, factor) : drag.scale.x,
      axes.y === 1 ? stretched(drag.scale.y, factor) : drag.scale.y,
      axes.z === 1 ? stretched(drag.scale.z, factor) : drag.scale.z,
    );
  } else {
    drag.turn = turnFurther(drag.turn, pointerNow);
    const slide = drag.ring.slide;
    const angle = slide === null ? drag.ring.way * drag.turn.total : turnAlong(drag.pointer, pointerNow, slide.tangent, slide.radius);
    const turn = new THREE.Quaternion().setFromAxisAngle(drag.ring.axis, angle);
    if (drag.ring.own) {
      standIn.quaternion.copy(drag.quaternion).multiply(turn);
    } else {
      standIn.quaternion.copy(turn).multiply(drag.quaternion);
    }
    standIn.quaternion.normalize();
  }
  standIn.updateMatrixWorld();
}

const elementHandles = new TransformControls(camera, renderer.domElement);
elementHandles.addEventListener("dragging-changed", (event) => {
  controls.enabled = event.value !== true;
  startHandleDrag(elementHandles, handleStandIn, event.value === true);
  if (event.value !== true && selected !== null) {
    // The Properties show the new values once the drag is over.
    showDetails(selected);
  }
});
elementHandles.addEventListener("objectChange", () => {
  followPointer(elementHandles, handleStandIn);
  if (selected !== null && currentTool !== "select") {
    moveElement(selected, TOOL_FIELDS[currentTool]);
  }
});
mapRoot.add(elementHandles.getHelper());

/** The placement of each moved element as the map opened (by Id), and as it is now (not saved yet). */
const openedPlacements = new Map<string, Placement>();
const movedPlacements = new Map<string, Placement>();

function placementOf(object: SceneObject): Placement {
  return { position: [...object.position], rotation: [...object.rotation], scale: [...object.scale] };
}

/** Takes the stand-in's value for one field; an axis that barely moved keeps its value as the map had it. */
function moveElement(object: SceneObject, field: keyof Placement): void {
  const opened = openedPlacements.get(object.id) ?? placementOf(object);
  openedPlacements.set(object.id, opened);
  const vector =
    field === "position"
      ? handleStandIn.position.toArray()
      : field === "scale"
        ? handleStandIn.scale.toArray()
        : [handleStandIn.rotation.x / DEGREES, handleStandIn.rotation.y / DEGREES, handleStandIn.rotation.z / DEGREES];
  const tolerance = field === "rotation" ? 1e-3 : 1e-4;
  const value = vector.map((axis, index) => (Math.abs(axis - opened[field][index]!) < tolerance ? opened[field][index]! : axis)) as unknown as Vec3;
  const moved = { ...placementOf(object), [field]: value };
  Object.assign(object, moved);
  movedPlacements.set(object.id, moved);
  const drawing = placedDrawings.get(object);
  if (drawing !== undefined) {
    placeAt(drawing, object);
  }
  placeInstancesOf(object);
  const terrain = writeSolids.get(object);
  if (terrain !== undefined) {
    placeTerrainOf(terrain, object);
  }
  resizeMarkers();
  updateLabels();
  updateSaveButton();
}

/** The moves to save: every axis of every moved element, with its value as the map opened it ("expected"). */
function pendingMoves(): TransformEdit[] {
  const map = openMod?.map;
  const scenario = current?.scenario;
  if (map === undefined || scenario === undefined) {
    return [];
  }
  const moves: TransformEdit[] = [];
  for (const [id, placement] of movedPlacements) {
    const object = objectsById.get(id);
    if (object === undefined) {
      continue;
    }
    for (const [field, key] of [["Translate", "position"], ["Rotate", "rotation"], ["Scale", "scale"]] as const) {
      AXES.forEach((axis, index) => {
        const stored = object.fields[field];
        const entry = typeof stored === "object" && stored !== null && !Array.isArray(stored) ? (stored as Record<string, unknown>)[axis] : undefined;
        const expected = typeof entry === "object" && entry !== null ? (entry as Record<string, unknown>)["$f32"] : undefined;
        const value = placement[key][index]!;
        if (typeof expected === "number") {
          moves.push({ map, scenario, list: object.list, objectId: id, field, axis, expected, value });
        } else if (Math.abs(value - (openedPlacements.get(id)?.[key][index] ?? value)) > 0) {
          throw new Error(text.cannotMove(object.label, `${field}.${axis}`));
        }
      });
    }
  }
  return moves;
}

let currentTool: Tool = "select";

/** Whether the selected element can be moved: one is selected, and its mode is not "action". */
function canMoveSelected(): boolean {
  // The sources of a precomputed terrain are view only: the game does not read them, so a move would change nothing.
  const mode = selected === null ? undefined : modeOfObject.get(selected);
  return selected !== null && mode !== "action" && mode !== "source";
}

function setTool(tool: Tool): void {
  currentTool = tool;
  // Choosing a tool lets go the block or asset being placed (W / E / D are tools too).
  if (armedAsset !== null) {
    armAsset(null);
    return;
  }
  updateTools();
}

/**
 * The tool buttons and the handles: on the slice while it is selected (the selection tool gives it its own handles,
 * push and turn); otherwise on the selected element, unless it is in the action mode or the tool is the selection.
 */
function updateTools(): void {
  if (environment === "create") {
    updateCopyTools();
    return;
  }
  copyHandles.detach();
  const onSlice = slice.isSelected;
  const usable = onSlice || canMoveSelected();
  for (const [name, button] of toolButtons) {
    button.classList.toggle("pressed", name === currentTool && armedAsset === null);
    button.disabled = name !== "select" && !usable;
    button.title = onSlice ? text.sliceTools[name] : text.tools[name];
  }
  slice.setHandle(currentTool === "select" ? null : TOOL_HANDLES[currentTool]);
  if (onSlice || currentTool === "select" || !canMoveSelected() || selected === null) {
    elementHandles.detach();
    return;
  }
  placeAt(handleStandIn, selected);
  // Moved along the world's axes; turned and stretched along the element's own.
  elementHandles.setSpace(currentTool === "move" ? "world" : "local");
  elementHandles.setMode(TOOL_HANDLES[currentTool]);
  elementHandles.attach(handleStandIn);
}
/** Create's handles: on the selected copy, for the move, rotate and scale tools (as View's on an element). */
const copyStandIn = new THREE.Object3D();
const copyHandleRoot = new THREE.Group();
copyHandleRoot.visible = false;
copyHandleRoot.add(copyStandIn);
scene.add(copyHandleRoot);
const copyHandles = new TransformControls(camera, renderer.domElement);
copyHandleRoot.add(copyHandles.getHelper());
/**
 * A group of copies being dragged by its handles: where the stand-in at its centre
 * was, and each copy as it was (a RecycleVoxel pair: its two boxes), when the drag started. Null: no group dragged.
 */
let groupDrag: {
  readonly pivot: readonly number[];
  readonly starts: ReadonlyMap<string, { readonly copy: PlacementTransform; readonly target?: PlacementTransform; readonly landing?: Vec3; readonly lookAt?: Vec3 }>;
} | null = null;

/** The group the selection is, whole (null: the selection is no group). */
function selectedGroup(): string | null {
  return modDocument === null || copySelection.length < 2 ? null : groupOfSelection(modDocument, copySelection);
}

copyHandles.addEventListener("dragging-changed", (event) => {
  controls.enabled = event.value !== true;
  startHandleDrag(copyHandles, copyStandIn, event.value === true);
  groupDrag = null;
  if (event.value === true && modDocument !== null && selectedGroup() !== null) {
    const chosen = new Set(copySelection);
    copyStandIn.updateMatrix();
    groupDrag = {
      pivot: [...copyStandIn.matrix.elements],
      starts: new Map(
        modDocument.placements
          .filter((placement) => chosen.has(placement.id))
          .map((placement) => [
            placement.id,
            {
              copy: { position: placement.position, rotation: placement.rotation, scale: placement.scale },
              ...(placement.target === undefined ? {} : { target: recycleBox(placement, "target") }),
              // Its landing goes with the group, but on what it shoots to (`followBarrels`).
              ...(isBarrel(placement) && barrelOf(placement).to === undefined ? { landing: barrelOf(placement).landing } : {}),
              ...(isCamera(placement) ? { lookAt: cameraAimOf(placement).lookAt } : {}),
            },
          ]),
      ),
    };
  }
  // The info window shows the new values once the drag is over; a camera's handles go back onto the part they move.
  if (event.value !== true) {
    showModItems();
    const placement = modDocument?.placements.find((candidate) => candidate.id === selectedCopy);
    if (editedCamera(placement) !== null) {
      updateCopyTools();
    }
  }
});

/** The handles' stand-in on a camera, looking at its point (+Z), or on that point. */
function placeCameraStandIn({ aim: { camera: from, lookAt }, part }: CameraEdited): void {
  const looked = new THREE.Vector3(...lookAt);
  copyStandIn.position.set(...from);
  copyStandIn.rotation.set(0, 0, 0);
  if (part === "lookAt") {
    copyStandIn.position.copy(looked);
  } else if (looked.distanceTo(copyStandIn.position) > 1e-6) {
    copyStandIn.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(looked, copyStandIn.position, new THREE.Vector3(0, 1, 0)));
  }
  copyStandIn.scale.set(1, 1, 1);
}
copyHandles.addEventListener("objectChange", () => {
  if (selectedCopy === null || modDocument === null || currentTool === "select") {
    return;
  }
  followPointer(copyHandles, copyStandIn);
  // A group: what the stand-in at its centre went through since the drag started, applied to each copy as it was then.
  if (groupDrag !== null) {
    copyStandIn.updateMatrix();
    const delta = deltaBetween(groupDrag.pivot, copyStandIn.matrix.elements);
    let moved = modDocument;
    for (const [id, start] of groupDrag.starts) {
      moved =
        start.target === undefined
          ? withPlacementTransformed(moved, id, movedWithGroup(start.copy, delta))
          : withRecycleBoxChanged(withRecycleBoxChanged(moved, id, "source", movedWithGroup(start.copy, delta)), id, "target", movedWithGroup(start.target, delta));
      if (start.landing !== undefined) {
        moved = withBarrelPartMoved(moved, id, "landing", movedWithGroup({ position: start.landing, rotation: [0, 0, 0], scale: [1, 1, 1] }, delta).position);
      }
      if (start.lookAt !== undefined) {
        moved = withCameraPartMoved(moved, id, "shot", "lookAt", movedWithGroup({ position: start.lookAt, rotation: [0, 0, 0], scale: [1, 1, 1] }, delta).position);
      }
    }
    modDocument = withWorldLimitCovered(moved, new Map([...groupDrag.starts].map(([id, { copy }]) => [id, copy])));
    // While dragging, only the group's drawings follow.
    for (const id of groupDrag.starts.keys()) {
      const placement = modDocument.placements.find((candidate) => candidate.id === id);
      const drawn = creatorScene.group.getObjectByName(`placement-${id}`);
      if (placement === undefined || drawn === undefined) {
        continue;
      }
      if (isRecyclePair(placement)) {
        for (const box of ["source", "target"] as const) {
          const node = drawn.getObjectByName(`recycle-${box}`);
          if (node !== undefined) {
            placeRecycleBox(node, recycleBox(placement, box));
          }
        }
      } else if (isBarrel(placement)) {
        placeBarrel(drawn, placement);
        updateFollowingTags(placement);
      } else if (hasCameras(placement)) {
        placeCameras(drawn, placement);
        updateFollowingTags(placement);
      } else {
        placeCopy(drawn, placement);
      }
    }
    requestRender();
    return;
  }
  // A tunnel: moved, or turned around the vertical (the only turn its handle shows).
  if (isTunnel(selectedCopy)) {
    const name = selectedCopy;
    modDocument = withTunnelMoved(
      modDocument,
      name,
      currentTool === "move" ? { position: copyStandIn.position.toArray() } : { direction: turnAroundVertical(copyStandIn) },
    );
    const tunnel = tunnelOf(name);
    if (tunnel === undefined) {
      return;
    }
    const ring = creatorScene.group.getObjectByName(`tunnel-${name}`);
    const tube = creatorScene.group.getObjectByName(`tube-${name}`);
    ring?.position.set(...tunnel.position);
    ring?.rotation.set(0, tunnel.direction * DEGREES, 0);
    tube?.position.set(...tunnel.position);
    requestRender();
    return;
  }
  const change: Partial<PlacementTransform> =
    currentTool === "move"
      ? { position: copyStandIn.position.toArray() }
      : currentTool === "scale"
        ? { scale: copyStandIn.scale.toArray() }
        : flatCopySelected()
          ? { rotation: [0, turnAroundVertical(copyStandIn), 0] }
          : { rotation: [copyStandIn.rotation.x / DEGREES, copyStandIn.rotation.y / DEGREES, copyStandIn.rotation.z / DEGREES] };
  // A camera: itself or its point moved (the other stays), or turned where it stands (its point follows); an intro
  // camera's point ("All"): both its cameras with it.
  const edited = modDocument.placements.find((candidate) => candidate.id === selectedCopy);
  if (edited !== undefined && hasCameras(edited)) {
    const chosen = editedCamera(edited);
    if (chosen === null) {
      modDocument = currentTool === "move" ? withPlacementTransformed(modDocument, edited.id, change) : modDocument;
    } else if (currentTool === "move") {
      modDocument = withCameraPartMoved(modDocument, edited.id, chosen.view, chosen.part, copyStandIn.position.toArray());
    } else if (currentTool === "rotate" && chosen.part === "camera") {
      const looking = new THREE.Vector3(0, 0, 1).applyQuaternion(copyStandIn.quaternion);
      modDocument = withCameraViewAim(modDocument, edited.id, chosen.view, turnedAim(chosen.aim, looking.toArray()));
    }
    redrawAimed(edited.id);
    requestRender();
    return;
  }
  // A Barrel: the part being edited is moved (never turned nor stretched); the barrel keeps facing its landing.
  if (edited !== undefined && isBarrel(edited)) {
    if (currentTool === "move") {
      modDocument = withBarrelPartMoved(modDocument, edited.id, editedBarrelPart, copyStandIn.position.toArray());
      redrawAimed(edited.id);
    }
    requestRender();
    return;
  }
  // A RecycleVoxel pair: the box being edited (its scale is its size).
  const pair = modDocument.placements.find((candidate) => candidate.id === selectedCopy);
  if (pair !== undefined && isRecyclePair(pair)) {
    modDocument = withRecycleBoxChanged(modDocument, pair.id, editedBox, change);
    redrawRecycleBox();
    requestRender();
    return;
  }
  // While dragging, only the copy's drawing follows (the mod's other drawings stay as they are).
  modDocument = withPlacementTransformed(modDocument, selectedCopy, change);
  const placement = modDocument.placements.find((candidate) => candidate.id === selectedCopy);
  const drawn = creatorScene.group.getObjectByName(`placement-${selectedCopy}`);
  if (placement !== undefined && drawn !== undefined) {
    placeCopy(drawn, placement);
  }
  requestRender();
});

/** The barrels that shoot to what is being dragged keep landing on it (only their drawings are made again). */
function followBarrels(): void {
  const before = modDocument;
  const now = before === null ? null : withBarrelsFollowing(before);
  if (before === null || now === null || now === before) {
    return;
  }
  modDocument = now;
  for (const [index, placement] of now.placements.entries()) {
    if (placement !== before.placements[index]) {
      redrawAimed(placement.id);
    }
  }
  requestRender();
}
// After the change above.
copyHandles.addEventListener("objectChange", followBarrels);

/** Where DK lands on an element: the highest point of its drawing over its middle (the rock drawn first, if it is). */
function topOfDrawing(placement: ModPlacement): Vec3 {
  for (const drawn of [previewGroup.getObjectByName(`placement-${placement.id}`), creatorScene.group.getObjectByName(`placement-${placement.id}`)]) {
    if (drawn === undefined) {
      continue;
    }
    drawn.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(drawn);
    if (box.isEmpty()) {
      continue;
    }
    const middle = box.getCenter(new THREE.Vector3());
    raycaster.set(new THREE.Vector3(middle.x, box.max.y + 1, middle.z), new THREE.Vector3(0, -1, 0));
    const hit = raycaster.intersectObject(drawn, true).find((candidate) => candidate.object instanceof THREE.Mesh);
    return [middle.x, hit?.point.y ?? box.max.y, middle.z];
  }
  return placement.position;
}

// A move of the mouse that three's handles skipped (it missed their plane): the scale or turn follows it all the same
// (after three's own listener, which runs first, on the view).
window.addEventListener("pointermove", () => {
  for (const handles of [elementHandles, copyHandles]) {
    if (!pointerFollowed && handleDrags.has(handles)) {
      handles.dispatchEvent({ type: "objectChange" });
    }
  }
});

// ---------- Create: resizing a RecycleVoxel box by its faces ----------

/** The grips' size on screen (against the distance to the camera): about 9 pixels across in a view 1000 pixels high. */
const GRIP_SCREEN_SHARE = 0.005;
/** The six grips, one in the middle of each face of the box being edited (axis, side); drawn over everything. */
const gripRoot = new THREE.Group();
gripRoot.visible = false;
copyHandleRoot.add(gripRoot);
{
  const geometry = new THREE.SphereGeometry(1, 16, 12);
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true });
  for (const axis of [0, 1, 2] as const) {
    for (const side of [1, -1] as const) {
      const grip = new THREE.Mesh(geometry, material);
      grip.renderOrder = 10;
      grip.userData["axis"] = axis;
      grip.userData["side"] = side;
      gripRoot.add(grip);
    }
  }
}

/** The RecycleVoxel pair selected in Create (undefined: none, or not a pair). */
function selectedRecyclePair(): (ModPlacement & { readonly target: PlacementTransform }) | undefined {
  const placement = modDocument?.placements.find((candidate) => candidate.id === selectedCopy);
  return placement !== undefined && isRecyclePair(placement) ? placement : undefined;
}

/** The grips on the faces of the edited box of the selected pair, with the select tool only (the other tools have handles). */
function placeGrips(): void {
  placePointGrip();
  const pair = selectedRecyclePair();
  gripRoot.visible = environment === "create" && currentTool === "select" && pair !== undefined && selectedGroup() === null;
  if (pair === undefined) {
    return;
  }
  const box = recycleBox(pair, editedBox);
  gripRoot.position.set(...box.position);
  gripRoot.rotation.set(box.rotation[0] * DEGREES, box.rotation[1] * DEGREES, box.rotation[2] * DEGREES, "ZYX");
  for (const grip of gripRoot.children) {
    const axis = grip.userData["axis"] as 0 | 1 | 2;
    const side = grip.userData["side"] as 1 | -1;
    // Around the box's middle, half its height above its base (its position).
    grip.position.set(0, box.scale[1] / 2, 0).setComponent(axis, axis === 1 ? (side + 1) * (box.scale[1] / 2) : (side * box.scale[axis]) / 2);
  }
  sizeGrips();
}

/** Keeps the grips the same size on screen, wherever the camera is. */
function sizeGrips(): void {
  sizePointGrip();
  if (!gripRoot.visible) {
    return;
  }
  gripRoot.updateMatrixWorld(true);
  const where = new THREE.Vector3();
  for (const grip of gripRoot.children) {
    grip.scale.setScalar(Math.max(0.05, grip.getWorldPosition(where).distanceTo(camera.position) * GRIP_SCREEN_SHARE));
  }
  gripRoot.updateMatrixWorld(true);
}

/** Draws the edited box of the selected pair where the document says (during a drag, nothing else is drawn again). */
function redrawRecycleBox(): void {
  const pair = selectedRecyclePair();
  const drawn = creatorScene.group.getObjectByName(`placement-${selectedCopy}`);
  // Both boxes: they share one size (recycleBox), so resizing one resizes the other.
  for (const box of ["source", "target"] as const) {
    const node = drawn?.getObjectByName(`recycle-${box}`);
    if (pair !== undefined && node !== undefined) {
      placeRecycleBox(node, recycleBox(pair, box));
    }
  }
  placeGrips();
}

/** A grip being dragged: its face moves along its axis, the opposite face stays where it was. */
let gripDrag: { readonly id: string; readonly axis: 0 | 1 | 2; readonly start: PlacementTransform; readonly direction: THREE.Vector3; readonly startAlong: number } | null =
  null;

/** A box's own up (its local +Y, turned as the box). */
function boxUp(box: PlacementTransform): THREE.Vector3 {
  const turn = new THREE.Euler(box.rotation[0] * DEGREES, box.rotation[1] * DEGREES, box.rotation[2] * DEGREES, "ZYX");
  return new THREE.Vector3(0, 1, 0).applyEuler(turn);
}

/** The middle of a box: half its height above its position (the middle of its base). */
function boxMiddle(box: PlacementTransform): THREE.Vector3 {
  return new THREE.Vector3(...box.position).addScaledVector(boxUp(box), box.scale[1] / 2);
}

/** How far along the line through the box's centre (`direction`) the pointer points (null: looking along the line). */
function pointerAlong(event: MouseEvent, origin: THREE.Vector3, direction: THREE.Vector3): number | null {
  aim(event);
  const ray = raycaster.ray.direction;
  const apart = raycaster.ray.origin.clone().sub(origin);
  const cosine = ray.dot(direction);
  const denominator = 1 - cosine * cosine;
  return denominator < 1e-4 ? null : (direction.dot(apart) - cosine * ray.dot(apart)) / denominator;
}

renderer.domElement.addEventListener(
  "pointerdown",
  (event) => {
    const pair = selectedRecyclePair();
    if (event.button !== 0 || !gripRoot.visible || pair === undefined) {
      return;
    }
    aim(event);
    const grip = raycaster.intersectObjects(gripRoot.children, false)[0]?.object;
    if (grip === undefined) {
      return;
    }
    const axis = grip.userData["axis"] as 0 | 1 | 2;
    const start = recycleBox(pair, editedBox);
    const direction = new THREE.Vector3().setComponent(axis, grip.userData["side"] as number).applyQuaternion(gripRoot.quaternion);
    const startAlong = pointerAlong(event, boxMiddle(start), direction);
    if (startAlong === null) {
      return;
    }
    gripDrag = { id: pair.id, axis, start, direction, startAlong };
    // The camera stays still while a face is dragged (this listener runs before the camera's: it captures).
    controls.enabled = false;
    renderer.domElement.setPointerCapture(event.pointerId);
  },
  { capture: true },
);
renderer.domElement.addEventListener("pointermove", (event) => {
  if (gripDrag === null) {
    // Over a grip, the pointer says it can be grabbed.
    if (gripRoot.visible && event.buttons === 0) {
      aim(event);
      renderer.domElement.style.cursor = raycaster.intersectObjects(gripRoot.children, false).length > 0 ? "grab" : "";
    }
    return;
  }
  const { id, axis, start, direction, startAlong } = gripDrag;
  const origin = boxMiddle(start);
  const along = pointerAlong(event, origin, direction);
  if (along === null || modDocument === null) {
    return;
  }
  const size: [number, number, number] = [...start.scale];
  size[axis] = start.scale[axis] + along - startAlong;
  const kept = recycleSize(size);
  // The middle moves half as far as the face: the opposite face stays put. The position is the base under it.
  const middle = origin.addScaledVector(direction, (kept[axis] - start.scale[axis]) / 2);
  const base = middle.addScaledVector(boxUp(start), -kept[1] / 2);
  modDocument = withRecycleBoxChanged(modDocument, id, editedBox, { position: base.toArray(), scale: kept });
  redrawRecycleBox();
  requestRender();
});
for (const type of ["pointerup", "pointercancel"] as const) {
  renderer.domElement.addEventListener(type, (event) => {
    if (gripDrag === null) {
      return;
    }
    gripDrag = null;
    controls.enabled = true;
    renderer.domElement.releasePointerCapture(event.pointerId);
    // The info window shows the new size once the drag is over.
    showModItems();
  });
}

// ---------- Create: a Barrel's landing or the point a camera looks at, dragged by its grip ----------

/** The grip on that point of the selected copy (the select tool), drawn over everything as the RecycleVoxel grips. */
const pointGrip = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true }));
pointGrip.renderOrder = 10;
pointGrip.visible = false;
copyHandleRoot.add(pointGrip);

/** The point of the selected copy its grip slides over the surfaces: a Barrel's landing, or what a camera looks at. */
interface GripPoint {
  readonly id: string;
  readonly at: Vec3;
  readonly grip: THREE.Vector3;
  readonly movedTo: (document: ModDocument, position: Vec3) => ModDocument;
}

function selectedGripPoint(): GripPoint | undefined {
  const placement = modDocument?.placements.find((candidate) => candidate.id === selectedCopy);
  if (placement === undefined) {
    return undefined;
  }
  const { id } = placement;
  if (isBarrel(placement)) {
    const { landing } = flightOf(placement);
    return { id, at: landing, grip: ringGripPoint(landing), movedTo: (document, position) => withBarrelPartMoved(document, id, "landing", position) };
  }
  const edited = editedCamera(placement);
  return edited === null
    ? undefined
    : { id, at: edited.aim.lookAt, grip: new THREE.Vector3(...edited.aim.lookAt), movedTo: (document, position) => withCameraPartMoved(document, id, edited.view, "lookAt", position) };
}

/** The grip on that point, with the select tool only (the move tool has its handles). */
function placePointGrip(): void {
  const point = selectedGripPoint();
  pointGrip.visible = environment === "create" && currentTool === "select" && point !== undefined && selectedGroup() === null;
  if (point !== undefined) {
    pointGrip.position.copy(point.grip);
    sizePointGrip();
  }
}

/** Keeps that grip the same size on screen as the RecycleVoxel grips. */
function sizePointGrip(): void {
  if (pointGrip.visible) {
    pointGrip.scale.setScalar(Math.max(0.05, pointGrip.position.distanceTo(camera.position) * GRIP_SCREEN_SHARE));
  }
}

/** Draws a Barrel or a camera where the document says, with its tags and grip (during a drag, nothing else is drawn again). */
function redrawAimed(id: string): void {
  const placement = modDocument?.placements.find((candidate) => candidate.id === id);
  const drawn = creatorScene.group.getObjectByName(`placement-${id}`);
  if (placement === undefined || drawn === undefined) {
    return;
  }
  if (isBarrel(placement)) {
    placeBarrel(drawn, placement);
  } else if (hasCameras(placement)) {
    placeCameras(drawn, placement);
    cameraPicture.show(editedCamera(placement)?.aim ?? null);
  }
  updateFollowingTags(placement);
  placePointGrip();
  updateLabels();
}

/** The point being dragged by its grip, as it was when the drag started. */
let pointDrag: GripPoint | null = null;

renderer.domElement.addEventListener(
  "pointerdown",
  (event) => {
    const point = selectedGripPoint();
    if (event.button !== 0 || !pointGrip.visible || point === undefined) {
      return;
    }
    aim(event);
    if (raycaster.intersectObject(pointGrip, false).length === 0) {
      return;
    }
    pointDrag = point;
    // The view stays still while the point is dragged (this listener runs before the camera's: it captures).
    controls.enabled = false;
    renderer.domElement.setPointerCapture(event.pointerId);
  },
  { capture: true },
);
renderer.domElement.addEventListener("pointermove", (event) => {
  if (pointDrag === null) {
    // Over the grip, the pointer says it can be grabbed.
    if (pointGrip.visible && event.buttons === 0) {
      aim(event);
      renderer.domElement.style.cursor = raycaster.intersectObject(pointGrip, false).length > 0 ? "grab" : "";
    }
    return;
  }
  if (modDocument === null) {
    return;
  }
  // On the surface under the pointer (the copy's own drawing let through), else at the height it was.
  aim(event);
  const drawn = creatorScene.group.getObjectByName(`placement-${pointDrag.id}`);
  if (drawn !== undefined) {
    drawn.visible = false;
  }
  const hit = createHit();
  if (drawn !== undefined) {
    drawn.visible = true;
  }
  const point = hit?.point ?? raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -pointDrag.at[1]), new THREE.Vector3());
  if (point === null) {
    return;
  }
  modDocument = pointDrag.movedTo(modDocument, [point.x, point.y, point.z]);
  redrawAimed(pointDrag.id);
  requestRender();
});
for (const type of ["pointerup", "pointercancel"] as const) {
  renderer.domElement.addEventListener(type, (event) => {
    if (pointDrag === null) {
      return;
    }
    pointDrag = null;
    controls.enabled = true;
    renderer.domElement.releasePointerCapture(event.pointerId);
    // The Properties show the new place once the drag is over.
    showModItems();
  });
}

/**
 * How far an object is turned around the vertical, in degrees [0, 360): read from where its front (+Z) points. Its Euler
 * angle Y alone cannot say it: past ±90° the angles flip to X = Z = 180° and Y comes back, so only half a turn was reached.
 */
function turnAroundVertical(object: THREE.Object3D): number {
  const front = new THREE.Vector3(0, 0, 1).applyQuaternion(object.quaternion);
  const degrees = Math.atan2(front.x, front.z) / DEGREES;
  return Math.round((((degrees % 360) + 360) % 360) * 1000) / 1000;
}

/** Whether the copy selected stays flat (a tunnel IN or OUT, a return cannon): turned around the vertical only. */
function flatCopySelected(): boolean {
  const placement = modDocument?.placements.find((candidate) => candidate.id === selectedCopy);
  return placement !== undefined && staysFlat(placement);
}

/** Whether an item of Create's list is one of the two tunnels (the copies' ids are "p1", "p2"…). */
function isTunnel(item: string | null): item is TunnelName {
  return item === "arrival" || item === "exit";
}

/** A copy that stays flat and is never stretched: a tunnel IN or OUT, a return cannon. */
function staysFlat(placement: ModPlacement): boolean {
  return tunnelOfPlacement(placement) !== null || isReturnCannon(placement);
}

/**
 * The tool buttons and the handles in Create: the move, rotate and scale tools work on the selected copy; a tunnel is
 * moved, and turned around the vertical only (it stays flat), never stretched.
 */
function updateCopyTools(): void {
  elementHandles.detach();
  const group = selectedGroup();
  if (group !== null) {
    updateGroupTools();
    return;
  }
  const placement = modDocument?.placements.find((candidate) => candidate.id === selectedCopy);
  // A tunnel: the sublayer's own, or a tunnel IN or OUT of the catalogue (the risky mode). A return cannon is handled as
  // one: moved, turned around the vertical only, never stretched (the patcher reads only its place and that turn).
  const tunnel = isTunnel(selectedCopy) ? tunnelOf(selectedCopy) : placement !== undefined && staysFlat(placement) ? placementTunnel(placement) : undefined;
  // A camera: moved and turned (it looks elsewhere), never stretched; the point it looks at, and an intro camera's own
  // point: moved only.
  const chosenCamera = editedCamera(placement);
  // A floor box is never turned, nor a region (always straight).
  const neverTurned = placement !== undefined && (hasCameras(placement) ? chosenCamera?.part !== "camera" : isFixedPlacement(placement) || isRegion(placement));
  for (const [name, button] of toolButtons) {
    button.classList.toggle("pressed", name === currentTool && armedAsset === null);
    button.disabled =
      name !== "select" &&
      (tunnel !== undefined
        ? name === "scale"
        : // Nothing selected: every tool can be taken, and a click then puts its handles on an element.
          placement !== undefined &&
          ((name === "rotate" && neverTurned) ||
            (name === "scale" && hasCameras(placement)) ||
            // A return camera that shows the intro's view: the intro camera is the one to move.
            showsIntroView(placement) ||
            // A Barrel is moved only: it faces its landing, never stretched.
            (name !== "move" && isBarrel(placement))));
    button.title = text.tools[name];
  }
  copyHandleRoot.visible = true;
  placeGrips();
  if (
    currentTool === "select" ||
    (placement === undefined && tunnel === undefined) ||
    (tunnel !== undefined && currentTool === "scale") ||
    (neverTurned && currentTool === "rotate") ||
    (placement !== undefined && hasCameras(placement) && currentTool === "scale") ||
    (placement !== undefined && showsIntroView(placement)) ||
    (placement !== undefined && isBarrel(placement) && currentTool !== "move")
  ) {
    copyHandles.detach();
    return;
  }
  if (chosenCamera !== null) {
    // On the camera, looking at its point (its +Z), or on that point: moved along the world's axes, turned around its own.
    placeCameraStandIn(chosenCamera);
  } else if (tunnel !== undefined && placement === undefined) {
    copyStandIn.position.set(...tunnel.position);
    copyStandIn.rotation.set(0, tunnel.direction * DEGREES, 0);
    copyStandIn.scale.set(1, 1, 1);
  } else if (placement !== undefined && isBarrel(placement)) {
    // A Barrel: the handles on the part being moved, along the world's axes.
    copyStandIn.position.set(...(editedBarrelPart === "landing" ? flightOf(placement).landing : placement.position));
    copyStandIn.rotation.set(0, 0, 0);
    copyStandIn.scale.set(1, 1, 1);
  } else if (placement !== undefined) {
    // A RecycleVoxel pair: the handles are on the box being edited.
    placeCopy(copyStandIn, isRecyclePair(placement) ? recycleBox(placement, editedBox) : placement);
  }
  // A Water block is turned around the vertical only: its water stays flat.
  const flatTurn = tunnel !== undefined || (placement !== undefined && isWaterBlock(placement) && currentTool === "rotate");
  copyHandles.showX = !flatTurn || currentTool === "move";
  copyHandles.showZ = !flatTurn || currentTool === "move";
  copyHandles.showY = true;
  // Moved along the world's axes; turned and stretched along the copy's own.
  copyHandles.setSpace(currentTool === "move" ? "world" : "local");
  copyHandles.setMode(TOOL_HANDLES[currentTool]);
  copyHandles.attach(copyStandIn);
}

/**
 * The tools and handles on a group of copies selected whole: the handles at the centre of the group's drawings, unturned,
 * move, turn and stretch every copy together around it. A group holding a tunnel IN or OUT (which stays flat and is never
 * stretched) is turned around the vertical only, and not stretched.
 */
function updateGroupTools(): void {
  const chosen = new Set(copySelection);
  const members = modDocument?.placements.filter((placement) => chosen.has(placement.id)) ?? [];
  const holdsTunnel = members.some(staysFlat);
  // A floor box is never turned, nor a region: a group holding one is not turned either.
  const holdsFloorBox = members.some((member) => isFixedPlacement(member) || isRegion(member));
  // A camera is a point: never stretched.
  const holdsPoint = members.some(hasCameras);
  for (const [name, button] of toolButtons) {
    button.classList.toggle("pressed", name === currentTool && armedAsset === null);
    button.disabled = ((holdsTunnel || holdsPoint) && name === "scale") || (holdsFloorBox && name === "rotate");
    button.title = text.tools[name];
  }
  copyHandleRoot.visible = true;
  placeGrips();
  if (currentTool === "select" || ((holdsTunnel || holdsPoint) && currentTool === "scale") || (holdsFloorBox && currentTool === "rotate")) {
    copyHandles.detach();
    return;
  }
  const bounds = new THREE.Box3();
  for (const [id, box] of createCopyBoxes()) {
    if (chosen.has(id)) {
      bounds.union(box);
    }
  }
  const centre = bounds.isEmpty() ? new THREE.Vector3(...(members[0]?.position ?? [0, 0, 0])) : bounds.getCenter(new THREE.Vector3());
  copyStandIn.position.copy(centre);
  copyStandIn.rotation.set(0, 0, 0);
  copyStandIn.scale.set(1, 1, 1);
  // A group holding a Water block is turned around the vertical only (its water stays flat).
  const flatTurn = holdsTunnel || (currentTool === "rotate" && members.some(isWaterBlock));
  copyHandles.showX = !flatTurn || currentTool === "move";
  copyHandles.showZ = !flatTurn || currentTool === "move";
  copyHandles.showY = true;
  copyHandles.setSpace(currentTool === "move" ? "world" : "local");
  copyHandles.setMode(TOOL_HANDLES[currentTool]);
  copyHandles.attach(copyStandIn);
}

setTool("select");

// ---------- info window ----------

/** The info window has two tabs: the list of the current mode's elements (with the search), and the properties of the
 * selected element. */
type InfoTab = "list" | "properties";

function setInfoTab(tab: InfoTab): void {
  listTab.hidden = tab !== "list";
  propertiesTab.hidden = tab !== "properties";
  listTabButton.classList.toggle("selected", tab === "list");
  propertiesTabButton.classList.toggle("selected", tab === "properties");
  listTabButton.setAttribute("aria-selected", String(tab === "list"));
  propertiesTabButton.setAttribute("aria-selected", String(tab === "properties"));
}
listTabButton.addEventListener("click", () => setInfoTab("list"));
propertiesTabButton.addEventListener("click", () => setInfoTab("properties"));

/** Shows or hides the info window of the environment in use; View's choice is remembered between sessions. */
function setInfoVisible(visible: boolean): void {
  activeInfoPanel().hidden = !visible;
  infoToggle.classList.toggle("pressed", visible);
  updateTitles();
  if (environment === "view") {
    remember("info", visible ? "shown" : "hidden");
  }
  updateViewCenter();
  updateLabels();
}
infoToggle.addEventListener("click", () => setInfoVisible(activeInfoPanel().hidden !== false));

const LINK_COLORS = THEME_3D.links;

function centerOf(object: SceneObject): THREE.Vector3 {
  return new THREE.Vector3(...object.position);
}

/** The kinds of link lines, by colour, as the legend names them. */
type LinkLineKind = keyof typeof LINK_COLORS;

/**
 * The legend of the link lines (what each colour stands for): a
 * small card at the bottom of the view, one row per colour drawn now, hidden while none is.
 */
const linkLegend = makeElement("div", "", "link-legend");
linkLegend.id = "link-legend";
linkLegend.hidden = true;
document.body.append(linkLegend);

function showLinkLegend(kinds: ReadonlySet<LinkLineKind>): void {
  linkLegend.replaceChildren(
    ...(["Normal", "Write", "Read"] as const)
      .filter((kind) => kinds.has(kind))
      .map((kind) => {
        const row = makeElement("div", "", "link-legend-row");
        const line = makeElement("span", "", "link-legend-line");
        line.style.background = `#${new THREE.Color(LINK_COLORS[kind]).getHexString()}`;
        row.append(line, makeElement("span", text.linkLegend[kind]));
        return row;
      }),
  );
  linkLegend.hidden = kinds.size === 0;
}

function drawLink(from: SceneObject, to: SceneObject, color: number): void {
  const geometry = new THREE.BufferGeometry().setFromPoints([centerOf(from), centerOf(to)]);
  // Drawn last, over everything: the see-through boxes (drawn after what is opaque) used to cover them.
  const line = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color, depthTest: false, depthWrite: false, transparent: true }));
  line.renderOrder = 1000;
  linkGroup.add(line);
}

function makeElement<K extends keyof HTMLElementTagNameMap>(tag: K, content = "", className = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.textContent = content;
  if (className !== "") {
    node.className = className;
  }
  return node;
}

function objectLink(object: SceneObject, prefix = "", showProperties = true): HTMLDivElement {
  const row = makeElement("div", `${prefix}${object.label}`, "link");
  row.title = `${object.className} · ${object.id}`;
  row.addEventListener("click", (event) => select(object, !event.shiftKey, showProperties, event.shiftKey));
  return row;
}

function vectorText(vector: Vec3): string {
  return shownNumbers(vector);
}

/** Where a material is used: by pieces of the original level, by pieces of the mod, or both. */
interface MaterialUse {
  original: boolean;
  mod: boolean;
}

/**
 * The square shown before a material slot: with the Render on, the picture of the game's material it takes (when known);
 * else the slot's colour, as the 3D shows it.
 */
function materialSquare(slot: string, gameMaterial: string | null): HTMLElement {
  if (gameRenderShown && gameMaterial !== null) {
    const picture = materialPicture(materialSource, gameMaterial, "swatch material-swatch-picture");
    picture.title = gameMaterial;
    return picture;
  }
  const swatch = makeElement("span", "", "swatch");
  swatch.style.background = `#${materialColor(slot).getHexString()}`;
  return swatch;
}

/** A material's square that always shows its picture when its game material is known (its slot's colour otherwise). */
function materialPreview(slot: string, gameMaterial: string | null): HTMLElement {
  if (gameMaterial !== null) {
    const picture = materialPicture(materialSource, gameMaterial, "swatch material-swatch-picture");
    picture.title = gameMaterial;
    return picture;
  }
  return materialSquare(slot, null);
}

/**
 * A material's sheet under where it is used (the window's facts wherever a material is used), in
 * a fold open by default (`open`: false in long lists); `show` puts in the game's material a slot takes (null: none yet).
 */
function materialInfo(open = true): { element: HTMLElement; show: (gameMaterial: string | null, slot: string, palette: string | null) => void } {
  const fold = makeElement("details", "", "material-info");
  fold.open = open;
  fold.hidden = true;
  let shown: string | null = null;
  return {
    element: fold,
    show: (gameMaterial, slot, palette) => {
      if (gameMaterial === shown) {
        return;
      }
      shown = gameMaterial;
      fold.hidden = gameMaterial === null;
      if (gameMaterial === null) {
        fold.replaceChildren();
        return;
      }
      fold.replaceChildren(
        makeElement("summary", text.materialPicker.about(gameMaterial)),
        materialFacts(materialSource, gameMaterial, palette === null ? null : { slot, palette }),
      );
    },
  };
}

/** A material's name on a button or a row, with its "Edible" tag when DK eats it (`name`: the game's material, if known). */
function materialLabel(name: string | null, slot: string): HTMLElement[] {
  return [makeElement("span", name ?? slot), edibleMark(materialSource, name, true)];
}

function materialRow(name: string, count: number | null, use: MaterialUse | null = null, gameMaterial: string | null = null): HTMLDivElement {
  const row = makeElement("div", "", "material");
  row.append(materialSquare(name, gameMaterial), makeElement("span", name), edibleMark(materialSource, gameMaterial));
  if (gameMaterial !== null) {
    const info = materialInfo(false);
    info.show(gameMaterial, name, null);
    row.append(info.element);
  }
  if (use !== null) {
    const marks = makeElement("span", "", "material-sides");
    for (const side of ["original", "mod"] as const) {
      const mark = makeElement("span", "", `side-mark ${side}`);
      mark.title = text.materialSides[side];
      mark.classList.toggle("absent", !use[side]);
      marks.append(mark);
    }
    row.append(marks);
  }
  if (count !== null) {
    row.append(makeElement("span", text.pieces(count), "count"));
  }
  return row;
}

/** The materials of the whole terrain, with how many placed pieces use each one, and on which side. */
/** A piece for the terrain's materials: its material slots, and whether it is the mod's. */
interface MaterialPiece {
  readonly slots: readonly string[];
  readonly mod: boolean;
}

/** View's pieces (the map shown, its eraser pieces left out), for `sceneMaterials`. */
function viewMaterialPieces(): MaterialPiece[] {
  return (current?.objects ?? [])
    .filter((object) => !object.isEraser && object.pieceGeometry !== null)
    .map((object) => ({ slots: pieceMaterialNames.get(object.pieceGeometry ?? "") ?? [], mod: isModded(object) }));
}

/** Create's pieces: its copies (their slots as chosen), and the game world under them when it is shown. */
function createMaterialPieces(): MaterialPiece[] {
  const copies = (modDocument?.placements ?? []).flatMap((placement): MaterialPiece[] => {
    const object = copyObjectOf(placement);
    if (object?.pieceGeometry == null) {
      return [];
    }
    return [{ slots: (pieceMaterialNames.get(object.pieceGeometry) ?? []).map((slot) => placement.materials?.[slot] ?? slot), mod: true }];
  });
  return gameLayerShown() ? [...viewMaterialPieces().map((piece) => ({ ...piece, mod: false })), ...copies] : copies;
}

/** The terrain's materials, with nothing selected in the scene mode (View and Create): each with how many pieces use it. */
function sceneMaterials(pieces: readonly MaterialPiece[]): HTMLElement[] {
  const counts = new Map<string, number>();
  const uses = new Map<string, MaterialUse>();
  for (const piece of pieces) {
    for (const name of piece.slots) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
      const use = uses.get(name) ?? { original: false, mod: false };
      use[piece.mod ? "mod" : "original"] = true;
      uses.set(name, use);
    }
  }
  const rows = [...counts]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, count]) => materialRow(name, count, uses.get(name) ?? null));
  return rows.length === 0 ? [] : [makeElement("h3", text.sceneMaterials), ...rows];
}

function switchBlock(entry: SceneSwitch, skip: string): HTMLDivElement {
  const block = makeElement("div", "", "switch");
  for (const [title, ids] of [[text.switchWriters, entry.writers], [text.switchReaders, entry.readers]] as const) {
    const others = ids.filter((id) => id !== skip);
    if (others.length === 0) {
      continue;
    }
    block.append(makeElement("div", title, "muted"));
    for (const id of others) {
      const other = objectsById.get(id);
      if (other !== undefined) {
        block.append(objectLink(other, "· "));
      }
    }
  }
  return block;
}

/** The Properties tab while the slice is selected. */
function showSliceDetails(): void {
  const { position, normal, width, height } = slice.describe();
  details.replaceChildren(makeElement("h2", text.slice), makeElement("p", text.sliceHelp, "muted"));
  const facts = makeElement("dl");
  const round = (value: number): number => Math.round(value * 100) / 100;
  for (const [term, value] of [
    [text.position, vectorText([position.x, position.y, position.z])],
    [text.sliceKeptSide, vectorText([round(normal.x), round(normal.y), round(normal.z)])],
    [text.sliceSize, `${Math.round(width)} × ${Math.round(height)}`],
  ] as const) {
    facts.append(makeElement("dt", term), makeElement("dd", value));
  }
  const hide = makeElement("button", text.sliceHide);
  hide.id = "slice-hide";
  hide.title = text.sliceHideHelp;
  hide.addEventListener("click", () => {
    setSliceShown(false, true);
    showDetails(null);
  });
  details.append(facts, hide, makeElement("p", text.sliceHideHelp, "muted"));
}

/** What the Properties tab shows of the open mod when nothing is selected: the basic facts of its .bnzmap. */
/**
 * The details of the open mod as its author edits them (null: as in its file). The Save button writes them into the
 * mod's file (`saveModDetails`); it is enabled only while they differ from the file and are valid.
 */
let modEdits: ModDetails | null = null;

function detailsOf(mod: PatchSummary): ModDetails {
  const { name, layerCount, sublayerNames, author, version, description, contact, website, releaseNotes } = mod;
  return { name, layerCount, sublayerNames, author, version, description, contact, website, releaseNotes };
}

function detailsValid(details: ModDetails): boolean {
  return details.name.trim() !== "" && details.author.trim() !== "" && Number.isInteger(details.layerCount) && details.layerCount >= 1;
}

function canSaveDetails(): boolean {
  if (openMod === null || modEdits === null) {
    return false;
  }
  const valid = detailsValid(modEdits);
  const empty = (value: string | null): string => value ?? "";
  const original = detailsOf(openMod);
  const changed = (Object.keys(original) as (keyof ModDetails)[]).some(
    (key) => String(empty(original[key] as string | null)) !== String(empty(modEdits?.[key] as string | null)),
  );
  return valid && changed;
}

/** Save is enabled while the details changed (and are valid), or while elements were moved. */
function canSave(): boolean {
  if (openMod === null) {
    return false;
  }
  return canSaveDetails() || (movedPlacements.size > 0 && (modEdits === null || detailsValid(modEdits)));
}

function updateSaveButton(): void {
  saveModButton.disabled = !canSave();
}

/**
 * A mod's details, editable: its name, number of layers, a name for each layer, author, version, description, contact,
 * website. Create's Properties show them with nothing selected (`ModInfo` of the session's document); `changed` gets
 * every keystroke. `afterName` is put under the name.
 */
function modInfoForm(shown: ModInfo, changed: (next: ModInfo) => void, afterName: HTMLElement | null = null): HTMLElement[] {
  let current: ModInfo = shown;
  const form = makeElement("div", "", "mod-form");
  // One "Sublayer name n" per layer, made again when the number of layers changes.
  const namesBox = makeElement("div", "", "mod-form-names");
  const showNames = (): void => {
    const count = Number.isInteger(current.layerCount) && current.layerCount >= 1 ? Math.min(current.layerCount, 99) : 0;
    namesBox.replaceChildren(
      ...Array.from({ length: count }, (_, index) => {
        const label = makeElement("label", text.modFacts.sublayerName(index + 1));
        const input = makeElement("input");
        input.type = "text";
        input.id = `mod-sublayerName-${index + 1}`;
        input.value = current.sublayerNames[index] ?? "";
        input.addEventListener("input", () => {
          const names = Array.from({ length: Math.max(count, current.sublayerNames.length) }, (__, at) => current.sublayerNames[at] ?? "");
          names[index] = input.value;
          current = { ...current, sublayerNames: names };
          changed(current);
        });
        label.append(input);
        return label;
      }),
    );
  };
  const field = (key: Exclude<keyof ModInfo, "sublayerNames" | "idKey">, kind: "text" | "number" | "textarea"): void => {
    const label = makeElement("label", text.modFacts[key]);
    const input = kind === "textarea" ? makeElement("textarea") : makeElement("input");
    if (input instanceof HTMLInputElement) {
      input.type = kind === "number" ? "number" : "text";
      if (kind === "number") {
        input.min = "1";
        input.step = "1";
      }
    } else {
      input.rows = 4;
    }
    input.id = `mod-${key}`;
    input.value = String(current[key] ?? "");
    // Marked as typed (an empty form is not shown in red at first).
    const check = (): void => {
      const value = kind === "number" ? Number(input.value) : input.value;
      input.classList.toggle("invalid", ((key === "name" || key === "author") && input.value.trim() === "") || (kind === "number" && !(Number.isInteger(value) && Number(value) >= 1)));
    };
    input.addEventListener("input", () => {
      check();
      current = { ...current, [key]: kind === "number" ? Number(input.value) : input.value };
      changed(current);
      if (key === "layerCount") {
        showNames();
      }
    });
    label.append(input);
    form.append(label);
  };
  field("name", "text");
  if (afterName !== null) {
    form.append(afterName);
  }
  field("layerCount", "number");
  showNames();
  form.append(namesBox);
  field("author", "text");
  field("version", "text");
  // What changed in this version: Kongrade Patcher shows it when it updates the mod.
  field("releaseNotes", "textarea");
  field("description", "textarea");
  field("contact", "text");
  field("website", "text");
  return [form];
}

saveModButton.addEventListener("click", () => {
  const mod = openMod;
  if (mod === null || !canSave()) {
    return;
  }
  let moves: TransformEdit[];
  try {
    moves = pendingMoves();
  } catch (error: unknown) {
    statusText.textContent = errorText(error);
    return;
  }
  api.saveMod(mod.path, modEdits ?? detailsOf(mod), moves).then(
    (saved) => {
      openMod = saved;
      modEdits = null;
      // Saved: the moved elements' places are now the mod's own.
      movedPlacements.clear();
      openedPlacements.clear();
      showMod();
      updateSaveButton();
      if (selected === null) {
        showDetails(null);
      }
      flashSaved(saved.path);
    },
    (error: unknown) => {
      statusText.textContent = errorText(error);
    },
  );
});

/** A whole number of a row's fields (tagged JSON: { "$i32": 4 }, or a plain number), or null. */
function wholeField(value: unknown): number | null {
  const number = typeof value === "object" && value !== null ? Object.values(value)[0] : value;
  return typeof number === "number" && Number.isInteger(number) ? number : null;
}

/**
 * The Pose block of a selected NPC: its skeleton playing its wait (editor/renderer/npcPosePicture.ts). `copy` (Create):
 * the copy whose wait its menu changes, and its own wait when it has one.
 */
function poseSection(actor: string, fields: Readonly<Record<string, unknown>>, copy: ModPlacement | null = null): HTMLElement {
  const waitAnim = copy?.waitAnim ?? wholeField(fields["WaitAnim"]);
  return npcPoseSection(
    (animation, previewed) => api.npcPose(actor, previewed ?? waitAnim, animation),
    text.npcPose,
    (error) => {
      statusText.textContent = errorText(error);
    },
    copy === null
      ? null
      : {
          save: (chosen) => {
            if (modDocument !== null) {
              // The game's own wait is no change.
              setModDocument(withPlacementWaitAnim(modDocument, copy.id, chosen === wholeField(fields["WaitAnim"]) ? null : chosen));
            }
          },
        },
  );
}

/** Where an element of the Properties comes from: its map's presets, its level and scenario (View's map, or Create's capture). */
interface ElementSource {
  readonly presets: VoxelMaterialPresets;
  readonly stage: string;
  readonly scenario: number;
  /** A voxel piece's rains (editor/viewer/piecePainters.ts), as rows to click; null for an element that is not a piece. */
  readonly painters: HTMLElement[] | null;
  /**
   * Whether the piece's own materials are listed: in View; not in Create, whose copy lists the materials it takes above
   * (two "Materials" lists left one unsure which the selected piece has).
   */
  readonly pieceMaterials: boolean;
}

/**
 * The decor the game placed ahead inside a rain's area, in the level and scenario it comes from (tall grass, flowers…:
 * core/voxel/placedDecor.ts). It belongs to the game's pieces there, not to the rain. Filled when read.
 */
function decorUnderBlock(stage: string, scenario: number, area: NonNullable<ReturnType<typeof rainfallAreaOf>>): HTMLElement {
  const words = text.materialDecor;
  const facts = makeElement("dl", "", "material-decor");
  const value = makeElement("dd", words.counting, "muted");
  facts.append(makeElement("dt", words.under(stage, scenario)), value);
  api.decorUnder(stage, scenario, area).then(
    (counts) => {
      value.classList.toggle("muted", counts === null || counts.length === 0);
      if (counts === null) {
        value.textContent = words.noFile;
        return;
      }
      const total = counts.reduce((sum, { count }) => sum + count, 0);
      value.replaceChildren(makeElement("div", words.total(total)));
      if (counts.length > 0) {
        value.append(makeElement("div", counts.map(({ model, count }) => words.modelCount(model, count)).join(", "), "muted"));
      }
    },
    () => {
      value.textContent = words.failed;
    },
  );
  const block = makeElement("div", "", "decor-under");
  block.append(facts, makeElement("p", words.underHelp, "muted"));
  return block;
}

/** In View, the rains of the map that paint a voxel piece (null: not a piece, or its mesh is not read yet). */
function viewPainters(object: SceneObject): HTMLElement[] | null {
  const own = object.pieceGeometry === null ? undefined : pieceBoxes.get(object.pieceGeometry);
  if (own === undefined || object.pieceGeometry === null) {
    return null;
  }
  const candidates: PainterCandidate<SceneObject>[] = [];
  for (const other of current?.objects ?? []) {
    const rain = readRainfall(other);
    const area = rain === null ? null : rainfallAreaOf(other);
    if (rain !== null && area !== null) {
      candidates.push({ rain: other, area, target: rain.target, material: rain.material });
    }
  }
  const box = placedPieceBox(own, { position: object.position, rotation: object.rotation, scale: object.scale });
  return paintersOf(box, pieceMaterialNames.get(object.pieceGeometry) ?? [], candidates).map((rain) => objectLink(rain, "· "));
}

/** In Create, the mod's rain copies that paint a copied piece, as the preview paints them (null: not a piece). */
function createPainters(placement: ModPlacement, piece: string | null): HTMLElement[] | null {
  const own = piece === null ? undefined : pieceBoxes.get(piece);
  const job = currentPreviewJobs().find((candidate) => candidate.placementId === placement.id);
  if (own === undefined || piece === null || job === undefined) {
    return null;
  }
  const candidates = job.rainfalls.map((rain) => ({
    rain,
    area: { model: rain.model, center: rain.center, rotation: rain.rotation, scale: rain.scale },
    target: rain.target,
    material: rain.material,
  }));
  const slots = (pieceMaterialNames.get(piece) ?? []).map((slot) => placement.materials?.[slot] ?? slot);
  return paintersOf(placedPieceBox(own, job.placement), slots, candidates).map((rain) => {
    // The seed of a rain is "<copy id>/<element Id>" (editor/viewer/terrainPreview.ts).
    const copyId = rain.seed.slice(0, rain.seed.indexOf("/"));
    const copy = modDocument?.placements.find((candidate) => candidate.id === copyId);
    const row = makeElement("div", `· ${copy?.label ?? copyId} (${copyId}) · ${rain.material} ${text.paintedBy.on} ${rain.target}`, "link");
    row.addEventListener("click", () => selectCopy(copyId));
    return row;
  });
}

/** The decor of the game's materials, asked once each (core/voxel/materialDecor.ts). */
const materialDecors = new Map<string, Promise<MaterialDecor>>();

/**
 * The decor the game puts on a material (tall grass, flowers, pebbles…): what it places while playing, where the
 * material appears (under a rain), and what it placed ahead of time on its own levels' pieces only. Filled when read.
 */
function materialDecorBlock(material: string): HTMLElement {
  const words = text.materialDecor;
  const block = makeElement("div", "", "material-decor");
  block.append(makeElement("p", words.loading(material), "muted"));
  let asked = materialDecors.get(material);
  if (asked === undefined) {
    asked = api.materialDecor(material);
    materialDecors.set(material, asked);
  }
  asked.then(
    (decor) => {
      const growing = decor.placements.flatMap((placement) => (placement.growing === null ? [] : [{ placement, growing: placement.growing }]));
      const fixed = [...new Set(decor.placements.flatMap((placement) => placement.fixed))].sort((a, b) => a.localeCompare(b));
      const facts = makeElement("dl");
      const grows = makeElement("dd");
      if (growing.length === 0 || growing.every(({ growing: setting }) => setting.models.length === 0)) {
        grows.append(makeElement("span", words.none, "muted"));
      }
      for (const { placement, growing: setting } of growing) {
        if (setting.models.length === 0) {
          continue;
        }
        const line = makeElement("div", setting.models.map((model) => (model.share === null ? model.name : words.share(model.name, model.share))).join(", "));
        line.title = placement.name;
        grows.append(line, makeElement("div", words.chance(setting.chance, setting.most), "muted"));
      }
      const ahead = makeElement("dd");
      ahead.append(fixed.length === 0 ? makeElement("span", words.none, "muted") : makeElement("div", fixed.join(", ")));
      facts.append(makeElement("dt", words.grows), grows, makeElement("dt", words.ahead), ahead);
      block.replaceChildren(makeElement("p", words.help(material), "muted"), facts);
    },
    () => block.replaceChildren(makeElement("p", words.failed, "muted")),
  );
  return block;
}

/**
 * What View's and Create's Properties both show of an element after its facts (Create shows all that View shows, and
 * more): a material change piece's "Shown as" (`showOutput` draws the output chosen), a rainfall's materials and its
 * dispersal, a piece's materials (View only, `from.pieceMaterials`).
 */
function elementSections(object: SceneObject, from: ElementSource, showOutput: (index: number) => void): HTMLElement[] {
  const presets = from.presets;
  const sections: HTMLElement[] = [];
  // A material change piece is drawn in one of its outputs: the first, or the one chosen here.
  const change = object.materialChange;
  if (change !== null && object.pieceGeometry !== null) {
    const label = makeElement("label", text.shownAs, "shown-as");
    const choice = makeElement("select");
    choice.id = "change-output";
    change.outputs.forEach((output, index) => {
      const option = makeElement("option", slotNameOf(output));
      option.value = String(index);
      choice.append(option);
    });
    choice.value = String(changeOutputs.get(object.id) ?? 0);
    choice.addEventListener("change", () => showOutput(Number(choice.value)));
    label.append(choice);
    sections.push(label);
  }
  const rainfall = readRainfall(object);
  if (rainfall !== null) {
    const words = text.rainfallMaterials;
    const facts = makeElement("dl", "", "rainfall-materials");
    // A slot ("Grass_Type_00"), then the game's material it is in the map (its preset's list, as a piece's slot).
    const inGame = (slot: string): string | null => chooseVoxelMaterial(presets, { MaterialPresetKeyName: object.fields["MaterialPresetKeyName"] }, slot);
    const row = (term: string, material: string | null, empty: string): void => {
      const value = makeElement("dd");
      value.append(material === null ? makeElement("span", empty, "muted") : materialRow(material, null));
      const game = material === null ? null : inGame(material);
      if (game !== null) {
        value.append(makeElement("div", words.inGame(game), "muted"));
      }
      facts.append(makeElement("dt", term), value);
    };
    row(rainfall.effect === "paint" ? words.paints : rainfall.effect === "add" ? words.adds : words.leaves, rainfall.material, words.none);
    row(words.landsOn, rainfall.target, words.any);
    sections.push(makeElement("h3", words.title), facts);
    const left = rainfall.material === null || rainfall.effect === "other" ? null : inGame(rainfall.material);
    const area = rainfallAreaOf(object);
    if (left !== null || area !== null) {
      sections.push(makeElement("h3", text.materialDecor.title));
    }
    if (area !== null) {
      sections.push(decorUnderBlock(from.stage, from.scenario, area));
    }
    if (left !== null) {
      sections.push(materialDecorBlock(left));
    }
    // How it spreads, in three pictures drawn from its values.
    sections.push(makeElement("h3", text.dispersal), rainfallPictures(rainfall, text.rainfall));
  }
  const materials = object.pieceGeometry === null || !from.pieceMaterials ? [] : (pieceMaterialNames.get(object.pieceGeometry) ?? []);
  if (materials.length > 0) {
    sections.push(makeElement("h3", text.materials), ...materials.map((name) => materialRow(name, null, null, chooseVoxelMaterial(presets, object.fields, name))));
  }
  if (from.painters !== null) {
    sections.push(makeElement("h3", text.paintedBy.title), ...(from.painters.length > 0 ? from.painters : [makeElement("p", text.paintedBy.none, "muted")]));
  }
  return sections;
}

function showDetails(object: SceneObject | null): void {
  details.replaceChildren();
  if (object === null) {
    details.append(makeElement("p", text.nothingSelected, "muted"));
    if (currentMode === "scene") {
      details.append(...sceneMaterials(viewMaterialPieces()));
    }
    return;
  }
  const boxNumber = boxNumbers.get(object);
  details.append(makeElement("h2", boxNumber === undefined ? object.label : `#${boxNumber} · ${object.label}`));

  if (object.addedByPatch) {
    details.append(makeElement("div", text.addedByMod, "added"));
  }
  if (object.isEraser) {
    details.append(makeElement("p", text.eraser, "muted"));
  }
  if (object.carvedBy.length > 0) {
    details.append(makeElement("p", text.carvedBy(object.carvedBy.length), "muted"));
  }
  const facts = makeElement("dl");
  const rows: [string, string][] = [
    [text.className, object.className],
    [text.unit, object.unitName],
    [text.list, object.list],
    ["Id", object.id],
    [text.position, vectorText(object.position)],
    [text.rotation, vectorText(object.rotation)],
    [text.scale, vectorText(object.scale)],
  ];
  if (toolGroups.has(object)) {
    rows.unshift([text.role, text.toolRoles[terrainToolRole(object)]]);
  }
  if (object.pieceGeometry !== null) {
    rows.push([text.piece, object.pieceGeometry]);
    const problem = pieceProblems.get(object.pieceGeometry);
    if (problem !== undefined && problem !== null) {
      rows.push([text.pieceProblem, problem]);
    }
  }
  for (const [term, value] of rows) {
    facts.append(makeElement("dt", term), makeElement("dd", value));
  }
  details.append(facts);
  details.append(...elementSections(object, { presets: materialPresets, stage: current?.stage ?? "", scenario: current?.scenario ?? 1, painters: viewPainters(object), pieceMaterials: true }, (index) => showChangeOutput(object, index)));
  if (object.className.startsWith("Npc")) {
    details.append(poseSection(object.unitName, object.fields));
  }
  details.append(makeElement("h3", text.links));
  if (object.links.length === 0) {
    details.append(makeElement("div", text.noLinks, "muted"));
  }
  for (const link of object.links) {
    const verb = link.linkType === "Write" ? text.turnsOn : link.linkType === "Read" ? text.uses : "→";
    const target = objectsById.get(link.targetId);
    if (link.targetKind === "object" && target !== undefined) {
      details.append(objectLink(target, `${link.name} ${verb} `));
      continue;
    }
    const entry = link.targetKind === "switch" ? switchesById.get(link.targetId) : undefined;
    const savedMark = entry?.saved === true ? ` (${text.saved})` : "";
    details.append(makeElement("div", `${link.name} ${verb} « ${link.targetLabel} »${savedMark}`));
    if (entry !== undefined) {
      details.append(switchBlock(entry, object.id));
    }
  }
  const all = makeElement("details");
  all.append(makeElement("summary", text.fields), makeElement("pre", JSON.stringify(object.fields, null, 1)));
  details.append(makeElement("h3", ""), all);
}

/**
 * Selects an element (null: nothing). `focus` also goes to it; `showProperties` opens the Properties tab of the info
 * window, except for a click in the list, which stays on the list.
 */
function select(clicked: SceneObject | null, focus = false, showProperties = true, add = false): void {
  // Shift: the element joins the selection (or leaves it when it is in already); the last one chosen is shown.
  selectAll(selectionAfter(selection, clicked, add), focus, showProperties);
}

/** Makes `next` the selection (the last one is shown): a click's, or a selection box's. */
function selectAll(next: SceneObject[], focus = false, showProperties = true): void {
  if (slice.isSelected) {
    leaveSlice();
  }
  const object = next.at(-1) ?? null;
  if (object !== null) {
    const mode = modeOfObject.get(object);
    if (mode !== undefined && !belongsTo(object, currentMode)) {
      setMode(mode);
    }
  }
  highlightResults(selection, next);
  selection = next;
  selected = object;
  updateIsolateButton();
  updateTools();
  if (object !== null && showProperties) {
    setInfoTab("properties");
  }
  clearGroup(linkGroup);
  showLinkLegend(new Set());
  clearGroup(selectionGroup);
  selectedMarker = null;
  instanceProxies.clear();
  outlinePass.selectedObjects = next.flatMap((member) => outlineTargets(member));
  // The outline is red for the mod's elements, blue-violet for the original level's.
  const outlineColor = object !== null && isModded(object) ? MOD_COLOR : ORIGINAL_COLOR;
  outlinePass.visibleEdgeColor.setHex(outlineColor);
  outlinePass.hiddenEdgeColor.setHex(outlineColor);
  for (const [material, { look, mode }] of lookOfMaterial) {
    applyLook(material, look, mode);
  }
  showDetails(object);
  updateLabels();
  if (object === null) {
    return;
  }
  // The selection: its outline (above), lines to what it is linked to, and its box (to go to it).
  const box = new THREE.Box3();
  const toolGroup = toolGroups.get(object);
  if (toolGroup !== undefined) {
    box.setFromObject(toolGroup);
  }
  for (const [target, shown] of pickTargets) {
    if (shown === object) {
      box.expandByObject(target);
    }
  }
  for (const { proxy } of instanceProxies.get(object) ?? []) {
    box.expandByObject(proxy);
  }
  if (box.isEmpty()) {
    box.setFromCenterAndSize(centerOf(object).add(new THREE.Vector3(0, MARKER_SIZE / 2, 0)), new THREE.Vector3(3, 3, 3));
  }
  const drawnKinds = new Set<LinkLineKind>();
  for (const link of object.links) {
    const target = objectsById.get(link.targetId);
    if (target !== undefined) {
      drawLink(object, target, LINK_COLORS.Normal);
      drawnKinds.add("Normal");
    }
    const entry = switchesById.get(link.targetId);
    if (entry === undefined) {
      continue;
    }
    for (const id of [...entry.writers, ...entry.readers]) {
      const other = objectsById.get(id);
      if (other !== undefined && other !== object) {
        drawLink(object, other, link.linkType === "Write" ? LINK_COLORS.Write : LINK_COLORS.Read);
        drawnKinds.add(link.linkType === "Write" ? "Write" : "Read");
      }
    }
  }
  showLinkLegend(drawnKinds);
  // Only a double click moves the camera (selecting leaves it where it is, as in Create).
  if (focus) {
    goCloseTo(box);
  }
}

/** Comes close to a box (a double click, in View and in Create), the camera keeping its direction. */
function goCloseTo(box: THREE.Box3): void {
  if (box.isEmpty()) {
    return;
  }
  leaveSeeThrough();
  const center = box.getCenter(new THREE.Vector3());
  const distance = Math.max(25, box.getSize(new THREE.Vector3()).length() * 1.5);
  const direction = camera.position.clone().sub(controls.target).normalize();
  controls.target.copy(center);
  camera.position.copy(center).add(direction.multiplyScalar(distance));
  requestRender();
}

/**
 * "Isolate" (a toggle of the tool bar, in every mode): only the selected elements stay drawn (Shift+click selects
 * several), the rest of the map (all modes, the links, the other tags) is hidden until the toggle is turned off or
 * another map opens.
 */
let isolated: ReadonlySet<SceneObject> | null = null;
const hiddenByIsolation: THREE.Object3D[] = [];

/** Whether a drawing (a piece's group, a tool) shows one of these elements. */
function shows(node: THREE.Object3D, objects: ReadonlySet<SceneObject>): boolean {
  for (const object of objects) {
    if (toolGroups.get(object) === node) {
      return true;
    }
  }
  let found = false;
  node.traverse((child) => {
    const shown = pickTargets.get(child);
    found ||= shown !== undefined && objects.has(shown);
  });
  return found;
}

function setIsolated(objects: ReadonlySet<SceneObject> | null): void {
  for (const node of hiddenByIsolation) {
    node.visible = !hiddenBySublayer.includes(node);
  }
  hiddenByIsolation.length = 0;
  const object = objects !== null && objects.size > 0 ? objects : null;
  linkGroup.visible = object === null;
  // The lines are hidden while isolating: their legend too.
  linkLegend.hidden = object !== null || linkLegend.childElementCount === 0;
  isolated = object;
  updateIsolateButton();
  if (object !== null) {
    for (const group of Object.values(modeGroups)) {
      for (const child of group.children) {
        // Markers share one drawing per colour: the others are shrunk to nothing instead (resizeMarkers).
        if (child instanceof THREE.InstancedMesh && (markerObjects.has(child) || modelInstances.has(child) || child.userData["isVeil"] === true)) {
          continue;
        }
        if (child.visible && !shows(child, object)) {
          child.visible = false;
          hiddenByIsolation.push(child);
        }
      }
    }
  }
  for (const object of instanceSlots.keys()) {
    placeInstancesOf(object, false);
  }
  refreshInstanceBounds(modelInstances.keys());
  resizeMarkers();
  updateLabels();
}

/** The isolate toggle: pressed while isolating; usable while something is selected. */
function updateIsolateButton(): void {
  const on = environment === "create" ? isolatedCopies !== null : isolated !== null;
  isolateButton.classList.toggle("pressed", on);
  isolateButton.disabled = !on && (environment === "create" ? copySelection.length === 0 : selection.length === 0);
  isolateButton.title = on ? text.tools.showAll : text.tools.isolate;
}
isolateButton.addEventListener("click", () => {
  if (environment === "create") {
    isolatedCopies = isolatedCopies !== null ? null : new Set(copySelection);
    applyCopyIsolation();
  } else {
    setIsolated(isolated !== null ? null : new Set(selection));
  }
});

/**
 * Create's "Isolate", as View's: only the selected copies (and tunnels) stay drawn; the other copies, their baked
 * terrain and the game world under them are hidden until the toggle is turned off. Applied again each time the
 * copies are drawn again or the mode changes (`showCreateModes`).
 */
let isolatedCopies: ReadonlySet<string> | null = null;
const hiddenByCopyIsolation: THREE.Object3D[] = [];

function applyCopyIsolation(): void {
  restoreCopyIsolation();
  hideForCopyIsolation();
}

function restoreCopyIsolation(): void {
  for (const node of hiddenByCopyIsolation) {
    node.visible = true;
  }
  hiddenByCopyIsolation.length = 0;
}

function hideForCopyIsolation(): void {
  const kept = isolatedCopies;
  if (kept !== null && environment === "create") {
    const idOf = (name: string): string | null => /^(?:placement|tunnel|tube)-(.+)$/.exec(name)?.[1] ?? null;
    const others = [...creatorScene.group.children, ...previewGroup.children].filter((node) => {
      const id = idOf(node.name);
      return id !== null && !kept.has(id);
    });
    for (const node of [...others, ...Object.values(modeGroups).flatMap((group) => group.children)]) {
      if (node.visible) {
        node.visible = false;
        hiddenByCopyIsolation.push(node);
      }
    }
  }
  updateIsolateButton();
  requestRender();
}

/** Whether a drawing is drawn (it and all its parents visible): hidden ones cannot be clicked. */
/** What the raycaster (aimed) hits first in the view: Create's copies and the map, or the current mode's drawings. */
function viewHit(): THREE.Intersection | undefined {
  if (environment === "create") {
    return createHit();
  }
  return raycaster.intersectObject(modeGroups[currentMode], true).find((hit) => !cutAway(hit) && isDrawn(hit.object) && shownInView(hit.object));
}

/** The depth of a hit along the view (metres), or null. */
function depthOf(hit: THREE.Intersection | undefined): number | null {
  return hit === undefined ? null : new THREE.Vector3().subVectors(hit.point, camera.position).dot(camera.getWorldDirection(new THREE.Vector3()));
}

/** Puts the point the camera turns around straight ahead at `depth` (the camera does not move). */
function setOrbitDepth(depth: number): void {
  controls.target.copy(camera.position).addScaledVector(camera.getWorldDirection(new THREE.Vector3()), depth);
}

/**
 * When a zoom starts (no wheel for a moment), the point turned around goes at the depth of what is under the cursor
 * (editor/viewer/orbitDepth.ts): the wheel zooms toward it at its pace, and never gets stuck on a point at the camera.
 */
const WHEEL_GESTURE_MILLISECONDS = 300;
let lastWheel = 0;
renderer.domElement.addEventListener(
  "wheel",
  (event) => {
    const now = performance.now();
    const starts = now - lastWheel > WHEEL_GESTURE_MILLISECONDS;
    lastWheel = now;
    if (!starts || firstPerson.isActive || !controls.enabled) {
      return;
    }
    aim(event);
    const bounds = new THREE.Box3().setFromObject(environment === "create" ? creatorScene.group : modeGroups[currentMode]);
    if (environment === "create" && gameLayerShown()) {
      bounds.union(new THREE.Box3().setFromObject(modeGroups.scene));
    }
    const outside = !bounds.isEmpty() && !bounds.containsPoint(camera.position);
    const middle = outside ? new THREE.Vector3().subVectors(bounds.getCenter(new THREE.Vector3()), camera.position).dot(camera.getWorldDirection(new THREE.Vector3())) : null;
    setOrbitDepth(orbitDepth(camera.position.distanceTo(controls.target), depthOf(viewHit()), middle));
  },
  // Before the controls' own wheel listener (same element: capture listeners come first).
  { capture: true, passive: true },
);

function isDrawn(node: THREE.Object3D): boolean {
  for (let current: THREE.Object3D | null = node; current !== null; current = current.parent) {
    if (!current.visible) {
      return false;
    }
  }
  return true;
}

// ---------- picking (only the current mode) and the position under the mouse ----------

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pressedAt: { x: number; y: number } | null = null;

function aim(event: MouseEvent): void {
  const bounds = renderer.domElement.getBoundingClientRect();
  pointer.set(((event.clientX - bounds.left) / bounds.width) * 2 - 1, -((event.clientY - bounds.top) / bounds.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
}

function pick(event: MouseEvent): SceneObject | null {
  const found = pickAny(event);
  return found === MODIFIER_TERRAIN ? null : found;
}

/** What a click hits first in the current mode: an element, the shapes' terrain (scene mode), or nothing. */
function pickAny(event: MouseEvent): SceneObject | typeof MODIFIER_TERRAIN | null {
  aim(event);
  for (const hit of raycaster.intersectObject(modeGroups[currentMode], true)) {
    if (cutAway(hit) || !isDrawn(hit.object) || !shownInView(hit.object)) {
      continue;
    }
    if (modifierTerrainShown && writeSolidMeshes.has(hit.object)) {
      return MODIFIER_TERRAIN;
    }
    if (hit.object instanceof THREE.InstancedMesh) {
      const members = markerObjects.get(hit.object) ?? modelInstances.get(hit.object);
      const found = hit.instanceId === undefined ? undefined : members?.[hit.instanceId];
      if (found !== undefined && (skyShown || !isDistantView(found))) {
        return found;
      }
      continue;
    }
    const found = pickTargets.get(hit.object);
    if (found !== undefined && (skyShown || !isDistantView(found))) {
      return found;
    }
  }
  return null;
}

/** Whether the last press was on a handle of the slice (then it is not a click on the scene). */
let pressedOnHandle = false;
renderer.domElement.addEventListener("pointerdown", (event) => {
  pressedAt = { x: event.clientX, y: event.clientY };
  pressedOnHandle =
    slice.isHandling || elementHandles.dragging || elementHandles.axis !== null || copyHandles.dragging || copyHandles.axis !== null || gripDrag !== null;
});
renderer.domElement.addEventListener("pointerup", (event) => {
  if (event.button === 2 && pressedAt !== null && Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y) <= 4) {
    // Create's right-click menu deletes the copy under the mouse; View's captures elements.
    if (environment === "create") {
      openCreateContextMenu(event);
      return;
    }
    openContextMenu(event);
    return;
  }
  if (event.button !== 0 || pressedAt === null || Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y) > 4) {
    return;
  }
  // While visiting in first person, a click only takes the pointer back.
  if (pressedOnHandle || firstPerson.isActive) {
    return;
  }
  if (environment === "create") {
    if (armedAsset !== null) {
      placeAt3d(event);
    } else {
      const hit = copyAt(event);
      selectClickedCopy(hit?.id ?? null, event.shiftKey, hit?.box);
    }
    return;
  }
  const found = pickAny(event);
  if (found === MODIFIER_TERRAIN) {
    selectModifierTerrain();
  } else {
    select(found, false, true, event.shiftKey);
  }
});
renderer.domElement.addEventListener("dblclick", (event) => {
  if (environment === "create") {
    const hit = armedAsset === null ? copyAt(event) : null;
    if (hit !== null) {
      focusCopy(hit.id);
    }
    return;
  }
  const found = pick(event);
  if (found !== null) {
    select(found, true);
  }
});

// ---------- the selection box (the Select tool, View and Create alike: editor/viewer/boxSelection.ts) ----------

/**
 * A drag of the left button that starts on an empty place of the view (nothing of the mode there in View, no copy in
 * Create) draws a rectangle instead of turning or moving the view; every element entirely inside it is selected, and
 * with Shift it joins the selection. A drag that starts on an element turns or moves the view, as before. Escape
 * cancels the box.
 */
let boxDrag: { readonly start: ScreenPoint; end: ScreenPoint; readonly pointerId: number } | null = null;
const selectionBox = makeElement("div", "", "selection-box");
selectionBox.hidden = true;
document.body.append(selectionBox);

/** The 8 corners of a box, as seen on the screen (client pixels). */
function screenCorners(box: THREE.Box3): ScreenCorner[] {
  const bounds = renderer.domElement.getBoundingClientRect();
  const corners: ScreenCorner[] = [];
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        const world = new THREE.Vector3(x, y, z);
        const inFront = world.clone().applyMatrix4(camera.matrixWorldInverse).z < 0;
        const seen = world.project(camera);
        corners.push({ x: bounds.left + ((seen.x + 1) / 2) * bounds.width, y: bounds.top + ((1 - seen.y) / 2) * bounds.height, inFront });
      }
    }
  }
  return corners;
}

/** View: the box of each element of the current mode that is drawn and could be clicked (its drawings together). */
function viewElementBoxes(): Map<SceneObject, THREE.Box3> {
  const boxes = new Map<SceneObject, THREE.Box3>();
  const grow = (object: SceneObject, box: THREE.Box3): void => {
    if (!skyShown && isDistantView(object)) {
      return;
    }
    const known = boxes.get(object);
    if (known === undefined) {
      boxes.set(object, box.clone());
    } else {
      known.union(box);
    }
  };
  modeGroups[currentMode].updateMatrixWorld(true);
  modeGroups[currentMode].traverse((node) => {
    if (!isDrawn(node) || !shownInView(node) || writeSolidMeshes.has(node as THREE.Mesh)) {
      return;
    }
    if (node instanceof THREE.InstancedMesh) {
      const members = markerObjects.get(node) ?? modelInstances.get(node);
      if (members === undefined) {
        return;
      }
      node.geometry.computeBoundingBox();
      const shape = node.geometry.boundingBox;
      if (shape === null) {
        return;
      }
      const instance = new THREE.Matrix4();
      members.forEach((member, index) => {
        node.getMatrixAt(index, instance);
        grow(member, shape.clone().applyMatrix4(instance.premultiply(node.matrixWorld)));
      });
      return;
    }
    const found = pickTargets.get(node);
    if (found !== undefined) {
      const box = new THREE.Box3().setFromObject(node);
      if (!box.isEmpty()) {
        grow(found, box);
      }
    }
  });
  return boxes;
}

/** Create: the box of each copy and tunnel of the mod that is drawn. */
function createCopyBoxes(): Map<string, THREE.Box3> {
  const boxes = new Map<string, THREE.Box3>();
  if (modDocument === null) {
    return boxes;
  }
  const ids: string[] = [...modDocument.placements.map((placement) => placement.id), ...(modDocument.kind === "sublayer" ? ["arrival", "exit"] : [])];
  for (const id of ids) {
    const drawings = isTunnel(id)
      ? [creatorScene.group.getObjectByName(`tunnel-${id}`), creatorScene.group.getObjectByName(`tube-${id}`)]
      : [creatorScene.group.getObjectByName(`placement-${id}`), previewGroup.getObjectByName(`placement-${id}`)];
    const box = new THREE.Box3();
    for (const drawn of drawings) {
      if (drawn !== undefined && isDrawn(drawn) && shownInView(drawn)) {
        drawn.updateMatrixWorld(true);
        box.expandByObject(drawn);
      }
    }
    if (!box.isEmpty()) {
      boxes.set(id, box);
    }
  }
  return boxes;
}

/**
 * True when a press of the left button starts a selection box: Ctrl held (a plain drag turns the
 * view, wherever it starts), the Select tool, anywhere in the view (on an element too).
 */
function startsSelectionBox(event: PointerEvent): boolean {
  if (event.button !== 0 || !(event.ctrlKey || event.metaKey) || currentTool !== "select" || firstPerson.isActive || gripDrag !== null || !controls.enabled) {
    return false;
  }
  if (slice.isHandling || elementHandles.dragging || elementHandles.axis !== null || copyHandles.dragging || copyHandles.axis !== null) {
    return false;
  }
  return environment !== "create" || armedAsset === null;
}

function showSelectionBox(drag: { readonly start: ScreenPoint; readonly end: ScreenPoint }): void {
  const rect = rectBetween(drag.start, drag.end);
  selectionBox.hidden = !isBoxDrag(drag.start, drag.end);
  selectionBox.style.left = `${rect.left}px`;
  selectionBox.style.top = `${rect.top}px`;
  selectionBox.style.width = `${rect.right - rect.left}px`;
  selectionBox.style.height = `${rect.bottom - rect.top}px`;
}

function endSelectionBox(): void {
  boxDrag = null;
  selectionBox.hidden = true;
  controls.enabled = true;
}

renderer.domElement.addEventListener(
  "pointerdown",
  (event) => {
    if (boxDrag !== null || !startsSelectionBox(event)) {
      return;
    }
    boxDrag = { start: { x: event.clientX, y: event.clientY }, end: { x: event.clientX, y: event.clientY }, pointerId: event.pointerId };
    // The camera stays still while the box is drawn (this listener runs before the camera's: it captures).
    controls.enabled = false;
    renderer.domElement.setPointerCapture(event.pointerId);
  },
  { capture: true },
);
renderer.domElement.addEventListener("pointermove", (event) => {
  if (boxDrag === null || event.pointerId !== boxDrag.pointerId) {
    return;
  }
  boxDrag.end = { x: event.clientX, y: event.clientY };
  showSelectionBox(boxDrag);
});
renderer.domElement.addEventListener("pointerup", (event) => {
  if (boxDrag === null || event.pointerId !== boxDrag.pointerId) {
    return;
  }
  const drag = boxDrag;
  endSelectionBox();
  // A press that barely moved is a click: the click's own listener selects (Ctrl changes nothing there).
  if (!isBoxDrag(drag.start, { x: event.clientX, y: event.clientY })) {
    return;
  }
  const rect = rectBetween(drag.start, { x: event.clientX, y: event.clientY });
  if (environment === "create") {
    // A copy of a group caught brings its whole group.
    const mod = modDocument;
    const inside = [...createCopyBoxes()]
      .filter(([, box]) => entirelyInside(screenCorners(box), rect))
      .flatMap(([id]) => (mod === null || isTunnel(id) ? [id] : clickedCopies(mod, id)));
    selectCopies(selectionAfterBox(copySelection, inside, event.shiftKey));
  } else {
    const inside = [...viewElementBoxes()].filter(([, box]) => entirelyInside(screenCorners(box), rect)).map(([object]) => object);
    selectAll(selectionAfterBox(selection, inside, event.shiftKey));
  }
  requestRender();
});
renderer.domElement.addEventListener("pointercancel", () => {
  if (boxDrag !== null) {
    endSelectionBox();
  }
});
document.addEventListener(
  "keydown",
  (event) => {
    if (boxDrag !== null && event.key === "Escape") {
      event.stopPropagation();
      renderer.domElement.releasePointerCapture(boxDrag.pointerId);
      endSelectionBox();
    }
  },
  { capture: true },
);

/** The position under the mouse, on the terrain, once the mouse rests (the terrain has millions of triangles). */
let cursorTimer: number | undefined;
renderer.domElement.addEventListener("pointermove", (event) => {
  window.clearTimeout(cursorTimer);
  cursorTimer = window.setTimeout(() => {
    aim(event);
    const hit =
      environment === "create"
        ? createHit()
        : raycaster.intersectObject(modeGroups.scene, true).find((candidate) => pickTargets.has(candidate.object) && !cutAway(candidate));
    const round = (value: number): number => Math.round(value * 10) / 10;
    statusCursor.textContent = hit === undefined ? "" : text.cursor(round(hit.point.x), round(hit.point.y), round(hit.point.z));
  }, 120);
});

// ---------- capture: the right-click menu and the asset catalogue ----------

let catalogue: AssetCatalogue = EMPTY_CATALOGUE;
void api.catalogue().then(
  (stored) => {
    catalogue = stored;
    showCatalogue();
  },
  () => showCatalogue(),
);

/** The game's characters of the "NPCs" category read so far, in the category's order (editor/viewer/gameNpcList.ts). */
let gameNpcs: readonly CatalogueAsset[] = [];
/** "reading" while they are read, "read" once they are all there. */
let gameNpcsState: "unread" | "reading" | "read" = "unread";
cataloguePanel.setGameNpcs(gameNpcs, GAME_NPCS.length);

/**
 * Reads the characters of the "NPCs" category when it is opened: those kept on the user's PC at once; else from the
 * game, one by one (each card shows as soon as its character is read and drawn), then kept there.
 */
async function readGameNpcs(): Promise<void> {
  if (gameNpcsState !== "unread") {
    return;
  }
  gameNpcsState = "reading";
  try {
    gameNpcs = await api.keptGameNpcs();
    if (gameNpcs.length > 0) {
      gameNpcsState = "read";
      cataloguePanel.setGameNpcs(gameNpcs, gameNpcs.length);
      return;
    }
    for (const [index, { unit }] of GAME_NPCS.entries()) {
      statusText.textContent = text.gameNpcs.reading(index + 1, GAME_NPCS.length);
      const npc = await api.gameNpc(unit);
      if (npc !== null) {
        gameNpcs = [...gameNpcs, { ...npc.asset, picture: await gameNpcPicture(npc) }];
        cataloguePanel.setGameNpcs(gameNpcs, GAME_NPCS.length);
      }
    }
    gameNpcsState = "read";
    cataloguePanel.setGameNpcs(gameNpcs, gameNpcs.length);
    statusText.textContent = text.gameNpcs.ready(gameNpcs.length);
    await api.keepGameNpcs(gameNpcs);
  } catch (error: unknown) {
    statusText.textContent = errorText(error);
    if (gameNpcsState === "reading") {
      // Opening the category again starts it over.
      gameNpcsState = "unread";
    }
  }
}

/** A character's picture, in the game's materials: its model, a voxel NPC whole (null: nothing to draw). */
async function gameNpcPicture(npc: GameNpc): Promise<AssetPicture | null> {
  const parts: PicturePart[] = [];
  const matrix = new THREE.Matrix4();
  const { element, stage } = npc.asset;
  if (element.modelName !== null) {
    const object = capturedAsObject(element, { pieceGeometry: null, piecePrimitive: null, modelName: element.modelName, voxelNpc: npc.body !== null });
    const model = await modelOfObject(object, stage);
    for (const part of model.parts) {
      const look = partLookOf(part);
      const material = look.gameMaterial === null ? modelMaterialOf(look, object, "scene", true) : await pictureMaterial(look.gameMaterial);
      // Its textures are put on the material as they load: the picture waits for them.
      await Promise.all([look.colorTexture === null ? null : loadTexture(look.colorTexture), look.opacityTexture === null ? null : loadDataTexture(look.opacityTexture)]);
      parts.push({ geometry: modelPartGeometry(part), material, matrix, lines: false });
    }
  }
  const picture = turnaroundPicture(renderer, parts);
  parts.forEach((part) => part.geometry.dispose());
  return picture;
}

/** A terrain material of the game for a picture: its own texture laid on the voxels, plain (the view's look left out). */
async function pictureMaterial(gameMaterial: string): Promise<THREE.Material> {
  await texturedMaterialLooks.get(texturedMaterial(gameMaterial, false));
  // Asked again: glass is made anew once its look is read.
  return texturedMaterial(gameMaterial, false);
}

/** Whether a material is one of the mod's veils (left out of the pictures). */
function isVeil(material: THREE.Material | THREE.Material[]): boolean {
  const veils = new Set<THREE.Material>([...Object.values(veilMaterials.mod), ...Object.values(veilMaterials.original)]);
  return Array.isArray(material) ? material.some((part) => veils.has(part)) : veils.has(material);
}

/**
 * The same drawings for the AI's eyes: models and terrain pieces in their game textures, also while the view shows plain
 * colours (grey, a model's picture says little); the rest stays as the view shows it.
 */
async function texturedPartsOf(object: SceneObject): Promise<PicturePart[]> {
  const meshes = new Map<PicturePart, THREE.Mesh>();
  return await Promise.all(
    picturePartsOf(object, meshes).map(async (part) => {
      const mesh = meshes.get(part);
      return mesh === undefined ? part : { ...part, material: await texturedLookOf(mesh, object, modeOfObject.get(object) ?? "scene") };
    }),
  );
}

/** A drawing's material in its game textures, once they are read (its own when it has none: a box, a marker). */
async function texturedLookOf(mesh: THREE.Mesh, object: SceneObject | undefined, mode: EditMode): Promise<THREE.Material | THREE.Material[]> {
  const look = object === undefined ? undefined : (mesh.userData["look"] as ModelPartLook | undefined);
  if (look === undefined && mesh.userData["colorMaterial"] === undefined) {
    return mesh.material;
  }
  const material = look === undefined || object === undefined ? texturedMaterialOf(mesh) : modelMaterialOf(look, object, mode, true);
  // Its textures are put on the material as they load: the picture waits for them.
  await Promise.all([
    texturedMaterialLooks.get(material),
    look?.colorTexture == null ? null : loadTexture(look.colorTexture),
    look?.opacityTexture == null ? null : loadDataTexture(look.opacityTexture),
  ]);
  return material;
}

/**
 * A group's picture, as the game would show it, alone: its Write blocks and copied pieces baked as Bake does (a baked
 * group is one piece), its other copies as Create draws them; what the game does not draw is left out (null: nothing left).
 */
async function buildPicture(build: Build): Promise<AssetPicture | null> {
  const parts: PicturePart[] = [];
  const jobs = previewJobs(build.placements, previewAssetOf, build.models);
  const terrain = new Set(jobs.map((job) => job.placementId));
  const made: THREE.BufferGeometry[] = [];
  for (const [index, { materials }] of (jobs.length === 0 ? [] : await api.terrainPreview(jobs)).entries()) {
    const job = jobs[index];
    const placement = build.placements.find((candidate) => candidate.id === job?.placementId);
    const look = job === undefined || placement === undefined ? null : await bakedLookOf(job, placement);
    if (job === undefined || look === null) {
      continue;
    }
    const holder = new THREE.Group();
    placeCopy(holder, job.placement);
    holder.updateMatrixWorld(true);
    for (const material of materials) {
      const geometry = bakedGeometry(material);
      made.push(geometry);
      const gameMaterial = chooseVoxelMaterial(look.presets, look.object.fields, material.name);
      parts.push({ geometry, material: gameMaterial === null ? pieceMaterial(material.name, false, "scene") : await pictureMaterial(gameMaterial), matrix: holder.matrixWorld, lines: false });
    }
  }
  const left = new Set(creatorScene.editorOnly());
  const meshes: THREE.Mesh[] = [];
  const take = (node: THREE.Object3D): void => {
    if (left.has(node)) {
      return;
    }
    if (node instanceof THREE.Mesh && !isVeil(node.material)) {
      meshes.push(node);
    }
    node.children.forEach(take);
  };
  for (const placement of build.placements) {
    const drawing = creatorScene.group.getObjectByName(`placement-${placement.id}`);
    // The Erase and Dig blocks show by what they cut; box A and box B of a Recycle are no matter.
    if (drawing !== undefined && !terrain.has(placement.id) && !isVoxelSolid(placement) && !isRecyclePair(placement)) {
      drawing.updateMatrixWorld(true);
      take(drawing);
    }
  }
  for (const mesh of meshes) {
    parts.push({ geometry: mesh.geometry, material: await texturedLookOf(mesh, mesh.userData["object"] as SceneObject | undefined, "scene"), matrix: mesh.matrixWorld.clone(), lines: false });
  }
  try {
    return turnaroundPicture(renderer, parts);
  } finally {
    made.forEach((geometry) => geometry.dispose());
    requestRender();
  }
}

/** The user's own builds (editor/viewer/myBuilds.ts), kept beside the catalogue. */
let builds: readonly Build[] = [];
void api.builds().then(
  (stored) => {
    builds = stored;
    showCatalogue();
  },
  (error: unknown) => {
    statusText.textContent = errorText(error);
  },
);

/** Keeps a group of the mod in the catalogue ("My builds"), with its picture: a new card, answered as it is kept. */
async function addBuild(build: Build): Promise<Build> {
  statusText.textContent = text.myBuilds.adding(build.name);
  let picture: AssetPicture | null = null;
  let done = text.myBuilds.added(build.name);
  try {
    picture = await buildPicture(build);
  } catch (error: unknown) {
    // The build is worth keeping without its picture (its card then shows an icon).
    done = text.myBuilds.noPicture(build.name, errorText(error));
  }
  builds = await api.saveBuilds(withBuild(builds, { ...build, picture }));
  showCatalogue();
  statusText.textContent = done;
  const added = builds.at(-1);
  if (added === undefined) {
    throw new Error("The build could not be kept.");
  }
  return added;
}

/** The menu's "Add to catalogue" of a whole group. */
async function addGroupToCatalogue(group: string): Promise<void> {
  const build = modDocument === null ? null : buildOfGroup(modDocument, group, new Date().toISOString());
  if (build === null) {
    return;
  }
  try {
    await addBuild(build);
  } catch (error: unknown) {
    statusText.textContent = errorText(error);
  }
}

/**
 * The drawings of an element, as they stand in the view, for its picture (its model, its piece, its box, its marker);
 * `meshes` gets the mesh each one comes from.
 */
function picturePartsOf(object: SceneObject, meshes = new Map<PicturePart, THREE.Mesh>()): PicturePart[] {
  const parts: PicturePart[] = [];
  const take = (node: THREE.Object3D): void => {
    if (!(node instanceof THREE.Mesh || node instanceof THREE.LineSegments) || node instanceof THREE.InstancedMesh) {
      return;
    }
    const material: THREE.Material | THREE.Material[] = node.material;
    const hidden = Array.isArray(material) ? material.every((part) => !part.visible || !part.colorWrite) : !material.visible || !material.colorWrite;
    if (hidden || isVeil(material) || node.userData["isVeil"] === true) {
      return;
    }
    const part = { geometry: node.geometry, material, matrix: node.matrixWorld.clone(), lines: node instanceof THREE.LineSegments };
    parts.push(part);
    if (node instanceof THREE.Mesh) {
      meshes.set(part, node);
    }
  };
  const drawing = placedDrawings.get(object) ?? toolGroups.get(object);
  if (drawing !== undefined) {
    drawing.updateMatrixWorld(true);
    drawing.traverse(take);
  } else {
    for (const [target, shown] of pickTargets) {
      if (shown === object) {
        target.updateMatrixWorld(true);
        take(target);
      }
    }
  }
  for (const { mesh, index } of instanceSlots.get(object) ?? []) {
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(index, matrix);
    mesh.updateMatrixWorld(true);
    const part = { geometry: mesh.geometry, material: mesh.material, matrix: matrix.premultiply(mesh.matrixWorld), lines: false };
    parts.push(part);
    meshes.set(part, mesh);
  }
  for (const [markers, members] of markerObjects) {
    const index = members.indexOf(object);
    if (index >= 0) {
      const matrix = new THREE.Matrix4();
      markers.getMatrixAt(index, matrix);
      markers.updateMatrixWorld(true);
      parts.push({ geometry: markers.geometry, material: markers.material, matrix: matrix.premultiply(markers.matrixWorld), lines: false });
    }
  }
  return parts;
}

/**
 * Captures elements into the catalogue, with their dependencies or alone, with their pictures, and keeps it. Several
 * elements make one asset, a group (an object of several pieces); one element makes its own asset.
 */
async function captureObjects(objects: readonly SceneObject[], withDependencies: boolean): Promise<void> {
  if (current === null || objects.length === 0) {
    return;
  }
  try {
    await captureNow(current, objects, withDependencies);
  } catch (error: unknown) {
    statusText.textContent = text.captureFailed(errorText(error));
  }
}

/** The capture itself, with what it made (the user's menu and the AI's capture_elements); it throws what goes wrong. */
async function captureNow(
  scene: SceneData,
  objects: readonly SceneObject[],
  withDependencies: boolean,
  partsOf: (object: SceneObject) => PicturePart[] | Promise<PicturePart[]> = (object) => picturePartsOf(object),
): Promise<readonly CatalogueAsset[]> {
  statusText.textContent = text.capturing;
  try {
    const capturedAt = new Date().toISOString();
    const captured =
      objects.length > 1
        ? [captureGroup(objects, objectsById, scene.stage, scene.scenario, capturedAt, withDependencies)]
        : captureAssets(objects, objectsById, scene.stage, scene.scenario, capturedAt, withDependencies);
    const assets = await Promise.all(
      captured.map(async (asset) => {
        const members = [asset.element, ...asset.parts].flatMap((element) => objectsById.get(element.id) ?? []);
        // What the elements and their dependencies need besides their links, and the placed ones as the map writes them.
        const owners = [
          ...[asset.element, ...asset.parts, ...asset.dependencies].map((element) => ({
            id: element.id,
            unitName: element.unitName,
            modelName: element.modelName,
            pieceGeometry: objectsById.get(element.id)?.pieceGeometry ?? null,
          })),
          ...asset.linkedTargets.map((target) => ({ id: target.id, unitName: target.unitName, modelName: null, pieceGeometry: null })),
        ];
        const { resources, objects: written } = await api.captureResources(owners);
        return {
          ...asset,
          resources,
          objects: written,
          // A group's picture shows all its pieces together.
          picture: members.length === 0 ? null : turnaroundPicture(renderer, (await Promise.all(members.map(partsOf))).flat()),
        };
      }),
    );
    catalogue = await api.saveCatalogue(withAssets(catalogue, assets));
    showCatalogue();
    statusText.textContent = objects.length > 1 ? text.groupCaptured(objects.length) : text.captured(assets.length);
    return catalogue.assets.slice(-assets.length);
  } finally {
    requestRender();
  }
}

// For checks by developers (main process, BNZ_VIEWER_CAPTURE_CATALOGUE): captures the selected elements, as the menu's
// Capture does, and opens the catalogue.
(window as unknown as { bnzCaptureSelected: () => Promise<void> }).bnzCaptureSelected = async () => {
  await captureObjects([...selection], true);
  if (!cataloguePanel.isOpen) {
    catalogueButton.click();
  }
};

/** Removes an asset or a build from the catalogue (its card asked first) and keeps the catalogue. */
async function removeAsset(key: string): Promise<void> {
  if (armedAsset?.key === key && builds.some((build) => build.key === key)) {
    armAsset(null);
  }
  try {
    if (builds.some((build) => build.key === key)) {
      builds = await api.saveBuilds(withoutBuild(builds, key));
    } else {
      catalogue = await api.saveCatalogue(withoutAsset(catalogue, key));
    }
  } catch (error: unknown) {
    statusText.textContent = errorText(error);
  }
  showCatalogue();
}

/** The list a menu's line opens beside it ("Add to group…"). */
const contextSubmenu = makeElement("div", "", "popover context-menu");
contextSubmenu.setAttribute("role", "menu");
contextSubmenu.hidden = true;
document.body.append(contextSubmenu);

function closeContextMenu(): void {
  contextMenu.hidden = true;
  contextSubmenu.hidden = true;
}

/**
 * A right click (without a drag) on an element: it is selected unless it already is, then a menu at the mouse offers to
 * capture it (or, when it is one of several selected elements, the group they make, as one asset; the element clicked
 * comes first: its place is the group's).
 */
function openContextMenu(event: MouseEvent): void {
  closeContextMenu();
  if (firstPerson.isActive || pressedOnHandle) {
    return;
  }
  const found = pick(event);
  if (found === null) {
    return;
  }
  if (!selection.includes(found)) {
    select(found, false, true, false);
  }
  const chosen = [found, ...selection.filter((object) => object !== found)];
  // Greyed on a character of the game, or a selection holding one: the catalogue's NPCs category has them.
  const holdsNpc = chosen.some(isUncapturedNpc);
  // Two choices: the elements alone, or with what their links lead to.
  const choice = (label: string, withDependencies: boolean): HTMLButtonElement => {
    const button = document.createElement("button");
    button.className = "menu-item";
    button.disabled = holdsNpc;
    button.title = holdsNpc ? text.captureNpc : "";
    button.setAttribute("role", "menuitem");
    button.append(icon("add", 15), label);
    button.addEventListener("click", () => {
      closeContextMenu();
      void captureObjects(chosen, withDependencies);
    });
    return button;
  };
  contextMenu.replaceChildren(
    choice(chosen.length > 1 ? text.captureGroup(chosen.length) : text.capture, false),
    choice(chosen.length > 1 ? text.captureGroupWithDependencies(chosen.length) : text.captureWithDependencies, true),
  );
  contextMenu.hidden = false;
  // At the mouse, kept inside the window.
  const width = contextMenu.offsetWidth;
  const height = contextMenu.offsetHeight;
  contextMenu.style.left = `${Math.min(event.clientX, window.innerWidth - width - 4)}px`;
  contextMenu.style.top = `${Math.min(event.clientY, window.innerHeight - height - 4)}px`;
}

/**
 * Create: removes copies from the mod (not a sublayer's own tunnels, floor boxes nor intro camera, which it always has); they leave
 * the selection.
 */
function deleteCopies(ids: readonly string[]): void {
  const fixed = new Set(modDocument?.placements.filter(isFixedPlacement).map((placement) => placement.id));
  const copies = ids.filter((id) => !isTunnel(id) && !fixed.has(id));
  if (modDocument === null || copies.length === 0) {
    return;
  }
  // The list, made again, takes them out of the selection; the others stay selected.
  setModDocument(withoutPlacements(modDocument, copies));
  statusText.textContent = text.placementDeleted(copies.length, modDocument?.placements.length ?? 0);
}

/** The asset a copy places: its catalogue asset, or for an ungrouped copy its one element (editor/viewer/placementAsset.ts). */
function assetOfPlacement(placement: ModPlacement): CatalogueAsset | undefined {
  // The mod's own copy (the catalogue only keeps assets at hand).
  const asset = modDocument === null ? undefined : modAssetOf(modDocument, placement.assetKey);
  return asset === undefined ? undefined : placementAsset(asset, placement);
}

/** Turns a copy of a group into one copy per element, each where it was (the first element keeps the copy). */
function ungroupCopy(id: string): void {
  const placement = modDocument?.placements.find((candidate) => candidate.id === id);
  const asset = placement === undefined || modDocument === null ? undefined : modAssetOf(modDocument, placement.assetKey);
  if (modDocument === null || placement === undefined || asset === undefined || !canUngroup(asset, placement)) {
    return;
  }
  setModDocument(withPlacementUngrouped(modDocument, id, asset));
  selectCopy(id);
  statusText.textContent = text.placementUngrouped(asset.parts.length + 1);
}

/** Makes the copies named (and the whole groups they belong to) one new group, selected. */
function groupCopies(ids: readonly string[]): void {
  const problem = modDocument === null ? null : groupProblem(modDocument, ids);
  if (problem !== null) {
    statusText.textContent = bakeProblemWords(problem);
    return;
  }
  const made = modDocument === null ? null : withGroup(modDocument, ids);
  if (made === null) {
    return;
  }
  setModDocument(made.document);
  const members = groupMembers(made.document, made.name);
  selectCopies(members);
  statusText.textContent = text.copiesGrouped(made.name, members.length);
}

/** Adds copies to a group that exists, which is then selected whole. */
function addCopiesToGroup(ids: readonly string[], name: string): void {
  const mod = modDocument;
  if (mod === null) {
    return;
  }
  const joining = ids.filter((id) => mod.placements.some((placement) => placement.id === id && placement.group !== name));
  if (joining.length === 0) {
    return;
  }
  const problem = joinProblem(mod, joining, name);
  if (problem !== null) {
    statusText.textContent = bakeProblemWords(problem);
    return;
  }
  setModDocument(withAddedToGroup(mod, joining, name));
  selectCopies(groupMembers(modDocument ?? mod, name), false);
  statusText.textContent = text.addedToGroup(name, joining.length);
}

/** Why blocks cannot be baked together (or grouped), a material by its name in the game's palettes when they are read. */
function bakeProblemWords(problem: BakeProblem): string {
  return bakeProblemText(problem, ({ slot, palette }) => {
    const shown = palette ?? modPiecePalette();
    return (gamePalettes !== null && shown !== null ? materialOfSlot(gamePalettes, shown, slot) : null) ?? slot;
  });
}

/** "Bake together": the Write blocks named become one piece of the mod (a group, selected). */
function bakeBlocksTogether(ids: readonly string[]): void {
  const made = modDocument === null ? null : withBakedTogether(modDocument, ids);
  if (made === null) {
    return;
  }
  setModDocument(made.document);
  selectCopies(groupMembers(made.document, made.name));
  statusText.textContent = text.bakeTogether.done(made.name, made.blocks);
}

/** "Bake apart": each block of the group is a piece of its own again. */
function bakeBlocksApart(name: string): void {
  if (modDocument === null) {
    return;
  }
  const blocks = groupMembers(modDocument, name);
  const scripts = scriptsUsing(modDocument, name);
  const first = modDocument.placements.find((placement) => placement.id === blocks[0])?.label ?? "";
  setModDocument(withBakedApart(modDocument, name));
  statusText.textContent = `${text.bakeTogether.apartDone(name, blocks.length)}${scripts === 0 ? "" : text.bakeTogether.apartScripts(scripts, first)}`;
}

/** Asks a group's new name (another group's is refused), then names it so. */
function askGroupName(group: string): void {
  const mod = modDocument;
  if (mod === null) {
    return;
  }
  askName(
    (name) => {
      if (modDocument !== null && name !== group) {
        setModDocument(withGroupRenamed(modDocument, group, name));
        statusText.textContent = text.rename.done(group, name);
      }
    },
    {
      title: text.rename.group,
      action: text.rename.action,
      initial: group,
      taken: groupNames(mod).filter((name) => name !== group),
      takenHelp: text.rename.taken,
      placeholder: text.rename.groupName,
      maxLength: ELEMENT_NAME_MAX,
      clean: elementName,
    },
  );
}

/** Asks an element's new name, as the list, its tag and its Properties show it. */
function askElementName(placement: ModPlacement): void {
  const longest = isScriptBlock(placement) ? SCRIPT_NAME_MAX : ELEMENT_NAME_MAX;
  askName(
    (name) => {
      if (modDocument !== null && name !== placement.label) {
        setModDocument(withPlacementRenamed(modDocument, placement.id, name));
        statusText.textContent = text.rename.done(placement.label, name);
      }
    },
    {
      title: text.rename.element,
      action: text.rename.action,
      initial: placement.label,
      taken: [],
      placeholder: text.rename.elementName,
      maxLength: longest,
      clean: (typed) => elementName(typed, longest),
    },
  );
}

/** Ends a group: its copies stay where they are (and selected), each on its own. */
function ungroupCopies(name: string): void {
  if (modDocument === null) {
    return;
  }
  setModDocument(withoutGroup(modDocument, name));
  statusText.textContent = text.copiesUngrouped(name);
}

/** Create's clipboard: the copies Ctrl+C (or the menu's Copy) took, as they were then (pasted into any mod open). */
let copyClipboard: ModPlacement[] = [];
/** The assets of the copies in the clipboard (the mod's own copies): a paste into another mod brings them. */
let copyClipboardAssets: CatalogueAsset[] = [];
/** The pointer's last place over the view, for Ctrl+V (null: not over the view). */
let viewPointer: MouseEvent | null = null;
renderer.domElement.addEventListener("pointermove", (event) => {
  viewPointer = event;
});
renderer.domElement.addEventListener("pointerleave", () => {
  viewPointer = null;
});

/** Create: puts the copies named in the clipboard (not a sublayer's own tunnels, floor boxes, intro camera). */
function copyCopies(ids: readonly string[]): void {
  if (modDocument === null) {
    return;
  }
  const copied = copiedPlacements(modDocument, ids.filter((id) => !isTunnel(id)));
  if (copied.length === 0) {
    return;
  }
  copyClipboard = copied;
  const mod = modDocument;
  copyClipboardAssets = [...new Set(copied.map((placement) => placement.assetKey))].flatMap((key) => modAssetOf(mod, key) ?? []);
  statusText.textContent = text.copiesCopied(copied.length);
}

/**
 * Create: pastes the clipboard's copies (a group copied whole becomes a new group), selected. Under the pointer (`at`):
 * their middle across, their lowest place on what it points at (else on the height of the view's centre); without a
 * pointer, beside the copies they come from.
 */
function pasteCopies(at: MouseEvent | null): void {
  if (modDocument === null) {
    return;
  }
  if (copyClipboard.length === 0) {
    statusText.textContent = text.nothingToPaste;
    return;
  }
  const places = copyClipboard.map((placement) => placement.position);
  const middle: Vec3 = [
    places.reduce((sum, place) => sum + place[0], 0) / places.length,
    Math.min(...places.map((place) => place[1])),
    places.reduce((sum, place) => sum + place[2], 0) / places.length,
  ];
  let offset: Vec3 = [PASTE_STEP, 0, 0];
  if (at !== null) {
    aim(at);
    const point = createHit()?.point ?? raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -controls.target.y), new THREE.Vector3());
    if (point !== null) {
      offset = [point.x - middle[0], point.y - middle[1], point.z - middle[2]];
    }
  }
  pasteCopiesBy(offset);
}

/** Pastes the clipboard's copies moved by `offset` (selected). */
function pasteCopiesBy(offset: Vec3): string[] {
  if (modDocument === null) {
    return [];
  }
  const made = withClipboardPasted(modDocument, { placements: copyClipboard, assets: copyClipboardAssets }, offset);
  setModDocument(made.document);
  selectCopies(made.ids);
  statusText.textContent = text.copiesPasted(made.ids.length);
  return made.ids;
}

/**
 * Create: a right click (without a drag) on a copy selects it (with its group; a copy of the selection keeps the
 * selection), then a menu at the mouse offers to group the copies selected, to ungroup its group, to ungroup it when it
 * is a copy of a group asset, and to delete the selection.
 */
function openCreateContextMenu(event: MouseEvent): void {
  closeContextMenu();
  if (firstPerson.isActive || pressedOnHandle || modDocument === null) {
    return;
  }
  const found = copyAt(event);
  if (found === null || isTunnel(found.id)) {
    // Beside the copies: Paste only, when the clipboard holds some.
    if (found === null && copyClipboard.length > 0) {
      const paste = document.createElement("button");
      paste.className = "menu-item";
      paste.setAttribute("role", "menuitem");
      paste.append(icon("paste", 15), text.pasteCopies);
      paste.addEventListener("click", () => {
        closeContextMenu();
        pasteCopies(event);
      });
      contextMenu.replaceChildren(paste);
      contextMenu.hidden = false;
      contextMenu.style.left = `${Math.min(event.clientX, window.innerWidth - contextMenu.offsetWidth - 4)}px`;
      contextMenu.style.top = `${Math.min(event.clientY, window.innerHeight - contextMenu.offsetHeight - 4)}px`;
    }
    return;
  }
  openCopyMenu(found.id, event, event);
}

/**
 * A click on a copy, in the view, on its tag or on its row: a copy of a group selects the whole group (Shift: it joins
 * the selection, or leaves it); else the copy alone (null: nothing).
 */
function selectClickedCopy(id: string | null, add: boolean, box?: CopyPart): void {
  const members = id === null || modDocument === null || isTunnel(id) ? [] : clickedCopies(modDocument, id);
  if (members.length > 1) {
    selectCopies(selectionAfterGroup(copySelection, members, add));
  } else {
    selectCopy(id, true, box, add);
  }
}

/**
 * Create's menu of a copy (right click on it in the view, on its tag, or on its row in the list), at `at`: it selects
 * the copy first (with its group; a copy of the selection keeps the selection). Paste puts the clipboard under
 * `pasteAt` (null: beside the copies). Rename names what was clicked: `group` when the click is on a group's title; in
 * the view, the group when it is selected whole; else the copy.
 */
function openCopyMenu(id: string, at: { readonly clientX: number; readonly clientY: number }, pasteAt: MouseEvent | null, groupTitle: string | null = null): void {
  closeContextMenu();
  if (modDocument === null || isTunnel(id)) {
    return;
  }
  if (!copySelection.includes(id)) {
    selectCopies(clickedCopies(modDocument, id));
  }
  const mod = modDocument;
  const copies = copySelection.filter((candidate) => !isTunnel(candidate));
  const menuItem = (picture: IconName, label: string, act: () => void): HTMLButtonElement => {
    const item = document.createElement("button");
    item.className = "menu-item";
    item.setAttribute("role", "menuitem");
    item.append(icon(picture, 15), label);
    item.addEventListener("click", () => {
      closeContextMenu();
      act();
    });
    return item;
  };
  const button = menuItem("close", text.deleteCopy, () => deleteCopies(copies));
  const items: HTMLElement[] = [];
  const clicked = mod.placements.find((candidate) => candidate.id === id);
  const named = pasteAt === null ? groupTitle : groupOfSelection(mod, copies);
  if (named !== null) {
    items.push(menuItem("rename", text.rename.menu, () => askGroupName(named)));
  } else if (clicked !== undefined && !isFixedPlacement(clicked)) {
    items.push(menuItem("rename", text.rename.menu, () => askElementName(clicked)));
  }
  // Two Write blocks or more: they can be one piece (greyed, with why, when they cannot); one already is: apart again.
  const wholeGroup = groupOfSelection(mod, copies);
  if (wholeGroup !== null && bakedMembers(mod.placements, wholeGroup).length > 0) {
    const apart = menuItem("bakeApart", text.bakeTogether.apart, () => bakeBlocksApart(wholeGroup));
    apart.title = text.bakeTogether.apartHelp;
    items.push(apart);
  } else if (copies.filter((copy) => mod.placements.some((placement) => placement.id === copy && isVoxelSolid(placement) && voxelSolidOf(placement).effect === "write")).length >= 2) {
    const problem = bakeProblem(mod, copies);
    const together = menuItem("bakeTogether", problem === null ? text.bakeTogether.menuCount(bakeSelection(mod, copies).length) : text.bakeTogether.menu, () => bakeBlocksTogether(copies));
    together.disabled = problem !== null;
    together.title = problem === null ? text.bakeTogether.help : bakeProblemWords(problem);
    items.push(together);
    if (problem !== null && gamePalettes === null) {
      // The materials' names, once the palettes are read.
      void readGamePalettes().then(() => { together.title = bakeProblemWords(problem); }, () => undefined);
    }
  }
  // Several copies, not already one whole group: they can make a group.
  if (copies.length >= 2 && wholeGroup === null) {
    const problem = groupProblem(mod, copies);
    const item = menuItem("group", text.groupCopies(copies.length), () => groupCopies(copies));
    item.disabled = problem !== null;
    item.title = problem === null ? "" : bakeProblemWords(problem);
    items.push(item);
  }
  // The groups the copies are not all in already: they can join one.
  const others = groupNames(mod).filter((name) => copies.some((copy) => mod.placements.find((placement) => placement.id === copy)?.group !== name));
  if (others.length > 0) {
    items.push(groupListItem(copies, others));
  }
  const group = mod.placements.find((candidate) => candidate.id === id)?.group;
  if (group !== undefined && groupMembers(mod, group).length > 0) {
    items.push(menuItem("ungroup", text.ungroupCopies(group), () => ungroupCopies(group)));
  }
  const placement = mod.placements.find((candidate) => candidate.id === id);
  const groupAsset = placement === undefined ? undefined : modAssetOf(mod, placement.assetKey);
  if (placement !== undefined && canUngroup(groupAsset, placement)) {
    items.push(menuItem("ungroup", text.ungroupCopy, () => ungroupCopy(id)));
  }
  // A whole group can be kept, to be placed again (the user's builds; not what a sublayer has one of).
  if (wholeGroup !== null && buildOfGroup(mod, wholeGroup, "") !== null) {
    const add = menuItem("catalogue", text.myBuilds.add, () => void addGroupToCatalogue(wholeGroup));
    add.title = text.myBuilds.addHelp;
    items.push(add, makeElement("span", "", "menu-separator"));
  }
  items.push(menuItem("copy", text.copyCopies, () => copyCopies(copies)));
  if (copyClipboard.length > 0) {
    items.push(menuItem("paste", text.pasteCopies, () => pasteCopies(pasteAt)));
  }
  contextMenu.replaceChildren(...items, button);
  for (const item of contextMenu.children) {
    if (item.getAttribute("aria-haspopup") === null) {
      item.addEventListener("pointerenter", closeContextSubmenu);
    }
  }
  placeMenu(contextMenu, at.clientX, at.clientY);
}

/** A menu at a point, kept inside the window. */
function placeMenu(menu: HTMLElement, x: number, y: number): void {
  menu.hidden = false;
  menu.style.left = `${Math.max(4, Math.min(x, window.innerWidth - menu.offsetWidth - 4))}px`;
  menu.style.top = `${Math.max(4, Math.min(y, window.innerHeight - menu.offsetHeight - 4))}px`;
}

function closeContextSubmenu(): void {
  contextSubmenu.hidden = true;
  contextMenu.querySelector("[aria-haspopup]")?.classList.remove("pressed");
}

/** The menu's "Add to group…": it opens the list of the groups beside it; a click on one adds the copies to it. */
function groupListItem(copies: readonly string[], groups: readonly string[]): HTMLButtonElement {
  const item = makeElement("button", "", "menu-item");
  item.setAttribute("role", "menuitem");
  item.setAttribute("aria-haspopup", "menu");
  const arrow = icon("chevronRight", 14);
  arrow.classList.add("menu-item-arrow");
  item.append(icon("groupAdd", 15), makeElement("span", text.addToGroup, "menu-item-label"), arrow);
  const open = (): void => {
    item.classList.add("pressed");
    contextSubmenu.replaceChildren(
      ...groups.map((name) => {
        const line = makeElement("button", "", "menu-item");
        line.setAttribute("role", "menuitem");
        line.append(makeElement("span", name, "menu-item-label"));
        const problem = modDocument === null ? null : joinProblem(modDocument, copies, name);
        line.disabled = problem !== null;
        line.title = problem === null ? "" : bakeProblemWords(problem);
        line.addEventListener("click", () => {
          closeContextMenu();
          addCopiesToGroup(copies, name);
        });
        return line;
      }),
    );
    const bounds = item.getBoundingClientRect();
    placeMenu(contextSubmenu, bounds.right + 2, bounds.top - 4);
    // No room on the right: on the left of the menu.
    if (contextSubmenu.getBoundingClientRect().left < bounds.right) {
      placeMenu(contextSubmenu, contextMenu.getBoundingClientRect().left - contextSubmenu.offsetWidth - 2, bounds.top - 4);
    }
  };
  item.addEventListener("pointerenter", open);
  item.addEventListener("click", open);
  return item;
}

document.addEventListener("pointerdown", (event) => {
  if (!contextMenu.hidden && event.target instanceof Node && !contextMenu.contains(event.target) && !contextSubmenu.contains(event.target)) {
    closeContextMenu();
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeContextMenu();
    if (armedAsset !== null) {
      armAsset(null);
    } else if (seenThrough !== null) {
      leaveSeeThrough();
    } else if (environment === "create" && selectedCopy !== null) {
      selectCopy(null);
    }
  }
  // Create: Delete removes every selected copy (not a sublayer's own tunnels, which it always has), unless typing in a field.
  const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement;
  if (environment === "create" && event.key === "Delete" && !typing && modDocument !== null && copySelection.some((id) => !isTunnel(id))) {
    event.preventDefault();
    deleteCopies(copySelection);
  }
  // Create: Ctrl+C copies the selected copies, Ctrl+V pastes them under the mouse (a field being typed in keeps its own).
  const key = event.key.toLowerCase();
  if (environment === "create" && (event.ctrlKey || event.metaKey) && !typing && !event.shiftKey && !event.altKey && (key === "c" || key === "v") && modDocument !== null) {
    event.preventDefault();
    if (key === "c") {
      copyCopies(copySelection);
    } else {
      pasteCopies(viewPointer);
    }
  }
  // Create and Script: Ctrl+Z undoes, Ctrl+Y (or Ctrl+Shift+Z) redoes (a field being typed in keeps its own undo).
  if ((environment === "create" || environment === "script") && (event.ctrlKey || event.metaKey) && !typing && (key === "z" || key === "y")) {
    event.preventDefault();
    if (key === "y" || event.shiftKey) {
      redoEdit();
    } else {
      undoEdit();
    }
  }
});

// ---------- Create: a mod of its own, in its own scene ----------

/** The mod open in Create (null: none yet; "New" makes one). */
let modDocument: ModDocument | null = null;

/** The keys of the catalogue's assets the mod uses (their cards get the red dot). */
function usedAssetKeys(): Set<string> {
  return new Set(modDocument?.placements.map((placement) => placement.assetKey) ?? []);
}

function showCatalogue(): void {
  cataloguePanel.setModels(modelCards());
  cataloguePanel.setBuilds(builds);
  cataloguePanel.show(catalogue, usedAssetKeys());
}

/** The mod's imported models (the Import environment), as the catalogue's cards that place them. */
function modelCards(): BuiltInAsset[] {
  return (modDocument === null ? [] : modelsOf(modDocument)).map((model) => ({
    builtIn: true,
    key: modelKey(model.id),
    name: model.name,
    detail: text.builtIns.imported(model.elements.length, model.cellSize),
    iconName: "voxel",
    origin: text.builtIns.importedHere,
  }));
}

function createStatus(): string {
  return modDocument === null ? text.createEmptyHelp : text.createHelp;
}

function armAsset(asset: Placeable | null): void {
  armedAsset = asset;
  for (const [key, button] of solidToolButtons) {
    button.classList.toggle("pressed", key === asset?.key);
  }
  cataloguePanel.setPicking(environment === "create" ? (picked) => armAsset(picked.key === armedAsset?.key ? null : picked) : null, asset?.key ?? null);
  statusText.textContent = environment !== "create" ? "" : asset === null ? createStatus() : text.placeHelp(placeableName(asset));
  // The select, move, rotate and scale tools show let go while it is placed.
  updateTools();
}

/** Create's info window: the kind of mod, then what it holds (its two tunnels, then the copies placed, in order); empty
 * while no mod is open. */
function showModItems(): void {
  if (modDocument === null) {
    selectedCopy = null;
    copySelection = [];
    createItems.replaceChildren();
    showCopyDetails();
    showDialogue();
    return;
  }
  // Copies taken out of the mod leave the selection.
  const mod = modDocument;
  copySelection = copySelection.filter((id) => isTunnel(id) || mod.placements.some((placement) => placement.id === id));
  selectedCopy = copySelection.at(-1) ?? null;
  // The same list as View's (`fillElementList`): the two tunnels always first, then the copies pinned, then the others.
  const tunnels = modDocument.kind === "sublayer" ? (["arrival", "exit"] as const) : [];
  const copies = inListOrder(mod, mod.placements);
  // By name or by region: "By region" while the mod has a region only.
  const hasRegions = regionsOf(mod).length > 0;
  const byRegion = listByRegion && hasRegions;
  createSortRegion.disabled = !hasRegions;
  createSortRegion.title = hasRegions ? text.listSort.regionHelp : text.listSort.noRegion;
  for (const [button, chosen] of [
    [createSortName, !byRegion],
    [createSortRegion, byRegion],
  ] as const) {
    button.classList.toggle("selected", chosen);
    button.setAttribute("aria-pressed", String(chosen));
  }
  fillElementList<string>(
    createItems,
    copyRows,
    [
      ...tunnels.map((name): ListEntry<string> => {
        const tunnel = tunnelOf(name);
        return {
          key: name,
          label: text.createInfo[name],
          kind: text.tunnelKind,
          terms: [],
          swatchNames: [],
          added: false,
          modMark: false,
          pin: "tunnel",
          position: tunnel?.position ?? [0, 0, 0],
          select: (add) => selectCopy(name, false, undefined, add),
          focus: () => focusCopy(name),
        };
      }),
      ...copies.map((placement): ListEntry<string> => {
        const object = copyObjectOf(placement);
        const slots = object?.pieceGeometry == null ? [] : (pieceMaterialNames.get(object.pieceGeometry) ?? []);
        return {
          key: placement.id,
          label: placement.label,
          kind: copyKind(placement, object),
          terms: object === null ? [] : [object.className, object.unitName, object.id],
          swatchNames: slots.map((slot) => placement.materials?.[slot] ?? slot),
          ...((color) => (color === null ? {} : { swatchColor: color }))(boxColorOf(placement)),
          added: false,
          modMark: modDocument?.kind === "gameLayer",
          pin: placement.pinned ? "pinned" : null,
          position: placement.position,
          select: (add) => selectCopy(placement.id, false, undefined, add),
          focus: () => focusCopy(placement.id),
          // Its row stands for it alone: a copy out of the selection is selected alone first.
          menu: (event, group) => {
            if (!copySelection.includes(placement.id)) {
              selectCopy(placement.id, false);
            }
            openCopyMenu(placement.id, event, null, group ?? null);
          },
          // Dragged onto a group's title, it joins that group: with the others selected when it is one of them.
          drag: () => (copySelection.includes(placement.id) ? copySelection.filter((id) => !isTunnel(id)) : [placement.id]),
          ...(placement.group === undefined || groupMembers(mod, placement.group).length === 0 ? {} : { group: placement.group }),
          ...(placement.baked === undefined ? {} : { baked: true as const }),
        };
      }),
    ],
    createSearch.value,
    (id) => copySelection.includes(id),
    (name, add) => selectCopies(selectionAfterGroup(copySelection, groupMembers(mod, name), add), false),
    byRegion ? regionFoldsOf(mod) : undefined,
    addCopiesToGroup,
  );
  showCopyDetails();
  showDialogue();
}

/** Copies of the mod in the order of Create's lists: the pinned first, then those someone named, by name (elementOrder.ts). */
function inListOrder(mod: ModDocument, placements: readonly ModPlacement[]): ModPlacement[] {
  const sorted = inShownOrder(mod, assetOfPlacement, placements, (placement) => placement.group);
  return [...sorted.filter((placement) => placement.pinned), ...sorted.filter((placement) => !placement.pinned)];
}

/** The folds of Create's list "By region" (editor/viewer/regionBlock.ts `elementsByRegion`). */
function regionFoldsOf(mod: ModDocument): RegionFolds<string> {
  const sorted = elementsByRegion(mod);
  const regions = regionsOf(mod);
  return {
    regions: sorted.regions.map(({ id, inside }) => {
      const region = regions.find((candidate) => candidate.id === id);
      return { key: id, label: region?.label ?? id, color: REGION_COLORS[regionOf(region ?? {}).color], inside: new Set(inside) };
    }),
    outside: new Set(sorted.outside),
  };
}

/** What kind of copy it is, one word (its list row, a region's Inside list); `object`: its element as View sees it. */
function copyKind(placement: ModPlacement, object: SceneObject | null = copyObjectOf(placement)): string {
  return tunnelOfPlacement(placement) !== null
    ? text.tunnelKind
    : isRecyclePair(placement)
      ? text.recycleKind
      : isBarrel(placement)
        ? text.barrelKind
      : isReturnCannon(placement)
        ? text.cannonKind
        : isWorldResetBlock(placement)
          ? text.worldResetKind
          : isCustomRain(placement)
            ? text.customRainKind
          : isWaterBlock(placement)
            ? text.waterKind
          : isVoxelSolid(placement)
            ? text.solidKind
          : isScriptBlock(placement)
            ? text.scriptKind
          : isRegion(placement)
            ? text.regionKind
          : isTriggerArea(placement)
            ? text.triggerAreaKind
          : isDeathZone(placement) || floorBoxOf(placement) === "deathZone"
            ? text.deathZoneKind
          : isSurviveZone(placement)
            ? text.surviveZoneKind
          : floorBoxOf(placement) === "worldWall"
            ? text.worldWallKind
          : isSwitchAnd(placement)
            ? text.andKind
          : isModelPlacement(placement)
            ? text.importedKind
          : floorBoxOf(placement) !== null
            ? text.floorKind
            : hasCameras(placement)
              ? text.cameraKind
        : object === null
          ? ""
          : elementKind(object);
}

// ---------- Create: the copies drawn as View draws their elements ----------

/**
 * Each asset's drawing, built once from the game (its element and its group's parts, as View draws them, around the
 * element's place): null while it loads or when it failed (the copy is then a block).
 */
const assetDrawings = new Map<string, THREE.Group | null>();
/** The look found for each element of an asset (its element, then its parts), for the info window. */
const assetShapesOf = new Map<string, readonly ElementShape[]>();
/** The material presets of the map each asset was captured in (to draw its pieces in the game's materials). */
const assetPresetsOf = new Map<string, VoxelMaterialPresets>();
/** The palettes (key → the game's preset name) of the map each asset was captured in. */
const assetPaletteKeysOf = new Map<string, Readonly<Record<string, string>>>();
/** Every palette of the game (by its game name), read once, when first needed. */
let gamePalettes: VoxelMaterialPresets | null = null;
let gamePalettesRead: Promise<VoxelMaterialPresets> | null = null;

function readGamePalettes(): Promise<VoxelMaterialPresets> {
  gamePalettesRead ??= api.voxelPalettes().then((palettes) => {
    gamePalettes = palettes;
    return palettes;
  });
  return gamePalettesRead;
}

/** The palette (a game name) an element of an asset takes its materials from in the map it was captured in. */
function ownPaletteOf(asset: CatalogueAsset, element: CapturedElement = asset.element): string | undefined {
  const key = element.fields["MaterialPresetKeyName"];
  return assetPaletteKeysOf.get(asset.key)?.[typeof key === "string" && key !== "" ? key : "Default"];
}

/** The preset key a copy's chosen palette is drawn under (never a key of the game: they hold no "$"). */
const CHOSEN_PALETTE_KEY = "$chosen";
/** The pieces and models of those drawings, to follow the "Render" toggle. */
const createPieceMeshes: THREE.Mesh[] = [];
const createModelMeshes: THREE.Mesh[] = [];

/** A captured element as a scene's element (what View's drawing needs), with the look found for it. */
function capturedAsObject(element: CapturedElement, shape: ElementShape): SceneObject {
  return {
    ...element,
    pieceGeometry: shape.pieceGeometry,
    piecePrimitive: shape.piecePrimitive,
    modelName: shape.modelName,
    ...(shape.voxelNpc === true ? { voxelNpc: true } : {}),
    addedByPatch: false,
    changedByPatch: false,
    isEraser: false,
    ignoredByGame: false,
    carvedBy: [],
    // Read from its fields, as the main process reads View's (core/voxel/materialChange.ts).
    materialChange: materialChangeOf(element.className, element.fields),
    rail: null,
  };
}

/** A part of a piece in a Create drawing: View's colours, or the game's material its slot shows (the map's presets). */
function createPiece(geometry: THREE.BufferGeometry, slot: string, object: SceneObject, presets: VoxelMaterialPresets): THREE.Mesh {
  const piece = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(geometry);
  piece.userData["slot"] = slot;
  piece.userData["added"] = false;
  piece.userData["mode"] = "scene";
  piece.userData["createObject"] = object;
  piece.userData["presets"] = presets;
  setCreatePieceLook(piece);
  createPieceMeshes.push(piece);
  return piece;
}

/** A Create drawing's piece part: its colour and game material, from its slot or, for a material change, its chosen output. */
function setCreatePieceLook(piece: THREE.Mesh): void {
  const object = piece.userData["createObject"] as SceneObject;
  const presets = piece.userData["presets"] as VoxelMaterialPresets;
  const ownSlot = String(piece.userData["slot"]);
  const slot = shownSlotOf(object, ownSlot);
  const colorMaterial = pieceMaterial(slot, false, "scene");
  piece.userData["colorMaterial"] = colorMaterial;
  piece.userData["gameMaterial"] =
    object.materialChange === null
      ? chooseVoxelMaterial(presets, object.fields, ownSlot)
      : chooseVoxelMaterial(presets, { MaterialPresetKeyName: object.fields["MaterialPresetKeyName"] }, slot);
  piece.material = gameRenderShown ? texturedMaterialOf(piece) : colorMaterial;
}

/** The geometry of a part of a game model. */
function modelPartGeometry(part: ObjectModelPart): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(part.positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(part.indices, 1));
  if (part.normals !== null) {
    geometry.setAttribute("normal", new THREE.BufferAttribute(part.normals, 3));
  } else {
    geometry.computeVertexNormals();
  }
  if (part.textureCoordinates !== null) {
    geometry.setAttribute("uv", new THREE.BufferAttribute(part.textureCoordinates, 2));
  }
  geometry.computeBoundingSphere();
  return geometry;
}

/** A game model's parts as meshes of a Create drawing (they follow the "Render" toggle). */
function createModelMeshesOf(model: ObjectModelData, object: SceneObject): THREE.Mesh[] {
  return model.parts.map((part) => {
    const geometry = modelPartGeometry(part);
    geometry.userData["shared"] = true;
    const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(geometry);
    mesh.userData["look"] = partLookOf(part);
    mesh.userData["object"] = object;
    setModelMeshLook(mesh);
    createModelMeshes.push(mesh);
    return mesh;
  });
}

/**
 * A return cannon's drawing: the game's cannon model (`RETURN_CANNON_MODEL`, read from the user's game files) at the
 * copy's place, so that its author sees how big it is and where it stands. Null when the model cannot be read.
 */
async function buildReturnCannonDrawing(modelName = RETURN_CANNON_MODEL): Promise<THREE.Group | null> {
  const element: CapturedElement = {
    id: RETURN_CANNON_KEY,
    list: "ObjectList",
    className: RETURN_CANNON_MODEL,
    unitName: RETURN_CANNON_MODEL,
    label: RETURN_CANNON_NAME,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    modelName,
    links: [],
    fields: {},
  };
  const object = capturedAsObject(element, { pieceGeometry: null, piecePrimitive: null, modelName });
  const meshes = createModelMeshesOf(await api.objectModel(modelName, 0), object);
  if (meshes.length === 0) {
    return null;
  }
  const drawing = new THREE.Group();
  drawing.add(...meshes);
  return drawing;
}

/** A Barrel's drawing: the barrel alone, or the game's base with its barrel above it, which leans (`placeBarrel`). */
async function buildBarrelDrawing(isLone: boolean): Promise<THREE.Group | null> {
  if (isLone) {
    return buildReturnCannonDrawing(LONE_BARREL_MODEL);
  }
  const [base, barrel] = await Promise.all([buildReturnCannonDrawing(), buildReturnCannonDrawing(LONE_BARREL_MODEL)]);
  return base === null || barrel === null ? base : barrelOnBase(base, barrel);
}

/** Draws an asset as View draws its elements: voxel pieces, primitives, models (an element with none: nothing). */
async function buildAssetDrawing(asset: CatalogueAsset): Promise<THREE.Group | null> {
  const members = [asset.element, ...asset.parts];
  const { shapes, materialPresets: presets, paletteKeys } = await api.assetShapes(
    asset.stage,
    asset.scenario,
    members.map(({ list, className, unitName, fields }) => ({ list, className, unitName, fields })),
  );
  assetShapesOf.set(asset.key, shapes);
  assetPresetsOf.set(asset.key, presets);
  assetPaletteKeysOf.set(asset.key, paletteKeys);
  const drawing = new THREE.Group();
  const frameHolder = new THREE.Object3D();
  placeAt(frameHolder, capturedAsObject(asset.element, { pieceGeometry: null, piecePrimitive: null, modelName: null }));
  frameHolder.updateMatrix();
  const elementFrame = frameHolder.matrix.clone().invert();
  for (const [index, member] of members.entries()) {
    const shape = shapes[index];
    if (shape === undefined) {
      continue;
    }
    const object = capturedAsObject(member, shape);
    const holder = new THREE.Group();
    if (shape.pieceGeometry !== null) {
      const mesh = await api.pieceMesh(shape.pieceGeometry);
      // Its materials and problem, for the Properties (as View keeps them).
      pieceMaterialNames.set(shape.pieceGeometry, mesh.materials.map((material) => material.name));
      pieceProblems.set(shape.pieceGeometry, mesh.problem);
      keepPieceBox(shape.pieceGeometry, mesh);
      for (const part of partsOf(mesh, true)) {
        holder.add(createPiece(part.geometry, part.name, object, presets));
      }
    } else if (shape.piecePrimitive !== null) {
      const primitive = shape.piecePrimitive;
      holder.add(createPiece(primitive.kind === "cylinder" ? primitiveCylinder : primitiveCube, primitive.slot, object, presets));
    } else if (simpleShapeOf(object) !== null) {
      // An area or a zone of the voxel list (a rain, a dig…): a see-through volume with its edges, as View draws it,
      // shown in its mode only (`showCreateModes`).
      const mode = editModeOf(object);
      const { fill, edges } = shapeGeometries(simpleShapeOf(object)!);
      const color = mode === "area" ? MARKER_COLORS.area : terrainShapeColor(object);
      // Kept from map to map (`clearScene`): the drawing is kept for the asset, and its look must follow the modes.
      const fillMaterial = boxMaterial(new THREE.MeshBasicMaterial({ color }));
      const edgeMaterial = boxMaterial(new THREE.LineBasicMaterial({ color }));
      fillMaterial.userData["createDrawing"] = true;
      edgeMaterial.userData["createDrawing"] = true;
      holder.add(new THREE.Mesh(fill, track(fillMaterial, "boxFill", mode)), new THREE.LineSegments(edges, track(edgeMaterial, "boxEdge", mode)));
      holder.userData["mode"] = mode;
      holder.userData["zone"] = true;
      holder.name = "zone";
      // For its floating label (`addCopyLabels`), as View's.
      holder.userData["labelObject"] = object;
    } else if (shape.modelName !== null) {
      holder.add(...createModelMeshesOf(await modelOfObject(object, asset.stage), object));
    }
    if (holder.children.length === 0) {
      continue;
    }
    // In the element's own frame (the copy gives it its place, turn and stretch): the group's parts keep theirs to it.
    placeAt(holder, object);
    holder.updateMatrix();
    holder.matrix.premultiply(elementFrame);
    holder.matrix.decompose(holder.position, holder.quaternion, holder.scale);
    drawing.add(holder);
  }
  return drawing.children.length === 0 ? null : drawing;
}

/** The drawing of a copy, or null (the block) while its asset's drawing loads; a finished load shows the mod again. */
/** The drawings of the mod's imported models (their voxels, as the game will show them), made once per model. */
const modelDrawings = new WeakMap<ImportedModel, THREE.Object3D | null>();

/** A copy of an imported model: its voxels, made here as the patcher makes them (null: its model is gone or too big). */
function modelDrawing(placement: ModPlacement): THREE.Object3D | null {
  const model = modDocument === null ? null : modelOfPlacement(modDocument, placement);
  if (model === null) {
    return null;
  }
  let drawing = modelDrawings.get(model);
  if (drawing === undefined) {
    try {
      const piece = buildMeshPiece(
        model.elements.map((element) => ({ triangles: decodeTriangles(element.triangles), material: element.material })),
        model.cellSize,
      );
      const group = new THREE.Group();
      for (const part of partsOf(buildShapedPieceMesh(model.name, piece), true)) {
        const mesh = new THREE.Mesh(part.geometry, pieceMaterial(part.name, false, "scene"));
        mesh.userData["slot"] = part.name;
        group.add(mesh);
      }
      drawing = group;
    } catch (error: unknown) {
      statusText.textContent = errorText(error);
      drawing = null;
    }
    modelDrawings.set(model, drawing);
  }
  if (drawing === null) {
    return null;
  }
  // Each part in the game's material its slot takes (with the Render on, its texture, as the copied pieces): the palette
  // the piece takes in the game, as the export says it (the copy's, else its model's first, else the mod's pieces').
  const palette = placement.palette ?? model.elements.find((element) => element.palette !== null)?.palette ?? modPiecePalette();
  if (palette !== null && gamePalettes === null) {
    // The game's palettes are read once; the copies are drawn again with them.
    void readGamePalettes().then(showCreatorScene, () => undefined);
  }
  const own = drawing.clone(true);
  own.traverse((node) => {
    const slot = node instanceof THREE.Mesh ? node.userData["slot"] : undefined;
    if (!(node instanceof THREE.Mesh) || typeof slot !== "string") {
      return;
    }
    const gameMaterial = gamePalettes !== null && palette !== null ? materialOfSlot(gamePalettes, palette, slot) : null;
    node.userData = { ...node.userData, colorMaterial: pieceMaterial(slot, false, "scene"), gameMaterial };
    node.material = gameRenderShown ? texturedMaterialOf(node) : (node.userData["colorMaterial"] as THREE.Material);
  });
  return own;
}

function drawingOfPlacement(placement: ModPlacement): THREE.Object3D | null {
  if (isModelPlacement(placement)) {
    return modelDrawing(placement);
  }
  const asset = assetOfPlacement(placement);
  // A Barrel without its base has a drawing of its own.
  const isLone = isBarrel(placement) && barrelOf(placement).alone === true;
  const key = asset?.key ?? (isLone ? `${placement.assetKey}/alone` : placement.assetKey);
  if (!assetDrawings.has(key)) {
    assetDrawings.set(key, null);
    const building =
      asset !== undefined
        ? buildAssetDrawing(asset)
        : isBarrel(placement)
          ? buildBarrelDrawing(isLone)
          : isReturnCannon(placement)
            ? buildReturnCannonDrawing()
            : null;
    if (building !== null) {
      void building
        .then((drawing) => {
          assetDrawings.set(key, drawing);
          showCreatorScene();
        })
        .catch((error: unknown) => {
          statusText.textContent = errorText(error);
        });
    }
  }
  const drawing = assetDrawings.get(key) ?? null;
  const materials = placement.materials ?? {};
  const palette = placement.palette;
  if (palette !== undefined && gamePalettes === null) {
    // The game's palettes are read once; the copies are drawn again with them.
    void readGamePalettes().then(showCreatorScene, () => undefined);
  }
  const chosenPalette = palette === undefined || gamePalettes === null ? undefined : (gamePalettes[palette] ?? {});
  if (drawing === null || (Object.keys(materials).length === 0 && chosenPalette === undefined)) {
    return drawing;
  }
  // A copy whose materials or palette are changed: its own drawing, each part in the material its slot becomes, taken
  // from its chosen palette (under a key of its own, as the bake does) or else from its map's.
  const own = drawing.clone(true);
  own.traverse((node) => {
    const slot = node instanceof THREE.Mesh ? node.userData["slot"] : undefined;
    if (!(node instanceof THREE.Mesh) || typeof slot !== "string") {
      return;
    }
    const into = materials[slot];
    if (into === undefined && chosenPalette === undefined) {
      return;
    }
    const object = node.userData["createObject"] as SceneObject;
    const presets = node.userData["presets"] as VoxelMaterialPresets;
    const shownSlot = into ?? shownSlotOf(object, slot);
    const gameMaterial =
      chosenPalette === undefined
        ? chooseVoxelMaterial(presets, { MaterialPresetKeyName: object.fields["MaterialPresetKeyName"] }, shownSlot)
        : chooseVoxelMaterial({ ...presets, [CHOSEN_PALETTE_KEY]: chosenPalette }, { MaterialPresetKeyName: CHOSEN_PALETTE_KEY }, shownSlot);
    node.userData = { ...node.userData, colorMaterial: pieceMaterial(shownSlot, false, "scene"), gameMaterial };
    node.material = gameRenderShown ? texturedMaterialOf(node) : (node.userData["colorMaterial"] as THREE.Material);
  });
  return own;
}

/** The modes a drawing of Create shows in (editor/viewer/placementModes.ts); none: every mode. */
function blockModesOf(drawn: THREE.Object3D | undefined): readonly EditMode[] | undefined {
  return drawn?.userData[BLOCK_MODES] as readonly EditMode[] | undefined;
}

/** In Create, what the game does not draw shows in its own mode only, as in View: the built-in blocks, and the copies' zones. */
function showCreateModes(): void {
  restoreCopyIsolation();
  for (const child of creatorScene.group.children) {
    const modes = blockModesOf(child);
    if (modes !== undefined) {
      child.visible = modes.includes(currentMode);
    }
  }
  creatorScene.group.traverse((node) => {
    const mode = node.userData["mode"] as EditMode | undefined;
    if (mode !== undefined && node.userData["zone"] === true) {
      node.visible = mode === currentMode;
    }
  });
  showPreview();
  hideForCopyIsolation();
}

// ---------- Create's terrain preview (editor/viewer/terrainPreview.ts): only to see, nothing is written ----------

/** The baked terrain: one group per copied piece (named as its copy, so that a click on it selects the copy). */
const previewGroup = new THREE.Group();
previewGroup.name = "terrain-preview";
previewGroup.visible = false;
scene.add(previewGroup);
/** The meshes a click can hit in the preview. */
const previewSurfaces: THREE.Mesh[] = [];
/**
 * The job each baked piece was baked from (its text), by placement id: a piece shows while its job still matches the
 * mod. Bake bakes them all; a block's "Bake block" its own only.
 */
const bakedJobs = new Map<string, string>();
/** The copies the preview replaces in the scene mode. */
const previewedCopies = new Set<string>();
let baking = false;

/** What the preview needs of a copy's asset (its drawing's shapes must be loaded: Create draws every copy). */
function previewAssetOf(placement: ModPlacement): PreviewAsset | undefined {
  const asset = assetOfPlacement(placement);
  if (asset === undefined) {
    return undefined;
  }
  const geometry = assetShapesOf.get(asset.key)?.[0]?.pieceGeometry ?? null;
  return { element: asset.element, parts: asset.parts, piece: asset.element.list === "VoxelObjList" ? geometry : null };
}

function currentPreviewJobs(): PreviewJob[] {
  return modDocument === null ? [] : previewJobs(modDocument.placements, previewAssetOf, modelsOf(modDocument));
}

/** The current job of each placement (its text), by placement id. */
function currentJobTexts(): Map<string, string> {
  return new Map(currentPreviewJobs().map((job) => [job.placementId, JSON.stringify(job)]));
}

/**
 * Shows the preview in Create's scene mode while it matches the mod (the copies it replaces are then hidden there);
 * the button says when it no longer does. Called with `showCreateModes`.
 */
function showPreview(): void {
  const inCreate = environment === "create";
  const inScene = currentMode === "scene";
  const current = currentJobTexts();
  previewGroup.visible = inCreate;
  // Each baked piece while its job matches the mod: in the Scene mode; a Write block's in the Source mode too, inside
  // its see-through block (to see its relief while setting it).
  let stale = false;
  for (const holder of previewGroup.children) {
    const id = holder.name.slice("placement-".length);
    const fresh = bakedJobs.get(id) === current.get(id);
    stale ||= !fresh;
    holder.visible = fresh && (inScene || (currentMode === "source" && holder.userData["writeBlock"] === true));
  }
  // The menu's Bake: a plain button, enabled in the scene mode only.
  bakeButton.disabled = !inScene || baking || modDocument === null;
  bakeButton.title = !inScene ? text.bakeSceneOnly : stale ? text.bakeStale : text.bakeHelp;
  for (const id of previewedCopies) {
    // A copy's drawing hides in the Scene mode while its baked piece shows; a Write block's keeps to its mode. The blocks
    // baked together all hide: the piece is under the first one's name.
    const shown = inScene && previewGroup.getObjectByName(`placement-${id}`)?.visible === true;
    for (const block of bakedGroupOf(modDocument?.placements ?? [], id)?.members.map((member) => member.id) ?? [id]) {
      const drawn = creatorScene.group.getObjectByName(`placement-${block}`);
      if (drawn === undefined) {
        continue;
      }
      drawn.visible = !shown && blockModesOf(drawn)?.includes(currentMode) !== false;
    }
  }
  if (bakeBlockButton !== null && bakeBlockButton.isConnected && bakeBlockButton.title !== text.solid.bakeBlockNothing) {
    bakeBlockButton.disabled = baking;
  }
}

/** Takes baked pieces out of the preview: those of `ids`, or all. */
function clearPreview(ids?: ReadonlySet<string>): void {
  for (const child of [...previewGroup.children]) {
    const id = child.name.slice("placement-".length);
    if (ids !== undefined && !ids.has(id)) {
      continue;
    }
    previewGroup.remove(child);
    bakedJobs.delete(id);
    previewedCopies.delete(id);
    child.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.geometry.dispose();
        const index = createPieceMeshes.indexOf(node);
        if (index >= 0) {
          createPieceMeshes.splice(index, 1);
        }
        const surface = previewSurfaces.indexOf(node);
        if (surface >= 0) {
          previewSurfaces.splice(surface, 1);
        }
      }
    });
  }
}

/** How a copied piece's baked parts are drawn: its element and the presets of the map it was captured in. */
function copyLookOf(placement: ModPlacement): { object: SceneObject; presets: VoxelMaterialPresets } | null {
  const asset = assetOfPlacement(placement);
  const shape = asset === undefined ? undefined : assetShapesOf.get(asset.key)?.[0];
  return asset === undefined || shape === undefined ? null : { object: capturedAsObject(asset.element, shape), presets: assetPresetsOf.get(asset.key) ?? {} };
}

/**
 * How a Write block's baked parts are drawn: in its palette, else the mod's pieces' (as its material window offers),
 * else the game's default palette.
 */
async function writeBlockLookOf(placement: ModPlacement): Promise<{ object: SceneObject; presets: VoxelMaterialPresets }> {
  const palette = placement.palette ?? modPiecePalette();
  const palettes = await readGamePalettes();
  const element: CapturedElement = {
    id: placement.id,
    list: "VoxelObjList",
    className: "VoxelFixMapParts",
    unitName: "WriteBlock",
    label: placement.label,
    position: placement.position,
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    modelName: null,
    links: [],
    fields: palette === null ? {} : { MaterialPresetKeyName: CHOSEN_PALETTE_KEY },
  };
  return {
    object: capturedAsObject(element, { pieceGeometry: null, piecePrimitive: null, modelName: null }),
    presets: palette === null ? palettes : presetsOfChosenPalette(palettes, palette, CHOSEN_PALETTE_KEY),
  };
}

/** How the parts of a baked job are drawn: a Write block's, or a copied piece's in its map's palette or its chosen one. */
async function bakedLookOf(job: PreviewJob, placement: ModPlacement): Promise<{ object: SceneObject; presets: VoxelMaterialPresets } | null> {
  if (job.solids !== undefined) {
    return await writeBlockLookOf(placement);
  }
  const look = copyLookOf(placement);
  if (look === null || placement.palette === undefined) {
    return look;
  }
  // Its chosen palette, under a key of its own (the types it does not list: the game's default preset, "*").
  const palettes = await readGamePalettes();
  return {
    object: { ...look.object, fields: { ...look.object.fields, MaterialPresetKeyName: CHOSEN_PALETTE_KEY } },
    presets: { ...look.presets, [CHOSEN_PALETTE_KEY]: palettes[placement.palette] ?? {} },
  };
}

/** The geometry of one material of a baked piece. */
function bakedGeometry(material: { readonly positions: Float32Array; readonly indices: Uint32Array }): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(material.positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(material.indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}

/** Bakes the terrain preview: the main process paints and meshes each copied piece and Write block; drawn as Create draws pieces. */
async function bakeTerrain(): Promise<void> {
  if (baking || modDocument === null || currentMode !== "scene") {
    return;
  }
  const jobs = currentPreviewJobs();
  if (jobs.length === 0) {
    statusText.textContent = text.nothingToBake;
    return;
  }
  await bakeJobs(jobs, null);
}

/**
 * The jobs a block's "Bake block" bakes: a Write block's own (or its baked group's); for an Erase or Dig block, the Write blocks it cuts (their
 * jobs change without it).
 */
function blockJobs(id: string): PreviewJob[] {
  if (modDocument === null) {
    return [];
  }
  const jobs = currentPreviewJobs();
  // Baked with others: their one piece, under the first block's id.
  const piece = bakedGroupOf(modDocument.placements, id)?.members[0]?.id ?? id;
  const own = jobs.filter((job) => job.placementId === piece);
  if (own.length > 0) {
    return own;
  }
  const without = new Map(
    previewJobs(modDocument.placements.filter((placement) => placement.id !== id), previewAssetOf, modelsOf(modDocument)).map((job) => [job.placementId, JSON.stringify(job)]),
  );
  return jobs.filter((job) => job.solids !== undefined && without.get(job.placementId) !== JSON.stringify(job));
}

/** The Properties' "Bake block" of the block shown (null: none shown). */
let bakeBlockButton: HTMLButtonElement | null = null;

/** Bakes one block alone (its Properties' "Bake block"): the other baked pieces stay as they are. */
async function bakeBlock(id: string): Promise<void> {
  const jobs = blockJobs(id);
  if (baking || jobs.length === 0) {
    return;
  }
  await bakeJobs(jobs, new Set(jobs.map((job) => job.placementId)));
}

/** The AI's bake_preview: the Bake button, or "Bake block" on the elements given. */
async function bakeForAi(document: ModDocument, input: Readonly<Record<string, unknown>>): Promise<object> {
  if (environment !== "create" || currentMode !== "scene") {
    throw new Error("Bake shows in Create's scene mode: go_to it first.");
  }
  if (baking) {
    throw new Error("A bake is running already: wait for its end.");
  }
  const whole = input["ids"] === undefined;
  const jobs = whole ? currentPreviewJobs() : [...new Map(idsOf(document, input["ids"]).flatMap(blockJobs).map((job) => [job.placementId, job])).values()];
  if (jobs.length === 0) {
    throw new Error(text.nothingToBake);
  }
  await bakeJobs(jobs, whole ? null : new Set(jobs.map((job) => job.placementId)));
  return { baked: jobs.length, result: statusText.textContent };
}

/** Bakes `jobs` and draws them: replacing the whole preview (`replacing` null) or only the pieces of `replacing`. */
async function bakeJobs(jobs: PreviewJob[], replacing: ReadonlySet<string> | null): Promise<void> {
  baking = true;
  showPreview();
  statusText.textContent = text.baking;
  bakeShareTimes.length = 0;
  bakeStarted = performance.now();
  showBakeProgress(0);
  const started = performance.now();
  try {
    const meshes = await api.terrainPreview(jobs);
    clearPreview(replacing ?? undefined);
    const problems: string[] = [];
    for (const [index, result] of meshes.entries()) {
      const job = jobs[index];
      const placement = modDocument?.placements.find((candidate) => candidate.id === result.placementId);
      if (job === undefined || placement === undefined) {
        continue;
      }
      if (result.problem !== null) {
        problems.push(`${result.placementId}: ${result.problem}`);
      }
      const look = await bakedLookOf(job, placement);
      if (look === null) {
        continue;
      }
      const { object, presets } = look;
      const holder = new THREE.Group();
      holder.name = `placement-${result.placementId}`;
      holder.userData["writeBlock"] = job.solids !== undefined;
      for (const material of result.materials) {
        const piece = createPiece(bakedGeometry(material), material.name, object, presets);
        holder.add(piece);
        previewSurfaces.push(piece);
      }
      placeCopy(holder, job.placement);
      previewGroup.add(holder);
      previewedCopies.add(result.placementId);
      bakedJobs.set(result.placementId, JSON.stringify(job));
    }
    statusText.textContent = text.baked(meshes.length, (performance.now() - started) / 1000, problems);
  } catch (error: unknown) {
    statusText.textContent = errorText(error);
  } finally {
    baking = false;
    showBakeProgress(null);
    showPreview();
    requestRender();
  }
}

/** What a game piece's file weighs on each cell size, asked once each (`api.pieceFileSize`). */
const pieceFileSizes = new Map<string, Promise<number>>();

function pieceFileSizeOf(piece: string, cellSize: number): Promise<number> {
  const key = `${piece}/${cellSize}`;
  let size = pieceFileSizes.get(key);
  if (size === undefined) {
    size = api.pieceFileSize(piece, cellSize);
    pieceFileSizes.set(key, size);
  }
  return size;
}

/** The material slots a map's preset offers ("Grass_Type_01"), with the game's material each one is, by type. */
function presetSlots(presets: VoxelMaterialPresets, key: unknown): { slot: string; game: string }[] {
  const preset = presets[typeof key === "string" && key !== "" ? key : "Default"] ?? presets["Default"] ?? {};
  const types = new Map(Object.entries(presets["*"] ?? {}));
  for (const [type, list] of Object.entries(preset)) {
    types.set(type, list);
  }
  return [...types]
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([type, list]) => list.map((game, index) => ({ slot: `${type}_Type_${String(index).padStart(2, "0")}`, game })));
}

/** "Not affected by rain": a Write block's, a copied piece's or an imported model's. */
function rainChoice(placement: ModPlacement): HTMLElement {
  const words = text.createInfo;
  const label = makeElement("label", "", "rain-choice");
  const box = makeElement("input");
  box.type = "checkbox";
  box.checked = placement.notAffectedByRain === true;
  box.addEventListener("change", () => {
    if (modDocument !== null) {
      setModDocument(withNotAffectedByRain(modDocument, placement.id, box.checked));
    }
  });
  const blocks = modDocument === null ? 0 : (bakedGroupOf(modDocument.placements, placement.id)?.members.length ?? 0);
  label.append(box, makeElement("span", words.notAffectedByRain), makeElement("span", words.notAffectedByRainHelp(blocks), "muted"));
  return label;
}

/**
 * A copy's settings that only the painter reads (Create's preview and the patcher), and its priority: a voxel piece's
 * cell size (with what its file weighs on each), its materials (one choice per slot), how deep each of its rains digs.
 */
function previewSettings(placement: ModPlacement, asset: CatalogueAsset, shape: ElementShape | undefined): HTMLElement[] {
  const settings: HTMLElement[] = [];
  const words = text.createInfo;
  const piece = shape?.pieceGeometry ?? null;
  if (asset.element.list === "VoxelObjList" && piece !== null) {
    const label = makeElement("label", words.cellSize, "shown-as");
    label.title = words.cellSizeHelp;
    const choice = makeElement("select");
    const options = PIECE_CELL_SIZES.map((size) => {
      const name = size === DEFAULT_PIECE_CELL_SIZE ? words.cellSizeDefault(text.cellKind(size)) : text.cellKind(size);
      const option = makeElement("option", name);
      option.value = String(size);
      choice.append(option);
      return { size, name, option };
    });
    // What the piece's file weighs (before rains): measured on the default cells (under a second), the others
    // estimated from it: the file holds the surface, so it weighs about 1 / size² (the island, 2026-12-04: 0.5 m
    // estimated 403 KB, measured 380; 1 m 101 and 96; finer than the game piece's own cells, it weighs less).
    void pieceFileSizeOf(piece, DEFAULT_PIECE_CELL_SIZE).then(
      (bytes) => {
        for (const { size, name, option } of options) {
          option.textContent =
            size === DEFAULT_PIECE_CELL_SIZE ? words.cellSizeWeight(name, bytes, false) : words.cellSizeWeight(name, bytes * (DEFAULT_PIECE_CELL_SIZE / size) ** 2, true);
        }
      },
      () => undefined,
    );
    choice.value = String(cellSizeOf(placement));
    choice.addEventListener("change", () => {
      const size = Number(choice.value);
      if (modDocument !== null) {
        setModDocument(withPlacementCellSize(modDocument, placement.id, size === DEFAULT_PIECE_CELL_SIZE ? null : size));
      }
    });
    label.append(choice);
    settings.push(label, makeElement("p", `${text.cellType(cellSizeOf(placement), pieceTypeOf(cellSizeOf(placement)))} ${words.cellSizeNote}`, "muted"));
    // Its materials: one button per slot, showing the game's material it takes; a click opens the material window.
    const slots = pieceMaterialNames.get(piece) ?? [];
    const offered = presetSlots(assetPresetsOf.get(asset.key) ?? {}, asset.element.fields["MaterialPresetKeyName"]);
    const palette = placement.palette ?? ownPaletteOf(asset) ?? null;
    if (slots.length > 0) {
      settings.push(makeElement("h3", words.pieceMaterials));
    }
    for (const slot of slots) {
      const row = makeElement("label", "", "shown-as piece-material");
      row.title = words.pieceMaterialHelp;
      const chosen = placement.materials?.[slot] ?? slot;
      // One square: the material's picture with the Render on, the colour of the slot it takes otherwise.
      const square = makeElement("span", "", "piece-material-square");
      const button = makeElement("button", "", "piece-material-choice");
      const show = (palettes: VoxelMaterialPresets | null): void => {
        const material =
          palettes !== null && palette !== null
            ? materialOfSlot(palettes, palette, chosen)
            : placement.palette === undefined
              ? (offered.find((entry) => entry.slot === chosen)?.game ?? null)
              : null;
        button.title = palette === null ? chosen : `${chosen} · ${palette}`;
        button.replaceChildren(...materialLabel(material, chosen));
        square.replaceChildren(materialSquare(chosen, material));
        info.show(material, chosen, palette);
      };
      const info = materialInfo();
      show(gamePalettes);
      if (gamePalettes === null) {
        void readGamePalettes().then(show, () => undefined);
      }
      button.addEventListener("click", (event) => {
        event.preventDefault();
        void chooseMaterial(placement.id, slot);
      });
      row.append(square, makeElement("span", slot), button);
      settings.push(row, info.element);
    }
  }
  if (asset.element.list === "VoxelObjList") {
    const own = asset.element.fields["Priority"];
    const gameValue = typeof own === "object" && own !== null && "$i32" in own ? Number((own as { $i32: unknown }).$i32) : null;
    const label = makeElement("label", words.priority, "shown-as");
    label.title = words.priorityHelp(gameValue);
    const input = makeElement("input", "", "priority");
    input.type = "number";
    input.step = "1";
    input.min = String(PRIORITY_RANGE[0]);
    input.max = String(PRIORITY_RANGE[1]);
    input.placeholder = gameValue === null ? "" : String(gameValue);
    input.value = placement.priority === undefined ? "" : String(placement.priority);
    input.addEventListener("change", () => {
      const value = Number(input.value);
      if (modDocument === null) {
        return;
      }
      if (input.value === "") {
        setModDocument(withPlacementPriority(modDocument, placement.id, null));
      } else if (Number.isInteger(value) && value >= PRIORITY_RANGE[0] && value <= PRIORITY_RANGE[1]) {
        setModDocument(withPlacementPriority(modDocument, placement.id, value === gameValue ? null : value));
      }
    });
    label.append(input);
    settings.push(label);
    if (piece !== null) {
      settings.push(rainChoice(placement));
    }
  }
  for (const element of [asset.element, ...asset.parts]) {
    if (readRainfall(element) === null) {
      continue;
    }
    const label = makeElement("label", asset.parts.length > 0 ? `${text.createInfo.digDepth} (${element.unitName})` : text.createInfo.digDepth, "shown-as");
    label.title = text.createInfo.digDepthHelp;
    const depth = makeElement("input", "", "dig-depth");
    depth.type = "number";
    depth.min = "0";
    depth.max = String(DIG_DEPTH_MAX);
    depth.step = "0.05";
    depth.value = String(placement.digDepths?.[element.id] ?? 0);
    depth.addEventListener("change", () => {
      const metres = Number(depth.value);
      if (modDocument !== null && depth.value !== "" && Number.isFinite(metres) && metres >= 0 && metres <= DIG_DEPTH_MAX) {
        setModDocument(withPlacementDigDepth(modDocument, placement.id, element.id, metres));
      }
    });
    label.append(depth, makeElement("span", " m", "muted"));
    settings.push(label);
  }
  return settings;
}

/** Whether a node can be clicked: it and all its parents shown, its material drawn (see `boxesShown`). */
function shownInView(node: THREE.Object3D): boolean {
  if (node instanceof THREE.Mesh && node.material instanceof THREE.Material && !node.material.visible) {
    return false;
  }
  for (let at: THREE.Object3D | null = node; at !== null; at = at.parent) {
    if (!at.visible) {
      return false;
    }
  }
  return true;
}

function showCreatorScene(): void {
  creatorScene.show(modDocument, drawingOfPlacement);
  showSwitchLines(modDocument);
  addCopyLabels();
  updateLabels();
  showCreateModes();
  outlineCopy();
  // The list and the Properties (also with nothing selected: the terrain's materials) follow the copies' drawings as
  // they load: a copy's kind and colours come from its shape (`showModItems` shows the Properties too).
  showModItems();
  requestRender();
}

// ---------- Create: selecting a copy ----------

/** The copy selected in Create (its placement's id; null: none). */
let selectedCopy: string | null = null;
/** Every copy selected in Create (Shift+click), outlined; the last is `selectedCopy`. */
let copySelection: string[] = [];
/** The box of the selected RecycleVoxel pair that the tools and the Properties edit: A ("source") or B ("target"). */
let editedBox: RecycleBoxName = "source";
/** The part of the selected intro camera that the tools and the Properties edit: its point, or one of its two cameras. */
let editedIntroPart: IntroPart = "point";
/** What the tools and the Properties move of the selected camera (or of that intro camera's): itself, or its point. */
let editedAimPart: AimPart = "camera";
/** The part of the selected Barrel that the move tool and the Properties move: the barrel, or its landing. */
let editedBarrelPart: BarrelPart = "barrel";
/** A part of a copy a click or the Properties choose: a RecycleVoxel's box, a Barrel's part, a camera or its point. */
type CopyPart = RecycleBoxName | BarrelPart | { readonly view: CameraView; readonly part: AimPart };

/** The camera the tools and the Properties work on, which part of it, and where it stands and looks. */
interface CameraEdited {
  readonly view: CameraView;
  readonly part: AimPart;
  readonly aim: CameraAim;
}

/** That camera of a copy: a Camera, or the start or end of an intro or return camera (null: another copy, or its own point). */
function editedCamera(placement: ModPlacement | undefined): CameraEdited | null {
  const view = placement === undefined ? undefined : isCamera(placement) ? "shot" : isMovingCamera(placement) && editedIntroPart !== "point" ? editedIntroPart : undefined;
  const aim = placement === undefined || view === undefined ? undefined : cameraViewAim(placement, view);
  return view === undefined || aim === undefined ? null : { view, part: editedAimPart, aim };
}

/** The lines between the copies joined by a switch of the mod (the Action mode). */
function showSwitchLines(document: ModDocument | null): void {
  // A Script block: a line from each copy it listens to, and one to each copy it acts on.
  const scripted: { from: Vec3; to: Vec3 }[] = [];
  for (const block of document?.placements.filter(isScriptBlock) ?? []) {
    const { events, actions } = scriptTargets(scriptOf(block));
    const at = (id: string): Vec3 | undefined => document?.placements.find((placement) => placement.id === id)?.position;
    for (const id of events) {
      const from = at(id);
      if (from !== undefined) {
        scripted.push({ from, to: block.position });
      }
    }
    for (const id of actions) {
      const to = at(id);
      if (to !== undefined) {
        scripted.push({ from: block.position, to });
      }
    }
  }
  creatorScene.setSwitchLines([
    ...scripted,
    ...(document === null
      ? []
      : switchConnections(document, (placement) =>
          isVoxelSolid(placement)
            ? voxelSolidOf(placement).effect === "write"
              ? switchSlotsOf(placement, null, true)
              : []
            : switchSlotsOf(placement, assetOfPlacement(placement)?.element ?? null),
        )),
  ]);
}

/** Outlines the selected copy in the mods' red (its drawing, or its block). */
function outlineCopy(): void {
  if (environment !== "create") {
    return;
  }
  const drawings = copySelection.flatMap((id) =>
    isTunnel(id)
      ? [creatorScene.group.getObjectByName(`tunnel-${id}`), creatorScene.group.getObjectByName(`tube-${id}`)]
      : [creatorScene.group.getObjectByName(`placement-${id}`)],
  );
  const targets: THREE.Object3D[] = [];
  for (const drawn of drawings) {
    drawn?.traverse((node) => {
      // Not the see-through sides of what a camera sees.
      if (node instanceof THREE.Mesh && node.name !== CAMERA_SIDES_NAME) {
        targets.push(node);
      }
    });
  }
  outlinePass.selectedObjects = targets;
  // The cameras selected show all they see, down to their point; the others only which way they look.
  for (const placement of modDocument?.placements.filter(hasCameras) ?? []) {
    const root = creatorScene.group.getObjectByName(`placement-${placement.id}`);
    if (root !== undefined) {
      const only = placement.id === selectedCopy ? editedCamera(placement)?.view : undefined;
      showCameraCones(root, !copySelection.includes(placement.id) ? [] : only === undefined ? cameraViewsOf(placement) : [only]);
    }
  }
  // A region or a Trigger area alone: in its own colour (the mods' red would read as a change to the map).
  const selection = modDocument?.placements.filter((placement) => copySelection.includes(placement.id)) ?? [];
  const [only] = selection;
  const ownColor = selection.length === 1 && only !== undefined ? boxColorOf(only) : null;
  const color = ownColor === null ? MOD_COLOR : new THREE.Color(ownColor).getHex();
  outlinePass.visibleEdgeColor.setHex(color);
  outlinePass.hiddenEdgeColor.setHex(color);
}

/** Create's info window has View's two tabs: the list of what the mod holds (with the search), the copy selected. */
/** Create's tabs: View's two, and the Dialogue of an NPC (its button shows only while one is selected). */
type CreateInfoTab = InfoTab | "dialogue";
let createInfoTab: CreateInfoTab = "list";

function setCreateInfoTab(tab: CreateInfoTab): void {
  createInfoTab = tab;
  for (const [name, section, button] of [
    ["list", createListTab, createListTabButton],
    ["properties", createPropertiesTab, createPropertiesTabButton],
    ["dialogue", createDialogueTab, createDialogueTabButton],
  ] as const) {
    section.hidden = tab !== name;
    button.classList.toggle("selected", tab === name);
    button.setAttribute("aria-selected", String(tab === name));
  }
}
createListTabButton.addEventListener("click", () => setCreateInfoTab("list"));
createPropertiesTabButton.addEventListener("click", () => setCreateInfoTab("properties"));
createDialogueTabButton.addEventListener("click", () => setCreateInfoTab("dialogue"));
createSearch.addEventListener("input", () => showModItems());
setCreateInfoTab("list");

/** The rows of Create's list, by copy (or tunnel) id. */
const copyRows = new Map<string, HTMLDivElement>();

/** A copy's element as View would see it (its asset's element, with its drawing's shape), or null when its asset is gone. */
function copyObjectOf(placement: ModPlacement): SceneObject | null {
  const asset = assetOfPlacement(placement);
  if (asset === undefined) {
    return null;
  }
  return capturedAsObject(asset.element, assetShapesOf.get(asset.key)?.[0] ?? { pieceGeometry: null, piecePrimitive: null, modelName: null });
}

/** Comes close to a copy or a tunnel (a double click in Create's list or view). */
/** The box, in the 3D view, of the drawings of copies of the mod (empty: none is drawn). */
function boxOfCopies(ids: readonly string[]): THREE.Box3 {
  const drawings = ids.flatMap((id) =>
    isTunnel(id)
      ? [creatorScene.group.getObjectByName(`tunnel-${id}`)]
      : [creatorScene.group.getObjectByName(`placement-${id}`), previewGroup.getObjectByName(`placement-${id}`)],
  );
  const box = new THREE.Box3();
  for (const drawn of drawings) {
    if (drawn !== undefined) {
      box.expandByObject(drawn);
    }
  }
  return box;
}

function focusCopy(id: string): void {
  goCloseTo(boxOfCopies([id]));
}

/**
 * The AI's look_at: pictures of the mod as Create's view shows it in its mode, in the scene mode without what the game
 * would not show. The user's own view stays where it is, unless the AI is to take it there too.
 */
function lookForAi(document: ModDocument, input: Readonly<Record<string, unknown>>): object {
  const asked = askedLook(document, input);
  if (environment !== "create") {
    throw new Error("The mod shows in Create only: go_to create first.");
  }
  const ball = asked.at === null ? boxOfCopies(asked.ids).getBoundingSphere(new THREE.Sphere()) : new THREE.Sphere(new THREE.Vector3(...asked.at), 15);
  if (ball.radius < 0) {
    throw new Error("Nothing is drawn for these elements in Create's view.");
  }
  const center = ball.center.toArray();
  const distance = asked.distance ?? framingDistance(ball.radius, CAMERA_FOVY);
  const parts = { renderer, scene, editorOnly: () => (currentMode === "scene" ? editorDrawings() : [copyHandleRoot]) };
  const [first = center, ...others] = asked.turns.map((turn) => lookFrom(center, turn, asked.height, distance));
  const pictures = [first, ...others].map((from, index) => ({
    of: asked.of,
    name: `Turn ${asked.turns[index] ?? 0}`,
    image: pictureFrom(parts, { camera: from, lookAt: center }),
    seen: `from ${from.map((value) => value.toFixed(1)).join(", ")}, ${distance.toFixed(1)} m away`,
  }));
  if (asked.moveView) {
    leaveSeeThrough();
    putCamera({ position: first, target: center });
  }
  requestRender();
  return { mode: currentMode, center: center.map((value) => Math.round(value * 10) / 10), pictures };
}

/**
 * Selects a copy of the mod (null: none): its outline, its line in the list, its properties. `showProperties` opens the
 * Properties tab, except for a click in the list, which stays on the list (as View).
 */
function selectCopy(id: string | null, showProperties = true, box?: CopyPart, add = false): void {
  const chosen = (modDocument !== null && isTunnel(id)) || modDocument?.placements.some((placement) => placement.id === id) === true ? id : null;
  // A pair's box: the one clicked in the view; from the list, the same box again, or A for another pair. A camera's part
  // likewise (itself for another one; an intro camera's own point).
  const cameraPart = typeof box === "object" ? box : undefined;
  const recycleBoxName = box === "source" || box === "target" ? box : undefined;
  editedBox = recycleBoxName ?? (chosen === selectedCopy ? editedBox : "source");
  editedIntroPart = cameraPart === undefined ? (chosen === selectedCopy ? editedIntroPart : "point") : cameraPart.view === "shot" ? "point" : cameraPart.view;
  editedAimPart = cameraPart?.part ?? (chosen === selectedCopy ? editedAimPart : "camera");
  const barrelPart = box === "barrel" || box === "landing" ? box : undefined;
  editedBarrelPart = barrelPart ?? (chosen === selectedCopy ? editedBarrelPart : "barrel");
  // Shift: the copy joins the selection (or leaves it); the last one chosen is the one the Properties and the tools show.
  showCopySelection(selectionAfter(copySelection, chosen, add), showProperties);
}

/** Makes `ids` the selection of copies (the last one is shown): a click's, or a selection box's. */
function selectCopies(ids: readonly string[], showProperties = true): void {
  const known = ids.filter((id) => (modDocument !== null && isTunnel(id)) || modDocument?.placements.some((placement) => placement.id === id) === true);
  if (known.at(-1) !== selectedCopy) {
    editedBox = "source";
    editedIntroPart = "point";
    editedAimPart = "camera";
    editedBarrelPart = "barrel";
  }
  showCopySelection(known, showProperties);
}

function showCopySelection(ids: string[], showProperties: boolean): void {
  copySelection = ids;
  selectedCopy = copySelection.at(-1) ?? null;
  if (seenThrough !== null && seenThrough.id !== selectedCopy) {
    leaveSeeThrough();
  }
  // A copy of another mode: that mode is shown (as View does for its elements).
  const placement = modDocument?.placements.find((candidate) => candidate.id === selectedCopy);
  const object = placement === undefined ? null : copyObjectOf(placement);
  if (object !== null && editModeOf(object) !== currentMode) {
    setMode(editModeOf(object));
  }
  // A built-in block the game does not draw: its mode is shown.
  const modes = placement === undefined ? null : modesOfPlacement(placement);
  if (modes !== null && !modes.includes(currentMode)) {
    setMode(modes[0]);
  }
  if (selectedCopy !== null && showProperties) {
    setCreateInfoTab("properties");
  }
  outlineCopy();
  showModItems();
  updateTools();
  updateIsolateButton();
  updateLabels();
  requestRender();
}

/** The copy or tunnel a click in Create's view hits (null: nothing), and for a RecycleVoxel pair the box hit. */
function copyAt(event: MouseEvent): { id: string; box?: CopyPart } | null {
  aim(event);
  let node: THREE.Object3D | null =
    raycaster.intersectObjects([...creatorScene.surfaces, ...previewSurfaces], false).find((hit) => shownInView(hit.object))?.object ?? null;
  let box: CopyPart | undefined;
  while (node !== null && node !== creatorScene.group && node !== previewGroup) {
    if (node.name === "recycle-source" || node.name === "recycle-target") {
      box = node.name === "recycle-source" ? "source" : "target";
    }
    // A camera, or the ball it looks at.
    box = cameraPartOfNode(node.name) ?? box;
    // A Barrel: its ring chooses its landing, its model the barrel.
    if (node.name === BARREL_PARTS.landing || node.name === BARREL_PARTS.model) {
      box = node.name === BARREL_PARTS.landing ? "landing" : "barrel";
    }
    if (node.name.startsWith("placement-")) {
      const id = node.name.slice("placement-".length);
      return box === undefined ? { id } : { id, box };
    }
    if (node.name === "tunnel-arrival" || node.name === "tunnel-exit") {
      return { id: node.name.slice("tunnel-".length) };
    }
    node = node.parent;
  }
  return null;
}

/** A tunnel of the mod open in Create (a sublayer's; a game layer has none). */
function tunnelOf(name: TunnelName): Tunnel | undefined {
  return modDocument?.kind === "sublayer" ? modDocument[name] : undefined;
}

/** The scenarios of a mod's map, one box each: ticked, the mod is in it. Null when its map has only one. */
function presentInField(mod: GameLayerDocument): HTMLElement | null {
  const numbers = scenariosToOffer(mod);
  if (numbers.length < 2) {
    return null;
  }
  const field = makeElement("div", text.presentIn, "mod-form-field");
  const rows = makeElement("div", "", "scenario-rows");
  const present = gameLayerScenarios(mod);
  for (const number of numbers) {
    const row = makeElement("label", "", "scenario-row");
    const box = makeElement("input");
    box.type = "checkbox";
    box.id = `present-in-${number}`;
    box.checked = present.includes(number);
    box.disabled = number === mod.scenario;
    box.addEventListener("change", () => {
      if (modDocument?.kind === "gameLayer") {
        const others = gameLayerScenarios(modDocument).filter((other) => other !== number);
        setModDocument(withOtherScenarios(modDocument, box.checked ? [...others, number] : others));
        // The details were drawn again: the keyboard stays on the same box.
        document.getElementById(box.id)?.focus();
      }
    });
    const name = makeElement("span", text.scenarioNumber(number));
    const when = scenarioWhen(worldOf(mod.stage), number);
    if (when !== "") {
      name.append(makeElement("small", when));
    }
    row.append(box, name);
    rows.append(row);
  }
  field.append(rows, makeElement("span", text.presentInHelp));
  return field;
}

/** The selected copy's details: what it is a copy of, where it is, and its element as captured. */
function showCopyDetails(): void {
  const tunnel = isTunnel(selectedCopy) ? tunnelOf(selectedCopy) : undefined;
  if (modDocument !== null && isTunnel(selectedCopy) && tunnel !== undefined) {
    const name = selectedCopy;
    const facts = makeElement("dl");
    // The direction (the arrow in the ring: the player lands facing it), typed in degrees, or turned with the rotate tool.
    const direction = makeElement("input", "", "direction-input");
    direction.type = "number";
    direction.step = "1";
    direction.value = String(Math.round(tunnel.direction * 100) / 100);
    direction.title = text.createInfo.directionHelp;
    direction.addEventListener("change", () => {
      const degrees = Number(direction.value);
      if (modDocument !== null && direction.value !== "" && Number.isFinite(degrees)) {
        setModDocument(withTunnelMoved(modDocument, name, { direction: ((degrees % 360) + 360) % 360 }));
      }
    });
    const directionCell = makeElement("dd");
    directionCell.append(direction, makeElement("span", " °", "muted"));
    facts.append(makeElement("dt", text.position), makeElement("dd", vectorText(tunnel.position)));
    facts.append(makeElement("dt", text.createInfo.direction), directionCell);
    facts.append(makeElement("dt", text.createInfo.radius), makeElement("dd", String(tunnel.radius)));
    createDetails.replaceChildren(makeElement("h2", text.createInfo[name]), makeElement("p", text.createInfo.tunnelHelp, "muted"), facts);
    return;
  }
  const placement = modDocument?.placements.find((candidate) => candidate.id === selectedCopy);
  if (modDocument === null || placement === undefined) {
    createDetails.replaceChildren(
      ...(modDocument === null
        ? []
        : [
            makeElement("h2", text.createInfo.kinds[modDocument.kind]),
            // The mod's details (moved from View, 2026-12-04): kept in the session as typed, no redraw.
            ...modInfoForm(
              modDocument.info ?? EMPTY_MOD_INFO,
              (next) => {
                if (modDocument !== null) {
                  modDocument = withModInfo(modDocument, next);
                }
              },
              modDocument.kind === "gameLayer" ? presentInField(modDocument) : null,
            ),
            makeElement("p", text.createInfo.nothingSelected, "muted"),
          ]),
      // As View: the terrain's materials in the scene mode.
      ...(modDocument !== null && currentMode === "scene" ? sceneMaterials(createMaterialPieces()) : []),
    );
    return;
  }
  const limit = worldLimitOf(modDocument);
  if (limit !== null && selectedGroup() === limit.group) {
    showWorldLimitDetails(limit);
    return;
  }
  // Its name, and in the window's top right corner the pin that puts it at the top of the list (under the two tunnels).
  const pin = makeElement("button", "", "pin-button");
  pin.append(icon("pin", 14));
  pin.classList.toggle("pressed", placement.pinned);
  pin.title = placement.pinned ? text.createInfo.unpin : text.createInfo.pin;
  pin.setAttribute("aria-pressed", String(placement.pinned));
  pin.addEventListener("click", () => {
    if (modDocument !== null) {
      setModDocument(withPlacementPinned(modDocument, placement.id, !placement.pinned));
    }
  });
  // A zone's number, as its floating label (and View's title) shows it.
  const boxNumber = copyBoxNumbers.get(placement.id);
  const title = makeElement("h2", boxNumber === undefined ? placement.label : `#${boxNumber} · ${placement.label}`, "pinnable");
  if (modDocument.kind === "gameLayer") {
    title.prepend(modMark());
  }
  createDetails.replaceChildren(title, pin);
  if (!isFixedPlacement(placement) && !hasOwnNameField(placement)) {
    createDetails.append(elementNameForm(placement));
  }
  if (isRecyclePair(placement)) {
    showRecycleDetails(placement);
    return;
  }
  if (isBarrel(placement)) {
    showBarrelDetails(placement);
    return;
  }
  if (isCamera(placement)) {
    // Its name typed in its title's place.
    title.replaceWith(cameraTitle(placement));
    createDetails.append(makeElement("p", text.cameraBlock.help, "muted"), ...cameraSections(placement), ...cameraUsers(placement));
    return;
  }
  if (tunnelOfPlacement(placement) !== null || isReturnCannon(placement)) {
    showTunnelPlacementDetails(placement);
    return;
  }
  if (isMovingCamera(placement)) {
    showIntroCameraDetails(placement);
    return;
  }
  if (isModelPlacement(placement)) {
    showModelPlacementDetails(placement);
    return;
  }
  const floorBox = floorBoxOf(placement);
  if (floorBox !== null) {
    // Its size typed in metres (its scale is the game's); no name: it is the sublayer's own.
    const metres = placement.scale.map((side) => side * FLOOR_BOX_METRES) as unknown as Vec3;
    createDetails.append(
      sizeForm(metres, (size) => {
        const scale = size.map((side) => Math.max(1, Math.abs(side)) / FLOOR_BOX_METRES) as unknown as Vec3;
        if (modDocument !== null) {
          setModDocument(withPlacementTransformed(modDocument, placement.id, { scale }));
        }
      }),
      makeElement("p", text.createInfo.floorBoxHelp[floorBox], "muted"),
    );
    return;
  }
  if (isDangerZone(placement)) {
    createDetails.append(
      sizeForm(placement.scale, (scale) => {
        if (modDocument !== null) {
          setModDocument(withPlacementTransformed(modDocument, placement.id, { scale }));
        }
      }),
      makeElement("p", isDeathZone(placement) ? text.dangerZone.deathHelp : text.dangerZone.surviveHelp, "muted"),
    );
    return;
  }
  if (isWorldResetBlock(placement)) {
    const words = text.createInfo;
    const facts = makeElement("dl");
    for (const [name, value] of [
      [text.position, vectorText(placement.position)],
      [text.rotation, vectorText(placement.rotation)],
      [text.scale, vectorText(placement.scale)],
    ] as const) {
      facts.append(makeElement("dt", name), makeElement("dd", value));
    }
    // What it takes away: one checkbox each ("Taken away").
    const reset = worldResetOf(placement);
    const choices = ([
      ["fog", words.worldResetFog, words.worldResetFogHelp],
      ["actorDecor", words.worldResetDecor, words.worldResetDecorHelp],
      // The glow and the confetti are a sublayer's (its mood, its floor's effect).
      ...(modDocument.kind === "sublayer"
        ? ([
            ["glow", words.worldResetGlow, words.worldResetGlowHelp],
            ["effect", words.worldResetConfetti, words.worldResetConfettiHelp],
          ] as const)
        : []),
    ] as const).map(([key, name, help]) => {
      const label = makeElement("label", "", "shown-as");
      label.title = help;
      const box = makeElement("input");
      box.type = "checkbox";
      box.checked = isTakenAway(reset, key);
      box.addEventListener("change", () => {
        if (modDocument !== null) {
          setModDocument(withWorldReset(modDocument, placement.id, withTakenAway(worldResetOf(placement), key, box.checked)));
        }
      });
      label.append(makeElement("span", name), box, makeElement("span", words.worldResetTakenAway, "muted"));
      return label;
    });
    createDetails.append(makeElement("p", words.worldResetHelp, "muted"), facts, ...choices);
    if (modDocument.kind === "sublayer") {
      createDetails.append(worldResetMoodChoice(placement));
    }
    return;
  }
  if (isCustomRain(placement)) {
    showCustomRainDetails(placement);
    return;
  }
  if (isWaterBlock(placement)) {
    showWaterDetails(placement);
    return;
  }
  if (isVoxelSolid(placement)) {
    showVoxelSolidDetails(placement);
    return;
  }
  if (isScriptBlock(placement)) {
    showScriptDetails(placement);
    return;
  }
  if (isRegion(placement)) {
    showRegionDetails(placement);
    return;
  }
  if (isTriggerArea(placement)) {
    showTriggerAreaDetails(placement);
    return;
  }
  if (isSwitchAnd(placement)) {
    const facts = makeElement("dl");
    facts.append(makeElement("dt", text.position), makeElement("dd", vectorText(placement.position)));
    createDetails.append(makeElement("p", text.switchLinks.andHelp, "muted"), facts, ...switchSection(placement, switchSlotsOf(placement, null)));
    return;
  }
  const asset = assetOfPlacement(placement);
  if (asset === undefined) {
    createDetails.append(makeElement("p", text.createInfo.assetMissing, "muted"));
    return;
  }
  const element = asset.element;
  const shape = assetShapesOf.get(asset.key)?.[0];
  const rows: [string, string][] = [
    [text.createInfo.capturedFrom, text.assetFrom(asset.stage, asset.scenario)],
    [text.className, element.className],
    [text.unit, element.unitName],
    [text.list, element.list],
    ["Id", element.id],
    [text.position, vectorText(placement.position)],
    [text.rotation, vectorText(placement.rotation)],
    [text.scale, vectorText(placement.scale)],
  ];
  const object = capturedAsObject(element, shape ?? { pieceGeometry: null, piecePrimitive: null, modelName: null });
  // A zone of the voxel list (a rain, a dig…): its role first, as View says it.
  if (simpleShapeOf(object) !== null && editModeOf(object) !== "area") {
    rows.unshift([text.role, text.toolRoles[terrainToolRole(object)]]);
  }
  if (shape?.pieceGeometry != null) {
    rows.push([text.piece, shape.pieceGeometry]);
    const problem = pieceProblems.get(shape.pieceGeometry);
    if (problem !== undefined && problem !== null) {
      rows.push([text.pieceProblem, problem]);
    }
  }
  if (asset.parts.length > 0) {
    rows.push([text.createInfo.group, text.createInfo.parts(asset.parts.length)]);
  }
  rows.push([text.createInfo.dependencies, text.assetDependencies(asset.dependencies.length)]);
  const facts = makeElement("dl");
  for (const [term, value] of rows) {
    facts.append(makeElement("dt", term), makeElement("dd", value));
  }
  // An eraser piece, as View says it (what it does in the game).
  const eraserFlag = element.fields["IsEraser"];
  if (shape?.pieceGeometry != null && (eraserFlag === true || (typeof eraserFlag === "object" && eraserFlag !== null && Object.values(eraserFlag)[0] === true))) {
    createDetails.append(makeElement("p", text.eraser, "muted"));
  }
  createDetails.append(facts, ...previewSettings(placement, asset, shape), ...elementSections(object, { presets: assetPresetsOf.get(asset.key) ?? {}, stage: asset.stage, scenario: asset.scenario, painters: createPainters(placement, shape?.pieceGeometry ?? null), pieceMaterials: false }, (index) => showCreateChangeOutput(object, index)));
  if (element.className.startsWith("Npc")) {
    createDetails.append(poseSection(element.unitName, element.fields, placement));
  }
  createDetails.append(makeElement("h3", text.links));
  if (element.links.length === 0) {
    createDetails.append(makeElement("div", text.noLinks, "muted"));
  }
  for (const link of element.links) {
    const verb = link.linkType === "Write" ? text.turnsOn : link.linkType === "Read" ? text.uses : "→";
    createDetails.append(makeElement("div", `${link.name} ${verb} « ${link.targetLabel} »`));
  }
  const all = makeElement("details");
  all.append(makeElement("summary", text.fields), makeElement("pre", JSON.stringify(element.fields, null, 1)));
  createDetails.append(makeElement("h3", ""), all);
}

/**
 * A tunnel IN or OUT of the catalogue (the risky mode): what it is, where its ring is, its direction (typed in degrees,
 * or turned with the rotate tool) and its radius, as a sublayer's own tunnels show them.
 */
/** A tunnel IN or OUT, or a sublayer's return cannon: where it is, and its turn around the vertical (all it has). */
function showTunnelPlacementDetails(placement: ModPlacement): void {
  const tunnel = placementTunnel(placement);
  const cannon = isReturnCannon(placement);
  const direction = makeElement("input", "", "direction-input");
  direction.type = "number";
  direction.step = "1";
  direction.value = String(Math.round(tunnel.direction * 100) / 100);
  direction.title = cannon ? text.createInfo.cannonDirectionHelp : text.createInfo.directionHelp;
  direction.addEventListener("change", () => {
    const degrees = Number(direction.value);
    if (modDocument !== null && direction.value !== "" && Number.isFinite(degrees)) {
      setModDocument(withPlacementTransformed(modDocument, placement.id, { rotation: [0, ((degrees % 360) + 360) % 360, 0] }));
    }
  });
  const directionCell = makeElement("dd");
  directionCell.append(direction, makeElement("span", " °", "muted"));
  const facts = makeElement("dl");
  facts.append(makeElement("dt", text.position), makeElement("dd", vectorText(tunnel.position)));
  facts.append(makeElement("dt", text.createInfo.direction), directionCell);
  if (cannon) {
    createDetails.append(makeElement("p", text.createInfo.returnCannonHelp, "muted"), facts);
    return;
  }
  facts.append(makeElement("dt", text.createInfo.radius), makeElement("dd", String(tunnel.radius)));
  const help = tunnelOfPlacement(placement) === "arrival" ? text.builtIns.tunnelIn : text.builtIns.tunnelOut;
  createDetails.append(makeElement("p", `${help}. ${text.createInfo.tunnelPlacementHelp}`, "muted"), facts);
}

/**
 * Three number fields side by side (x, y, z) for a vector of a RecycleVoxel box; `change` gets the three numbers once
 * one is changed (Enter, or leaving the field), unless one is not a number.
 */
function vectorFields(values: Vec3, change: (values: Vec3) => void, lettered = false): HTMLElement {
  const cell = makeElement("dd", "", "vector-fields");
  const inputs = values.map((value, index) => {
    const input = makeElement("input", "", "vector-input");
    input.type = "number";
    input.step = "any";
    input.value = String(Math.round(value * 1000) / 1000);
    input.title = AXES[index] ?? "";
    input.setAttribute("aria-label", AXES[index] ?? "");
    return input;
  });
  for (const input of inputs) {
    input.addEventListener("change", () => {
      const numbers = inputs.map((field) => Number(field.value));
      if (inputs.every((field) => field.value !== "") && numbers.every(Number.isFinite)) {
        change([numbers[0] ?? 0, numbers[1] ?? 0, numbers[2] ?? 0]);
      }
    });
  }
  // Out of a row that names them, each field has its letter.
  cell.append(
    ...inputs.map((input, index) => {
      if (!lettered) {
        return input;
      }
      const named = makeElement("label", AXES[index] ?? "", "vector-letter");
      named.append(input);
      return named;
    }),
  );
  return cell;
}

/**
 * A RecycleVoxel pair's Properties: what it is, the box to edit (A or B: the view's handles and grips follow), that box's
 * place, turn and size typed in, and the link the game reads from A to B.
 */
function showRecycleDetails(pair: ModPlacement & { readonly target: PlacementTransform }): void {
  const choice = makeElement("nav", "", "choices");
  for (const [name, label] of [
    ["source", text.recycle.boxA],
    ["target", text.recycle.boxB],
  ] as const) {
    const button = makeElement("button", label);
    button.type = "button";
    button.setAttribute("aria-pressed", String(editedBox === name));
    button.addEventListener("click", () => {
      editedBox = name;
      showCopyDetails();
      updateTools();
      requestRender();
    });
    choice.append(button);
  }
  const box = recycleBox(pair, editedBox);
  const changeBox = (change: Partial<PlacementTransform>): void => {
    if (modDocument !== null) {
      setModDocument(withRecycleBoxChanged(modDocument, pair.id, editedBox, change));
    }
  };
  const facts = makeElement("dl");
  facts.append(makeElement("dt", text.position), vectorFields(box.position, (position) => changeBox({ position })));
  facts.append(makeElement("dt", text.rotation), vectorFields(box.rotation, (rotation) => changeBox({ rotation })));
  facts.append(makeElement("dt", text.recycle.size), vectorFields(box.scale, (scale) => changeBox({ scale })));
  const about = makeElement("dl");
  about.append(makeElement("dt", text.className), makeElement("dd", RECYCLE_VOXEL_NAME));
  about.append(makeElement("dt", text.recycle.link), makeElement("dd", "RecycleTarget → B"));
  createDetails.append(
    makeElement("p", text.recycle.help, "muted"),
    makeElement("h3", text.recycle.boxes),
    choice,
    facts,
    makeElement("p", text.recycle.gripHelp, "muted"),
    about,
  );
}

/** "A barrel" or "An element" pressed on a Barrel before one is chosen in its list (null: as its shot is). */
let barrelAimShown: { readonly id: string; readonly kind: "barrel" | "element" } | null = null;

/**
 * A Barrel's Properties (DESIGN.md "Barrel properties"): what it is, what the move tool moves (the barrel or its
 * landing), both places typed in, how far and which way it shoots, its flight's settings, and what it is made of.
 */
function showBarrelDetails(placement: ModPlacement): void {
  const words = text.barrel;
  const shot = barrelOf(placement);
  const choice = makeElement("nav", "", "choices");
  choice.setAttribute("aria-label", words.parts);
  for (const [name, label] of [
    ["barrel", words.barrel],
    ["landing", words.landing],
  ] as const) {
    const button = makeElement("button", label);
    button.type = "button";
    button.setAttribute("aria-pressed", String(editedBarrelPart === name));
    button.addEventListener("click", () => {
      editedBarrelPart = name;
      showCopyDetails();
      updateTools();
      requestRender();
    });
    choice.append(button);
  }
  const change = (next: Partial<BarrelShot>): void => {
    if (modDocument !== null) {
      setModDocument(withBarrel(modDocument, placement.id, { ...barrelOf(placement), ...next }));
    }
  };
  // Its type: on its base, or the barrel alone.
  const isAlone = shot.alone === true;
  const type = makeElement("nav", "", "choices");
  type.setAttribute("aria-label", words.type);
  for (const [alone, label] of [
    [false, words.withBase],
    [true, words.alone],
  ] as const) {
    const button = makeElement("button", label);
    button.type = "button";
    button.setAttribute("aria-pressed", String(isAlone === alone));
    button.addEventListener("click", () => {
      if (modDocument !== null) {
        setModDocument(withBarrel(modDocument, placement.id, withAlone(barrelOf(placement), alone)));
      }
    });
    type.append(button);
  }
  // What it shoots to: a place, the next barrel of a chain, or an element of the mod (the two last chosen in a list).
  const aimedAt = barrelAimShown?.id === placement.id ? barrelAimShown.kind : (shot.to?.kind ?? "place");
  const aims = makeElement("nav", "", "choices");
  aims.setAttribute("aria-label", words.target);
  for (const kind of ["place", "barrel", "element"] as const) {
    const button = makeElement("button", words.targets[kind]);
    button.type = "button";
    button.setAttribute("aria-pressed", String(aimedAt === kind));
    button.addEventListener("click", () => {
      barrelAimShown = kind === "place" ? null : { id: placement.id, kind };
      if (kind === "place" && modDocument !== null) {
        setModDocument(withBarrel(modDocument, placement.id, withTarget(barrelOf(placement), null)));
      } else {
        showCopyDetails();
      }
    });
    aims.append(button);
  }
  const targetRow = makeElement("label", "", "barrel-target");
  if (aimedAt !== "place" && modDocument !== null) {
    const offered = inListOrder(modDocument, aimedAt === "barrel" ? nextBarrels(modDocument, placement.id) : modDocument.placements.filter(canLandOn));
    const list = makeElement("select");
    const option = (value: string, name: string): HTMLOptionElement => {
      const made = makeElement("option", name);
      made.value = value;
      return made;
    };
    const none = aimedAt === "element" ? words.noElement : isAlone ? words.noBarrel : words.noBarrelAbove;
    list.append(option("", offered.length === 0 ? none : words.choose), ...offered.map((each) => option(each.id, each.label)));
    list.disabled = offered.length === 0;
    list.value = shot.to?.kind === aimedAt ? shot.to.id : "";
    list.addEventListener("change", () => {
      const target = offered.find((each) => each.id === list.value);
      if (modDocument === null) {
        return;
      }
      barrelAimShown = target === undefined ? { id: placement.id, kind: aimedAt } : null;
      setModDocument(
        target === undefined
          ? withBarrel(modDocument, placement.id, withTarget(barrelOf(placement), null))
          : aimedAt === "barrel"
            ? withBarrel(modDocument, placement.id, withTarget(barrelOf(placement), { kind: "barrel", id: target.id }))
            : withBarrelToElement(modDocument, placement.id, target, topOfDrawing(target)),
      );
    });
    targetRow.append(makeElement("span", aimedAt === "barrel" ? words.nextBarrel : words.nextElement), list);
  }
  // Once DK is inside: it waits for the player's button, or shoots by itself.
  const inside = makeElement("nav", "", "choices");
  inside.setAttribute("aria-label", words.inside);
  for (const [itself, label] of [
    [false, words.waits],
    [true, words.itself],
  ] as const) {
    const button = makeElement("button", label);
    button.type = "button";
    button.setAttribute("aria-pressed", String((shot.itself === true) === itself));
    button.addEventListener("click", () => {
      if (modDocument !== null) {
        setModDocument(withBarrel(modDocument, placement.id, withItself(barrelOf(placement), itself)));
      }
    });
    inside.append(button);
  }
  const moveTo = (part: BarrelPart, position: Vec3): void => {
    if (modDocument !== null) {
      setModDocument(withBarrelPartMoved(modDocument, placement.id, part, position));
    }
  };
  const { distance, rise } = barrelReach(placement);
  const distanceCell = makeElement("dd");
  distanceCell.title = words.distanceHelp;
  distanceCell.append(words.distanceValue(shownNumber(distance)));
  if (Math.abs(rise) >= 0.005) {
    distanceCell.append(makeElement("span", words.rise(shownNumber(Math.abs(rise)), rise > 0), "muted"));
  }
  const directionCell = makeElement("dd");
  const flown = flightOf(placement);
  directionCell.append(words.directionValue(shownNumber(placement.rotation[1])), makeElement("span", isAlone ? words.facesLanding : words.leansAtLanding(shownNumber(flown.lean)), "muted"));
  const facts = makeElement("dl");
  facts.append(makeElement("dt", words.position), vectorFields(placement.position, (position) => moveTo("barrel", position)));
  facts.append(makeElement("dt", words.landing), vectorFields(flown.landing, (landing) => moveTo("landing", landing)));
  facts.append(makeElement("dt", words.distance), distanceCell);
  facts.append(makeElement("dt", words.direction), directionCell);
  // Its flight: the arc's height (the barrel alone: on its base it shoots straight), then its checkboxes.
  const [low, high] = BARREL_ARC_LIMITS;
  const arc = makeElement("input", "", "arc-height");
  arc.type = "number";
  arc.min = String(low);
  arc.max = String(high);
  arc.step = "any";
  arc.value = String(shot.arcHeight);
  arc.title = words.arcHeightHelp;
  arc.addEventListener("change", () => {
    const height = Number(arc.value);
    if (arc.value !== "" && Number.isFinite(height)) {
      change({ arcHeight: Math.min(high, Math.max(low, height)) });
    } else {
      arc.value = String(barrelOf(placement).arcHeight);
    }
  });
  const arcCell = makeElement("dd");
  arcCell.append(arc, makeElement("span", " m", "muted"));
  const flight = makeElement("dl");
  flight.append(makeElement("dt", words.arcHeight), arcCell);
  const check = (name: string, help: string, checked: boolean, changed: (checked: boolean) => Partial<BarrelShot>): HTMLElement => {
    const label = makeElement("label", "", "barrel-check");
    label.title = help;
    const box = makeElement("input");
    box.type = "checkbox";
    box.checked = checked;
    box.addEventListener("change", () => change(changed(box.checked)));
    label.append(box, makeElement("span", name));
    return label;
  };

  const about = makeElement("dl");
  about.append(makeElement("dt", words.className), makeElement("dd", isAlone ? words.aloneClassValue : words.classValue));
  about.append(makeElement("dt", words.link), makeElement("dd", words.linkValue));
  createDetails.append(
    makeElement("p", words.help, "muted"),
    choice,
    facts,
    makeElement("h3", words.target),
    aims,
    ...(aimedAt === "place" ? [] : [targetRow]),
    makeElement("p", words.targetHelp[aimedAt], "choice-help"),
    // On its base, it always waits for the player.
    ...(isAlone ? [makeElement("h3", words.inside), inside] : []),
    makeElement("h3", words.type),
    type,
    makeElement("p", isAlone ? words.aloneHelp : words.withBaseHelp, "muted"),
    makeElement("h3", words.flight),
    ...(isAlone ? [flight] : []),
    check(words.fast, words.fastHelp, shot.fast, (fast) => ({ fast })),
    ...(isAlone ? [check(words.straight, words.straightHelp, shot.straight, (straight) => ({ straight }))] : []),
    check(words.slow, words.slowHelp, shot.slow === true, (slow) => ({ slow })),
    makeElement("h3", words.classTitle),
    makeElement("p", isAlone ? words.aloneClassHelp : words.classHelp, "muted"),
    about,
  );
}
// "Class, links" is shut at first, then as the user leaves it.
setFoldShut(text.barrel.classTitle, true);

// ---------- Create: the texts of a copy, an NPC's dialogue or a banana's name (editor/viewer/gameTexts.ts) ----------

/** The language the Dialogue (or Name) tab shows (the Parameters' Language at first, then the tab's own choice). */
let dialogueLanguage: GameLanguage = DEFAULT_LANGUAGE;
/** The copies whose game texts are being read (asked once). */
const dialoguesLoading = new Set<string>();

/** The kind of conversation of a copy, when it is a game NPC with simple balloons (null otherwise). */
function dialogueKindOfPlacement(placement: ModPlacement): DialogueKind | null {
  const asset = assetOfPlacement(placement);
  return asset === undefined ? null : dialogueKindOfAsset(asset);
}

/**
 * True when the Dialogue tab offers "Gives a banana" to a copy: an NPC that can give one (not Grumpy), in a sublayer (its
 * banana is one of the sublayer's floor).
 */
function bananaOfferedTo(placement: ModPlacement): boolean {
  const asset = assetOfPlacement(placement);
  return modDocument?.kind === "sublayer" && asset !== undefined && canGiveBanana(asset.element.unitName, asset.element.className);
}

/**
 * True when the Dialogue tab shows for a copy of an NPC that talks its own way in the game (Cranky…: not one balloon
 * nor a conversation), only to make it give a banana: its own lines cannot be changed.
 */
function ownDialogueOffered(placement: ModPlacement): boolean {
  return modDocument !== null && dialogueOffer(assetOfPlacement(placement), modDocument.kind)?.own === null;
}

/** The name a copy has in every language (a game banana's, a game checkpoint's), or null: none. */
function nameKindOfPlacement(placement: ModPlacement): GameNameKind | null {
  return nameKindOfAsset(assetOfPlacement(placement));
}

/**
 * The texts tab's button: shown while a game NPC with simple balloons ("Dialogue"), a game banana or a game
 * checkpoint ("Name") is selected (else back to Properties).
 */
function updateDialogueTabButton(placement: ModPlacement | undefined): boolean {
  const named = placement !== undefined && nameKindOfPlacement(placement) !== null;
  const shown = placement !== undefined && (named || dialogueKindOfPlacement(placement) !== null || ownDialogueOffered(placement));
  createDialogueTabButton.hidden = !shown;
  createDialogueTabButton.textContent = named ? text.dialogue.nameTab : text.dialogueTab;
  if (!shown && createInfoTab === "dialogue") {
    setCreateInfoTab(selectedCopy === null ? "list" : "properties");
  }
  return shown;
}

/** Reads the game's lines of a copy's NPC (every language) and gives the copy its dialogue. */
function loadDialogue(placement: ModPlacement, kind: DialogueKind): void {
  const asset = assetOfPlacement(placement);
  if (asset === undefined || dialoguesLoading.has(placement.id)) {
    return;
  }
  dialoguesLoading.add(placement.id);
  void api
    .npcTexts(asset.stage, asset.element.id)
    .then((texts) => {
      if (modDocument !== null && modDocument.placements.some((candidate) => candidate.id === placement.id && candidate.dialogue === undefined)) {
        setModDocument(withPlacementDialogue(modDocument, placement.id, newDialogue(kind, texts, asset.element.links)));
      }
    })
    .catch((error: unknown) => {
      statusText.textContent = errorText(error);
    })
    .finally(() => dialoguesLoading.delete(placement.id));
}

/** Reads the names the game gives a copy's original (every language) and gives the copy its name. */
function loadName(placement: ModPlacement, kind: GameNameKind): void {
  const asset = assetOfPlacement(placement);
  if (asset === undefined || dialoguesLoading.has(placement.id)) {
    return;
  }
  dialoguesLoading.add(placement.id);
  void api
    .gameNameTexts(asset.stage, asset.element.id, kind.field)
    .then((texts) => {
      if (modDocument !== null && modDocument.placements.some((candidate) => candidate.id === placement.id && candidate[kind.field] === undefined)) {
        setModDocument(withPlacementName(modDocument, placement.id, kind, newGameName(kind, texts)));
      }
    })
    .catch((error: unknown) => {
      statusText.textContent = errorText(error);
    })
    .finally(() => dialoguesLoading.delete(placement.id));
}

/** Changes the selected NPC's dialogue. */
function changeDialogue(id: string, change: (dialogue: NpcDialogue) => NpcDialogue): void {
  const dialogue = modDocument?.placements.find((candidate) => candidate.id === id)?.dialogue;
  if (modDocument !== null && dialogue !== undefined) {
    setModDocument(withPlacementDialogue(modDocument, id, change(dialogue)));
  }
}

/** Changes the selected banana's or checkpoint's name. */
function changeName(id: string, kind: GameNameKind, change: (name: GameName) => GameName): void {
  const name = modDocument?.placements.find((candidate) => candidate.id === id)?.[kind.field];
  if (modDocument !== null && name !== undefined) {
    setModDocument(withPlacementName(modDocument, id, kind, change(name)));
  }
}

/** The levels' moods (their environment profiles), read from the game once, when first needed. */
let environmentMoodsRead: Promise<readonly { readonly environment: string; readonly profiles: readonly string[] }[]> | null = null;

/** A World mood block's Mood: the level's own, or a profile of a level of the game (by level, then profile). */
// ---------- Create: a custom rain's settings ----------

/** The palette a custom rain's material is shown in: the one it was picked in, else the first piece's of the mod. */
function customRainPalette(rain: CustomRain): string | null {
  return rain.palette ?? modPiecePalette();
}

/** The palette of the mod's first copied voxel piece (the one a rain or a Write block shows its material in), or null. */
function modPiecePalette(): string | null {
  for (const placement of modDocument?.placements ?? []) {
    const asset = assetOfPlacement(placement);
    if (asset !== undefined && asset.element.list === "VoxelObjList" && copyObjectOf(placement)?.pieceGeometry != null) {
      return placement.palette ?? ownPaletteOf(asset) ?? null;
    }
  }
  return null;
}

/** The material slots a custom rain can fall on: those of the mod's pieces, and those the mod's custom rains leave. */
function customRainTargets(): string[] {
  const slots = new Set<string>();
  for (const placement of modDocument?.placements ?? []) {
    if (isCustomRain(placement)) {
      slots.add(customRainOf(placement).material);
      continue;
    }
    const piece = copyObjectOf(placement)?.pieceGeometry;
    for (const slot of piece == null ? [] : (pieceMaterialNames.get(piece) ?? [])) {
      slots.add(placement.materials?.[slot] ?? slot);
    }
  }
  return [...slots].sort((a, b) => a.localeCompare(b));
}

/** A Water block's Properties: its type in buttons, its look in a list. */
function showWaterDetails(placement: ModPlacement): void {
  const words = text.water;
  const water = waterOf(placement);
  const facts = makeElement("dl");
  for (const [name, value] of [
    [text.position, vectorText(placement.position)],
    [text.rotation, vectorText(placement.rotation)],
    [text.scale, vectorText(placement.scale)],
  ] as const) {
    facts.append(makeElement("dt", name), makeElement("dd", value));
  }
  const line = (name: string, control: HTMLElement): HTMLDivElement => {
    const row = makeElement("div", "", "rain-line");
    row.append(makeElement("span", name, "rain-name"), control, makeElement("span", "", "rain-value"));
    return row;
  };
  const types = makeElement("div", "", "choices");
  for (const [type, name] of [
    ["normal", words.normal],
    ["poison", words.poison],
    ["icy", words.icy],
  ] as const satisfies readonly (readonly [WaterType, string])[]) {
    const button = makeElement("button", name);
    button.setAttribute("aria-pressed", String(type === water.type));
    button.addEventListener("click", () => {
      if (modDocument !== null && type !== waterOf(placement).type) {
        setModDocument(withWater(modDocument, placement.id, { ...waterOf(placement), type }));
      }
    });
    types.append(button);
  }
  const looks = makeElement("select");
  for (const look of WATER_LOOKS) {
    const option = makeElement("option", words.looks[look]);
    option.value = look;
    looks.append(option);
  }
  looks.value = water.look;
  looks.addEventListener("change", () => {
    const look = WATER_LOOKS.find((candidate) => candidate === looks.value);
    if (modDocument !== null && look !== undefined) {
      setModDocument(withWater(modDocument, placement.id, { ...waterOf(placement), look }));
    }
  });
  const lines = makeElement("div", "", "rain-lines");
  lines.append(line(words.type, types), makeElement("p", words.typeNote, "muted"), line(words.look, looks), makeElement("p", words.lookNote, "muted"));
  createDetails.append(makeElement("p", words.help, "muted"), facts, makeElement("h3", words.section), lines);
}

/**
 * Keeps a change of the Properties once the focus has moved on (a Tab, a click, Enter), then gives the focus back to the
 * field it is in, made again with the Properties (found by its id).
 */
function keepingFocus(change: () => void): void {
  window.setTimeout(() => {
    const focused = document.activeElement;
    const id = focused instanceof HTMLElement && createDetails.contains(focused) ? focused.id : "";
    change();
    if (id !== "") {
      document.getElementById(id)?.focus();
    }
  }, 0);
}

/** The elements whose Properties have a name field of their own, with their own rules. */
function hasOwnNameField(placement: ModPlacement): boolean {
  return isCamera(placement) || isVoxelSolid(placement) || isRegion(placement) || isTriggerArea(placement);
}

/**
 * An element's name, typed in its Properties: the same name and limits as the right click's
 * "Rename…", kept when the field is left or on Enter. A refused name shows on the field: red, the reason as its tooltip.
 */
function elementNameForm(placement: ModPlacement): HTMLElement {
  const longest = isScriptBlock(placement) ? SCRIPT_NAME_MAX : ELEMENT_NAME_MAX;
  const form = makeElement("div", "", "mod-form");
  const label = makeElement("label", text.rename.field);
  const input = makeElement("input");
  input.type = "text";
  input.id = "element-name";
  input.maxLength = longest;
  input.value = placement.label;
  input.title = text.rename.fieldHelp;
  const typed = (): string | null => {
    const name = elementName(input.value, longest);
    input.classList.toggle("invalid", name === null);
    input.title = name === null ? text.rename.refused(longest) : text.rename.fieldHelp;
    return name;
  };
  input.addEventListener("input", typed);
  input.addEventListener("change", () =>
    keepingFocus(() => {
      const name = typed();
      if (modDocument !== null && name !== null && name !== placement.label) {
        setModDocument(withPlacementRenamed(modDocument, placement.id, name));
        statusText.textContent = text.rename.done(placement.label, name);
      }
    }),
  );
  label.append(input);
  form.append(label);
  return form;
}

/** A box's size typed in metres, under its caption (the form of a Trigger area's Properties). */
function sizeForm(size: Vec3, change: (size: Vec3) => void): HTMLElement {
  const form = makeElement("div", "", "mod-form");
  const field = makeElement("div", "", "mod-form-field");
  field.append(makeElement("span", text.triggerArea.size), vectorFields(size, change));
  form.append(field);
  return form;
}

/**
 * The world limit's Properties, when its whole group is selected: one size for all its boxes (the
 * invisible wall's; the others follow), then the boxes, a click selecting one alone.
 */
function showWorldLimitDetails(limit: NonNullable<ReturnType<typeof worldLimitOf>>): void {
  const words = text.worldLimit;
  const list = makeElement("div", "", "region-inside");
  for (const box of limit.boxes) {
    const row = makeElement("div", "", "list-row");
    const color = boxColorOf(box);
    const floorBox = floorBoxOf(box);
    const name = makeElement("span", box.label, "row-name");
    if (color !== null) {
      name.prepend(colourSwatch(color));
    }
    row.append(name, makeElement("span", floorBox === null ? words.mood : floorBox === "landing" ? "" : words.boxes[floorBox], "element-kind"));
    row.addEventListener("click", (event) => selectCopy(box.id, true, undefined, event.shiftKey));
    list.append(row);
  }
  createDetails.replaceChildren(
    makeElement("h2", limit.group),
    sizeForm(limit.wall.scale.map((side) => side * FLOOR_BOX_METRES) as unknown as Vec3, (size) => {
      if (modDocument !== null) {
        setModDocument(withWorldLimitChanged(modDocument, { size }));
      }
    }),
    makeElement("p", words.help, "muted"),
    list,
  );
}

/**
 * A Trigger area's Properties (editor/viewer/triggerArea.ts): its name, its size, and
 * the scripts that start when DK enters it.
 */
function showTriggerAreaDetails(placement: ModPlacement): void {
  const words = text.triggerArea;
  const form = makeElement("div", "", "mod-form");
  const nameLabel = makeElement("label", words.name);
  const name = makeElement("input");
  name.type = "text";
  name.id = "trigger-area-name";
  name.maxLength = TRIGGER_AREA_NAME_MAX;
  name.value = placement.label;
  const mark = (): string | null => {
    const refusal = triggerAreaNameRefusal(name.value);
    name.classList.toggle("invalid", refusal !== null);
    name.title = refusal ?? "";
    return refusal;
  };
  name.addEventListener("input", mark);
  name.addEventListener("change", () =>
    keepingFocus(() => {
      if (modDocument !== null && mark() === null && name.value.trim() !== placement.label) {
        setModDocument(withPlacementRenamed(modDocument, placement.id, name.value.trim()));
      }
    }),
  );
  nameLabel.append(name);
  const size = makeElement("div", "", "mod-form-field");
  size.append(
    makeElement("span", words.size),
    vectorFields(placement.scale, (scale) => {
      if (modDocument !== null) {
        setModDocument(withPlacementTransformed(modDocument, placement.id, { scale }));
      }
    }),
  );
  form.append(nameLabel, size);
  const mod = modDocument;
  const starts = mod === null ? [] : inShownOrder(mod, assetOfPlacement, mod.placements.filter((each) => isScriptBlock(each) && scriptTargets(scriptOf(each)).events.includes(placement.id)));
  createDetails.append(
    form,
    makeElement("p", words.help, "muted"),
    makeElement("h3", words.starts),
    ...(starts.length === 0 ? [makeElement("p", words.startsNothing, "muted")] : starts.map((script) => makeElement("p", script.label))),
  );
}

/**
 * A region's Properties (editor/viewer/regionBlock.ts): its name and description, its
 * To do list (notes for the user or for the AI), its colour, its place and size typed in, and the mod's elements inside
 * it (a click selects one). A refused change shows on its field: red, the reason as its tooltip.
 */
function showRegionDetails(placement: ModPlacement): void {
  const words = text.region;
  const region = regionOf(placement);
  const commit = (made: ModDocument | RegionRefusal, field: HTMLInputElement | HTMLTextAreaElement | null): void => {
    if (typeof made !== "string") {
      setModDocument(made);
    } else if (field !== null) {
      field.classList.add("invalid");
      field.title = REGION_REFUSALS[made];
    }
  };
  // Its name and description: kept when the field is left (or Enter, for the name): one step of Undo, not one a letter.
  const form = makeElement("div", "", "mod-form");
  const nameLabel = makeElement("label", words.name);
  const name = makeElement("input");
  name.type = "text";
  name.id = "region-name";
  name.maxLength = REGION_NAME_MAX;
  name.value = placement.label;
  name.addEventListener("input", () => {
    const refusal = regionNameRefusal(name.value);
    name.classList.toggle("invalid", refusal !== null);
    name.title = refusal === null ? "" : REGION_REFUSALS[refusal];
  });
  name.addEventListener("change", () =>
    keepingFocus(() => {
      if (modDocument !== null && name.value.trim() !== placement.label) {
        commit(withRegionNamed(modDocument, placement.id, name.value), name);
      }
    }),
  );
  nameLabel.append(name);
  const descriptionLabel = makeElement("label", words.description);
  const description = makeElement("textarea");
  description.id = "region-description";
  description.rows = 4;
  description.maxLength = REGION_DESCRIPTION_MAX;
  description.value = region.description;
  description.addEventListener("change", () =>
    keepingFocus(() => {
      if (modDocument !== null && description.value !== region.description) {
        commit(withRegionDescription(modDocument, placement.id, description.value), description);
      }
    }),
  );
  descriptionLabel.append(description);
  form.append(nameLabel, descriptionLabel);

  // Its To do list: a box to tick and the text of each task, a cross (on hover) to take it away; Enter adds one.
  const tasks = makeElement("ul", "", "todo-list");
  region.tasks.forEach((task, index) => {
    const item = makeElement("li", "", task.done ? "todo-item done" : "todo-item");
    const box = makeElement("input");
    box.type = "checkbox";
    box.checked = task.done;
    box.setAttribute("aria-label", words.done);
    box.addEventListener("change", () => {
      if (modDocument !== null) {
        commit(withRegionTaskDone(modDocument, placement.id, index, box.checked), null);
      }
    });
    const remove = makeElement("button", "", "todo-remove");
    remove.append(icon("close", 12));
    remove.title = words.removeTask;
    remove.addEventListener("click", () => {
      if (modDocument !== null) {
        commit(withRegionTaskRemoved(modDocument, placement.id, index), null);
      }
    });
    item.append(box, makeElement("span", task.text, "todo-text"), remove);
    tasks.append(item);
  });
  const add = makeElement("input", "", "todo-add");
  add.type = "text";
  add.id = "region-task-add";
  add.maxLength = REGION_TASK_MAX;
  add.placeholder = words.addTask;
  add.addEventListener("input", () => add.classList.remove("invalid"));
  add.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      keepingFocus(() => {
        if (modDocument !== null && add.value.trim() !== "") {
          commit(withRegionTaskAdded(modDocument, placement.id, add.value), add);
        }
      });
    }
  });
  const doneCount = region.tasks.filter((task) => task.done).length;
  const tasksNote = makeElement("p", region.tasks.length === 0 ? words.noTask : words.tasksDone(doneCount, region.tasks.length), "muted");

  // Its colour: one square each, the chosen one outlined (as a Script block's).
  const colours = makeElement("div", "", "script-colours");
  for (const color of REGION_COLOR_NAMES) {
    const swatch = makeElement("button", "", "script-colour");
    swatch.style.background = REGION_COLORS[color];
    swatch.title = words.colours[color];
    swatch.setAttribute("aria-pressed", String(color === region.color));
    swatch.addEventListener("click", () => {
      if (modDocument !== null && color !== region.color) {
        setModDocument(withRegionColor(modDocument, placement.id, color));
      }
    });
    colours.append(swatch);
  }

  // Its place and size (metres), typed in; it is always straight.
  const transform = (change: Partial<PlacementTransform>): void => {
    if (modDocument !== null) {
      setModDocument(withPlacementTransformed(modDocument, placement.id, change));
    }
  };
  const facts = makeElement("dl");
  facts.append(makeElement("dt", text.position), vectorFields(placement.position, (position) => transform({ position })));
  facts.append(makeElement("dt", words.size), vectorFields(placement.scale, (scale) => transform({ scale })));

  // The mod's elements inside it, as rows of the list: a click selects one, a double click goes close to it.
  const mod = modDocument;
  const places = new Map(mod === null ? [] : inListOrder(mod, mod.placements).map((copy, index) => [copy.id, index]));
  // The tunnels first, then the copies in the order of Create's list.
  const inside = mod === null ? [] : [...elementsInside(mod, placement.id)].sort((a, b) => (places.get(a.id) ?? -1) - (places.get(b.id) ?? -1));
  const insideList = makeElement("div", "", "region-inside");
  insideList.title = words.insideHelp;
  for (const element of inside) {
    const copy = modDocument?.placements.find((candidate) => candidate.id === element.id);
    const row = makeElement("div", "", "list-row");
    row.append(
      makeElement("span", isTunnel(element.id) ? text.createInfo[element.id] : element.name, "row-name"),
      makeElement("span", copy === undefined ? text.tunnelKind : copyKind(copy), "element-kind"),
    );
    row.addEventListener("click", (event) => selectCopy(element.id, true, undefined, event.shiftKey));
    row.addEventListener("dblclick", () => focusCopy(element.id));
    insideList.append(row);
  }

  createDetails.append(
    makeElement("p", words.help, "muted"),
    form,
    makeElement("h3", words.tasks),
    tasks,
    add,
    tasksNote,
    makeElement("h3", words.colour),
    colours,
    facts,
    makeElement("p", words.straight, "muted"),
    makeElement("h3", words.inside),
    makeElement("p", words.insideCount(inside.length), "muted"),
    insideList,
  );
}

/** A custom rain's Properties: its area, its drops, what they do, the material, its order. */
function showCustomRainDetails(placement: ModPlacement): void {
  const words = text.customRain;
  const rain = customRainOf(placement);
  const change = (next: Partial<CustomRain>): void => {
    if (modDocument !== null) {
      setModDocument(withCustomRain(modDocument, placement.id, { ...customRainOf(placement), ...next }));
    }
  };
  const lines = (): HTMLDivElement => makeElement("div", "", "rain-lines");
  const line = (name: string, help: string, control: HTMLElement, value: HTMLElement | null = null): HTMLDivElement => {
    const row = makeElement("div", "", "rain-line");
    row.title = help;
    row.append(makeElement("span", name, "rain-name"), control, value ?? makeElement("span", "", "rain-value"));
    return row;
  };
  // A slider with its value (fixed width: the sliders never move); kept when let go.
  const slider = (key: keyof typeof CUSTOM_RAIN_STEPS, name: string, help: string, unit: string): HTMLDivElement => {
    const [low, high] = CUSTOM_RAIN_LIMITS[key];
    const step = CUSTOM_RAIN_STEPS[key];
    const input = makeElement("input");
    input.type = "range";
    input.min = String(low);
    input.max = String(high);
    input.step = String(step);
    input.value = String(rain[key]);
    const value = makeElement("span", "", "rain-value");
    const show = (): void => {
      value.textContent = `${Number(input.value).toLocaleString("en-US", { maximumFractionDigits: 2 })} ${unit}`;
    };
    show();
    input.addEventListener("input", show);
    input.addEventListener("change", () => change({ [key]: Number(input.value) }));
    return line(name, help, input, value);
  };
  // Buttons of which one is pressed.
  const choices = <Choice extends string>(options: readonly (readonly [Choice, string, string])[], chosen: Choice, choose: (choice: Choice) => void): HTMLDivElement => {
    const group = makeElement("div", "", "choices");
    for (const [choice, name, help] of options) {
      const button = makeElement("button", name);
      button.title = help;
      button.setAttribute("aria-pressed", String(choice === chosen));
      button.addEventListener("click", () => {
        if (choice !== chosen) {
          choose(choice);
        }
      });
      group.append(button);
    }
    return group;
  };
  const whole = (key: "seed" | "priority", help: string): HTMLInputElement => {
    const [low, high] = CUSTOM_RAIN_LIMITS[key];
    const input = makeElement("input", "", "rain-number");
    input.type = "number";
    input.step = "1";
    input.min = String(low);
    input.max = String(high);
    input.value = String(rain[key]);
    input.title = help;
    input.addEventListener("change", () => {
      const read = Number(input.value);
      if (input.value !== "" && Number.isInteger(read) && read >= low && read <= high) {
        change({ [key]: read });
      }
    });
    return input;
  };

  // The area: a box centred on its place, or a cylinder standing on it (switching keeps the same space: its base moves).
  const area = lines();
  area.append(
    line(
      words.shape,
      "",
      choices(
        [
          ["AreaCubeCenter", words.box, ""],
          ["AreaCylinderBase", words.cylinder, ""],
        ] as const,
        rain.model,
        (model) => {
          if (modDocument !== null) {
            setModDocument(withCustomRainModel(modDocument, placement.id, model));
          }
        },
      ),
    ),
  );
  const drops = lines();
  drops.append(
    slider("interval", words.interval, words.intervalHelp, "m"),
    slider("intervalJitter", words.intervalJitter, words.intervalJitterHelp, "m"),
    slider("width", words.width, words.widthHelp, "m"),
    slider("widthJitter", words.widthJitter, words.widthHelp, "m"),
    slider("height", words.height, words.heightHelp, "m"),
    slider("heightJitter", words.heightJitter, words.heightHelp, "m"),
    slider("slopeLimit", words.slopeLimit, words.slopeLimitHelp, "°"),
    line(words.seed, words.seedHelp, whole("seed", words.seedHelp)),
  );
  const behaviour = lines();
  behaviour.append(
    line(
      words.behaviourName,
      "",
      choices(
        [
          ["paint", words.paint, words.paintHelp],
          ["onTop", words.onTop, words.onTopHelp],
          ["dig", words.dig, words.digHelp],
        ] as const,
        rain.behaviour,
        (chosen: RainBehaviour) => change({ behaviour: chosen }),
      ),
    ),
  );
  if (rain.behaviour === "dig") {
    behaviour.append(slider("digDepth", words.digDepth, words.digHelp, "m"));
  }
  // The material: its square and name (in the palette it was picked in, else the pieces'); a click opens the window.
  const material = lines();
  const palette = customRainPalette(rain);
  const leaves = makeElement("button", "", "piece-material-choice");
  const square = makeElement("span", "", "piece-material-square");
  const showMaterial = (palettes: VoxelMaterialPresets | null): void => {
    const name = palettes !== null && palette !== null ? materialOfSlot(palettes, palette, rain.material) : null;
    leaves.title = palette === null ? rain.material : `${rain.material} · ${palette}`;
    leaves.replaceChildren(...materialLabel(name, rain.material));
    square.replaceChildren(materialSquare(rain.material, name));
    leavesInfo.show(name, rain.material, palette);
  };
  const leavesInfo = materialInfo();
  showMaterial(gamePalettes);
  if (gamePalettes === null) {
    void readGamePalettes().then(showMaterial, () => undefined);
  }
  leaves.addEventListener("click", () => void chooseRainMaterial(placement.id));
  const leavesCell = makeElement("div", "", "rain-material");
  leavesCell.append(square, leaves);
  const target = makeElement("select");
  const option = (value: string, name: string): HTMLOptionElement => {
    const made = makeElement("option", name);
    made.value = value;
    return made;
  };
  const targets = customRainTargets();
  if (rain.target !== null && !targets.includes(rain.target)) {
    targets.push(rain.target);
  }
  target.append(option("", words.anyMaterial), ...targets.map((slot) => option(slot, slot)));
  target.value = rain.target ?? "";
  const nameTargets = (palettes: VoxelMaterialPresets): void => {
    for (const entry of target.options) {
      const name = entry.value === "" || palette === null ? null : materialOfSlot(palettes, palette, entry.value);
      if (name !== null) {
        entry.textContent = `${name} (${entry.value})`;
      }
    }
  };
  if (gamePalettes !== null) {
    nameTargets(gamePalettes);
  } else {
    void readGamePalettes().then(nameTargets, () => undefined);
  }
  target.addEventListener("change", () => change({ target: target.value === "" ? null : target.value }));
  material.append(line(words.leaves, words.leavesHelp, leavesCell), leavesInfo.element, line(words.fallsOn, words.fallsOnHelp, target));
  const order = lines();
  order.append(line(words.priority, words.priorityHelp, whole("priority", words.priorityHelp)));

  const facts = makeElement("dl");
  for (const [name, value] of [
    [text.position, vectorText(placement.position)],
    [text.rotation, vectorText(placement.rotation)],
    [text.scale, vectorText(placement.scale)],
  ] as const) {
    facts.append(makeElement("dt", name), makeElement("dd", value));
  }
  createDetails.append(
    makeElement("p", words.help, "muted"),
    facts,
    makeElement("h3", words.area),
    area,
    makeElement("h3", words.drops),
    drops,
    makeElement("h3", words.behaviour),
    behaviour,
    makeElement("h3", words.material),
    material,
    makeElement("h3", words.order),
    order,
  );
}

/** A Camera's title: its icon, and its name to type (empty, the automatic one). */
function cameraTitle(placement: ModPlacement): HTMLElement {
  const words = text.cameraBlock;
  const title = makeElement("div", "", "camera-title pinnable");
  const name = makeElement("input");
  name.type = "text";
  name.id = "camera-name";
  name.maxLength = CAMERA_NAME_MAX;
  name.value = placement.label;
  name.title = words.nameHelp;
  name.setAttribute("aria-label", words.name);
  name.addEventListener("change", () =>
    keepingFocus(() => {
      if (modDocument !== null && name.value.trim() !== placement.label) {
        setModDocument(withCameraName(modDocument, placement.id, name.value));
      }
    }),
  );
  title.append(icon("camera", 16), name);
  return title;
}

/**
 * The Properties every camera has (the same for all the editor's cameras): the picture of what it
 * shows, the view put there and the camera put at the view, and what is moved: the camera, or the point it looks at. For
 * a Camera, and for the intro camera's start or end (none while its "All" is chosen).
 */
function cameraSections(placement: ModPlacement): HTMLElement[] {
  const edited = editedCamera(placement);
  cameraPicture.show(edited?.aim ?? null);
  if (edited === null) {
    return [];
  }
  const words = text.cameraBlock;
  const { view: chosenView, aim } = edited;
  cameraPicture.canvas.setAttribute("role", "img");
  cameraPicture.canvas.setAttribute("aria-label", words.pictureOf(placement.label));
  const seeing = seenThrough !== null;
  const through = makeElement("button", seeing ? words.back : words.seeThrough);
  through.type = "button";
  through.title = words.seeThroughHelp;
  through.classList.toggle("pressed", seeing);
  through.setAttribute("aria-pressed", String(seeing));
  through.addEventListener("click", () => {
    if (seenThrough !== null) {
      leaveSeeThrough();
    } else {
      startSeeThrough(placement.id);
      showCopyDetails();
    }
  });
  const toMyView = makeElement("button", words.toMyView);
  toMyView.type = "button";
  toMyView.title = words.toMyViewHelp;
  toMyView.disabled = seeing;
  toMyView.addEventListener("click", () => {
    if (modDocument !== null) {
      setModDocument(withCameraViewAim(modDocument, placement.id, chosenView, aimOfMyView(placement.id, aim)));
    }
  });
  const buttons = makeElement("div", "", "camera-buttons");
  buttons.append(through, toMyView);
  const choice = makeElement("nav", "", "choices");
  choice.setAttribute("aria-label", words.move);
  choice.title = words.moveHelp;
  for (const [name, label] of [
    ["camera", words.camera],
    ["lookAt", words.looksAt],
  ] as const) {
    const button = makeElement("button", label);
    button.type = "button";
    button.setAttribute("aria-pressed", String(editedAimPart === name));
    button.addEventListener("click", () => {
      editedAimPart = name;
      showCopyDetails();
      updateTools();
      requestRender();
    });
    choice.append(button);
  }
  const fields = makeElement("dl", "", "camera-place");
  fields.append(
    vectorFields(
      editedAimPart === "camera" ? aim.camera : aim.lookAt,
      (position) => {
        if (modDocument !== null) {
          setModDocument(withCameraPartMoved(modDocument, placement.id, chosenView, editedAimPart, position));
        }
      },
      true,
    ),
  );
  const { distance, down } = aimReach(aim);
  const reach = makeElement("p", `${words.distance} ${words.distanceValue(shownNumber(distance))}`, "camera-reach");
  const degrees = Math.round(Math.abs(down));
  reach.append(makeElement("span", down >= 0 ? words.looksDown(String(degrees)) : words.looksUp(String(degrees)), "muted"));
  return [makeElement("h3", words.picture), cameraPicture.canvas, buttons, makeElement("h3", words.move), choice, fields, reach];
}

/** The return camera's checkbox: it shows the intro's view, or its own. */
function sameAsIntroChoice(placement: ModPlacement): HTMLElement {
  const label = makeElement("label", "", "barrel-check");
  label.title = text.createInfo.sameAsIntroHelp;
  const box = makeElement("input");
  box.type = "checkbox";
  box.id = "same-as-intro";
  box.checked = showsIntroView(placement);
  box.addEventListener("change", () => {
    if (modDocument !== null) {
      setModDocument(withReturnCameraSame(modDocument, placement.id, box.checked));
    }
  });
  label.append(box, makeElement("span", text.createInfo.sameAsIntro));
  return label;
}

/**
 * The Properties of the intro camera and of the return camera: its place, and its framing. A
 * return camera that shows the intro's view shows the intro's settings, greyed.
 */
function showIntroCameraDetails(placement: ModPlacement): void {
  if (!isReturnCamera(placement)) {
    createDetails.append(makeElement("p", text.createInfo.introCameraHelp, "muted"), ...movingCameraSections(placement));
    return;
  }
  createDetails.append(makeElement("p", text.createInfo.returnCameraHelp, "muted"), sameAsIntroChoice(placement));
  const intro = showsIntroView(placement) ? modDocument?.placements.find(isIntroCamera) : undefined;
  if (intro === undefined) {
    createDetails.append(...movingCameraSections(placement));
    return;
  }
  // Each a direct child of the panel, as its titles are folds (editor/renderer/propertyFolds.ts).
  for (const section of movingCameraSections(intro)) {
    section.classList.add("same-as-intro");
    for (const control of [section, ...section.querySelectorAll("button, input")]) {
      if (control instanceof HTMLButtonElement || control instanceof HTMLInputElement) {
        control.disabled = true;
      }
    }
    createDetails.append(section);
  }
}

/** What the intro and return cameras share: which part is edited, its picture and place, and how long it goes. */
function movingCameraSections(placement: ModPlacement): HTMLElement[] {
  const words = text.createInfo.introFraming;
  const cameras = introCamerasOf(placement);
  // What the tools move: all of it (its point), its start or its end camera (as a RecycleVoxel pair's A and B).
  const choice = makeElement("nav", "", "choices");
  for (const [name, label] of [
    ["point", words.point],
    ["start", words.start],
    ["end", words.end],
  ] as const) {
    const button = makeElement("button", label);
    button.type = "button";
    button.setAttribute("aria-pressed", String(editedIntroPart === name));
    button.addEventListener("click", () => {
      editedIntroPart = name;
      showCopyDetails();
      updateTools();
      requestRender();
    });
    choice.append(button);
  }
  const partHelp = makeElement("p", (isReturnCamera(placement) ? words.returnPartHelp : words.partHelp)[editedIntroPart], "muted");
  const facts = makeElement("dl");
  if (editedIntroPart === "point") {
    facts.append(makeElement("dt", text.position), makeElement("dd", vectorText(placement.position)));
  }
  // How long: not a place, so a field.
  const [low, high] = INTRO_DURATION_LIMITS;
  const duration = makeElement("input", "", "rain-number");
  duration.type = "number";
  duration.step = "10";
  duration.min = String(low);
  duration.max = String(high);
  duration.value = String(cameras.duration);
  duration.title = words.durationHelp;
  duration.addEventListener("change", () => {
    const read = Number(duration.value);
    if (modDocument !== null && duration.value !== "" && Number.isInteger(read) && read >= low && read <= high) {
      setModDocument(withIntroCameras(modDocument, placement.id, { ...introCamerasOf(placement), duration: read }));
    }
  });
  const durationRow = makeElement("div", "", "rain-line");
  durationRow.title = words.durationHelp;
  durationRow.append(makeElement("span", words.duration, "rain-name"), duration, makeElement("span", words.steps, "rain-value"));
  const lines = makeElement("div", "", "rain-lines");
  lines.append(durationRow);
  const reset = makeElement("button", words.reset);
  reset.title = words.resetHelp;
  reset.disabled = placement.introCameras === undefined;
  reset.addEventListener("click", () => {
    if (modDocument !== null) {
      setModDocument(withIntroCameras(modDocument, placement.id, DEFAULT_INTRO_CAMERAS));
    }
  });
  return [choice, partHelp, facts, ...cameraSections(placement), makeElement("h3", words.title), makeElement("p", words.help, "muted"), lines, reset];
}

/** A slot's name and help in the Switches section. */
function switchSlotWords(slot: SwitchSlot): [string, string] {
  const words = text.switchLinks;
  if (slot.key.startsWith("link:")) {
    const name = slot.key.slice("link:".length);
    return [slot.direction === "write" ? words.turnsOn(name) : words.reads(name), words.ownHelp];
  }
  if (slot.key.startsWith("input")) {
    return [words.input(slot.key.slice("input".length)), words.inputHelp];
  }
  const named: Readonly<Record<string, [string, string]>> = {
    appear: [words.appear, words.appearHelp],
    disappear: [words.disappear, words.disappearHelp],
    taken: [words.taken, words.takenHelp],
    output: [words.output, words.outputHelp],
  };
  return named[slot.key] ?? [slot.key, ""];
}

/** The Switches section of a copy: one menu per slot (none, the mod's switches, "New switch…"). */
function switchSection(placement: ModPlacement, slots: readonly SwitchSlot[]): HTMLElement[] {
  if (slots.length === 0) {
    return [];
  }
  const option = (value: string, label: string): HTMLOptionElement => {
    const made = makeElement("option", label);
    made.value = value;
    return made;
  };
  const lines = makeElement("div", "", "rain-lines");
  for (const slot of slots) {
    const [name, help] = switchSlotWords(slot);
    const menu = makeElement("select", "", "dialogue-switch");
    menu.append(option("", text.switchLinks.none));
    for (const entry of modDocument?.switches ?? []) {
      menu.append(option(entry.id, entry.name));
    }
    menu.append(option("new", text.dialogue.newSwitch));
    const current = modDocument === null ? null : switchInSlot(modDocument, placement, slot.key);
    menu.value = current?.id ?? "";
    menu.addEventListener("change", () => {
      if (modDocument === null) {
        return;
      }
      if (menu.value !== "new") {
        setModDocument(withSwitchLink(modDocument, placement.id, slot.key, menu.value === "" ? null : menu.value));
        return;
      }
      menu.value = current?.id ?? "";
      askName(
        (typed) => {
          if (modDocument === null) {
            return;
          }
          const made = withSwitch(modDocument, typed);
          setModDocument(withSwitchLink(made.document, placement.id, slot.key, made.id));
        },
        {
          title: text.dialogue.newSwitchTitle,
          action: text.categories.create,
          initial: "",
          taken: (modDocument?.switches ?? []).map((entry) => entry.name),
          placeholder: text.dialogue.switchName,
          maxLength: SWITCH_NAME_MAX,
          clean: (value) => (value.trim() === "" ? null : value.trim()),
        },
      );
    });
    const row = makeElement("div", "", "rain-line");
    row.title = help;
    row.append(makeElement("span", name, "rain-name"), menu, makeElement("span", "", "rain-value"));
    lines.append(row);
  }
  return [makeElement("h3", text.switchLinks.title), makeElement("p", text.switchLinks.help, "muted"), lines];
}

/** The copies a script's event or action can name, by kind ("rule": the script's other rules). */
function scriptChoices(script: Script, kind: ScriptEventKind | ScriptActionKind, ownRule: string | null): [string, string][] {
  return modDocument === null ? [] : scriptChoicesOf(modDocument, assetOfPlacement, selectedCopy ?? "", script.rules, kind, ownRule, text.script.rule);
}

/** A Script block's Properties: its form, how it plays, its colour, then its steps or its rules. */
function showScriptDetails(placement: ModPlacement): void {
  const words = text.script;
  const script = scriptOf(placement);
  const change = (next: Partial<Script>): void => {
    if (modDocument !== null) {
      setModDocument(withScriptKeepingCamera(modDocument, placement.id, { ...scriptOf(placement), ...next }));
    }
  };
  const option = (value: string, label: string): HTMLOptionElement => {
    const made = makeElement("option", label);
    made.value = value;
    return made;
  };
  const line = (name: string, help: string, control: HTMLElement, end: HTMLElement = makeElement("span", "", "rain-value")): HTMLDivElement => {
    const row = makeElement("div", "", "rain-line");
    row.title = help;
    row.append(makeElement("span", name, "rain-name"), control, end);
    return row;
  };
  const choices = <Choice extends string>(options: readonly (readonly [Choice, string, string])[], chosen: Choice, choose: (choice: Choice) => void): HTMLDivElement => {
    const group = makeElement("div", "", "choices");
    for (const [choice, name, help] of options) {
      const button = makeElement("button", name);
      button.title = help;
      button.setAttribute("aria-pressed", String(choice === chosen));
      button.addEventListener("click", () => {
        if (choice !== chosen) {
          choose(choice);
        }
      });
      group.append(button);
    }
    return group;
  };
  const removeButton = (remove: () => void): HTMLButtonElement => {
    const button = makeElement("button", "", "icon-button");
    button.append(icon("trash", 14));
    button.title = words.remove;
    button.addEventListener("click", remove);
    return button;
  };
  const addButton = (name: string, add: () => void, full: boolean): HTMLButtonElement => {
    const button = makeElement("button", "");
    button.append(icon("add", 14), makeElement("span", name));
    button.disabled = full;
    button.addEventListener("click", add);
    return button;
  };
  /** A kind menu and a target menu side by side (the target menu lists what fits the kind). */
  const pair = <Kind extends string>(
    kinds: Readonly<Record<Kind, string>>,
    item: { readonly kind: Kind; readonly target: string; readonly count?: number },
    ownRule: string | null,
    set: (next: { kind: Kind; target: string; count?: number }) => void,
  ): HTMLDivElement => {
    const kind = makeElement("select", "", "dialogue-switch");
    for (const [value, name] of Object.entries(kinds) as [Kind, string][]) {
      kind.append(option(value, name));
    }
    kind.value = item.kind;
    kind.addEventListener("change", () => set({ kind: kind.value as Kind, target: "" }));
    const target = makeElement("select", "", "dialogue-switch");
    const both = makeElement("div", "", "event-selects");
    both.append(kind, target);
    if (item.kind === "bananas") {
      // It names no copy: all the mod's bananas, or how many of them.
      const total = modDocument === null ? 0 : bananasOf(modDocument, assetOfPlacement).length;
      target.append(option("", text.scriptPage.bananaCount(undefined, total)), ...Array.from({ length: total }, (_, index) => option(String(index + 1), text.scriptPage.bananaCount(index + 1, total))));
      target.value = item.count === undefined || total === 0 ? "" : String(Math.min(item.count, total));
      target.addEventListener("change", () => set({ kind: item.kind, target: "", ...(target.value === "" ? {} : { count: Number(target.value) }) }));
      return both;
    }
    const available = scriptChoices(script, item.kind as ScriptEventKind | ScriptActionKind, ownRule);
    target.append(option("", available.length === 0 ? words.nothing : words.choose));
    for (const [value, name] of available) {
      target.append(option(value, name));
    }
    target.value = available.some(([value]) => value === item.target) ? item.target : "";
    target.addEventListener("change", () => set({ kind: item.kind, target: target.value }));
    return both;
  };
  const waitInput = (wait: number, set: (wait: number) => void): HTMLInputElement => {
    const input = makeElement("input", "", "rain-number");
    input.type = "number";
    input.step = "0.5";
    input.min = "0";
    input.max = String(SCRIPT_WAIT_MAX);
    input.value = String(wait);
    input.title = words.waitHelp;
    input.addEventListener("change", () => {
      const read = Number(input.value);
      if (input.value !== "" && Number.isFinite(read) && read >= 0 && read <= SCRIPT_WAIT_MAX) {
        set(read);
      }
    });
    return input;
  };
  const replaced = <Item>(list: readonly Item[], index: number, item: Item): Item[] => list.map((old, at) => (at === index ? item : old));
  const without = <Item>(list: readonly Item[], index: number): Item[] => list.filter((_, at) => at !== index);
  /** The actions of a step or a rule: one row each, then "Add an action". */
  const actionRows = (lines: HTMLElement, then: readonly ScriptAction[], set: (then: ScriptAction[]) => void): void => {
    then.forEach((action, index) => {
      lines.append(
        line(
          index === 0 ? words.then : "",
          "",
          pair(words.actions, action, null, (next) => set(replaced(then, index, next))),
          removeButton(() => set(without(then, index))),
        ),
      );
    });
    lines.append(line("", "", addButton(words.addAction, () => set([...then, { kind: "appear", target: "" }]), then.length >= SCRIPT_LIST_MAX)));
  };

  const facts = makeElement("dl");
  facts.append(makeElement("dt", text.position), makeElement("dd", vectorText(placement.position)));
  const top = makeElement("div", "", "rain-lines");
  // The memory's two choices, "stays" and "resets" each in its colour.
  const memory = choices(
    [
      ["once", words.remembered, words.rememberedHelp],
      ["again", words.everyVisit, words.everyVisitHelp],
    ] as const,
    script.remembered ? "once" : "again",
    (chosen) => change({ remembered: chosen === "once" }),
  );
  [...memory.children].forEach((button, index) => button.replaceChildren(memoryWords(index === 0)));
  if (script.form !== "lanes") {
    top.append(
      line(
        words.form,
        "",
        choices(
          [
            ["steps", words.steps, words.stepsHelp],
            ["rules", words.rules, words.rulesHelp],
          ] as const,
          script.form,
          (form) => change({ form }),
        ),
      ),
    );
  }
  top.append(line(words.memory, "", memory));
  const colours = makeElement("div", "", "script-colours");
  for (const [name, color] of Object.entries(SCRIPT_COLORS) as [ScriptColor, string][]) {
    const swatch = makeElement("button", "", "script-colour");
    swatch.style.background = color;
    swatch.title = name;
    swatch.setAttribute("aria-pressed", String(name === script.color));
    swatch.addEventListener("click", () => change({ color: name }));
    colours.append(swatch);
  }
  top.append(line(words.color, "", colours));
  createDetails.append(makeElement("p", words.help, "muted"), facts, top);

  // A script made in the Script environment: what it holds, and the way there.
  if (script.form === "lanes") {
    const editInScript = makeElement("button", words.editInScript);
    editInScript.addEventListener("click", () => setEnvironment("script"));
    const lanes = script.lanes ?? DEFAULT_LANES;
    createDetails.append(makeElement("p", words.lanesSummary(lanes.events.length, lanes.rows.reduce((sum, cards) => sum + cards.length, 0)), "muted"), editInScript);
    return;
  }

  if (script.form === "steps") {
    const start = makeElement("div", "", "rain-lines");
    type StartKind = (typeof START_EVENT_KINDS)[number];
    const startEvents = Object.fromEntries(START_EVENT_KINDS.map((kind) => [kind, words.events[kind]])) as Record<StartKind, string>;
    const isStart = (event: ScriptEvent): event is ScriptEvent & { readonly kind: StartKind } => event.kind !== "rule" && event.kind !== "script";
    start.append(line(words.start, "", pair(startEvents, script.start === null || !isStart(script.start) ? { kind: "taken" as const, target: "" } : script.start, null, (next) => change({ start: next }))));
    createDetails.append(start);
    script.steps.forEach((step, index) => {
      const lines = makeElement("div", "", "rain-lines");
      const setStep = (next: Partial<typeof step>): void => change({ steps: replaced(script.steps, index, { ...step, ...next }) });
      lines.append(line(words.wait, words.waitHelp, waitInput(step.wait, (wait) => setStep({ wait })), removeButton(() => change({ steps: without(script.steps, index) }))));
      actionRows(lines, step.then, (then) => setStep({ then }));
      createDetails.append(makeElement("h3", words.step(index + 1)), lines);
    });
    createDetails.append(addButton(words.addStep, () => change({ steps: [...script.steps, { wait: 0, then: [] }] }), script.steps.length >= SCRIPT_LIST_MAX));
    return;
  }
  script.rules.forEach((rule, index) => {
    const lines = makeElement("div", "", "rain-lines");
    const setRule = (next: Partial<typeof rule>): void => change({ rules: replaced(script.rules, index, { ...rule, ...next }) });
    lines.append(
      line(
        words.when,
        "",
        choices(
          [
            ["all", words.all, ""],
            ["any", words.any, ""],
          ] as const,
          rule.when,
          (when) => setRule({ when }),
        ),
        removeButton(() => change({ rules: without(script.rules, index) })),
      ),
    );
    rule.events.forEach((event, at) => {
      lines.append(line("", "", pair(words.events, event, rule.id, (next: ScriptEvent) => setRule({ events: replaced(rule.events, at, next) })), removeButton(() => setRule({ events: without(rule.events, at) }))));
    });
    lines.append(line("", "", addButton(words.addEvent, () => setRule({ events: [...rule.events, { kind: "taken", target: "" }] }), rule.events.length >= SCRIPT_LIST_MAX)));
    lines.append(line(words.wait, words.waitHelp, waitInput(rule.wait, (wait) => setRule({ wait }))));
    actionRows(lines, rule.then, (then) => setRule({ then }));
    createDetails.append(makeElement("h3", words.rule(rule.id)), lines);
  });
  createDetails.append(
    addButton(words.addRule, () => change({ rules: [...script.rules, { id: newRuleId(script), when: "all", events: [{ kind: "taken", target: "" }], wait: 0, then: [] }] }), script.rules.length >= SCRIPT_LIST_MAX),
  );
}

/**
 * A Dig block's material, the one it takes away: one of the mod's Write blocks' (the only ones it digs), each named in
 * the palette of a Write block that has it.
 */
function digMaterialLines(
  solid: VoxelSolid,
  change: (next: Partial<VoxelSolid>) => void,
  line: (name: string, help: string, control: HTMLElement) => HTMLDivElement,
): HTMLDivElement {
  const words = text.solid;
  const paletteOfSlot = new Map<string, string | null>();
  for (const other of modDocument?.placements ?? []) {
    if (isVoxelSolid(other) && voxelSolidOf(other).effect === "write" && !paletteOfSlot.has(voxelSolidOf(other).material)) {
      paletteOfSlot.set(voxelSolidOf(other).material, other.palette ?? modPiecePalette());
    }
  }
  if (!paletteOfSlot.has(solid.material)) {
    paletteOfSlot.set(solid.material, null);
  }
  // A list with a picture for each material (a select cannot show one): a button, and its list under it.
  const slots = [...paletteOfSlot.keys()].sort((a, b) => a.localeCompare(b));
  const choice = makeElement("div", "", "popover-anchor material-list-choice");
  const button = makeElement("button", "", "piece-material-choice");
  const list = makeElement("div", "", "popover material-list");
  list.hidden = true;
  const entry = (slot: string, palettes: VoxelMaterialPresets | null): HTMLElement[] => {
    const palette = paletteOfSlot.get(slot) ?? null;
    const name = palettes !== null && palette !== null ? materialOfSlot(palettes, palette, slot) : null;
    return [materialPreview(slot, name), ...materialLabel(name, slot)];
  };
  const digInfo = materialInfo();
  const show = (palettes: VoxelMaterialPresets | null): void => {
    const digPalette = paletteOfSlot.get(solid.material) ?? null;
    digInfo.show(palettes !== null && digPalette !== null ? materialOfSlot(palettes, digPalette, solid.material) : null, solid.material, digPalette);
    button.replaceChildren(...entry(solid.material, palettes));
    button.title = solid.material;
    list.replaceChildren(
      ...slots.map((slot) => {
        const item = makeElement("button", "", "menu-item material-list-item");
        item.title = slot;
        item.setAttribute("aria-pressed", String(slot === solid.material));
        item.append(...entry(slot, palettes));
        item.addEventListener("click", () => {
          list.hidden = true;
          if (slot !== solid.material) {
            change({ material: slot });
          }
        });
        return item;
      }),
    );
  };
  show(gamePalettes);
  if (gamePalettes === null) {
    void readGamePalettes().then(show, () => undefined);
  }
  const close = (event: MouseEvent): void => {
    if (!choice.contains(event.target as Node)) {
      list.hidden = true;
      document.removeEventListener("mousedown", close);
    }
  };
  button.addEventListener("click", () => {
    list.hidden = !list.hidden;
    if (!list.hidden) {
      document.addEventListener("mousedown", close);
    }
  });
  choice.append(button, list);
  const lines = makeElement("div", "", "rain-lines");
  lines.append(line(words.takesAway, words.takesAwayHelp, choice), digInfo.element);
  return lines;
}

/** A Write / Erase / Dig block's Properties: its form, its effect, a Write block's material and cell size. */

function showVoxelSolidDetails(placement: ModPlacement): void {
  const words = text.solid;
  const solid = voxelSolidOf(placement);
  const change = (next: Partial<VoxelSolid>): void => {
    if (modDocument !== null) {
      setModDocument(withVoxelSolid(modDocument, placement.id, { ...voxelSolidOf(placement), ...next }));
    }
  };
  const line = (name: string, help: string, control: HTMLElement): HTMLDivElement => {
    const row = makeElement("div", "", "rain-line");
    row.title = help;
    row.append(makeElement("span", name, "rain-name"), control, makeElement("span", "", "rain-value"));
    return row;
  };
  const choices = <Choice extends string>(options: readonly (readonly [Choice, string, string])[], chosen: Choice, choose: (choice: Choice) => void): HTMLDivElement => {
    const group = makeElement("div", "", "choices");
    for (const [choice, name, help] of options) {
      const button = makeElement("button", name);
      button.title = help;
      button.setAttribute("aria-pressed", String(choice === chosen));
      button.addEventListener("click", () => {
        if (choice !== chosen) {
          choose(choice);
        }
      });
      group.append(button);
    }
    return group;
  };
  // The forms, in tiles (a picture and a name) that wrap as more come; "Model"
  // takes an imported model, at its own size (scale 1) when first chosen.
  const models = modDocument === null ? [] : modelsOf(modDocument);
  const formTiles = makeElement("div", "", "form-tiles");
  for (const [form, name, help, iconName] of [
    ["cube", words.cube, "", "formCube"],
    ["sphere", words.sphere, "", "formSphere"],
    ["cylinder", words.cylinder, "", "formCylinder"],
    ["model", words.model, models.length === 0 ? words.noModel : words.modelHelp, "formModel"],
    ["cone", words.cone, "", "formCone"],
    ["pyramid", words.pyramid, "", "formPyramid"],
    ["wedge", words.wedge, words.wedgeHelp, "formWedge"],
    ["ring", words.ring, words.ringHelp, "formRing"],
  ] as const) {
    const tile = makeElement("button", "", "form-tile");
    tile.title = help;
    tile.setAttribute("aria-pressed", String(form === solid.form));
    tile.append(icon(iconName, 20), makeElement("span", name));
    tile.disabled = form === "model" && models.length === 0;
    tile.addEventListener("click", () => {
      if (form === solid.form) {
        return;
      }
      if (form !== "model") {
        const { model: _, partMaterials: __, ...rest } = solid;
        change({ ...rest, form });
        return;
      }
      const first = models[0];
      if (modDocument !== null && first !== undefined) {
        const next = withVoxelSolid(modDocument, placement.id, { ...solid, form, model: first.id });
        setModDocument(withPlacementTransformed(next, placement.id, { scale: [1, 1, 1] }));
      }
    });
    formTiles.append(tile);
  }
  const shape = makeElement("div", "", "rain-lines");
  shape.append(
    formTiles,
    line(
      words.effect,
      "",
      choices(
        [
          ["write", words.write, words.writeHelp],
          ["erase", words.erase, words.eraseHelp],
          ["dig", words.dig, words.digHelp],
        ] as const,
        solid.effect,
        (effect) => change({ effect }),
      ),
    ),
  );
  const facts = makeElement("dl");
  for (const [name, value] of [
    [text.position, vectorText(placement.position)],
    [text.rotation, vectorText(placement.rotation)],
    [text.scale, vectorText(placement.scale)],
  ] as const) {
    facts.append(makeElement("dt", name), makeElement("dd", value));
  }
  if (solid.form === "model") {
    const modelChoice = makeElement("select");
    for (const model of models) {
      const option = makeElement("option", model.name);
      option.value = model.id;
      modelChoice.append(option);
    }
    modelChoice.value = solid.model ?? "";
    modelChoice.addEventListener("change", () => change({ model: modelChoice.value }));
    shape.append(line(words.modelChoice, words.modelChoiceHelp, modelChoice));
  }
  // A slider with its value (as the custom rain's); kept when let go.
  const slider = (value: number, low: number, high: number, step: number, unit: string, set: (read: number) => void): [HTMLInputElement, HTMLSpanElement] => {
    const input = makeElement("input");
    input.type = "range";
    input.min = String(low);
    input.max = String(high);
    input.step = String(step);
    input.value = String(value);
    const shown = makeElement("span", "", "rain-value");
    const show = (): void => {
      shown.textContent = `${Number(input.value).toLocaleString("en-US", { maximumFractionDigits: 2 })} ${unit}`;
    };
    show();
    input.addEventListener("input", show);
    input.addEventListener("change", () => set(Number(input.value)));
    return [input, shown];
  };
  // A slider of a few fixed values (the relief's), on the one nearest the value.
  const steps = (values: readonly number[], value: number, set: (read: number) => void): [HTMLInputElement, HTMLSpanElement] => {
    const nearest = values.reduce((best, candidate, index) => (Math.abs(candidate - value) < Math.abs((values[best] ?? 0) - value) ? index : best), 0);
    const input = makeElement("input");
    input.type = "range";
    input.min = "0";
    input.max = String(values.length - 1);
    input.step = "1";
    input.value = String(nearest);
    const shown = makeElement("span", "", "rain-value");
    const show = (): void => {
      shown.textContent = `${values[Number(input.value)] ?? 0} m`;
    };
    show();
    input.addEventListener("input", show);
    input.addEventListener("change", () => set(values[Number(input.value)] ?? 0));
    return [input, shown];
  };
  const valued = (name: string, help: string, [control, shown]: [HTMLElement, HTMLElement]): HTMLDivElement => {
    const row = makeElement("div", "", "rain-line");
    row.title = help;
    row.append(makeElement("span", name, "rain-name"), control, shown);
    return row;
  };
  // A cylinder's sides: round, or a prism of 3 to 12 sides.
  if (solid.form === "cylinder") {
    const sides = makeElement("select");
    const round = makeElement("option", words.round);
    round.value = "";
    sides.append(round);
    for (let count = SOLID_SIDES_LIMITS[0]; count <= SOLID_SIDES_LIMITS[1]; count++) {
      const option = makeElement("option", String(count));
      option.value = String(count);
      sides.append(option);
    }
    sides.value = solid.sides === undefined ? "" : String(solid.sides);
    sides.addEventListener("change", () => {
      const { sides: _, ...rest } = voxelSolidOf(placement);
      change(sides.value === "" ? rest : { ...rest, sides: Number(sides.value) });
    });
    shape.append(line(words.sides, words.sidesHelp, sides));
  }
  // Round edges: a cube's, a cylinder's and a ring's.
  if (ROUNDED_FORMS.includes(solid.form)) {
    shape.append(
      valued(
        words.rounding,
        words.roundingHelp,
        slider(solid.rounding ?? 0, 0, SOLID_ROUNDING_MAX, SOLID_ROUNDING_STEP, "m", (read) => {
          const { rounding: _, ...rest } = voxelSolidOf(placement);
          change(read > 0 ? { ...rest, rounding: read } : rest);
        }),
      ),
    );
  }
  // Its name, as a region's: kept when the field is left or on Enter; empty, the automatic one.
  const nameForm = makeElement("div", "", "mod-form");
  const nameLabel = makeElement("label", words.name);
  const name = makeElement("input");
  name.type = "text";
  name.id = "block-name";
  name.maxLength = VOXEL_SOLID_NAME_MAX;
  name.value = placement.label;
  name.title = words.nameHelp;
  name.addEventListener("change", () =>
    keepingFocus(() => {
      if (modDocument !== null && name.value.trim() !== placement.label) {
        setModDocument(withVoxelSolidLabel(modDocument, placement.id, name.value));
      }
    }),
  );
  nameLabel.append(name);
  nameForm.append(nameLabel);
  createDetails.append(nameForm, makeElement("p", words.help, "muted"), facts, makeElement("h3", words.form), shape);
  // Its relief: bumps on its surface (not a model's), seen with Bake.
  if (solid.form !== "model") {
    const relief: SolidRelief = solid.relief ?? { noise: "perlin", strength: 0, size: 10, seed: 1 };
    const setRelief = (next: Partial<typeof relief>): void => {
      const { relief: _, ...rest } = voxelSolidOf(placement);
      const { lowerHalf, ...made } = { ...relief, ...next };
      const kept: SolidRelief = lowerHalf === true ? { ...made, lowerHalf } : made;
      change(made.strength > 0 ? { ...rest, relief: kept } : rest);
    };
    // Only on the lower half: from none at the block's middle to all at its bottom.
    const lowerHalf = makeElement("input");
    lowerHalf.type = "checkbox";
    lowerHalf.checked = relief.lowerHalf === true;
    lowerHalf.addEventListener("change", () => {
      // Written whole (merged, unchecking would keep it); a smooth block gets a visible relief at once.
      const { relief: _, ...block } = voxelSolidOf(placement);
      const { lowerHalf: __, ...rest } = relief;
      const strength = rest.strength > 0 ? rest.strength : 2;
      change({ ...block, relief: lowerHalf.checked ? { ...rest, strength, lowerHalf: true } : { ...rest, strength } });
    });
    const seed = makeElement("input", "", "rain-number");
    seed.type = "number";
    seed.step = "1";
    seed.min = String(SOLID_RELIEF_LIMITS.seed[0]);
    seed.max = String(SOLID_RELIEF_LIMITS.seed[1]);
    seed.value = String(relief.seed);
    seed.addEventListener("change", () => {
      const read = Number(seed.value);
      if (seed.value !== "" && Number.isInteger(read) && read >= SOLID_RELIEF_LIMITS.seed[0] && read <= SOLID_RELIEF_LIMITS.seed[1]) {
        setRelief({ seed: read });
      }
    });
    const reliefLines = makeElement("div", "", "rain-lines");
    reliefLines.append(
      line(
        words.reliefNoise,
        "",
        choices(
          [
            ["value", words.noiseValue, words.noiseValueHelp],
            ["perlin", words.noisePerlin, words.noisePerlinHelp],
            ["worley", words.noiseWorley, words.noiseWorleyHelp],
          ] as const,
          relief.noise,
          // Choosing a noise on a smooth block gives it a visible relief at once.
          (noise) => setRelief(relief.strength > 0 ? { noise } : { noise, strength: 2 }),
        ),
      ),
      valued(words.reliefStrength, words.reliefStrengthHelp, steps(RELIEF_STRENGTHS, relief.strength, (read) => setRelief({ strength: read }))),
      valued(words.reliefSize, words.reliefSizeHelp, steps(RELIEF_SIZES, relief.size, (read) => setRelief({ size: read }))),
      valued(words.reliefSeed, words.reliefSeedHelp, [seed, makeElement("span", "", "rain-value")]),
      line(words.reliefLowerHalf, words.reliefLowerHalfHelp, lowerHalf),
    );
    // On or off, a checkbox in its title: off, its settings are kept, greyed, folded shut, and neither baked nor exported.
    const on = solid.relief !== undefined && solid.relief.strength > 0 && solid.reliefOff !== true;
    const toggle = makeElement("input", "", "fold-check");
    toggle.type = "checkbox";
    toggle.checked = on;
    toggle.title = words.reliefOnHelp;
    toggle.setAttribute("aria-label", words.reliefOn);
    toggle.addEventListener("change", () => {
      const { relief: _, reliefOff: __, ...block } = voxelSolidOf(placement);
      setFoldShut(words.relief, !toggle.checked);
      // Turned on, a smooth block gets a visible relief at once.
      change(toggle.checked ? { ...block, relief: relief.strength > 0 ? relief : { ...relief, strength: 2 } } : solid.relief === undefined ? block : { ...block, relief: solid.relief, reliefOff: true });
    });
    const reliefTitle = makeElement("h3", words.relief);
    reliefTitle.prepend(toggle);
    if (!on) {
      reliefTitle.dataset["foldShut"] = "true";
      reliefLines.classList.add("off");
      for (const control of reliefLines.querySelectorAll<HTMLInputElement | HTMLButtonElement>("input, button, select")) {
        control.disabled = true;
      }
    }
    createDetails.append(reliefTitle, makeElement("p", words.reliefHelp, on ? "muted" : "muted off"), reliefLines);
  }
  // Bakes this block alone (a cut: the Write blocks it cuts), to see its shape without baking the whole mod.
  const bakeOne = makeElement("button", words.bakeBlock);
  bakeOne.id = "bake-block";
  const nothing = blockJobs(placement.id).length === 0;
  bakeOne.title = nothing ? words.bakeBlockNothing : words.bakeBlockHelp;
  bakeOne.disabled = baking || nothing;
  bakeOne.addEventListener("click", () => void bakeBlock(placement.id));
  bakeBlockButton = bakeOne;
  // Out of the folds: it bakes the whole block, whatever is folded.
  bakeOne.dataset["unfolded"] = "";
  createDetails.append(bakeOne);
  if (solid.effect === "dig") {
    createDetails.append(digMaterialLines(solid, change, line));
    return;
  }
  if (solid.effect !== "write") {
    createDetails.append(makeElement("p", words.cutNote, "muted"));
    return;
  }
  // The material: its square and name (in the block's palette, else the mod's pieces'); a click opens the window. A
  // model keeps its parts' materials.
  const palette = placement.palette ?? modPiecePalette();
  const button = makeElement("button", "", "piece-material-choice");
  const square = makeElement("span", "", "piece-material-square");
  const showMaterial = (palettes: VoxelMaterialPresets | null): void => {
    const name = palettes !== null && palette !== null ? materialOfSlot(palettes, palette, solid.material) : null;
    button.title = palette === null ? solid.material : `${solid.material} · ${palette}`;
    button.replaceChildren(...materialLabel(name, solid.material));
    square.replaceChildren(materialSquare(solid.material, name));
    writeInfo.show(name, solid.material, palette);
  };
  const writeInfo = materialInfo();
  showMaterial(gamePalettes);
  if (gamePalettes === null) {
    void readGamePalettes().then(showMaterial, () => undefined);
  }
  button.addEventListener("click", () => void chooseSolidMaterial(placement.id));
  const cell = makeElement("div", "", "rain-material");
  cell.append(square, button);
  const material = makeElement("div", "", solid.form === "model" ? "" : "rain-lines");
  const blockModel = solid.form === "model" && modDocument !== null ? modelsOf(modDocument).find((candidate) => candidate.id === solid.model) : undefined;
  if (solid.form === "model") {
    material.append(...modelPartMaterialLines(placement, blockModel, palette));
  } else {
    material.append(line(words.material, words.materialHelp, cell), writeInfo.element);
  }
  // The cell size of the piece it becomes.
  const sizeLabel = makeElement("label", text.createInfo.cellSize, "shown-as");
  sizeLabel.title = text.createInfo.cellSizeHelp;
  const sizeChoice = makeElement("select");
  for (const size of PIECE_CELL_SIZES) {
    const option = makeElement("option", size === DEFAULT_PIECE_CELL_SIZE ? text.createInfo.cellSizeDefault(text.cellKind(size)) : text.cellKind(size));
    option.value = String(size);
    sizeChoice.append(option);
  }
  sizeChoice.value = String(cellSizeOf(placement));
  sizeChoice.addEventListener("change", () => {
    const size = Number(sizeChoice.value);
    if (modDocument !== null) {
      setModDocument(withPlacementCellSize(modDocument, placement.id, size === DEFAULT_PIECE_CELL_SIZE ? null : size));
    }
  });
  sizeLabel.append(sizeChoice);
  createDetails.append(
    makeElement("h3", words.material),
    material,
    sizeLabel,
    makeElement("p", text.cellType(cellSizeOf(placement), pieceTypeOf(cellSizeOf(placement))), "muted"),
    rainChoice(placement),
  );
}

/**
 * A Write model block's materials: one line per element of its model, its own or
 * the model's (marked so), each opening the material window; then a button that gives back all the model's.
 */
function modelPartMaterialLines(placement: ModPlacement, model: ImportedModel | undefined, palette: string | null): HTMLElement[] {
  const words = text.solid;
  if (model === undefined) {
    return [makeElement("p", text.importPage.missingModel, "muted")];
  }
  const own = voxelSolidOf(placement).partMaterials ?? [];
  const taken = modelWithPartMaterials(model, own);
  const lines: HTMLElement[] = [makeElement("p", words.partMaterialsHelp, "muted")];
  taken.elements.forEach((element, index) => {
    const row = makeElement("label", "", "shown-as piece-material");
    const square = makeElement("span", "", "piece-material-square");
    const button = makeElement("button", "", "piece-material-choice");
    const modelOwn = (own[index] ?? null) === null || own[index] === model.elements[index]?.material;
    const show = (palettes: VoxelMaterialPresets | null): void => {
      const name = palettes !== null && palette !== null ? materialOfSlot(palettes, palette, element.material) : null;
      button.title = palette === null ? element.material : `${element.material} · ${palette}`;
      button.replaceChildren(...materialLabel(name, element.material), ...(modelOwn ? [makeElement("span", words.modelsOwn, "muted")] : []));
      square.replaceChildren(materialSquare(element.material, name));
      info.show(name, element.material, palette);
    };
    const info = materialInfo();
    show(gamePalettes);
    if (gamePalettes === null) {
      void readGamePalettes().then(show, () => undefined);
    }
    button.addEventListener("click", (event) => {
      event.preventDefault();
      void chooseSolidPartMaterial(placement.id, index);
    });
    row.append(square, makeElement("span", element.name), button);
    lines.push(row, info.element);
  });
  if (taken !== model) {
    const reset = makeElement("button", words.useModelMaterials);
    reset.addEventListener("click", () => {
      if (modDocument !== null) {
        const { partMaterials: _, ...rest } = voxelSolidOf(placement);
        setModDocument(withVoxelSolid(modDocument, placement.id, rest));
      }
    });
    lines.push(reset);
  }
  return lines;
}

/** Opens the material window for an element of a Write model block (for this block only), and keeps the choice. */
async function chooseSolidPartMaterial(id: string, index: number): Promise<void> {
  const placement = modDocument?.placements.find((candidate) => candidate.id === id);
  if (modDocument === null || placement === undefined || !isVoxelSolid(placement)) {
    return;
  }
  const solid = voxelSolidOf(placement);
  const model = modelsOf(modDocument).find((candidate) => candidate.id === solid.model);
  const element = model === undefined ? undefined : modelWithPartMaterials(model, solid.partMaterials).elements[index];
  if (model === undefined || element === undefined) {
    return;
  }
  const palette = placement.palette ?? modPiecePalette();
  const scene = await modScenePalettes(modDocument);
  const shown = modDocument;
  const withChoice = (choice: MaterialChoice): ModDocument => {
    const parts = model.elements.map((_, at) => (at === index ? choice.slot : (solid.partMaterials?.[at] ?? null)));
    return withVoxelSolid(shown, id, { ...solid, partMaterials: parts }, choice.palette);
  };
  tryingMaterial = true;
  let choice: MaterialChoice | null;
  try {
    choice = await openMaterialPicker({
      slot: element.material,
      chosenSlot: element.material,
      palette,
      scenePalettes: scene,
      paletteCountWith: (tried) => paletteCountWith(shown, scene, id, tried),
      apply: (tried) => setModDocument(withChoice(tried), "history"),
    });
  } finally {
    tryingMaterial = false;
  }
  setModDocument(choice === null ? shown : withChoice(choice), choice === null ? "history" : "edit");
}

/** Opens the material window for a Write block's material, and keeps what is chosen (with its palette: the piece's). */
async function chooseSolidMaterial(id: string): Promise<void> {
  const placement = modDocument?.placements.find((candidate) => candidate.id === id);
  if (modDocument === null || placement === undefined || !isVoxelSolid(placement)) {
    return;
  }
  const solid = voxelSolidOf(placement);
  const palette = placement.palette ?? modPiecePalette();
  const scene = await modScenePalettes(modDocument);
  const shown = modDocument;
  const withChoice = (choice: MaterialChoice): ModDocument => withVoxelSolid(shown, id, { ...solid, material: choice.slot }, choice.palette);
  tryingMaterial = true;
  let choice: MaterialChoice | null;
  try {
    choice = await openMaterialPicker({
      slot: solid.material,
      chosenSlot: solid.material,
      palette,
      scenePalettes: scene,
      paletteCountWith: (tried) => paletteCountWith(shown, scene, id, tried),
      apply: (tried) => setModDocument(withChoice(tried), "history"),
    });
  } finally {
    tryingMaterial = false;
  }
  setModDocument(choice === null ? shown : withChoice(choice), choice === null ? "history" : "edit");
}

/** Opens the material window for a custom rain's material, and keeps what is chosen (with the palette it is in). */
async function chooseRainMaterial(id: string): Promise<void> {
  const placement = modDocument?.placements.find((candidate) => candidate.id === id);
  if (modDocument === null || placement === undefined || !isCustomRain(placement)) {
    return;
  }
  const rain = customRainOf(placement);
  const palette = customRainPalette(rain);
  const scene = await modScenePalettes(modDocument);
  const shown = modDocument;
  const withChoice = (choice: MaterialChoice): ModDocument => withCustomRain(shown, id, { ...rain, material: choice.slot, palette: choice.palette });
  tryingMaterial = true;
  let choice: MaterialChoice | null;
  try {
    choice = await openMaterialPicker({
      slot: rain.material,
      chosenSlot: rain.material,
      palette,
      scenePalettes: scene,
      // A rain adds no palette to the scene: the pieces keep theirs.
      paletteCountWith: () => paletteCountWith(shown, scene, id, palette ?? scene[0] ?? ""),
      apply: (tried) => setModDocument(withChoice(tried), "history"),
    });
  } finally {
    tryingMaterial = false;
  }
  setModDocument(choice === null ? shown : withChoice(choice), choice === null ? "history" : "edit");
}

function worldResetMoodChoice(placement: ModPlacement): HTMLElement {
  const words = text.createInfo;
  const block = makeElement("div", "", "mood");
  const label = makeElement("label", "", "shown-as");
  label.title = words.worldResetMoodHelp;
  const menu = makeElement("select");
  const option = (value: string, name: string): HTMLOptionElement => {
    const made = makeElement("option", name);
    made.value = value;
    return made;
  };
  const current = worldResetOf(placement).mood;
  // The level's own mood with settings changed is kept as the Rhinodrome's profile: shown as "The level's own".
  const isOwn = (mood: WorldResetMood | undefined): boolean => mood === undefined || (mood.environment === OWN_MOOD.environment && mood.profile === OWN_MOOD.profile);
  const valueOf = (mood: WorldResetMood | undefined): string => (isOwn(mood) || mood === undefined ? "" : `${mood.environment}/${mood.profile}`);
  menu.append(option("", words.worldResetMoodOwn));
  // Shown at once, before the game's list is read.
  if (current !== undefined && !isOwn(current)) {
    menu.append(option(valueOf(current), `${current.environment} · ${current.profile}`));
  }
  menu.value = valueOf(current);
  environmentMoodsRead ??= api.environmentMoods();
  void environmentMoodsRead.then(
    (moods) => {
      const groups = moods.map((level) => {
        const group = makeElement("optgroup");
        group.label = level.environment;
        group.append(...level.profiles.map((profile) => option(`${level.environment}/${profile}`, profile)));
        return group;
      });
      menu.replaceChildren(option("", words.worldResetMoodOwn), ...groups);
      menu.value = valueOf(current);
    },
    () => undefined,
  );
  // Another profile: its own values, the settings changed by hand dropped.
  menu.addEventListener("change", () => {
    if (modDocument === null) {
      return;
    }
    const [environment, profile] = menu.value.split("/");
    const { mood: _old, ...rest } = worldResetOf(modDocument.placements.find((candidate) => candidate.id === placement.id) ?? placement);
    setModDocument(withWorldReset(modDocument, placement.id, environment === undefined || profile === undefined || menu.value === "" ? rest : { ...rest, mood: { environment, profile } }));
    showCopyDetails();
  });
  label.append(makeElement("span", words.worldResetMood), menu);
  // The preset first, then the mood it sets.
  block.append(worldResetPresetChoice(placement, current), label, moodSettingsBlock(placement, current?.environment ?? OWN_MOOD.environment, current?.profile ?? OWN_MOOD.profile, current?.settings ?? {}));
  return block;
}

/**
 * The World mood's presets (`editor/viewer/moodPresets.ts`): one sets its mood (most the level's own,
 * `presetMood`), fills its settings and takes the glow away (the presets were made so); "None" brings the level's own mood back. Shows the preset the
 * settings are exactly, else "None".
 */
function worldResetPresetChoice(placement: ModPlacement, current: WorldResetMood | undefined): HTMLElement {
  const words = text.createInfo;
  const label = makeElement("label", "", "shown-as");
  label.title = words.worldResetPresetHelp;
  const menu = makeElement("select");
  const none = makeElement("option", words.worldResetPresetNone);
  none.value = "";
  menu.append(none);
  for (const preset of MOOD_PRESETS) {
    const option = makeElement("option", words.moodPresets[preset.key]);
    option.value = preset.key;
    menu.append(option);
  }
  menu.value = (current === undefined ? null : presetOf(current.settings, current)) ?? "";
  menu.addEventListener("change", () => {
    if (modDocument === null) {
      return;
    }
    const { mood: _old, ...rest } = worldResetOf(modDocument.placements.find((candidate) => candidate.id === placement.id) ?? placement);
    const preset = MOOD_PRESETS.find((candidate) => candidate.key === menu.value);
    setModDocument(
      withWorldReset(
        modDocument,
        placement.id,
        preset === undefined ? rest : { ...rest, glow: true, mood: { ...presetMood(preset), settings: preset.settings } },
      ),
    );
    showCopyDetails();
  });
  label.append(makeElement("span", words.worldResetPreset), menu);
  return label;
}

/** The mist's and the haze's checkbox, above their two lines: "No mist, no haze" (`withClearAir`). */
function clearAirChoice(isClear: boolean, choose: (clear: boolean) => void): HTMLElement {
  const words = text.createInfo;
  const label = makeElement("label", "", "mood-clear-air");
  const box = makeElement("input");
  box.type = "checkbox";
  box.checked = isClear;
  box.addEventListener("change", () => choose(box.checked));
  label.append(box, makeElement("span", words.moodClearAir), makeElement("span", words.moodClearAirHelp, "muted"));
  return label;
}

/**
 * The mood's settings (`editor/viewer/moodControls.ts`): a preview, then one line each (a colour and a slider, or a
 * slider), from the profile's values read from the game. Moving a slider redraws the preview; letting it go (or
 * choosing a colour) changes the mod, which keeps only the settings that differ from the profile's.
 */
function moodSettingsBlock(placement: ModPlacement, environment: string, profile: string, settings: MoodValues): HTMLElement {
  const words = text.createInfo;
  const block = makeElement("div", "", "mood-settings");
  const title = makeElement("div", words.moodSettings, "mood-settings-title");
  title.title = words.moodSettingsHelp;
  const preview = makeElement("canvas", "", "mood-preview");
  preview.width = 192;
  preview.height = 108;
  preview.title = words.moodPreviewHelp;
  const lines = makeElement("div", "", "mood-lines");
  block.append(title, preview, lines);
  const build = (base: Readonly<Record<string, MoodValue>>): void => {
    let values: Record<string, MoodValue> = { ...base, ...settings };
    const draw = (): void => {
      const context = preview.getContext("2d");
      if (context !== null) {
        context.putImageData(new ImageData(drawMoodPreview(values, preview.width, preview.height), preview.width, preview.height), 0, 0);
      }
    };
    const commit = (): void => {
      if (modDocument === null) {
        return;
      }
      const changed = changedSettings(values, base);
      // The Properties are made again with the mod: they stay scrolled where they were.
      const scroller = scrollingParentOf(block);
      const scrolled = scroller?.scrollTop ?? 0;
      const { mood: _old, ...rest } = worldResetOf(modDocument.placements.find((candidate) => candidate.id === placement.id) ?? placement);
      const own = environment === OWN_MOOD.environment && profile === OWN_MOOD.profile;
      const empty = Object.keys(changed).length === 0;
      setModDocument(
        withWorldReset(
          modDocument,
          placement.id,
          own && empty ? rest : { ...rest, mood: { environment, profile, ...(empty ? {} : { settings: changed }) } },
        ),
      );
      if (scroller !== null) {
        scroller.scrollTop = scrolled;
      }
    };
    const refreshes: (() => void)[] = [];
    const isClear = hasClearAir(values);
    for (const control of MOOD_CONTROLS) {
      if (control.kind === "colourDistance") {
        lines.append(clearAirChoice(isClear, (clear) => {
          values = { ...base, ...withClearAir(changedSettings(values, base), clear) };
          commit();
        }));
      }
      const [name, help] = words.moodControls[control.key];
      const shownName = name ?? "";
      const line = makeElement("div", "", "mood-line");
      line.title = help ?? "";
      const inputs = makeElement("div", "", "mood-inputs");
      const shown = makeElement("span", "", "mood-value");
      const set = (changes: Readonly<Record<string, MoodValue>>): void => {
        values = { ...values, ...changes };
        draw();
      };
      const slider = (min: number, max: number, step: number): HTMLInputElement => {
        const made = makeElement("input");
        made.type = "range";
        made.min = String(min);
        made.max = String(max);
        made.step = String(step);
        made.addEventListener("change", commit);
        return made;
      };
      if (control.kind === "colour" || control.kind === "colourDistance") {
        const colourHash = control.kind === "colour" ? (control.hashes[0] ?? "") : control.colour;
        const colourHashes = control.kind === "colour" ? control.hashes : [control.colour];
        const picker = makeElement("input");
        picker.type = "color";
        const range = control.kind === "colour" ? slider(0, control.maxStrength, 0.05) : slider(0, DISTANCE_RANGE.steps, 1);
        const hueKey = `${placement.id}/${control.key}`;
        const hue = (): readonly [number, number, number] => moodHues.get(hueKey) ?? [1, 1, 1];
        const splitNow = (): ReturnType<typeof splitColour> => {
          const split = splitColour(values[colourHash], hue());
          if (split.strength > 0) {
            moodHues.set(hueKey, split.rgb);
          }
          return split;
        };
        const refresh = (): void => {
          const split = splitNow();
          picker.value = colourToHex(split.rgb);
          if (control.kind === "colour") {
            range.value = String(split.strength);
            shown.textContent = `×${split.strength.toFixed(2)}`;
          } else {
            const distance = numberOf(values[control.distance]);
            range.value = String(distanceToSlider(distance, MIST_MIN_DISTANCE));
            shown.textContent = isClear ? words.moodClearAirValue : `${Math.round(distance)} m`;
          }
        };
        picker.addEventListener("input", () => {
          const split = splitNow();
          moodHues.set(hueKey, hexToColour(picker.value));
          const joined = joinColour({ rgb: hexToColour(picker.value), strength: split.strength }, values[colourHash]);
          set(Object.fromEntries(colourHashes.map((hash) => [hash, joined])));
        });
        picker.addEventListener("change", commit);
        range.addEventListener("input", () => {
          if (control.kind === "colour") {
            const split = splitNow();
            const joined = joinColour({ rgb: split.rgb, strength: Number(range.value) }, values[colourHash]);
            set(Object.fromEntries(colourHashes.map((hash) => [hash, joined])));
            shown.textContent = `×${Number(range.value).toFixed(2)}`;
          } else {
            const distance = sliderToDistance(Number(range.value), MIST_MIN_DISTANCE);
            set({ [control.distance]: distance });
            shown.textContent = `${Math.round(distance)} m`;
          }
        });
        inputs.append(picker, range);
        refreshes.push(refresh);
      } else if (control.kind === "haze") {
        const [startHash] = MOOD_HASHES.hazeDistances;
        const range = slider(0, DISTANCE_RANGE.steps, 1);
        const refresh = (): void => {
          const start = numberOf(values[startHash]);
          range.value = String(distanceToSlider(start));
          shown.textContent = isClear ? words.moodClearAirValue : `${Math.round(start)} m`;
        };
        range.addEventListener("input", () => {
          const start = sliderToDistance(Number(range.value));
          set(withHazeStart(base, start));
          shown.textContent = `${Math.round(start)} m`;
        });
        inputs.append(range);
        refreshes.push(refresh);
      } else if (control.kind === "picture") {
        const range = slider(0, control.max, 0.05);
        const refresh = (): void => {
          const number = pictureNumber(values[control.hash]);
          range.value = String(number);
          shown.textContent = number.toFixed(2);
        };
        range.addEventListener("input", () => {
          const number = Number(range.value);
          set({ [control.hash]: withPictureNumber(base[control.hash], number) });
          shown.textContent = number.toFixed(2);
        });
        inputs.append(range);
        refreshes.push(refresh);
      } else if (control.kind === "exposure") {
        const range = slider(-4, 4, 0.05);
        const refresh = (): void => {
          const offset = exposureOffset(values, base);
          range.value = String(offset);
          shown.textContent = `${offset >= 0 ? "+" : ""}${offset.toFixed(2)}`;
        };
        range.addEventListener("input", () => {
          const offset = Number(range.value);
          set(withExposure(base, offset));
          shown.textContent = `${offset >= 0 ? "+" : ""}${offset.toFixed(2)}`;
        });
        inputs.append(range);
        refreshes.push(refresh);
      } else {
        // Each angle in a box of its own, of a fixed width: a number of digits that changes moves nothing.
        const angleTexts = MOOD_HASHES.sunAngles.map(() => makeElement("span", "", "mood-angle"));
        shown.append(...angleTexts);
        const showAngles = (): void => {
          MOOD_HASHES.sunAngles.forEach((angle, index) => {
            const text = angleTexts[index];
            if (text) {
              text.textContent = `${Math.round(numberOf(values[angle]))}°`;
            }
          });
        };
        const angles = MOOD_HASHES.sunAngles.map((hash) => {
          const range = slider(-180, 180, 1);
          range.addEventListener("input", () => {
            set({ [hash]: Number(range.value) });
            showAngles();
          });
          return { hash, range };
        });
        const refresh = (): void => {
          for (const { hash, range } of angles) {
            range.value = String(numberOf(values[hash]));
          }
          showAngles();
        };
        // One under the other, each as wide as the line and its value beside it: side by side, a slider was too short
        // to set an angle.
        line.classList.add("mood-angles-line");
        inputs.append(...angles.map(({ range }) => range));
        refreshes.push(refresh);
      }
      const reset = makeElement("button", "", "icon-button mood-reset");
      reset.type = "button";
      reset.title = words.moodReset;
      reset.append(icon("undo", 14));
      reset.addEventListener("click", () => {
        values = { ...values, ...Object.fromEntries(hashesOf(control).map((hash) => [hash, base[hash] ?? values[hash] ?? 0])) };
        for (const refresh of refreshes) {
          refresh();
        }
        draw();
        commit();
      });
      line.append(makeElement("span", shownName, "mood-name"), inputs, shown, reset);
      if (isClear && (control.kind === "colourDistance" || control.kind === "haze")) {
        line.classList.add("disabled");
        for (const input of line.querySelectorAll<HTMLInputElement | HTMLButtonElement>("input, button")) {
          input.disabled = true;
        }
      }
      lines.append(line);
    }
    for (const refresh of refreshes) {
      refresh();
    }
    draw();
  };
  // Read once per profile: the Properties are made again with each change of the mod, and must come back at once (as
  // they were, where they were) rather than empty while the values load.
  const key = `${environment}/${profile}`;
  const known = moodValuesKnown.get(key);
  if (known !== undefined) {
    build(known);
  } else {
    void api.moodValues(environment, profile).then(
      (base) => {
        moodValuesKnown.set(key, base);
        build(base);
      },
      () => {
        lines.append(makeElement("p", words.moodValuesMissing, "muted"));
      },
    );
  }
  return block;
}

/** The profiles' starting values already read (`moodSettingsBlock`), by "<environment>/<profile>". */
const moodValuesKnown = new Map<string, Readonly<Record<string, MoodValue>>>();
/**
 * The colour a colour line had before its strength went to 0 (black keeps no colour), by sublayer and line: the slider
 * brings it back. Kept here, the Properties being made again with each change of the mod.
 */
const moodHues = new Map<string, readonly [number, number, number]>();

/** The element that scrolls around `element` (the Properties' panel), if any. */
function scrollingParentOf(element: HTMLElement): HTMLElement | null {
  for (let parent = element.parentElement; parent !== null; parent = parent.parentElement) {
    const overflow = getComputedStyle(parent).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && parent.scrollHeight > parent.clientHeight) {
      return parent;
    }
  }
  return null;
}

/**
 * When a line after the first is said, in place of switches (hard to understand): the Script
 * blocks that make the NPC say it (each a link that selects it, in the Action mode), or that none does yet with "Add a
 * Script", which puts one next to the NPC, its action already chosen, and selects it. Two balloons' lines: no Script
 * action says them yet.
 */
function saidWhen(placement: ModPlacement, key: LineKey): HTMLElement[] {
  if (key !== "TalkBalloon_SwitchOn" && key !== "TalkMessage_SwitchOn") {
    return [makeElement("p", text.dialogue.noScriptAction, "muted")];
  }
  const scripts = scriptsActingOn(modDocument?.placements ?? [], placement.id, "nextLine");
  const row = makeElement("div", "", "dialogue-said-when");
  if (scripts.length > 0) {
    row.append(makeElement("span", text.dialogue.saidBy, "muted"));
    for (const script of scripts) {
      const link = makeElement("button", script.label, "link-button");
      link.type = "button";
      link.title = text.dialogue.openScript;
      link.addEventListener("click", () => {
        setMode("action");
        selectCopy(script.id);
      });
      row.append(link);
    }
    return [row];
  }
  const add = makeElement("button", text.dialogue.addScript);
  add.type = "button";
  add.title = text.dialogue.addScriptHelp;
  add.addEventListener("click", () => {
    if (modDocument === null) {
      return;
    }
    const [x, y, z] = placement.position;
    const next = withPlacement(modDocument, {
      assetKey: SCRIPT_KEY,
      label: `${SCRIPT_NAME} · ${placement.label}`,
      position: [x, y + 3, z],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      script: scriptDoing("nextLine", placement.id),
    });
    setModDocument(next);
    const made = next.placements.at(-1);
    setMode("action");
    if (made !== undefined) {
      selectCopy(made.id);
    }
    statusText.textContent = text.dialogue.scriptAdded(placement.label);
  });
  row.append(makeElement("span", text.dialogue.notSaidYet, "muted"), add);
  return [row];
}

/** Empties every text of one copy (the selected one: an NPC's lines, a banana's or a checkpoint's name), in all languages, once the user said yes. */
function clearAllTexts(id: string): void {
  const placement = modDocument?.placements.find((candidate) => candidate.id === id);
  if (placement === undefined || (placement.dialogue === undefined && GAME_NAME_KINDS.every((kind) => placement[kind.field] === undefined))) {
    return;
  }
  askConfirm(
    { title: text.dialogue.clearAllTitle, message: text.dialogue.clearAllMessage(placement.label), confirm: text.dialogue.clearAllConfirm, cancel: text.cancel, danger: true },
    (yes) => {
      if (yes) {
        changeDialogue(id, withoutTexts);
        for (const kind of GAME_NAME_KINDS) {
          changeName(id, kind, () => ({ texts: {} }));
        }
        statusText.textContent = text.dialogue.cleared(placement.label);
      }
    },
  );
}

/** Writes one copy's texts (the tab's: no other one's) to a file the user chooses (all languages: the missing ones empty). */
function exportTexts(id: string): void {
  const owner = modDocument === null ? null : elementTexts(modDocument, id);
  if (owner === null) {
    statusText.textContent = text.dialogue.nothingToExport;
    return;
  }
  void api
    .exportTexts(textsFileExport(owner, dialogueLanguage), textsFileName(owner))
    .then((written) => {
      if (written) {
        statusText.textContent = text.dialogue.exported(owner.label);
      }
    })
    .catch((error: unknown) => {
      statusText.textContent = errorText(error);
    });
}

/** Puts one copy's file of texts, which the user chooses, back into it (no other copy changes; switches unchanged). */
function importTexts(id: string): void {
  void api
    .importTexts()
    .then((file) => {
      if (file === null || modDocument === null) {
        return;
      }
      const { document, changed, refused } = withTextsFileImported(modDocument, id, file);
      setModDocument(document);
      statusText.textContent = text.dialogue.imported(changed, refused);
    })
    .catch((error: unknown) => {
      statusText.textContent = errorText(error);
    });
}

/**
 * Every text of a copy in every language, to read only (to see at a glance what an import brought): under "All
 * languages", each text's title with how many languages it has, then one row per language: its name, its text (its
 * lines as lines), "Missing" while empty, the text in the danger colour when it does not have its shape.
 */
function textsOverview(entries: readonly { readonly title: string; readonly texts: LanguageTexts; readonly shape: TextShape }[]): HTMLElement[] {
  const parts: HTMLElement[] = [makeElement("h2", text.dialogue.overview)];
  for (const entry of entries) {
    const filled = GAME_LANGUAGES.filter((language) => (entry.texts[language] ?? "") !== "").length;
    parts.push(makeElement("h3", `${entry.title} · ${text.dialogue.filled(filled, GAME_LANGUAGES.length)}`));
    const list = makeElement("dl", "", "dialogue-overview");
    for (const language of GAME_LANGUAGES) {
      const value = entry.texts[language] ?? "";
      const shown = makeElement("dd", value === "" ? text.dialogue.missing : value);
      shown.classList.toggle("muted", value === "");
      shown.classList.toggle("over", value !== "" && !fitsShape(value, language, entry.shape));
      list.append(makeElement("dt", LANGUAGE_NAMES[language]), shown);
    }
    parts.push(list);
  }
  return parts;
}

/**
 * One line of a text: a text field held to `limit` shown characters (the [[…]] tokens not counted), and its count
 * ("18/38", in the danger colour past the limit). A keystroke or a paste that would pass the limit loses its overflow,
 * as a field's maxlength does; a text already longer (an older session) is kept, but cannot grow.
 */
function textLineField(value: string, hint: string, limit: number, done: () => void): { row: HTMLElement; input: HTMLInputElement } {
  const input = makeElement("input", "", "dialogue-text");
  input.type = "text";
  input.spellcheck = false;
  input.value = value;
  input.placeholder = hint;
  const count = makeElement("span", "", "dialogue-count");
  let last = value;
  const showCount = (): void => {
    const length = visibleLength(input.value);
    count.textContent = text.dialogue.count(length, limit);
    count.classList.toggle("over", length > limit);
  };
  input.addEventListener("input", () => {
    const allowed = Math.max(limit, visibleLength(last));
    if (visibleLength(input.value) > allowed) {
      const caret = input.selectionStart ?? input.value.length;
      const tail = input.value.slice(caret);
      const kept = clipLine(input.value.slice(0, caret), Math.max(0, allowed - visibleLength(tail)));
      input.value = kept + tail;
      input.setSelectionRange(kept.length, kept.length);
    }
    last = input.value;
    showCount();
  });
  input.addEventListener("change", done);
  showCount();
  const row = makeElement("div", "", "dialogue-line-row");
  row.append(input, count);
  return { row, input };
}

/**
 * The texts tab of the selected copy: Export and Import at the top (this copy's texts only), Clear all, the language
 * shown, then for an NPC each line of its conversation: when it is said (and for a line that changes, the switch that
 * changes it), and its balloon in the language shown: line 1 and line 2, each held to the language's length (the default
 * language's text as a hint while empty); for a banana its name in the language shown, one line held to its length.
 */
function showDialogue(): void {
  const placement = modDocument?.placements.find((candidate) => candidate.id === selectedCopy);
  if (!updateDialogueTabButton(placement) || placement === undefined) {
    createDialogue.replaceChildren();
    return;
  }
  const tools = makeElement("div", "", "dialogue-tools");
  const exportButton = makeElement("button", text.dialogue.export);
  exportButton.type = "button";
  exportButton.title = text.dialogue.exportHelp;
  exportButton.addEventListener("click", () => exportTexts(placement.id));
  const importButton = makeElement("button", text.dialogue.import);
  importButton.type = "button";
  importButton.title = text.dialogue.importHelp;
  importButton.addEventListener("click", () => importTexts(placement.id));
  const clearButton = makeElement("button", text.dialogue.clearAll);
  clearButton.type = "button";
  clearButton.title = text.dialogue.clearAllHelp;
  clearButton.addEventListener("click", () => clearAllTexts(placement.id));
  tools.append(exportButton, importButton, clearButton);
  const languageMenu = makeElement("select", "", "dialogue-language");
  for (const language of GAME_LANGUAGES) {
    const option = makeElement("option", LANGUAGE_NAMES[language]);
    option.value = language;
    languageMenu.append(option);
  }
  languageMenu.value = dialogueLanguage;
  languageMenu.addEventListener("change", () => {
    if (isGameLanguage(languageMenu.value)) {
      dialogueLanguage = languageMenu.value;
      showDialogue();
    }
  });
  const languageRow = makeElement("label", "", "dialogue-language-row");
  languageRow.append(makeElement("span", text.dialogue.language, "muted"), languageMenu);
  createDialogue.replaceChildren(tools, makeElement("h2", placement.label), languageRow);
  const named = nameKindOfPlacement(placement);
  if (named !== null) {
    showName(placement, named);
    return;
  }
  const kind = dialogueKindOfPlacement(placement);
  const dialogue = placement.dialogue;
  // An NPC that talks its own way: only "Gives a banana", chosen from an empty Type.
  const own = kind === null && ownDialogueOffered(placement);
  if (own && dialogue === undefined) {
    createDialogue.replaceChildren(makeElement("h2", placement.label), ownDialogueTypeRow(placement.id));
    return;
  }
  if (dialogue === undefined || (kind === null && !own)) {
    createDialogue.append(makeElement("p", text.dialogue.loading, "muted"));
    if (kind !== null) {
      loadDialogue(placement, kind);
    }
    return;
  }
  // The Type: how the NPC talks (its own kind, one balloon, a conversation, one that then shows a scene, or one in which
  // it gives a banana); its lines follow it.
  const kinds: readonly DialogueKind[] =
    kind === null ? ["banana"] : dialogueKindsFor(kind, bananaOfferedTo(placement) || dialogue.kind === "banana", dialogueOffer(assetOfPlacement(placement), modDocument?.kind ?? "sublayer")?.kinds.includes("scene") || dialogue.kind === "scene");
  const typeMenu = makeElement("select", "", "dialogue-language");
  for (const choice of kinds) {
    const option = makeElement("option", choice === kind ? text.dialogue.ownKind(text.dialogue.kindNames[choice]) : text.dialogue.kindNames[choice]);
    option.value = choice;
    typeMenu.append(option);
  }
  typeMenu.value = dialogue.kind;
  typeMenu.title = text.dialogue.typeHelp;
  typeMenu.addEventListener("change", () => {
    const chosen = kinds.find((choice) => choice === typeMenu.value);
    if (chosen === undefined || modDocument === null) {
      return;
    }
    const made = withDialogueKind(dialogue, chosen);
    // A new scene shows the mod's first Camera, to change below.
    const shown = made.dialogue.kind === "scene" && dialogue.kind !== "scene" ? withDialogueScene(made.dialogue, newSceneShot(modDocument)) : made.dialogue;
    setModDocument(withPlacementDialogue(modDocument, placement.id, shown));
    statusText.textContent = made.dropped === 0 ? text.dialogue.kindChanged(text.dialogue.kindNames[chosen]) : text.dialogue.kindDropped(text.dialogue.kindNames[chosen], made.dropped);
  });
  const typeRow = makeElement("label", "", "dialogue-language-row");
  typeRow.append(makeElement("span", text.dialogue.type, "muted"), typeMenu);
  languageRow.before(typeRow);
  createDialogue.append(makeElement("p", text.dialogue.kinds[dialogue.kind], "muted"));
  for (const key of DIALOGUE_LINES[dialogue.kind]) {
    const line = dialogue.lines.find((candidate) => candidate.key === key);
    const block = makeElement("div", "", "dialogue-line");
    block.append(makeElement("h3", text.dialogue.lines[key]));
    const condition = lineCondition(key);
    if (condition === "switch") {
      block.append(...saidWhen(placement, key));
    } else if (condition === "unknown") {
      block.append(makeElement("p", text.dialogue.onceHit, "muted"));
    }
    if (isConversationLine(key)) {
      block.append(conversationField(placement.id, key, line?.texts[dialogueLanguage] ?? "", line?.texts[DEFAULT_LANGUAGE] ?? Object.values(line?.texts ?? {})[0] ?? ""));
      createDialogue.append(block);
      continue;
    }
    const [first, second] = balloonLines(line?.texts[dialogueLanguage] ?? "");
    // While empty, the default language's text (or the first one) shows as a hint, line by line.
    const [hintFirst, hintSecond] = balloonLines(line?.texts[DEFAULT_LANGUAGE] ?? Object.values(line?.texts ?? {})[0] ?? "");
    const limit = BALLOON_LINE_LENGTH[dialogueLanguage];
    const language = dialogueLanguage;
    const save = (): void => changeDialogue(placement.id, (shown) => withLineText(shown, key, language, balloonText(one.input.value, two.input.value)));
    const one = textLineField(first, hintFirst === "" ? text.dialogue.line1 : hintFirst, limit, save);
    const two = textLineField(second, hintSecond === "" ? text.dialogue.line2 : hintSecond, limit, save);
    // Enter in line 1 goes on to line 2, as a line break would.
    one.input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        two.input.focus();
      }
    });
    one.input.setAttribute("aria-label", text.dialogue.line1);
    two.input.setAttribute("aria-label", text.dialogue.line2);
    block.append(one.row, two.row);
    createDialogue.append(block);
  }
  if (dialogue.kind === "banana") {
    createDialogue.append(givenBananaBlock(placement.id, dialogue));
  }
  if (dialogue.kind === "scene") {
    createDialogue.append(sceneBlock(placement.id, dialogue.scene ?? DEFAULT_SCENE_SHOT));
  }
  const conversation = dialogue.kind === "conversation" || dialogue.kind === "scene" || dialogue.kind === "banana";
  createDialogue.append(
    makeElement(
      "p",
      conversation
        ? text.dialogue.conversationHelp(CONVERSATION_SHAPE.pages ?? 1, CONVERSATION_SHAPE.lines, CONVERSATION_SHAPE.length[dialogueLanguage], LANGUAGE_NAMES[dialogueLanguage])
        : text.dialogue.lengthHelp(BALLOON_LINE_LENGTH[dialogueLanguage], LANGUAGE_NAMES[dialogueLanguage]),
      "muted",
    ),
    makeElement("p", text.dialogue.tokensHelp, "muted"),
    ...textsOverview([
      ...dialogue.lines.map((line) => ({ title: text.dialogue.lines[line.key], texts: line.texts, shape: lineShape(line.key) })),
      ...(dialogue.bananaName === undefined ? [] : [{ title: text.dialogue.givenBanana, texts: dialogue.bananaName, shape: BANANA_NAME_SHAPE }]),
    ]),
  );
}

/** A Script block named on a line, with a button that opens it in the Script environment, its Camera card chosen. */
function scriptLine(script: ModPlacement): HTMLElement {
  const line = makeElement("div", "", "scene-script");
  const show = makeElement("button", text.cameraBlock.show);
  show.type = "button";
  show.title = text.dialogue.showScriptHelp;
  show.addEventListener("click", () => {
    setEnvironment("script");
    scriptPage.showCamera(script.id);
  });
  line.append(icon("script", 15), makeElement("span", script.label), show);
  return line;
}

/**
 * What an NPC's conversation shows (the Dialogue tab, after its lines): its camera, when the view comes back, and the
 * scripts that play meanwhile. The same setting as the Camera card of those scripts (editor/viewer/scriptCamera.ts).
 */
function sceneBlock(id: string, shot: SceneShot): HTMLElement {
  const block = makeElement("div", "", "dialogue-line");
  const change = (next: SceneShot): void => changeDialogue(id, (shown) => withDialogueScene(shown, next));
  const scripts = modDocument === null ? [] : scriptsOfTalk(modDocument, id);
  const onScreen = modDocument === null ? null : onScreenSeconds(shot, talkSeconds(modDocument, id));
  const plays = makeElement("div");
  plays.append(...(scripts.length === 0 ? [makeElement("p", text.dialogue.playsNothing, "muted")] : scripts.map(scriptLine)));
  const fields = makeElement("div", "", "dialogue-scene");
  fields.append(
    makeElement("span", text.sceneShot.camera, "muted"),
    cameraMenu(modDocument, shot, "dialogue-language", (camera) => change({ ...shot, camera })),
    makeElement("span", text.sceneShot.back, "muted"),
    comesBackForm(shot, onScreen, change),
    makeElement("span", text.dialogue.plays, "muted"),
    plays,
  );
  block.append(makeElement("h3", text.dialogue.scene), fields);
  return block;
}

/** What shows a Camera (its Properties): each script and each NPC, with a button that opens it. */
function cameraUsers(placement: ModPlacement): HTMLElement[] {
  const words = text.cameraBlock;
  const users = modDocument === null ? [] : usersOfCamera(modDocument, placement.id);
  const lines = users.map((user) => {
    if (isScriptBlock(user)) {
      return scriptLine(user);
    }
    const line = makeElement("div", "", "scene-script");
    const show = makeElement("button", words.show);
    show.type = "button";
    show.addEventListener("click", () => {
      selectCopy(user.id);
      setCreateInfoTab("dialogue");
    });
    line.append(icon("message", 15), makeElement("span", user.label), show);
    return line;
  });
  return [makeElement("h3", words.usedBy), ...(lines.length === 0 ? [makeElement("p", words.unused, "muted")] : lines)];
}

/** The Type of an NPC that talks its own way, before it gives a banana: empty, "Gives a banana" its only choice. */
function ownDialogueTypeRow(id: string): HTMLElement {
  const typeMenu = makeElement("select", "", "dialogue-language");
  const none = makeElement("option", text.dialogue.chooseType);
  none.value = "";
  none.disabled = true;
  const banana = makeElement("option", text.dialogue.kindNames.banana);
  banana.value = "banana";
  typeMenu.append(none, banana);
  typeMenu.value = "";
  typeMenu.title = text.dialogue.typeHelp;
  typeMenu.addEventListener("change", () => {
    if (typeMenu.value === "banana" && modDocument !== null) {
      setModDocument(withPlacementDialogue(modDocument, id, newDialogue("banana", {}, [])));
      statusText.textContent = text.dialogue.kindChanged(text.dialogue.kindNames.banana);
    }
  });
  const typeRow = makeElement("label", "", "dialogue-language-row");
  typeRow.append(makeElement("span", text.dialogue.type, "muted"), typeMenu);
  return typeRow;
}

/**
 * A banana giver's banana (the Dialogue tab, after its lines): its name in the language shown, as a banana's Name tab
 * gives it (the same limit). The banana is made with the NPC, not placed on its own.
 */
function givenBananaBlock(id: string, dialogue: NpcDialogue): HTMLElement {
  const block = makeElement("div", "", "dialogue-line");
  block.append(makeElement("h3", text.dialogue.givenBanana), makeElement("p", text.dialogue.givenBananaHelp, "muted"));
  const names = dialogue.bananaName ?? {};
  const language = dialogueLanguage;
  const hint = names[DEFAULT_LANGUAGE] ?? Object.values(names)[0] ?? "";
  const save = (): void => changeDialogue(id, (shown) => withGivenBananaName(shown, language, field.input.value));
  const field = textLineField(names[language] ?? "", hint === "" ? text.dialogue.nameTitle : hint, BANANA_NAME_LENGTH[language], save);
  field.input.setAttribute("aria-label", text.dialogue.givenBanana);
  block.append(field.row);
  return block;
}

/**
 * A conversation's line in the language shown: one text area, its pages separated by an empty line; under it, how many
 * pages and the longest line against the language's limits (in the danger colour past them). Saved when it changes.
 */
function conversationField(id: string, key: LineKey, value: string, hint: string): HTMLElement {
  const area = makeElement("textarea", "", "dialogue-conversation");
  area.rows = 7;
  area.spellcheck = false;
  area.value = value;
  area.placeholder = hint === "" ? text.dialogue.conversationEmpty : hint;
  area.setAttribute("aria-label", text.dialogue.lines[key]);
  const count = makeElement("span", "", "dialogue-count");
  const language = dialogueLanguage;
  const showCount = (): void => {
    const pages = area.value === "" ? [] : area.value.split("\n\n");
    const lines = pages.flatMap((page) => page.split("\n"));
    const longest = Math.max(0, ...lines.map(visibleLength));
    count.textContent = text.dialogue.conversationCount(pages.length, CONVERSATION_SHAPE.pages ?? 1, longest, CONVERSATION_SHAPE.length[language]);
    count.classList.toggle("over", area.value !== "" && !fitsShape(area.value, language, CONVERSATION_SHAPE));
  };
  area.addEventListener("input", showCount);
  area.addEventListener("change", () => changeDialogue(id, (shown) => withLineText(shown, key, language, area.value.replace(/\n{3,}/g, "\n\n").trim())));
  showCount();
  const box = makeElement("div", "", "dialogue-conversation-box");
  box.append(area, count);
  return box;
}

/** The Name tab of the selected banana or checkpoint (under the tools and the language shown): its name in that language. */
function showName(placement: ModPlacement, kind: GameNameKind): void {
  const name = placement[kind.field];
  const words = text.dialogue.names[kind.field];
  if (name === undefined) {
    createDialogue.append(makeElement("p", words.loading, "muted"));
    loadName(placement, kind);
    return;
  }
  const block = makeElement("div", "", "dialogue-line");
  block.append(makeElement("h3", text.dialogue.nameTitle), makeElement("p", words.help, "muted"));
  const language = dialogueLanguage;
  const hint = name.texts[DEFAULT_LANGUAGE] ?? Object.values(name.texts)[0] ?? "";
  const save = (): void => changeName(placement.id, kind, (shown) => withGameNameText(shown, language, field.input.value));
  const field = textLineField(name.texts[language] ?? "", hint === "" ? text.dialogue.nameTitle : hint, kind.shape.length[language], save);
  field.input.setAttribute("aria-label", text.dialogue.nameTitle);
  block.append(field.row);
  createDialogue.append(
    block,
    makeElement("p", words.lengthHelp(kind.shape.length[language], LANGUAGE_NAMES[language]), "muted"),
    makeElement("p", text.dialogue.tokensHelp, "muted"),
    ...textsOverview([{ title: text.dialogue.nameTitle, texts: name.texts, shape: kind.shape }]),
  );
}

/**
 * True while Create works on a game layer ("Risk it") and View has that very stratum loaded (same map, scenario and
 * sublayer): View's drawing of it is then Create's ground, under the copies.
 */
function gameLayerShown(): boolean {
  return (
    modDocument?.kind === "gameLayer" &&
    current !== null &&
    current.stage === modDocument.stage &&
    current.scenario === modDocument.scenario &&
    chosenSublayer === modDocument.sublayer
  );
}

/**
 * View's map is drawn in View, and in Create under a game layer that View has loaded (else Create shows the mod alone);
 * the cut to the sublayer's heights goes with it (a sublayer mod of Create is never cut).
 */
function showMapInCreate(): void {
  const shown = environment !== "create" || gameLayerShown();
  mapRoot.visible = shown;
  renderer.clippingPlanes = shown ? viewClipping : [];
  if (environment === "create" && modDocument?.kind === "gameLayer" && !gameLayerShown()) {
    statusText.textContent = text.risky.loadInView(modDocument.stage, modDocument.scenario);
  }
}

/** Where the pointer hits what Create shows: a copy or a tunnel, else the game layer's ground (when it is drawn). */
function createHit(): THREE.Intersection | undefined {
  const own = raycaster
    .intersectObjects([...creatorScene.surfaces, ...previewSurfaces], false)
    .sort((a, b) => a.distance - b.distance)
    .find((hit) => shownInView(hit.object));
  if (!gameLayerShown()) {
    return own;
  }
  const ground = raycaster.intersectObject(modeGroups.scene, true).find((candidate) => pickTargets.has(candidate.object) && !cutAway(candidate));
  return own === undefined || (ground !== undefined && ground.distance < own.distance) ? ground : own;
}

/** Shows another mod in Create (and the red dots of the assets it uses). */
/**
 * Shows a new mod document. `how`: "edit" (a change of the mod: a step of the history), "load" (a mod opened or made: a
 * new history), "history" (a step undone or redone).
 */
function setModDocument(document: ModDocument | null, how: "edit" | "load" | "history" = "edit"): void {
  // Barrels on what they shoot to; places, turns and stretches kept to a millimetre (core/formats/numbers.ts).
  if (document !== null) {
    document = withTidiedPlacements(document);
  }
  if (document !== null && how === "edit") {
    // Blocks baked together stay one piece: what it has once is shared (editor/viewer/bakeTogether.ts).
    document = withBakedKept(document, modDocument);
    const now = document.placements;
    const ended = bakedNames(modDocument?.placements ?? []).find((name) => now.some((placement) => placement.group === name && isVoxelSolid(placement) && voxelSolidOf(placement).effect !== "write") && bakedMembers(now, name).length === 0);
    if (ended !== undefined) {
      statusText.textContent = text.bakeTogether.ended(ended);
    }
  }
  // The mod's identity (frozen at its first export) is not part of the history: undo and redo keep it.
  const idKey = modDocument?.info?.idKey;
  if (how !== "load" && document !== null && document.info !== undefined && document.info.idKey === undefined && idKey !== undefined) {
    document = { ...document, info: { ...document.info, idKey } };
  }
  modDocument = document;
  if (how === "load") {
    editHistory = startHistory(document);
  } else if (how === "edit") {
    editHistory = recorded(editHistory, document, historySteps);
  }
  showHistoryButtons();
  showMapInCreate();
  creatorScene.show(document, drawingOfPlacement);
  showSwitchLines(document);
  addCopyLabels();
  updateLabels();
  showCreateModes();
  showModItems();
  outlineCopy();
  updateTools();
  updateCameraButtons();
  showCatalogue();
  if (how === "load" && environment === "import") {
    importPage.refresh();
  }
  if (environment === "script") {
    scriptPage.refresh();
  }
  requestRender();
  // A banana or a checkpoint gets the game's names as soon as it is placed (its export needs them; read once).
  for (const placement of document?.placements ?? []) {
    const kind = nameKindOfPlacement(placement);
    if (kind !== null && placement[kind.field] === undefined) {
      loadName(placement, kind);
    }
  }
}
showModItems();

// ---------- Create: the edit history (editor/viewer/editHistory.ts) ----------

let editHistory: EditHistory<ModDocument | null> = startHistory(null);
/** How many steps it keeps (Parameters, History). */
let historySteps: number = DEFAULT_HISTORY_STEPS;

/**
 * Makes the mod as it is now a step of the history, if it changed since the last one: some edits change the document
 * directly while they last (a drag, a field typed in), and end at a pointer released, a field changed or left.
 */
function rememberEdit(): void {
  if (!tryingMaterial && modDocument !== editHistory.present) {
    editHistory = recorded(editHistory, modDocument, historySteps);
    showHistoryButtons();
  }
}
for (const type of ["pointerup", "change", "focusout"] as const) {
  // After the page's own handlers of the event (a drag ends on its pointer released).
  document.addEventListener(type, () => setTimeout(rememberEdit, 0), true);
}

function showHistoryButtons(): void {
  undoEditButton.disabled = editHistory.past.length === 0;
  redoEditButton.disabled = editHistory.future.length === 0;
}

/** Shows a step of the history; the copies selected that it no longer has are let go. */
function showHistoryStep(step: EditHistory<ModDocument | null>): void {
  editHistory = step;
  const ids = new Set(step.present?.placements.map((placement) => placement.id) ?? []);
  if (selectedCopy !== null && !ids.has(selectedCopy)) {
    selectCopy(null);
  }
  setModDocument(step.present, "history");
}

function undoEdit(): void {
  rememberEdit();
  const step = undone(editHistory);
  if (step !== null) {
    showHistoryStep(step);
    statusText.textContent = text.editUndone(step.past.length);
  }
}

function redoEdit(): void {
  const step = redone(editHistory);
  if (step !== null) {
    showHistoryStep(step);
    statusText.textContent = text.editRedone(step.future.length);
  }
}
undoEditButton.addEventListener("click", undoEdit);
redoEditButton.addEventListener("click", redoEdit);

/** Each environment keeps its own camera: where it is and the point it turns around. */
const cameras: Record<Environment, SessionCamera | null> = { view: null, create: null, script: null, export: null, import: null };

function cameraNow(): SessionCamera {
  if (seenThrough !== null) {
    return seenThrough.before;
  }
  // In first person, the point turned around is the one of before the visit: the camera looks ahead of itself.
  const target = firstPerson.isActive ? camera.position.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(20)) : controls.target;
  return { position: camera.position.toArray(), target: target.toArray() };
}

function putCamera(place: SessionCamera): void {
  leaveSeeThrough();
  if (firstPerson.isActive) {
    setFirstPerson(false);
  }
  camera.position.set(...place.position);
  controls.target.set(...place.target);
  // A camera kept stuck on its point (editor/viewer/orbitDepth.ts) turns again around a point in front of it.
  if (camera.position.distanceTo(controls.target) < 1) {
    const ahead = new THREE.Vector3().subVectors(controls.target, camera.position);
    if (ahead.lengthSq() === 0) {
      ahead.set(0, 0, -1);
    }
    controls.target.copy(camera.position).addScaledVector(ahead.normalize(), DEFAULT_ORBIT);
  }
  controls.update();
  // A click may come before the next frame: the camera's matrices must already be the new ones.
  camera.updateMatrixWorld();
  requestRender();
}

/** The camera that shows a whole mod from the side (its tunnels and what lies between). */
function frameMod(): void {
  const bounds = creatorScene.bounds();
  if (bounds.isEmpty()) {
    putCamera({ position: [0, 0, 400], target: [0, 0, 0] });
    return;
  }
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const distance = Math.max(size.x, size.y, 60) * 1.6;
  putCamera({ position: [center.x, center.y + distance * 0.15, center.z + distance], target: center.toArray() });
}

function setEnvironment(chosen: Environment): void {
  if (chosen === environment) {
    return;
  }
  cameras[environment] = cameraNow();
  leaveSeeThrough();
  setFirstPerson(false);
  environment = chosen;
  updateCameraButtons();
  // The app opens again in the environment it was closed in (without the last file).
  remember("environment", chosen);
  showEnvironment(chosen);
  document.body.classList.toggle("env-view", chosen === "view");
  document.body.classList.toggle("env-create", chosen === "create");
  document.body.classList.toggle("env-export", chosen === "export");
  document.body.classList.toggle("env-import", chosen === "import");
  document.body.classList.toggle("env-script", chosen === "script");
  const inCreate = chosen === "create";
  // Each environment's own menu buttons, tools and info window show by their `data-env` (style.css).
  closeViewPopovers();
  closeContextMenu();
  if (inCreate) {
    select(null);
    // View's isolation would hide the game world under the copies: each environment isolates its own.
    if (isolated !== null) {
      setIsolated(null);
    }
    outlineCopy();
  } else {
    // View's selection was let go on the way to Create: no outline is left of Create's copy, nor its handles.
    outlinePass.selectedObjects = [];
    copyHandles.detach();
    copyHandleRoot.visible = false;
  }
  creatorScene.group.visible = inCreate;
  showPreview();
  showMapInCreate();
  applyCopyIsolation();
  updateLabels();
  // A tool of Create's tool bar does not stay on in View, which has the select tool alone.
  if (!inCreate && currentTool !== "select") {
    setTool("select");
  }
  infoToggle.classList.toggle("pressed", !activeInfoPanel().hidden);
  // Export shows the session's mod as it is now (its details may have changed in Create).
  if (chosen === "export") {
    exportPage.refresh();
  } else if (chosen === "import") {
    importPage.refresh();
  } else if (chosen === "script") {
    scriptPage.refresh();
  } else if (chosen === "create") {
    // …and Create's Properties show the details as Export left them.
    showModItems();
  }
  updateTitles();
  showCatalogueButton();
  armAsset(null);
  const kept = cameras[chosen];
  if (kept !== null) {
    putCamera(kept);
  } else if (inCreate) {
    frameMod();
  }
  updateViewCenter();
  requestRender();
}

// "New": the window in the middle asks what to make; a sublayer comes with its two tunnels.
// ---------- Create: the material window (editor/renderer/materialPicker.ts) ----------

/** A copy of an imported model in Create's Properties: its model, where it is, and the way back to Import. */
function showModelPlacementDetails(placement: ModPlacement): void {
  const words = text.importPage;
  const model = modDocument === null ? null : modelOfPlacement(modDocument, placement);
  if (model === null) {
    createDetails.append(makeElement("p", words.missingModel, "muted"));
    return;
  }
  const facts = makeElement("dl");
  for (const [name, value] of [
    [words.copyModel, model.name],
    [words.copyCell, text.cellKind(model.cellSize)],
    [text.position, vectorText(placement.position)],
    [text.rotation, vectorText(placement.rotation)],
    [text.scale, vectorText(placement.scale)],
  ] as const) {
    facts.append(makeElement("dt", name), makeElement("dd", value));
  }
  // Its elements' materials (changed here rather than in Import): one button per element, as a
  // copied piece's slots; the model's, so every copy takes it.
  const materials: HTMLElement[] = [makeElement("h3", text.createInfo.pieceMaterials)];
  model.elements.forEach((element, index) => {
    const row = makeElement("label", "", "shown-as piece-material");
    row.title = words.copyMaterialHelp;
    const square = makeElement("span", "", "piece-material-square");
    const button = makeElement("button", "", "piece-material-choice");
    // The palette the piece takes in the game (as the export says it: the copy's, else its model's first).
    const palette = placement.palette ?? model.elements.find((each) => each.palette !== null)?.palette ?? modPiecePalette();
    const show = (palettes: VoxelMaterialPresets | null): void => {
      const name = palettes !== null && palette !== null ? materialOfSlot(palettes, palette, element.material) : null;
      button.title = palette === null ? element.material : `${element.material} · ${palette}`;
      button.replaceChildren(...materialLabel(name, element.material));
      square.replaceChildren(materialSquare(element.material, name));
      info.show(name, element.material, palette);
    };
    const info = materialInfo();
    show(gamePalettes);
    if (gamePalettes === null) {
      void readGamePalettes().then(show, () => undefined);
    }
    button.addEventListener("click", (event) => {
      event.preventDefault();
      void chooseModelMaterial(model.id, index);
    });
    row.append(square, makeElement("span", element.name), button);
    materials.push(row, info.element);
  });
  const edit = makeElement("button", words.editInImport);
  edit.addEventListener("click", () => {
    setEnvironment("import");
    importPage.edit(model.id);
  });
  createDetails.append(makeElement("p", words.copyHelp, "muted"), facts, ...materials, rainChoice(placement), edit);
}

/** Opens the material window for an element of an imported model (from a copy's Properties), and keeps the choice. */
async function chooseModelMaterial(modelId: string, index: number): Promise<void> {
  const model = modDocument === null ? undefined : modelsOf(modDocument).find((candidate) => candidate.id === modelId);
  const element = model?.elements[index];
  if (modDocument === null || model === undefined || element === undefined) {
    return;
  }
  const scene = await modScenePalettes(modDocument);
  const shown = modDocument;
  const withChoice = (choice: MaterialChoice): ModDocument =>
    withModel(shown, {
      ...model,
      elements: model.elements.map((each, at) => (at === index ? { ...each, material: choice.slot, palette: choice.palette } : each)),
    }).document;
  tryingMaterial = true;
  let choice: MaterialChoice | null;
  try {
    choice = await openMaterialPicker({
      slot: element.material,
      chosenSlot: element.material,
      palette: element.palette ?? modPiecePalette() ?? scene[0] ?? null,
      scenePalettes: scene,
      // A model's palette is only shown: the scene keeps its pieces' palettes (as in Import).
      paletteCountWith: () => scene.length,
      apply: (tried) => setModDocument(withChoice(tried), "history"),
    });
  } finally {
    tryingMaterial = false;
  }
  setModDocument(choice === null ? shown : withChoice(choice), choice === null ? "history" : "edit");
}

/** The sheet of the game's material `slot` takes in `palette` (once the game's palettes are read), for Import. */
function slotMaterialInfo(slot: string, palette: string | null): HTMLElement {
  const info = materialInfo();
  const fill = (palettes: VoxelMaterialPresets | null): void => {
    info.show(palettes !== null && palette !== null ? materialOfSlot(palettes, palette, slot) : null, slot, palette);
  };
  fill(gamePalettes);
  if (gamePalettes === null) {
    void readGamePalettes().then(fill, () => undefined);
  }
  return info.element;
}

/** The "Edible" tag of the game's material `slot` takes in `palette` (once the game's palettes are read). */
function slotEdibleMark(slot: string, palette: string | null): HTMLElement {
  const holder = makeElement("span", "", "edible-holder");
  const fill = (palettes: VoxelMaterialPresets | null): void => {
    holder.replaceChildren(edibleMark(materialSource, palettes !== null && palette !== null ? materialOfSlot(palettes, palette, slot) : null, true));
  };
  fill(gamePalettes);
  if (gamePalettes === null) {
    void readGamePalettes().then(fill, () => undefined);
  }
  return holder;
}

/** What the material window reads from the game. */
const materialSource: MaterialPickerSource = {
  palettes: readGamePalettes,
  sheet: (material) => api.voxelMaterialSheet(material),
  edible: () => api.edibleMaterials(),
  look: (material) => api.voxelMaterialLook(material),
  texture: (name) => api.colorTexture(name),
};
const openMaterialPicker = setUpMaterialPicker(element("material-dialog", HTMLDivElement), materialSource);

/** The palettes (game names) the mod's scene names already, read once per scene. */
const scenePalettesRead = new Map<string, Promise<readonly string[]>>();

function modScenePalettes(document: ModDocument): Promise<readonly string[]> {
  const { stage, scenario } = paletteSceneOf(document);
  const key = `${stage}/${scenario}`;
  let read = scenePalettesRead.get(key);
  if (read === undefined) {
    read = api.scenePalettes(stage, scenario).then((keys) => [...new Set(Object.values(keys))]);
    scenePalettesRead.set(key, read);
  }
  return read;
}

/** The palettes the mod's scene would hold if copy `id` took `palette` (editor/viewer/aiMaterials.ts). */
function paletteCountWith(document: ModDocument, scene: readonly string[], id: string, palette: string): number {
  return scenePaletteCount(document, scene, id, palette, assetOfPlacement, ownPaletteOf);
}

/** Opens the material window for a slot of a copy's piece, and keeps what is chosen (its palette with it). */
async function chooseMaterial(id: string, slot: string): Promise<void> {
  const placement = modDocument?.placements.find((candidate) => candidate.id === id);
  const asset = placement === undefined ? undefined : assetOfPlacement(placement);
  if (modDocument === null || placement === undefined || asset === undefined) {
    return;
  }
  const own = ownPaletteOf(asset) ?? null;
  const scene = await modScenePalettes(modDocument);
  const shown = modDocument;
  const withChoice = (choice: MaterialChoice): ModDocument =>
    withPlacementMaterialChoice(shown, id, slot, choice.slot, choice.palette === own ? null : choice.palette);
  // What Apply puts on the piece is shown, not kept in the history: the window's end keeps one step, or none.
  tryingMaterial = true;
  let choice: MaterialChoice | null;
  try {
    choice = await openMaterialPicker({
      slot,
      chosenSlot: placement.materials?.[slot] ?? slot,
      palette: placement.palette ?? own,
      scenePalettes: scene,
      paletteCountWith: (palette) => paletteCountWith(shown, scene, id, palette),
      apply: (tried) => setModDocument(withChoice(tried), "history"),
    });
  } finally {
    tryingMaterial = false;
  }
  setModDocument(choice === null ? shown : withChoice(choice), choice === null ? "history" : "edit");
}
/** True while the material window is open: its clicks are not steps of the history (Apply only tries). */
let tryingMaterial = false;

const openNewDialog = setUpNewDialog(element("new-dialog", HTMLDivElement), (kind: ModKind) => {
  if (kind === "sublayer") {
    void api.forgetSession();
    setModDocument(newSublayer(), "load");
    frameMod();
    statusText.textContent = text.newSublayerMade;
  }
});
newSessionButton.addEventListener("click", openNewDialog);

/** The whole session: the map loaded in View and its camera, the mod open in Create and its camera. */
function sessionNow(): EditorSession {
  cameras[environment] = cameraNow();
  return {
    view: {
      map: current === null ? null : { stage: current.stage, key: worldOf(current.stage)?.key ?? openGameMap?.key ?? current.stage, scenario: current.scenario, sublayer: chosenSublayer },
      camera: cameras.view,
    },
    // Only the assets its copies still place.
    create: { document: modDocument === null ? null : withUsedAssetsOnly(modDocument), camera: cameras.create },
  };
}

/** The timer that takes "Saved" off the status bar (null: not shown). */
let savedFlash: number | null = null;

/**
 * A save gone well (by hand or by the autosave): "Saved", red and bold, for one second in the status bar;
 * then the status bar shows again what it showed. The file's name is in its tooltip.
 */
function flashSaved(fileName: string): void {
  const before = savedFlash === null ? statusText.textContent : (statusText.dataset["before"] ?? "");
  if (savedFlash !== null) {
    window.clearTimeout(savedFlash);
  }
  statusText.dataset["before"] = before;
  statusText.textContent = text.savedFlash;
  statusText.title = text.sessionSaved(fileName);
  statusText.classList.add("saved");
  savedFlash = window.setTimeout(() => {
    savedFlash = null;
    statusText.classList.remove("saved");
    statusText.title = "";
    // Another message came meanwhile: it stays.
    if (statusText.textContent === text.savedFlash) {
      statusText.textContent = statusText.dataset["before"] ?? "";
    }
  }, 1000);
}

saveSessionButton.addEventListener("click", (event) => {
  void api.saveSession(sessionText(sessionNow()), event.shiftKey).then(
    (saved) => {
      if (saved !== null) {
        flashSaved(saved.name);
      }
    },
    (error: unknown) => {
      statusText.textContent = text.sessionProblem(errorText(error));
    },
  );
});

openSessionButton.addEventListener("click", () => {
  void api.openSession().then(
    (opened) => {
      if (opened !== null) {
        applySession(readSession(sessionText(opened.session)));
        // The same session in Export: its package (taken by the main process), or none.
        exportPage.refresh();
        statusText.textContent = text.sessionOpened(opened.name);
      }
    },
    (error: unknown) => {
      statusText.textContent = text.sessionProblem(errorText(error));
    },
  );
});

/** Takes a session up again: the mod and its camera in Create; View's map loaded (in the background) with its camera. */
function applySession(session: EditorSession): void {
  setModDocument(session.create.document, "load");
  cameras.create = session.create.camera;
  if (session.create.camera !== null && environment === "create") {
    putCamera(session.create.camera);
  } else if (environment === "create") {
    frameMod();
  }
  cameras.view = session.view.camera;
  const map = session.view.map;
  if (map === null) {
    return;
  }
  loadViewMap(map, session.view.camera);
}

// For checks by developers (main process, BNZ_VIEWER_CAPTURE_STATS): the zones of Create's copies, as drawn.
(window as unknown as { bnzCreateZones: () => unknown }).bnzCreateZones = () => {
  const zones: unknown[] = [];
  creatorScene.group.traverse((node) => {
    if (node.userData["zone"] === true) {
      const box = new THREE.Box3().setFromObject(node);
      const materials: unknown[] = [];
      node.traverse((part) => {
        if (part instanceof THREE.Mesh || part instanceof THREE.LineSegments) {
          const material = part.material as THREE.Material;
          materials.push({ kind: part.type, opacity: material.opacity, visible: material.visible, color: (material as THREE.MeshBasicMaterial).color?.getHexString() });
        }
      });
      zones.push({ copy: node.parent?.name, mode: node.userData["mode"], visible: shownInView(node), min: box.min.toArray(), max: box.max.toArray(), materials });
    }
  });
  return { mode: currentMode, environment, zones, copies: creatorScene.group.children.map((child) => child.name), bakeShares: bakeShareTimes };
};

// For checks by developers (main process, BNZ_VIEWER_CAPTURE_SESSION): Create, with the session file given opened.
(window as unknown as { bnzSessionCheck: () => void }).bnzSessionCheck = () => {
  setEnvironment("create");
  openSessionButton.click();
};
// For checks by developers (main process, BNZ_VIEWER_CAPTURE_CREATE): Create, a new sublayer, the newest asset taken,
// one copy placed at the middle of the view.
(window as unknown as { bnzCreateCheck: () => void }).bnzCreateCheck = () => {
  setEnvironment("create");
  setModDocument(newSublayer(), "load");
  frameMod();
  const newest = catalogue.assets[catalogue.assets.length - 1];
  if (newest === undefined) {
    return;
  }
  armAsset(newest);
  const bounds = renderer.domElement.getBoundingClientRect();
  placeAt3d(new MouseEvent("pointerup", { clientX: bounds.left + bounds.width / 2, clientY: bounds.top + bounds.height / 2 }));
};

/** Places a copy of the asset taken where the click hits the mod (or at the height of the view's centre). */
function placeAt3d(event: MouseEvent): void {
  if (armedAsset !== null) {
    const placed = armedAsset;
    placeAsset(placed, event);
    // W / E / D place one block, then the select tool is back (not blocks without end).
    if (SOLID_TOOL_ASSETS.includes(placed as BuiltInAsset)) {
      armAsset(null);
    }
  }
}

// Create: a catalogue card dragged into the view places a copy where it is dropped.
renderer.domElement.addEventListener("dragover", (event) => {
  if (environment !== "create" || event.dataTransfer === null || !event.dataTransfer.types.includes(ASSET_DRAG_TYPE)) {
    return;
  }
  event.preventDefault();
  event.dataTransfer.dropEffect = modDocument === null ? "none" : "copy";
});
renderer.domElement.addEventListener("drop", (event) => {
  const key = environment === "create" ? event.dataTransfer?.getData(ASSET_DRAG_TYPE) : undefined;
  const asset: Placeable | undefined =
    key === undefined || key === ""
      ? undefined
      : (BUILT_IN_ASSETS.find((candidate) => candidate.key === key) ??
        SOLID_TOOL_ASSETS.find((candidate) => candidate.key === key) ??
        modelCards().find((candidate) => candidate.key === key) ??
        builds.find((candidate) => candidate.key === key) ??
        gameNpcs.find((candidate) => candidate.key === key) ??
        catalogue.assets.find((candidate) => candidate.key === key));
  if (asset === undefined) {
    return;
  }
  event.preventDefault();
  placeAsset(asset, event);
});

/** Places a copy of `asset` where the pointer hits the mod (or at the height of the view's centre). */
function placeAsset(asset: Placeable, event: MouseEvent): void {
  if (modDocument === null) {
    statusText.textContent = text.createNeedsMod;
    return;
  }
  aim(event);
  const hit = createHit();
  const point = hit?.point ?? raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -controls.target.y), new THREE.Vector3());
  if (point === null) {
    return;
  }
  // The same as an AI driving the editor (editor/viewer/assetPlacing.ts).
  const placed = placedCard(modDocument, asset, placeableName(asset), [point.x, point.y, point.z]);
  if (typeof placed === "string") {
    statusText.textContent =
      placed === "exitThere" ? text.builtIns.exitThere : placed === "sublayerOnly" ? text.builtIns.sublayerOnly(placeableName(asset)) : text.builtIns.alreadyThere(placeableName(asset));
    return;
  }
  setModDocument(placed);
  statusText.textContent = text.placed(placeableName(asset), placed.placements.length);
}
renderer.domElement.addEventListener("wheel", closeContextMenu, { passive: true });

// ---------- search ----------

function showResults(): void {
  if (current === null) {
    results.replaceChildren();
    resultRows.clear();
    return;
  }
  // Every element loaded, whatever the mode (as Create's list); the mod's first.
  const objects = current.objects.filter((object) => isLoaded(object)).sort((a, b) => Number(b.addedByPatch) - Number(a.addedByPatch));
  fillElementList(
    results,
    resultRows,
    objects.map((object) => ({
      key: object,
      label: object.label,
      kind: elementKind(object),
      terms: [object.className, object.unitName, object.id],
      swatchNames: object.pieceGeometry === null ? [] : (pieceMaterialNames.get(object.pieceGeometry) ?? []),
      added: object.addedByPatch,
      modMark: false,
      pin: null,
      position: object.position,
      select: (add) => select(object, false, false, add),
      focus: () => select(object, true, false),
    })),
    searchInput.value,
    (object) => selection.includes(object),
  );
}

/** The rows of View's list, by element: the selected elements' rows are highlighted. */
const resultRows = new Map<SceneObject, HTMLDivElement>();

// ---------- the info window's list, shared by View and Create ----------

/** A row of an environment's list: an element of View's map, or a copy or a tunnel of Create's mod. */
interface ListEntry<K> {
  readonly key: K;
  readonly label: string;
  /** What kind of element it is, one word (editor/viewer/elementKind.ts). */
  readonly kind: string;
  /** What the search reads besides the name: its class, its unit, its Id. */
  readonly terms: readonly string[];
  /** Its voxel materials (slots), for the small square of their colour. */
  readonly swatchNames: readonly string[];
  /** Its own colour (a region's), for that square in place of its materials'. */
  readonly swatchColor?: string;
  readonly added: boolean;
  /** The "MOD" mark before its name: Create's copies over a game world ("Risk it"), where the mod lives with the game's elements. */
  readonly modMark: boolean;
  /** At the top, out of the folds: a tunnel (pinned for good, the red pin), a pinned copy, or neither. */
  readonly pin: "tunnel" | "pinned" | null;
  readonly position: Vec3;
  /** A click (Shift: `add`): selects it, switching to its mode. */
  readonly select: (add: boolean) => void;
  /** A double click: goes close to it. */
  readonly focus: () => void;
  /** Create: the group of copies it belongs to (its rows are in that group's fold, out of the others). */
  readonly group?: string;
  /** Create: a Write block baked together with the others of its group. */
  readonly baked?: true;
  /** Create: a right click opens its menu there (as on the copy in the view); `group`: on that group's title. */
  readonly menu?: (event: MouseEvent, group?: string) => void;
  /** Create: its row can be dragged onto a group's title; the ids of the copies that go with it. */
  readonly drag?: () => readonly string[];
}

/**
 * Create's list "By region" (`fillElementList`): each region's fold (its entry's key, its name and colour, the keys of
 * the entries inside it), then the keys of those outside every region.
 */
interface RegionFolds<K> {
  readonly regions: readonly { readonly key: K; readonly label: string; readonly color: string; readonly inside: ReadonlySet<K> }[];
  readonly outside: ReadonlySet<K>;
}

/**
 * A small square in the colour of the terrain pieces' material (the colour shown without textures); a rainbow square
 * when they have several materials (its tooltip names them).
 */
function materialSwatch(slots: readonly string[]): HTMLSpanElement | null {
  const names = new Set(slots);
  if (names.size === 0) {
    return null;
  }
  const swatch = makeElement("span", "", names.size > 1 ? "list-swatch several" : "list-swatch");
  swatch.title = [...names].join("\n");
  const [only] = names;
  if (names.size === 1 && only !== undefined) {
    swatch.style.background = `#${materialColor(only).getHexString()}`;
  }
  return swatch;
}

/**
 * Create's list "By region": a fold for each region (its square of colour, its name, how many are inside), then
 * "Outside regions". In each, the entries inside it, in the list's order (the pinned first); one in two regions is in
 * both. A click on a region's title selects the region (and opens its fold; again, on the region selected and open,
 * shuts it), as a group's; a right click opens its menu. While searching, a fold without a result is left out.
 */
function fillRegionFolds<K>(
  container: HTMLElement,
  entries: readonly ListEntry<K>[],
  matches: readonly ListEntry<K>[],
  byRegion: RegionFolds<K>,
  searching: boolean,
  shut: ReadonlySet<string>,
  isSelected: (key: K) => boolean,
  row: (entry: ListEntry<K>) => HTMLDivElement,
): void {
  const folds = [
    ...byRegion.regions.map((region) => ({ name: `region:${String(region.key)}`, region, inside: region.inside })),
    { name: "region:outside", region: null, inside: byRegion.outside },
  ];
  for (const { name, region, inside } of folds) {
    const items = matches.filter((entry) => inside.has(entry.key));
    if (items.length === 0 && (searching || region === null)) {
      continue;
    }
    const fold = makeElement("details", "", region === null ? "result-group copy-group region-group outside" : "result-group copy-group region-group");
    fold.dataset["name"] = name;
    fold.open = !shut.has(name);
    const summary = makeElement("summary");
    if (region !== null) {
      summary.append(colourSwatch(region.color));
    }
    summary.append(makeElement("span", region === null ? text.listSort.outside : region.label, "group-name"), makeElement("span", String(items.length), "group-count"));
    const entry = region === null ? undefined : entries.find((candidate) => candidate.key === region.key);
    if (region !== null && entry !== undefined) {
      const selected = isSelected(region.key);
      summary.classList.toggle("selected", selected);
      summary.title = text.listSort.foldHelp(region.label);
      summary.addEventListener("click", (event) => {
        event.preventDefault();
        fold.open = !(selected && fold.open);
        entry.select(event.shiftKey);
      });
      const menu = entry.menu;
      if (menu !== undefined) {
        summary.addEventListener("contextmenu", (event) => {
          event.preventDefault();
          menu(event);
        });
      }
    }
    fold.append(summary, ...items.map(row));
    container.append(fold);
  }
}

/** A small square of one colour (a region's), before its name in a list. */
function colourSwatch(color: string): HTMLSpanElement {
  const swatch = makeElement("span", "", "list-swatch");
  swatch.style.background = color;
  return swatch;
}

/** The small "MOD" mark before the name of the mod's elements over a game world (the list, the Properties' title). */
function modMark(): HTMLSpanElement {
  const mark = makeElement("span", text.modMark, "mod-mark");
  mark.title = text.modMarkHelp;
  return mark;
}

/**
 * Fills an environment's list (the same in View and Create): how many match the search (name, class, unit, Id), the
 * pinned ones first, then the others, those with the same name together in a fold (filled when it opens: the game has
 * hundreds of "BreakMapParts"), each row with its material's colour, its name and its kind.
 */
function fillElementList<K>(
  container: HTMLElement,
  rows: Map<K, HTMLDivElement>,
  entries: readonly ListEntry<K>[],
  search: string,
  isSelected: (key: K) => boolean,
  selectGroup: (name: string, add: boolean) => void = () => undefined,
  byRegion?: RegionFolds<K>,
  addToGroup?: (ids: readonly string[], name: string) => void,
): void {
  // The folds open now stay open when the list is made again (a click in one must not close it); a region's fold,
  // open at first, stays shut once shut.
  const opened = new Set([...container.querySelectorAll<HTMLDetailsElement>("details.result-group[open]")].map((fold) => fold.dataset["name"] ?? ""));
  const shut = new Set([...container.querySelectorAll<HTMLDetailsElement>("details.region-group:not([open])")].map((fold) => fold.dataset["name"] ?? ""));
  container.replaceChildren();
  rows.clear();
  const query = search.trim().toLowerCase();
  // By region, a region is not a row: its fold stands for it.
  const regionKeys = new Set(byRegion?.regions.map((region) => region.key) ?? []);
  const matches = entries.filter((entry) => !regionKeys.has(entry.key) && (query === "" || [entry.label, ...entry.terms].some((value) => value.toLowerCase().includes(query))));
  container.append(makeElement("div", text.results(matches.length), "muted"));
  const row = (entry: ListEntry<K>, name: string, kind: boolean): HTMLDivElement => {
    const line = makeElement("div", "", "list-row");
    const swatch = entry.swatchColor === undefined ? materialSwatch(entry.swatchNames) : colourSwatch(entry.swatchColor);
    if (swatch !== null) {
      line.append(swatch);
    }
    if (entry.pin !== null) {
      line.append(icon("pin", 12));
      line.classList.add("pinned");
      line.classList.toggle("tunnel", entry.pin === "tunnel");
    }
    if (entry.modMark) {
      line.append(modMark());
    }
    line.append(makeElement("span", name, "row-name"));
    if (kind) {
      line.append(makeElement("span", entry.kind, "element-kind"));
    }
    line.title = [entry.label, ...entry.terms].filter((value) => value !== "").join(" · ");
    line.classList.toggle("added", entry.added);
    line.classList.toggle("selected", isSelected(entry.key));
    line.addEventListener("click", (event) => entry.select(event.shiftKey));
    line.addEventListener("dblclick", () => entry.focus());
    const menu = entry.menu;
    if (menu !== undefined) {
      line.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        menu(event);
      });
    }
    const drag = entry.drag;
    if (drag !== undefined && addToGroup !== undefined) {
      line.draggable = true;
      line.addEventListener("dragstart", (event) => {
        draggedCopies = drag();
        event.dataTransfer?.setData(COPY_DRAG_TYPE, draggedCopies.join(","));
        line.classList.add("dragged");
      });
      line.addEventListener("dragend", () => {
        draggedCopies = [];
        line.classList.remove("dragged");
      });
    }
    rows.set(entry.key, line);
    return line;
  };
  if (byRegion !== undefined) {
    fillRegionFolds(container, entries, matches, byRegion, query !== "", shut, isSelected, (entry) => row(entry, entry.label, true));
    return;
  }
  for (const entry of matches.filter((candidate) => candidate.pin !== null && candidate.group === undefined)) {
    container.append(row(entry, entry.label, true));
  }
  // Create's groups of copies, each in a fold named after it: a click on its title selects the whole group (and opens
  // it; again, on the group selected and open, closes it); a click on a row selects that copy alone.
  for (const group of groupByName(
    matches.filter((candidate) => candidate.group !== undefined),
    (entry) => entry.group ?? "",
  )) {
    const fold = makeElement("details", "", "result-group copy-group");
    fold.dataset["name"] = `group:${group.name}`;
    const summary = makeElement("summary");
    const whole = group.items.every((entry) => isSelected(entry.key));
    summary.classList.toggle("selected", whole);
    const baked = group.items.some((entry) => entry.baked);
    summary.title = baked ? text.bakeTogether.groupHelp(group.name) : text.groupHelp(group.name);
    summary.append(
      icon(baked ? "bakeTogether" : "group", 13),
      makeElement("span", group.name, "group-name"),
      makeElement("span", baked ? text.bakeTogether.onePiece : String(group.items.length), "group-count"),
    );
    summary.addEventListener("click", (event) => {
      event.preventDefault();
      fold.open = !(whole && fold.open);
      selectGroup(group.name, event.shiftKey);
    });
    // A right click on its title: the whole group's menu.
    const menu = group.items[0]?.menu;
    if (menu !== undefined) {
      summary.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        selectGroup(group.name, false);
        menu(event, group.name);
      });
    }
    if (addToGroup !== undefined) {
      takeDroppedCopies(fold, summary, (ids) => addToGroup(ids, group.name));
    }
    fold.append(summary, ...group.items.map((entry) => row(entry, entry.label, true)));
    container.append(fold);
    if (opened.has(fold.dataset["name"])) {
      fold.open = true;
    }
  }
  for (const group of groupByName(
    matches.filter((candidate) => candidate.pin === null && candidate.group === undefined),
    (entry) => entry.label,
  )) {
    const [first] = group.items;
    if (first === undefined) {
      continue;
    }
    if (group.items.length === 1) {
      container.append(row(first, first.label, true));
      continue;
    }
    const fold = makeElement("details", "", "result-group");
    fold.dataset["name"] = group.name;
    const summary = makeElement("summary");
    const swatch = materialSwatch(group.items.flatMap((entry) => entry.swatchNames));
    if (swatch !== null) {
      summary.append(swatch);
    }
    const kinds = new Set(group.items.map((entry) => entry.kind));
    if (group.items.every((entry) => entry.modMark)) {
      summary.append(modMark());
    }
    summary.append(makeElement("span", group.name, "group-name"));
    if (kinds.size === 1) {
      summary.append(makeElement("span", first.kind, "element-kind"));
    }
    summary.append(makeElement("span", String(group.items.length), "group-count"));
    fold.classList.toggle("added", group.items.some((entry) => entry.added));
    fold.append(summary);
    fold.addEventListener(
      "toggle",
      () => {
        group.items.forEach((entry, index) => fold.append(row(entry, text.groupMember(index + 1, vectorText(entry.position)), kinds.size > 1)));
      },
      { once: true },
    );
    container.append(fold);
    if (opened.has(group.name)) {
      fold.open = true;
    }
  }
}

/** What a row of Create's list carries when dragged: its copies' ids. */
const COPY_DRAG_TYPE = "application/x-bnz-copies";
/** The copies being dragged in the list (none: nothing is). */
let draggedCopies: readonly string[] = [];

/** A group's fold takes the copies dropped on it, or on its rows; its title is outlined while they are over it. */
function takeDroppedCopies(fold: HTMLElement, title: HTMLElement, take: (ids: readonly string[]) => void): void {
  fold.addEventListener("dragover", (event) => {
    if (draggedCopies.length > 0) {
      event.preventDefault();
      title.classList.add("drop-target");
    }
  });
  fold.addEventListener("dragleave", (event) => {
    if (!(event.relatedTarget instanceof Node) || !fold.contains(event.relatedTarget)) {
      title.classList.remove("drop-target");
    }
  });
  fold.addEventListener("drop", (event) => {
    title.classList.remove("drop-target");
    if (draggedCopies.length > 0) {
      event.preventDefault();
      const ids = draggedCopies;
      draggedCopies = [];
      take(ids);
    }
  });
}

function highlightResults(previous: readonly SceneObject[], next: readonly SceneObject[]): void {
  for (const object of previous) {
    resultRows.get(object)?.classList.remove("selected");
  }
  for (const object of next) {
    resultRows.get(object)?.classList.add("selected");
  }
}

searchInput.addEventListener("input", showResults);

// ---------- menu: the View buttons (map, scenario, sublayer, Load) and the mod ----------

/** The game map open without a mod (null: none). */
let openGameMap: { readonly key: string; readonly stage: string; readonly scenario: number } | null = null;
/** The worlds of the game, read from it the first time the map list opens. */
let worlds: GameWorld[] = [];
/** The sublayers of the open map, and the one loaded alone (null: all). */
let sublayers: Sublayer[] = [];
let chosenSublayer: number | null = null;
/** The Render parameter "Can show all sublayers": off, a map with several shows one at a time (the first at first). */
let showAllSublayers = false;
/** The drawings hidden because they are wholly above or below the sublayer shown (see `hideOutsideSublayer`). */
const hiddenBySublayer: THREE.Object3D[] = [];

/**
 * What the three View buttons show: the map, scenario and sublayer chosen, loaded only when Load is clicked (choosing
 * them costs nothing). After a load, they show what was loaded.
 */
interface ViewChoice {
  readonly stage: string;
  /** The world's key ("Lake"), or the map's name when it is not a world. */
  readonly key: string;
  readonly scenario: number;
  readonly sublayer: number | null;
}
let viewChoice: ViewChoice | null = null;
/** The sublayers of the chosen map and scenario (read from the game without loading it). */
let choiceSublayers: Sublayer[] = [];

/**
 * A wide button of the View environment: its picture, its name and, lighter, what it shows now (the world, the
 * scenario, the sublayer), with a small arrow.
 */
function fillViewButton(button: HTMLButtonElement, picture: IconName, name: string, value: string): void {
  const chevron = icon("chevronDown", 14);
  chevron.classList.add("chevron");
  const valueText = makeElement("span", value, "view-button-value");
  valueText.hidden = value === "";
  button.replaceChildren(icon(picture, 18), makeElement("span", name, "view-button-name"), valueText, chevron);
}

/** The world a map belongs to (its own map), if it is one. */
function worldOf(stage: string): GameWorld | undefined {
  return worlds.find((world) => world.stage === stage);
}

/** The sublayer chosen by default: all when they may all be shown or when there is only one, else the first. */
function defaultSublayer(list: readonly Sublayer[]): number | null {
  return showAllSublayers || list.length < 2 ? null : (list[0]?.index ?? null);
}

/** Whether the choice differs from what is loaded (then Load is offered). */
function choiceToLoad(): boolean {
  if (viewChoice === null) {
    return false;
  }
  return current === null || viewChoice.stage !== current.stage || viewChoice.scenario !== current.scenario || viewChoice.sublayer !== chosenSublayer;
}

function showViewButtons(): void {
  const choice = viewChoice;
  fillViewButton(chooseMapButton, "earth", text.mapButton, choice === null ? "" : (worldOf(choice.stage)?.key ?? choice.key));
  chooseMapButton.title = text.mapHelp;
  fillViewButton(chooseScenarioButton, "clapper", text.scenarioButton, choice === null ? "" : String(choice.scenario));
  chooseScenarioButton.title = text.scenarioHelpButton;
  chooseScenarioButton.disabled = choice === null;
  const sublayerValue = choice === null || choiceSublayers.length < 2 ? "" : choice.sublayer === null ? text.allSublayers : String(choice.sublayer);
  fillViewButton(chooseSublayerButton, "sublayers", text.sublayerButton, sublayerValue);
  chooseSublayerButton.title = text.sublayerHelp;
  chooseSublayerButton.disabled = choiceSublayers.length < 2;
  const toLoad = choiceToLoad();
  viewLoadButton.disabled = !toLoad;
  viewLoadButton.classList.toggle("primary", toLoad);
  // "Risk it" works on what is loaded: in the risky mode, once a map is loaded whole.
  riskItButton.hidden = !riskyMode || current === null || !sceneComplete;
  for (const button of [chooseMapButton, chooseScenarioButton, chooseSublayerButton]) {
    button.classList.toggle("not-loaded", toLoad);
  }
}

/** Changes the choice; with another map or scenario, its sublayers are read again (from the game, without loading). */
function choose(next: ViewChoice): void {
  const before = viewChoice;
  viewChoice = next;
  showViewButtons();
  if (before !== null && before.stage === next.stage && before.scenario === next.scenario) {
    return;
  }
  const asked = next;
  void api.sublayers(next.stage, next.scenario).then(
    (found) => {
      if (viewChoice !== asked) {
        return;
      }
      choiceSublayers = found;
      const kept = found.some((sublayer) => sublayer.index === asked.sublayer) ? asked.sublayer : defaultSublayer(found);
      viewChoice = { ...asked, sublayer: kept };
      showViewButtons();
    },
    () => {
      choiceSublayers = [];
      showViewButtons();
    },
  );
}

/** After a load: the buttons show what was loaded. */
function chooseLoaded(): void {
  if (current === null) {
    return;
  }
  viewChoice = { stage: current.stage, key: worldOf(current.stage)?.key ?? openGameMap?.key ?? current.stage, scenario: current.scenario, sublayer: chosenSublayer };
  choiceSublayers = sublayers;
  showViewButtons();
}

// Load: the chosen map, scenario and sublayer (another world closes the open mod, as its × does).
viewLoadButton.textContent = text.load;
bakeButton.append(icon("cake", 19));
bakeButton.addEventListener("click", () => void bakeTerrain());
viewLoadButton.title = text.loadHelp;
viewLoadButton.addEventListener("click", () => {
  const choice = viewChoice;
  if (choice === null || !choiceToLoad()) {
    return;
  }
  closeViewPopovers();
  chosenSublayer = choice.sublayer;
  if (openMod !== null && choice.stage === openMod.map) {
    void openScene(choice.stage, choice.scenario);
    return;
  }
  openGameMapOf(choice);
  void openScene(choice.stage, choice.scenario);
});

// Risk it (the risky mode): the stratum loaded in View opens in Create, as a new game layer, seen from View's camera.
riskItButton.textContent = text.risky.riskIt;
riskItButton.title = text.risky.riskItHelp;
riskItButton.addEventListener("click", () => {
  if (!riskyMode || current === null || !sceneComplete) {
    return;
  }
  closeViewPopovers();
  cameras.create = cameraNow();
  void api.forgetSession();
  setModDocument(newGameLayer(current.stage, current.scenario, chosenSublayer), "load");
  setEnvironment("create");
  statusText.textContent = text.risky.riskItDone(current.stage);
});

/** A map of the game becomes View's map (the open mod, if any, closes). */
function openGameMapOf(choice: { readonly stage: string; readonly key: string; readonly scenario: number }): void {
  openMod = null;
  modEdits = null;
  updateSaveButton();
  openGameMap = { key: choice.key, stage: choice.stage, scenario: choice.scenario };
  showMod();
}

/** Loads a map of the game in View from a session, its camera put back once loaded (the map stays hidden in Create). */
function loadViewMap(map: { readonly stage: string; readonly key: string; readonly scenario: number; readonly sublayer: number | null }, place: SessionCamera | null): void {
  chosenSublayer = map.sublayer;
  viewChoice = { stage: map.stage, key: map.key, scenario: map.scenario, sublayer: map.sublayer };
  openGameMapOf(map);
  void openScene(map.stage, map.scenario, place !== null).then(() => {
    if (place !== null && environment === "view") {
      putCamera(place);
    }
  });
}

/** The camera moves once there is something to look at: a map in View, a mod in Create. */
function updateCameraButtons(): void {
  const nothingOpen = environment === "create" ? modDocument === null : openMod === null && openGameMap === null;
  orbitButton.disabled = nothingOpen;
  firstPersonButton.disabled = nothingOpen;
  if (nothingOpen) {
    setFirstPerson(false);
  }
}

function showMod(): void {
  updateCameraButtons();
  showViewButtons();
}

/** A choice of a View list: its name and, lighter, a line under it. */
function choiceButton(name: string, detail: string, pressed: boolean, pick: () => void): HTMLButtonElement {
  const button = makeElement("button", "", pressed ? "menu-item choice pressed" : "menu-item choice");
  button.setAttribute("role", "menuitem");
  button.append(makeElement("span", name, "choice-name"));
  if (detail !== "") {
    button.append(makeElement("span", detail, "choice-detail"));
  }
  button.addEventListener("click", pick);
  return button;
}

const viewPopovers = [mapPopover, scenarioPopover, sublayerPopover];
function closeViewPopovers(except: HTMLElement | null = null): void {
  for (const popover of viewPopovers) {
    if (popover !== except) {
      popover.hidden = true;
    }
  }
}
document.addEventListener("pointerdown", (event) => {
  for (const popover of viewPopovers) {
    const anchor = popover.parentElement;
    if (!popover.hidden && event.target instanceof Node && anchor !== null && !anchor.contains(event.target)) {
      popover.hidden = true;
    }
  }
});

/** The map list's lines: the kind of map, then the maps of that kind. */
function fillMapList(kind: MapKind): void {
  const label = makeElement("label", text.mapKind, "map-kind");
  const kinds = makeElement("select", undefined, "script-select");
  for (const one of MAP_KINDS) {
    const option = makeElement("option", text.mapKinds[one]);
    option.value = one;
    kinds.append(option);
  }
  kinds.value = kind;
  kinds.addEventListener("change", () => {
    const chosen = MAP_KINDS.find((one) => one === kinds.value) ?? "layers";
    fillMapList(chosen);
    mapPopover.scrollTop = 0;
    mapPopover.querySelector("select")?.focus();
  });
  label.append(kinds);
  mapPopover.replaceChildren(
    label,
    ...worlds
      .filter((world) => world.kind === kind)
      .map((world) =>
        choiceButton(world.key, text.mapOfLayers(world.stage, world.layers), world.stage === viewChoice?.stage, () => {
          mapPopover.hidden = true;
          if (world.stage !== viewChoice?.stage) {
            choose({ stage: world.stage, key: world.key, scenario: 1, sublayer: null });
          }
        }),
      ),
  );
}

// The map list: the maps of the game, by kind (read from the game the first time; the install folder is needed); it opens
// on the kind of the map chosen.
chooseMapButton.addEventListener("click", () => {
  closeViewPopovers(mapPopover);
  if (!mapPopover.hidden) {
    mapPopover.hidden = true;
    return;
  }
  void api.status().then((status) => {
    if (!useStatus(status)) {
      return;
    }
    mapPopover.replaceChildren(makeElement("p", text.loadingWorlds, "muted"));
    mapPopover.hidden = false;
    api.worlds().then(
      (found) => {
        worlds = found;
        fillMapList(viewChoice === null ? "layers" : (worldOf(viewChoice.stage)?.kind ?? "layers"));
        showViewButtons();
      },
      (error: unknown) => {
        mapPopover.hidden = true;
        statusText.textContent = errorText(error);
      },
    );
  });
});

/** The scenarios of a game map: a listed map's, else the open one's by number. */
function scenarioNumbersOf(stage: string): number[] {
  const world = worldOf(stage);
  const count = current !== null && current.stage === stage ? current.scenarioCount : 1;
  return world !== undefined ? world.scenarios.map((entry) => entry.number) : Array.from({ length: count }, (_, index) => index + 1);
}

/** The scenarios a mod can be in: its map's, and those it is in already (its map may not be known yet). */
function scenariosToOffer(mod: GameLayerDocument): number[] {
  return [...new Set([...scenarioNumbersOf(mod.stage), ...gameLayerScenarios(mod)])].sort((first, second) => first - second);
}

/** When in the game a scenario of a world comes, as far as the game's files say. */
function scenarioWhen(world: GameWorld | undefined, number: number): string {
  const scenario = world?.scenarios.find((entry) => entry.number === number);
  // Only a layer has a story whose steps open its scenarios.
  if (world === undefined || scenario === undefined || world.kind !== "layers") {
    return "";
  }
  return number === 1
    ? text.scenarioFirst
    : scenario.step !== null && scenario.openedBy !== null
      ? text.scenarioOpenedAt(scenario.step, world.steps, translateStepLabel(scenario.openedBy))
      : text.scenarioUnknown;
}

// The scenario list of the chosen map (a world's, with when each one comes; another map's, by number).
chooseScenarioButton.addEventListener("click", () => {
  closeViewPopovers(scenarioPopover);
  const choice = viewChoice;
  if (choice === null || !scenarioPopover.hidden) {
    scenarioPopover.hidden = true;
    return;
  }
  const world = worldOf(choice.stage);
  scenarioPopover.replaceChildren(
    ...scenarioNumbersOf(choice.stage).map((number) =>
      choiceButton(text.scenarioNumber(number), scenarioWhen(world, number), number === choice.scenario, () => {
        scenarioPopover.hidden = true;
        if (number !== choice.scenario) {
          choose({ ...choice, scenario: number });
        }
      }),
    ),
  );
  scenarioPopover.hidden = false;
});

/** The two planes that keep the heights of the chosen sublayer. */
const sublayerPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Plane(new THREE.Vector3(0, -1, 0), 0)] as const;

function shownSublayer(): Sublayer | undefined {
  return chosenSublayer === null ? undefined : sublayers.find((sublayer) => sublayer.index === chosenSublayer);
}

/**
 * At a load: cuts the whole view to the loaded sublayer's heights (the renderer's own planes, for every material);
 * none: all, unless "Can show all sublayers" is off and the map has several (then the first one).
 */
function applySublayer(): void {
  let chosen = shownSublayer();
  if (chosen === undefined && !showAllSublayers && sublayers.length >= 2) {
    chosen = sublayers[0];
  }
  chosenSublayer = chosen?.index ?? null;
  hideOutsideSublayer();
  if (chosen === undefined) {
    viewClipping = [];
  } else {
    sublayerPlanes[0].constant = -chosen.bottom;
    sublayerPlanes[1].constant = chosen.top;
    viewClipping = [...sublayerPlanes];
  }
  showMapInCreate();
  updateLabels();
  requestRender();
}

/**
 * The drawings wholly above or below the sublayer shown are not drawn at all (the planes would cut them away anyway,
 * after the graphics card has worked through them): terrain pieces, fields, boxes, markers. The instanced models, which
 * mix elements of every height, stay, cut by the planes.
 */
function hideOutsideSublayer(): void {
  for (const node of hiddenBySublayer) {
    node.visible = !hiddenByIsolation.includes(node);
  }
  hiddenBySublayer.length = 0;
  const chosen = shownSublayer();
  if (chosen === undefined) {
    requestRender();
    return;
  }
  const box = new THREE.Box3();
  for (const group of Object.values(modeGroups)) {
    group.updateMatrixWorld(true);
    for (const child of group.children) {
      if (!child.visible || child instanceof THREE.InstancedMesh) {
        continue;
      }
      box.setFromObject(child);
      if (!box.isEmpty() && (box.max.y < chosen.bottom || box.min.y > chosen.top)) {
        child.visible = false;
        hiddenBySublayer.push(child);
      }
    }
  }
  requestRender();
}

/**
 * Whether an element belongs to what is loaded: all of them, or those of the sublayer shown (by their position: the
 * game gives no floor to its elements). The others stay known (links, captures) but are not drawn.
 */
function isLoaded(object: SceneObject): boolean {
  const chosen = shownSublayer();
  return chosen === undefined || inHeights(object.position[1], chosen);
}

/** Whether a point is outside the sublayer shown alone (it is not drawn then, and a click goes through it). */
function outsideSublayer(point: THREE.Vector3): boolean {
  const chosen = shownSublayer();
  return chosen !== undefined && (point.y < chosen.bottom || point.y > chosen.top);
}

// The sublayer list of the chosen map: one alone (and all, when "Can show all sublayers" is on).
chooseSublayerButton.addEventListener("click", () => {
  closeViewPopovers(sublayerPopover);
  const choice = viewChoice;
  if (choice === null || !sublayerPopover.hidden) {
    sublayerPopover.hidden = true;
    return;
  }
  const pick = (index: number | null): void => {
    sublayerPopover.hidden = true;
    choose({ ...choice, sublayer: index });
  };
  sublayerPopover.replaceChildren(
    ...(showAllSublayers ? [choiceButton(text.allSublayersChoice, "", choice.sublayer === null, () => pick(null))] : []),
    ...choiceSublayers.map((sublayer) =>
      choiceButton(text.sublayerNumber(sublayer.index), text.sublayerHeights(sublayer.bottom, sublayer.top), sublayer.index === choice.sublayer, () =>
        pick(sublayer.index),
      ),
    ),
  );
  sublayerPopover.hidden = false;
});

function useMod(mod: PatchSummary): void {
  openGameMap = null;
  openMod = mod;
  modEdits = null;
  movedPlacements.clear();
  openedPlacements.clear();
  updateSaveButton();
  chosenSublayer = null;
  showMod();
  void openScene(mod.map, mod.scenario);
}

/**
 * Opens a mod the user chose (or the one given at start). A risky one (its patch says `risky`: it changes the game's
 * base strata) opens only in the risky mode; otherwise a window says so and offers to open the Parameters at About,
 * where the mode is turned on. The mode is read again first (at start, the parameters may not be shown yet).
 */
function openModFile(mod: PatchSummary): void {
  if (!mod.risky) {
    useMod(mod);
    return;
  }
  void api.settings().then((view) => {
    if (view.settings.riskyMode) {
      useMod(mod);
      return;
    }
    askConfirm(
      { title: text.risky.title, message: text.risky.refused(mod.name), confirm: text.risky.openParameters, cancel: text.risky.close, danger: false },
      (yes) => {
        if (yes) {
          setSettingsOpen(true);
          settingsPage.showTopic("about");
        }
      },
    );
  });
}

function chooseMod(): void {
  api.choosePatch().then(
    (mod) => {
      if (mod !== null) {
        openModFile(mod);
      }
    },
    (error: unknown) => {
      statusText.textContent = errorText(error);
    },
  );
}
openModButton.addEventListener("click", chooseMod);

// ---------- the Export environment: the files of a .bnzmap, its details (editor/renderer/exportPage.ts) ----------

/** The session's mod as its .bnzmap's patch (editor/viewer/modExport.ts), as the Export page shows it; null: no mod. */
function modDraftOf(): ModDraft | null {
  if (modDocument === null) {
    return null;
  }
  const info = modDocument.info ?? EMPTY_MOD_INFO;
  const made = modPatch(modDocument, assetOfPlacement, appVersions, ownPaletteOf);
  return {
    fileName: `${info.name.trim() === "" ? text.exportPage.unnamed : info.name}.bnzmap`,
    patchText: made.text,
    details: info,
    pending: made.pending.map(({ part, count }) => text.exportPage.pending[part](count)),
    assets: made.assets,
    blocker:
      made.blocker === null
        ? null
        : made.blocker.kind === "versions"
          ? text.exportPage.blockedVersions
          : made.blocker.kind === "details"
            ? text.exportPage.blockedDetails
            : made.blocker.kind === "bananaLines"
              ? text.exportPage.blockedBananaLines(made.blocker.labels)
              : made.blocker.kind === "unknownCodes"
              ? text.exportPage.blockedUnknownCodes(made.blocker.labels)
              : text.exportPage.blockedAppearsThenDisappears(made.blocker.labels),
  };
}

exportBnzmapButton.textContent = text.exportPage.exportBnzmap;
exportBnzmapButton.title = text.exportPage.exportBnzmapHelp;
const exportPage = setUpExportPage(api, {
  files: element("export-files", HTMLDivElement),
  content: element("export-content", HTMLDivElement),
  detailsForm: modInfoForm,
  modDraft: () => modDraftOf(),
  placeOf: (id) => modDocument?.placements.find((placement) => placement.id === id)?.position ?? null,
  modChecks: () => scriptChecks(modDocument?.placements ?? []),
  // The same details as Create's Properties: kept in the session's mod as typed, no redraw.
  changeModDetails: (next) => {
    if (modDocument === null) {
      return null;
    }
    modDocument = withModInfo(modDocument, next);
    return modDraftOf();
  },
  status: (message) => {
    statusText.textContent = message;
  },
  changed: (canExport) => {
    exportBnzmapButton.disabled = !canExport;
  },
  // Its identity frozen: renaming it later keeps the Ids, so the player's save and the patcher's update.
  exported: () => {
    if (modDocument !== null) {
      modDocument = withFrozenIdKey(modDocument);
    }
  },
});
importBnzmapButton.addEventListener("click", () => exportPage.importBnzmap());

// ---------- the Import environment: the user's 3D models made into voxel pieces (editor/renderer/importPage.ts) ----------

// ---------- the Script environment: the mod's Script blocks as lanes of cards (editor/renderer/scriptPage.ts) ----------

const scriptPage = setUpScriptPage({
  plane: element("script-plane", HTMLDivElement),
  side: element("script-side", HTMLElement),
  newScriptButton: element("new-script", HTMLButtonElement),
  document: () => modDocument,
  changeDocument: (next) => setModDocument(next),
  targetOf: (id) => (modDocument === null ? null : scriptTargetOf(modDocument, assetOfPlacement, id)),
  copiesOf: (kinds) => (modDocument === null ? [] : scriptCopiesOf(modDocument, assetOfPlacement, kinds)),
  otherScripts: (block) => (modDocument === null ? [] : otherScriptsOf(modDocument, assetOfPlacement, block)),
  bananas: () => (modDocument === null ? 0 : bananasOf(modDocument, assetOfPlacement).length),
  newScript: () => {
    if (modDocument === null) {
      return null;
    }
    // Beside the last Script block, else above the arrival (a sublayer) or the middle of the mod.
    const last = modDocument.placements.filter(isScriptBlock).at(-1);
    const bounds = creatorScene.bounds();
    const middle = bounds.isEmpty() ? [0, 0, 0] : bounds.getCenter(new THREE.Vector3()).toArray();
    const base = last?.position ?? (modDocument.kind === "sublayer" ? modDocument.arrival.position : middle);
    const at: [number, number, number] = last === undefined ? [base[0] ?? 0, (base[1] ?? 0) + 3, base[2] ?? 0] : [(base[0] ?? 0) + 3, base[1] ?? 0, base[2] ?? 0];
    const count = modDocument.placements.filter(isScriptBlock).length;
    const next = withPlacement(modDocument, { assetKey: SCRIPT_KEY, label: `${SCRIPT_NAME} ${count + 1}`, position: at, rotation: [0, 0, 0], scale: [1, 1, 1], script: { ...DEFAULT_SCRIPT, form: "lanes", lanes: DEFAULT_LANES } });
    setModDocument(next);
    return next.placements.at(-1)?.id ?? null;
  },
  showInCreate: (id) => {
    setEnvironment("create");
    if (modDocument?.placements.some((placement) => placement.id === id && isScriptBlock(placement)) === true) {
      setMode("action");
    }
    selectCopy(id);
  },
  status: (message) => {
    statusText.textContent = message;
  },
});

const importPage = setUpImportPage({
  side: element("import-side", HTMLDivElement),
  view: element("import-view", HTMLDivElement),
  document: () => modDocument,
  changeDocument: (next) => setModDocument(next),
  chooseMaterial: async (slot, palette) => {
    const scene = modDocument === null ? [] : await modScenePalettes(modDocument);
    return openMaterialPicker({
      slot,
      chosenSlot: slot,
      palette: palette ?? scene[0] ?? null,
      scenePalettes: scene,
      paletteCountWith: () => scene.length,
      // The model is drawn again once chosen.
      apply: () => undefined,
    });
  },
  materialColor: (slot) => materialColor(slot),
  edibleMark: (slot, palette) => slotEdibleMark(slot, palette ?? modPiecePalette()),
  materialInfo: (slot, palette) => slotMaterialInfo(slot, palette ?? modPiecePalette()),
  status: (message) => {
    statusText.textContent = message;
  },
});
exportBnzmapButton.addEventListener("click", () => exportPage.exportBnzmap());

orbitButton.addEventListener("click", () => setFirstPerson(false));
firstPersonButton.addEventListener("click", () => {
  // The keys are the visit's from now on, not the button's (Space would click it again).
  firstPersonButton.blur();
  setFirstPerson(true);
});

// ---------- the menu in a narrow window ----------

/**
 * The menu gives up its room step by step until its last button, Parameters, is inside the window
 * (it must always be seen): the modes keep their picture only, then the icons get smaller, then the long names are cut.
 * An icon size chosen in Parameters is given up last.
 */
const MENU_STEPS: Readonly<Record<MenuIconSize, readonly string[]>> = {
  auto: ["modes-as-icons", "small-icons", "cut-names"],
  small: ["modes-as-icons", "cut-names"],
  medium: ["modes-as-icons", "cut-names", "small-icons"],
  large: ["modes-as-icons", "cut-names", "small-icons"],
};
const menuBar = element("menu", HTMLElement);
let menuIcons: MenuIconSize = "auto";
function fitMenu(): void {
  menuBar.classList.remove("modes-as-icons", "cut-names", "small-icons", "large-icons");
  if (menuIcons === "small" || menuIcons === "large") {
    menuBar.classList.add(`${menuIcons}-icons`);
  }
  const end = menuBar.getBoundingClientRect().right - parseFloat(getComputedStyle(menuBar).paddingRight);
  for (const step of MENU_STEPS[menuIcons]) {
    // Half a pixel: the places of a zoomed page are not whole.
    if (settingsButton.getBoundingClientRect().right <= end + 0.5) {
      return;
    }
    menuBar.classList.add(step);
  }
}
// The window's width, and what the menu holds (each environment has its own buttons, a map its name).
new ResizeObserver(fitMenu).observe(menuBar);
new MutationObserver(fitMenu).observe(menuBar, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["hidden"] });
new MutationObserver(fitMenu).observe(document.body, { attributes: true, attributeFilter: ["class"] });

// ---------- the Parameters page (the gear, at the right end of the menu) ----------

const settingsPage = new SettingsPage(settingsTopics, settingsBody, {
  change: (change) => {
    void api.changeSettings(change).then(useSettings);
  },
  chooseRecompInstallFolder: () => {
    void api.chooseInstallFolder().then((status) => {
      useStatus(status);
      return api.settings().then(useSettings);
    });
  },
  aiApps: () => api.aiApps(),
  linkAiApp: (app, link) => api.linkAiApp(app, link),
  copyAiSettings: () => api.copyAiSettings(),
  storage: () => api.storage(),
  clearStorage: (part) => api.clearStorage(part),
  openProjectPage: () => void api.openProjectPage(),
});

function setSettingsOpen(open: boolean): void {
  settingsPageElement.hidden = !open;
  document.body.classList.toggle("settings-open", open);
  settingsButton.classList.toggle("pressed", open);
}
settingsButton.addEventListener("click", () => setSettingsOpen(settingsPageElement.hidden !== false));

/** The terrain detail the pieces drawn were meshed at (null before the parameters are read). */
let terrainDetail: TerrainDetail | null = null;

/** Applies the parameters (the interface size is applied by the main process, as a zoom of the window). */
/** The Parameters' dialogue language last seen (null: not read yet). */
let shownDefaultLanguage: GameLanguage | null = null;

/** The versions the app knows (the patch's header records them; null until the recomp's folder is chosen). */
let appVersions: AppVersions = { recompVersion: null, gameVersion: null };

/** The autosave's timer (null: off), and the minutes it was set for. */
let autosaveTimer: number | null = null;
let autosaveEvery: number | null = null;

/** The autosave (Parameters): every few minutes, the session into its own file (nothing while it has none yet). */
function useAutosave(on: boolean, minutes: number): void {
  const wanted = on ? minutes : null;
  if (wanted === autosaveEvery) {
    return;
  }
  if (autosaveTimer !== null) {
    window.clearInterval(autosaveTimer);
    autosaveTimer = null;
  }
  autosaveEvery = wanted;
  if (wanted === null) {
    return;
  }
  autosaveTimer = window.setInterval(() => {
    void api.autosaveSession(sessionText(sessionNow())).then(
      (saved) => {
        if (saved !== null) {
          flashSaved(saved.name);
        }
      },
      (error: unknown) => {
        statusText.textContent = text.sessionProblem(errorText(error));
      },
    );
  }, wanted * 60_000);
}

function useSettings(view: SettingsView): void {
  const { settings } = view;
  useAutosave(settings.autosave, settings.autosaveMinutes);
  historySteps = settings.historySteps;
  editHistory = trimmed(editHistory, historySteps);
  showHistoryButtons();
  appVersions = { recompVersion: view.about.recompVersion, gameVersion: view.about.gameVersion };
  menuIcons = settings.menuIcons;
  fitMenu();
  if (settings.interfaceSize / 100 !== interfaceZoom) {
    interfaceZoom = settings.interfaceSize / 100;
    resize();
  }
  settingsPage.show(view);
  if (settings.riskyMode !== riskyMode) {
    riskyMode = settings.riskyMode;
    cataloguePanel.setRiskyMode(riskyMode);
    // A tunnel taken from the catalogue is let go when the mode goes off (its card is gone).
    if (!riskyMode && armedAsset !== null && isBuiltIn(armedAsset) && armedAsset.riskyOnly === true) {
      armAsset(null);
    }
    showViewButtons();
  }
  // The Dialogue tab shows the Parameters' language again when it changes there.
  if (settings.dialogueLanguage !== shownDefaultLanguage) {
    shownDefaultLanguage = settings.dialogueLanguage;
    dialogueLanguage = settings.dialogueLanguage;
    showDialogue();
  }
  mouseLayout = settings.mouseLayout;
  spaceSwapsDrag = settings.spaceSwapsDrag;
  updateMouseButtons();
  // Another terrain detail: the open map is drawn again, its pieces meshed at the new detail.
  if (terrainDetail !== null && settings.terrainDetail !== terrainDetail && openMod !== null) {
    void openScene(openMod.map, current?.scenario ?? openMod.scenario);
  }
  terrainDetail = settings.terrainDetail;
  controls.zoomSpeed = settings.zoomSpeed;
  controls.panSpeed = settings.panSpeed;
  if (settings.ditherSize !== ditherSize) {
    ditherSize = settings.ditherSize;
    for (const material of lookOfMaterial.keys()) {
      if (ditherOf(material) !== undefined) {
        material.needsUpdate = true;
      }
    }
  }
  terrainOtherOpacity = 1 - settings.seeThrough / 100;
  textureSize = settings.textureSize;
  updateTextureScales();
  if (settings.showAllSublayers !== showAllSublayers) {
    showAllSublayers = settings.showAllSublayers;
    // The choice follows (all may now be chosen, or not any more); it is loaded with Load.
    if (viewChoice !== null && (viewChoice.sublayer === null) !== (defaultSublayer(choiceSublayers) === null)) {
      viewChoice = { ...viewChoice, sublayer: defaultSublayer(choiceSublayers) };
    }
    showViewButtons();
  }
  if (settings.glass !== glassShown) {
    glassShown = settings.glass;
    for (const material of shineOfMaterial.keys()) {
      if (material instanceof THREE.MeshPhysicalMaterial && material.userData["glass"] === true) {
        applyGlass(material);
      }
    }
    requestRender();
  }
  if (settings.shinyMaterials !== shinyMaterials) {
    shinyMaterials = settings.shinyMaterials;
    for (const material of shineOfMaterial.keys()) {
      applyShine(material);
    }
  }
  for (const [material, { look, mode }] of lookOfMaterial) {
    applyLook(material, look, mode);
  }
  infoPanel.style.maxWidth = settings.infoMaxWidth === 0 ? "" : `${settings.infoMaxWidth}px`;
  hotkeys = settings.hotkeys;
  updateTitles();
  updateViewCenter();
  updateLabels();
}

// ---------- keyboard: the shortcuts of the Parameters page (by default 1 to 5 for the modes, I, L, M) ----------

document.addEventListener("keydown", (event) => {
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement || event.ctrlKey || event.altKey || event.metaKey) {
    return;
  }
  // While visiting in first person, the keys move the camera (firstPerson.ts), not the editor.
  if (firstPerson.isActive) {
    return;
  }
  if (event.key === " " && spaceSwapsDrag && settingsPageElement.hidden) {
    // Held for the swap of the mouse buttons: no click of the focused button, no scroll.
    event.preventDefault();
    setSpaceHeld(true);
    return;
  }
  if (!settingsPageElement.hidden) {
    if (event.key === "Escape") {
      setSettingsOpen(false);
    }
    return;
  }
  // Export has no 3D view: none of these shortcuts (modes, info window, labels…) are its own.
  if (environment === "export") {
    return;
  }
  const key = hotkeyOf(event.key);
  const action = key === null ? null : actionOfHotkey(hotkeys, key);
  if (action === null) {
    return;
  }
  event.preventDefault();
  if (action === "info") {
    setInfoVisible(activeInfoPanel().hidden !== false);
  } else if (action === "labels") {
    setLabelsShown(!labelsShown);
  } else if (action === "render") {
    setGameRenderShown(!gameRenderShown);
  } else {
    setMode(action.slice("mode-".length) as EditMode);
  }
});

document.addEventListener("keyup", (event) => {
  if (event.key === " ") {
    setSpaceHeld(false);
  }
});
// A space bar let go in another window must not leave the buttons swapped.
window.addEventListener("blur", () => setSpaceHeld(false));

// ---------- start ----------

function useStatus(status: ViewerStatus): boolean {
  const ready = status.installFolder !== null && status.problem === null && status.stages.length > 0;
  installPanel.hidden = ready;
  installProblem.textContent = status.problem ?? status.installFolder ?? "";
  return ready;
}

// The alert without an install folder leads to its place in the Parameters.
installSettingsButton.addEventListener("click", () => {
  setSettingsOpen(true);
  settingsPage.showTopic("install");
});

const savedMode = recall("mode");
setMode(EDIT_MODES.find((mode) => mode === savedMode) ?? "scene");
setInfoVisible(recall("info") !== "hidden");
setInfoTab("list");
setLabelsShown(recall("labels") !== "hidden");
setModShown(false);
setGameRenderShown(recall("render") === "shown");
const recalledEnvironment = recall("environment");
if (recalledEnvironment === "create" || recalledEnvironment === "script" || recalledEnvironment === "export" || recalledEnvironment === "import") {
  setEnvironment(recalledEnvironment);
}
void api.settings().then(useSettings);
showMod();
void api.status().then((status) => {
  if (!useStatus(status)) {
    return;
  }
  // The worlds, for the map button's name and the scenarios' list (when each one comes).
  void api.worlds().then((found) => {
    worlds = found;
    showViewButtons();
    // A mod's details list its map's scenarios.
    if (modDocument?.kind === "gameLayer" && selectedCopy === null) {
      showCopyDetails();
    }
  });
  if (status.start.patch !== null) {
    openModFile(status.start.patch);
  } else if (status.start.stage !== null && status.stages.includes(status.start.stage)) {
    // A game map given on the command line ("--stage=<map>", "--scenario=<n>"): opened without a mod.
    const scenario = status.start.scenario ?? 1;
    openGameMap = { key: status.start.stage, stage: status.start.stage, scenario };
    showMod();
    void openScene(status.start.stage, scenario);
  }
});

// ---------- the AI linked to the editor (editor/viewer/aiCommands.ts; main.ts `startAiLink`) ----------

/** How big these drawings are together, in metres (null: nothing is drawn). */
function sizeOfParts(parts: readonly PicturePart[]): Vec3 | null {
  const box = new THREE.Box3();
  for (const { geometry, matrix } of parts) {
    geometry.computeBoundingBox();
    if (geometry.boundingBox !== null) {
      box.union(geometry.boundingBox.clone().applyMatrix4(matrix));
    }
  }
  return box.isEmpty() ? null : box.getSize(new THREE.Vector3()).toArray();
}

/** How long the AI waits for a map to be drawn whole. */
const AI_MAP_WAIT_MS = 4 * 60_000;

/** The map open in View once it is drawn whole: what the AI looks at and captures. */
async function wholeMap(): Promise<SceneData> {
  if (current === null) {
    throw new Error("No map is open in View: open_map.");
  }
  const number = loadNumber;
  for (const end = Date.now() + AI_MAP_WAIT_MS; !sceneComplete; await new Promise((done) => setTimeout(done, 200))) {
    if (number !== loadNumber) {
      throw new Error("Another map is being opened in View: ask again.");
    }
    if (Date.now() > end) {
      throw new Error("The map is still loading: ask again later.");
    }
  }
  return current;
}

/**
 * The AI's open_map: View's Load. The environment the user is in stays (and its camera): the map is loaded behind
 * Create, as a session's is, and View shows it framed when the user goes there.
 */
async function openMapForAi(input: Readonly<Record<string, unknown>>): Promise<object> {
  worlds = await api.worlds();
  const asked = askedMap(worlds, input);
  if (openMod !== null && (modEdits !== null || movedPlacements.size > 0)) {
    throw new Error("The mod open in View has changes not saved: the user must save it or close it first.");
  }
  const offered = await api.sublayers(asked.stage, asked.scenario);
  if (asked.sublayer !== null && !offered.some((sublayer) => sublayer.index === asked.sublayer)) {
    throw new Error(offered.length === 0 ? "This map has no sublayers." : `This map has the sublayers ${offered.map((sublayer) => sublayer.index).join(", ")}.`);
  }
  closeViewPopovers();
  chosenSublayer = asked.sublayer ?? defaultSublayer(offered);
  openGameMapOf(asked);
  const loading = openScene(asked.stage, asked.scenario, environment !== "view");
  const number = loadNumber;
  await loading;
  if (number !== loadNumber) {
    throw new Error("The user opened another map meanwhile.");
  }
  if (current === null || current.stage !== asked.stage || current.scenario !== asked.scenario || loadCounted !== number) {
    throw new Error(`The map could not be opened: ${statusText.textContent}`);
  }
  const scene = await wholeMap();
  const shown = scene.objects.filter(isLoaded);
  if (environment !== "view") {
    const own = cameraNow();
    const { near, far } = camera;
    frameOn((shown.length > 0 ? shown : scene.objects).map((object) => object.position));
    cameras.view = cameraNow();
    camera.near = near;
    camera.far = far;
    camera.updateProjectionMatrix();
    putCamera(own);
  }
  return openedMap(scene, sublayers, chosenSublayer, shown.length);
}

/**
 * The AI and the user take turns in the same window, with the same options (the AI and the person must be able to take turns): each tool call is run as the window's own
 * action, through the same functions, with the same refusals; its changes are steps of the same history (Undo takes
 * them back) and show at once. A dialog the action opens (Open, Save the first time, Export) is the user's to answer.
 */
async function runAiCommand(command: AiLinkCommand): Promise<unknown> {
  const input = command.input;
  const needMod = (): ModDocument => {
    if (modDocument === null) {
      throw new Error("No mod is open in the editor: new_mod, or ask the user to open one.");
    }
    return modDocument;
  };
  const cards = (): Placeable[] => [
    ...BUILT_IN_ASSETS.filter((item) => riskyMode || item.riskyOnly !== true),
    ...SOLID_TOOL_ASSETS,
    ...modelCards(),
    ...builds,
    ...gameNpcs,
    ...catalogue.assets,
  ];
  const draft = (): { made: ReturnType<typeof modPatch>; blocker: string | null } => {
    const made = modPatch(needMod(), assetOfPlacement, appVersions, ownPaletteOf);
    return { made, blocker: blockerText(made.blocker) };
  };
  switch (command.tool) {
    case "status":
      return { mode: "window", environment, riskyMode, catalogueAssets: catalogue.assets.length, gameNpcs: gameNpcs.length, modOpen: modDocument !== null };
    case "describe_mod":
      return { mode: "window", ...documentView(needMod(), assetOfPlacement), canUndo: editHistory.past.length > 0, canRedo: editHistory.future.length > 0 };
    case "list_catalogue":
      // The game's characters as the "NPCs" category shows them once opened (read then, kept for the next times).
      await readGameNpcs();
      return { cards: cardList(cards(), input["search"]) };
    case "show_pictures": {
      const asked = askedPictures(input);
      if (asked.cards.length > 0) {
        await readGameNpcs();
      }
      const drawn = asked.elements.length === 0 ? [] : elementsOfIds((await wholeMap()).objects.filter(isLoaded), asked.elements);
      return {
        pictures: [
          ...cardPictures(cards(), asked.cards),
          ...(await Promise.all(
            drawn.map(async (object) => {
              const parts = await texturedPartsOf(object);
              return elementPicture(object.id, object, turnaroundPicture(renderer, parts), sizeOfParts(parts));
            }),
          )),
        ],
      };
    }
    case "look_at":
      return lookForAi(needMod(), input);
    case "go_to": {
      // The environment menu, and the view's mode buttons.
      const place = askedPlace(input);
      if (place.mode !== null && (place.environment ?? environment) !== "view" && (place.environment ?? environment) !== "create") {
        throw new Error("Only View and Create have modes.");
      }
      if (place.environment !== null) {
        showEnvironment(place.environment);
        setEnvironment(place.environment);
      }
      if (place.mode !== null) {
        setMode(place.mode);
      }
      if (place.render !== null && place.render !== gameRenderShown) {
        setGameRenderShown(place.render);
      }
      return { environment, mode: currentMode, render: gameRenderShown };
    }
    case "bake_preview":
      return await bakeForAi(needMod(), input);
    case "list_maps":
      worlds = await api.worlds();
      return mapList(worlds, input);
    case "open_map":
      return await openMapForAi(input);
    case "list_map_elements":
      return mapElementList((await wholeMap()).objects.filter(isLoaded), input);
    case "capture_elements": {
      // View's right-click Capture, alone or with dependencies; several elements make one group.
      const scene = await wholeMap();
      const chosen = elementsOfIds(scene.objects.filter(isLoaded), input["ids"]);
      if (chosen.some(isUncapturedNpc)) {
        throw new Error(text.captureNpc);
      }
      const whole = captureGroup(chosen, objectsById, scene.stage, scene.scenario, "", true);
      const [made] = await captureNow(scene, chosen, input["withDependencies"] === true, texturedPartsOf);
      if (made === undefined) {
        throw new Error("Nothing was captured.");
      }
      return { ...capturedCard(made, whole.dependencies.length), pictures: [elementPicture(made.key, made.element, made.picture, sizeOfParts(chosen.flatMap((object) => picturePartsOf(object))))] };
    }
    case "new_mod":
      // The New dialog's "Sublayer".
      void api.forgetSession();
      setModDocument(newSublayer(), "load");
      frameMod();
      statusText.textContent = text.newSublayerMade;
      return { mode: "window", ...documentView(needMod(), assetOfPlacement) };
    case "open_mod":
      // The window's Open: the user chooses the file.
      openSessionButton.click();
      return { asked: "The editor's Open dialog is shown: the user chooses the session." };
    case "add_element": {
      await readGameNpcs();
      const placed = withCardPlaced(needMod(), cards(), input["card"], input["position"]);
      setModDocument(placed.document);
      statusText.textContent = text.placed(placed.name, placed.document.placements.length);
      return { ...placed.made, elements: placed.document.placements.length };
    }
    case "transform_element":
      setModDocument(withElementChanged(needMod(), input["id"], { position: input["position"], rotation: input["rotation"], scale: input["scale"] }));
      return { changed: input["id"] };
    case "remove_elements": {
      const before = needMod().placements.length;
      const next = withElementsRemoved(needMod(), input["ids"]);
      setModDocument(next);
      statusText.textContent = text.placementDeleted(before - next.placements.length, next.placements.length);
      return { removed: input["ids"], elements: next.placements.length };
    }
    case "set_details": {
      if (worlds.length === 0 && input["presentIn"] !== undefined) {
        worlds = await api.worlds();
      }
      setModDocument(withDetailsChanged(needMod(), input, scenariosToOffer));
      return { details: modDocument?.info, ...presentInView(needMod()) };
    }
    case "set_block":
      setModDocument(withBlockChanged(needMod(), input["id"], input));
      return { changed: input["id"] };
    case "set_world_limit": {
      const changed = withWorldLimitSet(needMod(), input);
      setModDocument(changed.document);
      return changed.told;
    }
    case "set_world_mood":
      setModDocument(withWorldResetChanged(needMod(), input["id"], input));
      return { changed: input["id"] };
    case "set_water":
      setModDocument(withWaterChanged(needMod(), input["id"], input));
      return { changed: input["id"] };
    case "set_barrel":
      setModDocument(withBarrelChanged(needMod(), input["id"], input, topOfDrawing));
      return { changed: input["id"] };
    case "set_camera":
      setModDocument(withCameraChanged(needMod(), input["id"], input));
      return { changed: input["id"] };
    case "set_region":
      setModDocument(withRegionChanged(needMod(), input["id"], input));
      return { changed: input["id"] };
    case "list_region_elements":
      return regionElementsView(needMod(), input["id"]);
    case "set_npc_texts": {
      // The Dialogue tab: a copy without its dialogue yet starts from the game's lines, read as the tab reads them.
      const document = needMod();
      const placement = document.placements.find((candidate) => candidate.id === input["id"]);
      const asset = placement === undefined ? undefined : assetOfPlacement(placement);
      const offer = dialogueOffer(asset, document.kind);
      const own = offer?.own ?? null;
      const game = placement?.dialogue === undefined && own !== null && asset !== undefined ? newDialogue(own, await api.npcTexts(asset.stage, asset.element.id), asset.element.links) : null;
      const made = withNpcTextsChanged(needMod(), input["id"], input, offer, game);
      setModDocument(made.document);
      return { changed: input["id"], dropped: made.dropped };
    }
    case "set_banana_name":
    case "set_checkpoint_name": {
      // The Name tab: a copy without its name yet starts from the game's names, read as the tab reads them.
      const document = needMod();
      const placement = document.placements.find((candidate) => candidate.id === input["id"]);
      const asset = placement === undefined ? undefined : assetOfPlacement(placement);
      const kind = command.tool === "set_banana_name" ? BANANA_NAME : CHECKPOINT_NAME;
      const own = nameKindOfAsset(asset);
      const game = placement?.[kind.field] === undefined && own === kind && asset !== undefined ? newGameName(kind, await api.gameNameTexts(asset.stage, asset.element.id, kind.field)) : null;
      setModDocument(withNameChanged(needMod(), input["id"], input, kind, own, game));
      return { changed: input["id"] };
    }
    case "export_texts":
      // An element's Export texts, its file given to the AI (the game's Japanese left empty).
      return { file: textsFileForAi(needMod(), input["id"], input["source"] ?? dialogueLanguage) };
    case "import_texts": {
      // An element's Import texts, from the file the AI gives back.
      if (typeof input["file"] !== "string") {
        throw new Error("file must be the file of texts, as text.");
      }
      const made = withTextsFileImported(needMod(), String(input["id"]), input["file"]);
      setModDocument(made.document);
      statusText.textContent = text.dialogue.imported(made.changed, made.refused);
      return { changed: made.changed, refused: made.refused };
    }
    case "set_script":
      // A Script block's Properties (a "lanes" script: its memory, colour and camera; its lanes are the Script
      // environment's).
      setModDocument(withScriptChanged(needMod(), assetOfPlacement, input["id"], input));
      return { changed: input["id"] };
    case "set_rain":
      setModDocument(withRainChanged(needMod(), input["id"], input, customRainTargets()));
      return { changed: input["id"] };
    case "list_materials":
      // The material window's lists, with its sheet in words.
      return await materialList(materialSource, input["palette"], input["type"], modDocument === null ? [] : await modScenePalettes(modDocument));
    case "set_material": {
      // The material window's Choose, from the Properties of a Write block, a custom rain, a copy's slot or a model's element.
      const palettes = await readGamePalettes();
      const scene = await modScenePalettes(needMod());
      const chosen = withMaterialChosen(needMod(), input["id"], input, {
        palettes,
        scene,
        pieceSlots: (placement) => {
          const piece = copyObjectOf(placement)?.pieceGeometry;
          return piece == null ? null : (pieceMaterialNames.get(piece) ?? []);
        },
        assetOf: assetOfPlacement,
        ownPaletteOf,
      });
      setModDocument(chosen.document);
      return { changed: chosen.changed, material: chosen.material, ...(chosen.warning === null ? {} : { warning: chosen.warning }) };
    }
    case "set_not_affected_by_rain": {
      // The checkbox "Not affected by rain" of a Write block's, a copied piece's or an imported model's Properties.
      const made = withRainChoice(needMod(), input, (placement) => assetOfPlacement(placement)?.element.list === "VoxelObjList" && copyObjectOf(placement)?.pieceGeometry != null);
      setModDocument(made.document);
      return { changed: made.changed, notAffected: input["notAffected"] };
    }
    case "pin_element":
      setModDocument(withElementPinned(needMod(), input["id"], input["pinned"]));
      return { pinned: input["pinned"] };
    case "group_elements": {
      // Create's right-click "Group".
      const made = withElementsGrouped(needMod(), input["ids"]);
      setModDocument(made.document);
      selectCopies(made.members);
      statusText.textContent = text.copiesGrouped(made.name, made.members.length);
      return { group: made.name, members: made.members };
    }
    case "add_to_catalogue": {
      // Create's right-click "Add to catalogue".
      const { key, name, placements, picture } = await addBuild(buildToAdd(needMod(), input["group"], new Date().toISOString()));
      return { card: key, name, elements: placements.length, pictures: [{ of: key, name, image: picture?.image ?? null }] };
    }
    case "bake_together": {
      // Create's right-click "Bake together".
      const made = withBlocksBaked(needMod(), input);
      setModDocument(made.document);
      selectCopies(made.members);
      statusText.textContent = text.bakeTogether.done(made.name, made.members.length);
      return { group: made.name, members: made.members, pieces: 1 };
    }
    case "bake_apart": {
      const made = withBlocksApart(needMod(), input["group"]);
      bakeBlocksApart(made.name);
      return bakedApartAnswer(made);
    }
    case "rename": {
      // Create's right-click "Rename…", on an element or on a group's title.
      const renamed = withElementRenamed(needMod(), input);
      setModDocument(renamed.document);
      statusText.textContent = text.rename.done(renamed.from, renamed.name);
      return { renamed: renamed.from, name: renamed.name };
    }
    case "add_to_group": {
      const joined = withElementsAdded(needMod(), input["ids"], input["group"]);
      setModDocument(joined.document);
      selectCopies(joined.members, false);
      statusText.textContent = text.addedToGroup(joined.name, joined.added);
      return { group: joined.name, members: joined.members };
    }
    case "ungroup":
      setModDocument(withGroupEnded(needMod(), input["group"]));
      statusText.textContent = text.copiesUngrouped(String(input["group"]));
      return { ungrouped: input["group"] };
    case "copy_elements": {
      // The window's clipboard: the user can paste what the AI copied, and the other way round.
      const clipboard = clipboardOf(needMod(), input["ids"]);
      copyClipboard = [...clipboard.placements];
      copyClipboardAssets = [...clipboard.assets];
      statusText.textContent = text.copiesCopied(copyClipboard.length);
      return { copied: copyClipboard.map((placement) => placement.id) };
    }
    case "paste": {
      needMod();
      const offset = input["offset"] === undefined ? undefined : vectorOf(input["offset"], "offset");
      if (copyClipboard.length === 0) {
        throw new Error("Nothing to paste: copy elements first.");
      }
      return { pasted: pasteCopiesBy(offset ?? [PASTE_STEP, 0, 0]) };
    }
    case "undo": {
      if (editHistory.past.length === 0) {
        throw new Error("Nothing to undo.");
      }
      undoEdit();
      return { undone: true };
    }
    case "redo": {
      if (editHistory.future.length === 0) {
        throw new Error("Nothing to redo.");
      }
      redoEdit();
      return { redone: true };
    }
    case "save": {
      needMod();
      const saved = await api.saveSession(sessionText(sessionNow()), false);
      if (saved === null) {
        throw new Error("The user did not choose a file: not saved.");
      }
      flashSaved(saved.name);
      return { saved: saved.name };
    }
    case "check": {
      const { made, blocker } = draft();
      return { blocker, leftOut: made.pending, checks: blocker === null ? [...(await api.exportChecks(made.text, made.assets)), ...scriptChecks(modDocument?.placements ?? [])] : [] };
    }
    case "test_install": {
      const { made, blocker } = draft();
      if (blocker !== null) {
        throw new Error(blocker);
      }
      return await api.exportTestInstall(made.text, made.assets);
    }
    case "export_bnzmap": {
      // The mod as it is now: the Export page's own view may still be of before (it is made again a moment after
      // the page shows), and its button would write that one (2026-12-21: a test lot exported without its last changes).
      const { made, blocker } = draft();
      if (blocker !== null) {
        throw new Error(blocker);
      }
      const error = (await api.exportChecks(made.text, made.assets)).find((check) => check.level === "error");
      if (error !== undefined) {
        throw new Error(`The checks before export found an error: ${JSON.stringify(error)}.`);
      }
      setEnvironment("export");
      // The user chooses where the file goes, in the editor's own Export dialog.
      const name = await api.exportBnzmap(made.text, made.assets);
      if (name === null) {
        return { exported: null, note: "The user closed the Export dialog without choosing a file." };
      }
      if (modDocument !== null) {
        modDocument = withFrozenIdKey(modDocument);
      }
      statusText.textContent = text.exportPage.exported(name);
      return { exported: name };
    }
    default:
      throw new Error(`The editor has no action ${command.tool}.`);
  }
}

api.onAiCommand((command) => {
  void runAiCommand(command).then(
    (result) => api.aiAnswer({ id: command.id, ok: true, result }),
    // The refusal's own words (the status bar's "Error:" is for the user).
    (error: unknown) => api.aiAnswer({ id: command.id, ok: false, error: error instanceof Error ? error.message : String(error) }),
  );
});

export {};
