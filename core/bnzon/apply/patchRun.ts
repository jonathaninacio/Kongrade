/**
 * What a patch has done so far: the maps that it changed, the files that it made, and what it says to the user.
 *
 * Each file of this folder applies a few kinds of operations. They all receive the same `PatchRun`, and add to it.
 */

import type { BymlHash } from "../../formats/byml/bymlTypes.ts";
import type { Placement } from "../../geometry/affine.ts";
import type { Vector3 } from "../../geometry/vector3.ts";
import { computeUuid5, URL_NAMESPACE } from "../../identity/uuid5.ts";
import type { GameFileSource, StageMap } from "../../maps/stageMapFile.ts";
import { DataFileStore } from "../../patcher/dataFiles.ts";
import type { MemberTemplate } from "../../patcher/resourceSizes.ts";
import type { GroundField } from "../../voxel/ground/GroundField.ts";
import type { ExitStopper } from "../tunnels/exitTunnel.ts";
import type { TakenNumbers } from "./freeNames.ts";

export interface ApplyOptions {
  /**
   * True to show the maps without installing the patch. The files are then not compressed, and the data files (texts,
   * lists, size table) are not written, because a map can be shown without them. This is most of the time that a patch
   * takes.
   */
  readonly forPreview: boolean;
}

/** How many voxel pieces of the patch are built, out of how many. */
export interface PieceProgress {
  readonly done: number;
  readonly count: number;
}

export interface PatchResult {
  /** The new and the changed files, by their path in the game. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  /** True: the files whose path ends with ".zs" are compressed, as in the game. */
  readonly compressed: boolean;
  /** One line for each operation. */
  readonly report: readonly string[];
  /** What the user should know. For example, the patch was made for another version of the game. */
  readonly warnings: readonly string[];
}

/** The voxel shape of a silhouette, once it is made. */
export interface SilhouetteGeometry {
  readonly name: string;
  readonly preloadLine: string;
  /** The box that has the shape in it. */
  readonly aabbMin: Vector3;
  readonly aabbMax: Vector3;
  /** What it is made of, for the report. */
  readonly made: string;
}

/** A saved switch that turns on when DK has a banana of the patch. */
interface SwitchOnBanana {
  readonly modelGuid: string;
  readonly switchGuid: string;
  readonly bananaSeed: string;
}

/** A voxel piece of the game that the patch copied, and where the copy is. */
interface CopiedGround {
  readonly piece: string;
  readonly placement: Placement;
}

export class PatchRun {
  /** The player's game. */
  readonly source: GameFileSource;
  /**
   * The identifiers of the new objects are computed from it. So a mod always gives the same ones, and two mods never
   * do.
   */
  readonly idNamespace: string;
  /** The author's files, such as 3D models, by their path in the "assets" folder of the package. */
  readonly assets: ReadonlyMap<string, Uint8Array>;
  /** See `ApplyOptions`. */
  readonly forPreview: boolean;

  readonly report: string[] = [];
  readonly warnings: string[] = [];

  /** The one map that this patch can change. */
  patchMap = "";
  readonly openMaps = new Map<string, StageMap>();
  readonly changedMaps = new Set<string>();
  readonly dataFiles: DataFileStore;

  /** The new files, by their path in the game. They are not compressed. */
  readonly newFiles = new Map<string, Uint8Array>();
  /** For each new file, the file of the game that needs the same room in the memory. */
  readonly sizeTemplates = new Map<string, string>();
  /** The same for the new files inside a pack. */
  readonly packMemberTemplates = new Map<string, MemberTemplate>();
  /** The numbers of the files (see freeNames.ts). Null: nothing has needed them yet. */
  takenNumbers: TakenNumbers | null = null;
  /** What to add to the lists that say what the game loads with a map. A list is named "<map>_<scenario number>". */
  readonly preloadAdditions = new Map<string, string[]>();

  /** The new objects, by identifier. A field of another object can name one of them. */
  readonly createdNodes = new Map<string, BymlHash>();
  /** The copies of objects of other maps, by "<map>\n<identifier there>". The next copies can be linked to them. */
  readonly copiedNodes = new Map<string, BymlHash>();
  readonly copiedGround: CopiedGround[] = [];

  /** The ground of the maps where shapes are baked, by its folder in the game. */
  readonly bakedFields = new Map<string, GroundField>();
  /** The voxel materials added to a map, in order, by the name of its scene. */
  readonly addedMaterials = new Map<string, string[]>();
  /** What closes the exit of an open tunnel until a piece has ground there. Null: the patch has no such tunnel. */
  exitStopper: ExitStopper | null = null;

  /** The shapes of the silhouettes, by what they are made from. */
  readonly silhouettes = new Map<string, SilhouetteGeometry>();
  /** The actors of the mod, by the name that each one was to have (see freeNames.ts). */
  readonly modActors = new Map<string, string>();
  /** What the game must load for each actor of the mod, by the name of the actor. */
  readonly actorPreloads = new Map<string, readonly string[]>();

  /** The characters of the patch that give a banana, and the ones whose banana the patch already has. */
  readonly bananaGivers = new Set<string>();
  readonly givenBananaGivers = new Set<string>();
  /** They are connected to their banana at the end, because the banana can come after the switch in the patch. */
  readonly switchesOnBananas: SwitchOnBanana[] = [];

  /** `idNamespaceText` is the text of the patch that the identifiers are computed from. */
  constructor(source: GameFileSource, idNamespaceText: string, assets: ReadonlyMap<string, Uint8Array> = new Map(), forPreview = false) {
    this.source = source;
    this.idNamespace = computeUuid5(URL_NAMESPACE, idNamespaceText);
    this.assets = assets;
    this.forPreview = forPreview;
    this.dataFiles = new DataFileStore(source);
  }
}
