/**
 * What the AI reads of a mod: its details, its regions and its elements.
 */

import type { Vector3 } from "../../../../core/geometry/vector3.ts";
import { isBarrel } from "../../blocks/barrel/barrelBlock.ts";
import { hasCameras } from "../../blocks/cameras/cameraViews.ts";
import type { SceneShot } from "../../blocks/cameras/sceneShot.ts";
import { type CustomRain, customRainOf, isCustomRain } from "../../blocks/customRain.ts";
import { cellSizeOf } from "../../blocks/pieceCells.ts";
import { regionsOf } from "../../blocks/region/regionBlock.ts";
import { isVoxelSolid, isWriteBlock, type VoxelSolid, voxelSolidOf } from "../../blocks/voxelSolid.ts";
import { isWaterBlock, type Water, waterOf } from "../../blocks/waterBlock.ts";
import { gameLayerScenarios } from "../../document/gameLayer.ts";
import { modelsOf } from "../../document/importedModel.ts";
import type { ModDocument, ModPlacement, Tunnel } from "../../document/modDocument.ts";
import { EMPTY_MOD_INFO, type ModInfo } from "../../document/modInfo.ts";
import type { AssetOfPlacement } from "../../export/exportTypes.ts";
import { isWorldResetBlock, type WorldReset, worldResetOf } from "../../mood/worldMood.ts";
import { shotOfScript, shownSecondsOfScript } from "../../scripts/sceneOfScript.ts";
import { isScriptBlock, scriptOf } from "../../scripts/scriptBlock.ts";
import type { Script } from "../../scripts/scriptTypes.ts";
import { type DialogueKind, dialogueOffer } from "../../texts/dialogue/dialogueKinds.ts";
import { nameKindOfAsset } from "../../texts/gameNameKinds.ts";
import { type AllowedChanges, allowedChanges } from "../allowedChanges.ts";
import { type DialogueLineView, dialogueView, gameNameView, type ShownTexts } from "../shownTexts.ts";
import { type BarrelView, barrelView } from "./barrelView.ts";
import { type CameraView, cameraView } from "./cameraView.ts";
import { type RegionView, regionView } from "./regionView.ts";

/** What `describe_mod` answers about the mod. */
export type ModView = {
  readonly kind: ModDocument["kind"];
  readonly details: ModInfo;
  /** The scenarios of the map that a game layer is in. A sublayer has none of its own. */
  readonly presentIn?: readonly number[];
  /** Null for a game layer: its tunnels are elements. */
  readonly tunnels: { readonly arrival: Tunnel; readonly exit: Tunnel } | null;
  readonly models: readonly { readonly id: string; readonly name: string }[];
  readonly regions: readonly RegionView[];
  readonly elements: readonly ElementView[];
};

/** What the list of the window and the Properties show of an element. A `true` that is not there is false. */
export type ElementView = PropertiesView & {
  readonly id: string;
  readonly name: string;
  /** The card that places another one. */
  readonly card: string;
  readonly position: Vector3;
  readonly rotation: Vector3;
  readonly scale: Vector3;
  readonly group: string | null;
  /** It makes one piece of the game with the other blocks of its group. */
  readonly bakedTogether?: true;
  readonly notAffectedByRain?: true;
  /** It is at the top of the list. */
  readonly pinned: boolean;
  readonly can: AllowedChanges;
};

/** The Properties that only some elements have. */
type PropertiesView = {
  readonly block?: SolidView;
  readonly worldReset?: WorldReset;
  readonly water?: Water;
  readonly barrel?: BarrelView;
  readonly rain?: CustomRain;
  readonly camera?: CameraView;
  readonly script?: ScriptView;
  readonly bananaName?: ShownTexts | string;
  readonly checkpointName?: ShownTexts | string;
  readonly dialogue?: {
    /** Null for a character that talks in a way of its own. */
    readonly kind: DialogueKind | null;
    /** A sentence while the texts are still those of the game. */
    readonly lines: readonly DialogueLineView[] | string;
    /** The kinds that it can be changed to. */
    readonly kinds: readonly DialogueKind[];
  };
};

/** Only a Write block has cells of its own size. */
type SolidView = VoxelSolid & { readonly cellSize?: number };

/** A script, with the camera that it shows. */
type ScriptView = Omit<Script, "camera"> & {
  /** `onScreen`: how long it is shown, in seconds. Null when it is not known. */
  readonly camera?: SceneShot & { readonly onScreen: number | null };
};

const GAME_TEXTS = "the game's, read at the first change";
const OWN_WAY = "none: it talks in its own way. With kind banana, it gives a banana instead";

/**
 * Without `assetOf`, nothing is said of the texts of the characters, bananas and checkpoints that come from the game.
 */
export function modView(document: ModDocument, assetOf?: AssetOfPlacement): ModView {
  return {
    kind: document.kind,
    details: document.info ?? EMPTY_MOD_INFO,
    ...presentInView(document),
    tunnels: document.kind === "sublayer" ? { arrival: document.arrival, exit: document.exit } : null,
    models: modelsOf(document).map(({ id, name }) => ({ id, name })),
    regions: regionsOf(document).map(regionView),
    elements: document.placements.map((placement) => elementView(document, placement, assetOf)),
  };
}

/** The scenarios that a game layer is in. Nothing for a sublayer: it has those of the floor above it. */
export function presentInView(document: ModDocument): Pick<ModView, "presentIn"> {
  return document.kind === "gameLayer" ? { presentIn: gameLayerScenarios(document) } : {};
}

function elementView(document: ModDocument, placement: ModPlacement, assetOf: AssetOfPlacement | undefined): ElementView {
  const { id, label, assetKey, position, rotation, scale, group, pinned, baked, notAffectedByRain } = placement;
  return {
    id,
    name: label,
    card: assetKey,
    position,
    rotation,
    scale,
    group: group ?? null,
    ...(baked === undefined ? {} : { bakedTogether: true }),
    ...(notAffectedByRain === undefined ? {} : { notAffectedByRain: true }),
    pinned,
    ...blockView(document, placement),
    ...(assetOf === undefined ? {} : textsView(document, placement, assetOf)),
    can: allowedChanges(placement),
  };
}

/** The Properties of a block that the editor makes. */
function blockView(document: ModDocument, placement: ModPlacement): PropertiesView {
  return {
    ...(isVoxelSolid(placement) ? { block: solidView(placement) } : {}),
    ...(isWorldResetBlock(placement) ? { worldReset: worldResetOf(placement) } : {}),
    ...(isWaterBlock(placement) ? { water: waterOf(placement) } : {}),
    ...(isBarrel(placement) ? { barrel: barrelView(document, placement) } : {}),
    ...(isCustomRain(placement) ? { rain: customRainOf(placement) } : {}),
    ...(hasCameras(placement) ? { camera: cameraView(document, placement) } : {}),
    ...(isScriptBlock(placement) ? { script: scriptView(document, placement) } : {}),
  };
}

function solidView(placement: ModPlacement): SolidView {
  const solid = voxelSolidOf(placement);
  return isWriteBlock(placement) ? { ...solid, cellSize: cellSizeOf(placement) } : solid;
}

function scriptView(document: ModDocument, placement: ModPlacement): ScriptView {
  const { camera: _, ...script } = scriptOf(placement);
  const shot = shotOfScript(document, placement.id);
  return shot === null ? script : { ...script, camera: { ...shot, onScreen: shownSecondsOfScript(document, placement.id) } };
}

/** What a character says, or the name of a banana or of a checkpoint. */
function textsView(document: ModDocument, placement: ModPlacement, assetOf: AssetOfPlacement): PropertiesView {
  const asset = assetOf(placement);
  const nameKind = nameKindOfAsset(asset);
  if (nameKind !== null) {
    const name = placement[nameKind.field];
    return { [nameKind.field]: name === undefined ? GAME_TEXTS : gameNameView(name) };
  }
  const offer = dialogueOffer(asset, document.kind);
  if (offer === null) {
    return {};
  }
  const { own, kinds } = offer;
  return {
    dialogue: placement.dialogue === undefined
      ? { kind: own, lines: own === null ? OWN_WAY : GAME_TEXTS, kinds }
      : { ...dialogueView(placement.dialogue), kinds },
  };
}
