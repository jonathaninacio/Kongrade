/**
 * The map that is open in the window: its objects, its ground, and what the window can ask of them later.
 */

import { encodeTaggedValue } from "../../../core/bnzon/taggedValue.ts";
import { errorMessage } from "../../../core/errorMessage.ts";
import type { BymlHash } from "../../../core/formats/byml/bymlTypes.ts";
import type { JsonObject } from "../../../core/formats/json.ts";
import { type GameFileSource, openStageMap } from "../../../core/maps/stageMapFile.ts";
import { readFieldMesh } from "../../../core/voxel/ground/groundMesh.ts";
import type { VoxelFieldMesh } from "../../../core/voxel/ground/groundMeshTypes.ts";
import { readMaterialTable } from "../../../core/voxel/ground/materialTable.ts";
import type { VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";
import { readVoxelMaterialPresets, sceneOf } from "../../../core/voxel/materials/palettes.ts";
import { ResourceReader } from "../gameMap/captureResources.ts";
import type { CapturedResources, ResourceOwner } from "../gameMap/captureResourceTypes.ts";
import { type CarvedPiece, findCarving } from "../gameMap/carving.ts";
import { ignoredIdsOf, isGroundMade } from "../gameMap/ignoredObjects.ts";
import { switchesOf } from "../gameMap/mapLinks.ts";
import type { SceneData, SinkholeShape } from "../gameMap/mapTypes.ts";
import { buildModifierTerrain, type ModifierTerrainPart } from "../gameMap/modifierTerrain.ts";
import { fieldsOf, type PlacedField, placedObjectsOf, readSceneObjects, sinkholesOf } from "../gameMap/sceneObjects.ts";
import { type HeightRange, reachesHeights } from "../gameMap/sublayers.ts";
import type { PieceMeshData } from "../gameModels/modelTypes.ts";
import { DetailCache } from "./DetailCache.ts";
import type { GameShapes } from "./GameShapes.ts";

/**
 * The largest number of samples of a field of the ground. With more of them, the computer could have no memory left.
 */
const MOST_FIELD_SAMPLES = 64_000_000;

/** The mod that is applied to a map, and what applying it said. */
export interface AppliedMod {
  readonly name: string;
  readonly report: readonly string[];
  readonly warnings: readonly string[];
  /** The game without the mod. */
  readonly game: GameFileSource;
}

interface MapToOpen {
  readonly stage: string;
  /** From 1. */
  readonly scenario: number;
  /** The game, with the files of the mod over it when there is a mod. */
  readonly source: GameFileSource;
  readonly shapes: GameShapes;
  readonly mod: AppliedMod | null;
}

export class OpenedMap {
  /** What the window shows of the map. */
  readonly scene: SceneData;
  readonly sinkholes: readonly SinkholeShape[];
  readonly #source: GameFileSource;
  readonly #shapes: GameShapes;
  readonly #sceneName: string | null;
  readonly #fields: readonly PlacedField[];
  readonly #placed: ReadonlyMap<string, BymlHash>;
  readonly #carved: ReadonlyMap<string, CarvedPiece>;
  readonly #resources: ResourceReader;
  readonly #carvedMeshes = new DetailCache<PieceMeshData>();
  readonly #fieldMeshes = new DetailCache<VoxelFieldMesh>();
  #groundMaterials: readonly string[] | null = null;
  #modifierTerrain: ModifierTerrainPart[] | null = null;

  constructor({ stage, scenario, source, shapes, mod }: MapToOpen) {
    const { scenarios } = openStageMap(source, stage);
    const data = scenarios[scenario - 1];
    if (data === undefined) {
      throw new Error(`The map "${stage}" has ${scenarios.length} scenario(s); there is no scenario ${scenario}.`);
    }
    const placed = placedObjectsOf(data);
    this.#source = source;
    this.#shapes = shapes;
    this.#sceneName = sceneOf(source, stage, scenario);
    this.#fields = fieldsOf(data);
    this.#placed = byId(placed);
    this.#resources = new ResourceReader(source, stage, scenario);
    this.sinkholes = sinkholesOf(placed);

    const originals = mod === null ? null : byId(placedObjectsOf(openStageMap(mod.game, stage).scenarios[scenario - 1] ?? NO_SCENARIO));
    const { objects, carved } = findCarving(readSceneObjects(placed, { looks: shapes.looks, originals }), (piece) => shapes.boxOfPiece(piece));
    this.#carved = carved;
    const ignoredIds = isGroundMade(source, this.#sceneName, this.#fields) ? ignoredIdsOf(objects) : new Set<string>();
    const { materialPresets, problem } = readPresets(source, stage, scenario);
    this.scene = {
      stage,
      scenario,
      scenarioCount: scenarios.length,
      objects: objects.map((object) => (ignoredIds.has(object.id) ? { ...object, ignoredByGame: true } : object)),
      switches: switchesOf(objects),
      patchName: mod?.name ?? null,
      patchReport: mod?.report ?? [],
      warnings: [...(mod?.warnings ?? []), ...(problem === null ? [] : [problem])],
      materialPresets,
    };
  }

  /** The mesh of a piece without what its erasers dig. */
  carvedPieceMesh(objectId: string, maxSamples: number): PieceMeshData {
    const carved = this.#carved.get(objectId);
    if (carved === undefined) {
      throw new Error("No eraser digs into this element of the scene.");
    }
    return this.#carvedMeshes.get(objectId, maxSamples, () => this.#shapes.carvedPieceMesh(carved, maxSamples));
  }

  /** The ground that is already made. With `heights`, only the fields that go into them are read. */
  voxelFields(heights: HeightRange | null, maxSamples: number): VoxelFieldMesh[] {
    const wanted = this.#fields.filter(({ position, size }) => heights === null || reachesHeights(position[1], size[1], heights));
    return wanted.map((field) => this.#fieldMeshes.get(field.id, maxSamples, () => this.#readField(field, maxSamples)));
  }

  /** A field that cannot be read is empty, and says why. */
  #readField(field: PlacedField, maxSamples: number): VoxelFieldMesh {
    try {
      const scene = this.#sceneName;
      if (scene === null) {
        throw new Error("the scenario has no scene.");
      }
      this.#groundMaterials ??= readMaterialTable(this.#source, scene);
      const request = { scene, field: field.id, materials: this.#groundMaterials, maxSamples: Math.min(maxSamples, MOST_FIELD_SAMPLES) };
      return { ...field, ...readFieldMesh(this.#source, request), problem: null };
    } catch (error: unknown) {
      return { ...field, parts: [], reduction: 1, problem: errorMessage(error) };
    }
  }

  /** The ground that the shapes of the map make. */
  modifierTerrain(): ModifierTerrainPart[] {
    this.#modifierTerrain ??= buildModifierTerrain(this.scene.objects.filter((object) => !object.ignoredByGame));
    return this.#modifierTerrain;
  }

  /**
   * What these objects need in another map. `objects` has the ones that are in the lists of the map, as the game writes
   * them.
   */
  captureResources(owners: readonly ResourceOwner[]): { readonly resources: CapturedResources; readonly objects: JsonObject } {
    const placed = owners.flatMap(({ id }) => {
      const object = this.#placed.get(id);
      return object === undefined ? [] : [[id, encodeTaggedValue(object)] as const];
    });
    return { resources: this.#resources.resourcesOf(owners, this.#placed), objects: Object.fromEntries(placed) };
  }
}

const NO_SCENARIO: BymlHash = { kind: "hash", entries: new Map() };

function byId(placed: readonly { readonly id: string; readonly object: BymlHash }[]): Map<string, BymlHash> {
  return new Map(placed.map(({ id, object }: { readonly id: string; readonly object: BymlHash }) => [id, object]));
}

/** Without its palettes, a map can still be shown, in plain colours. `problem` then says what happened. */
function readPresets(
  source: GameFileSource,
  stage: string,
  scenario: number,
): { readonly materialPresets: VoxelMaterialPresets; readonly problem: string | null } {
  try {
    return { materialPresets: readVoxelMaterialPresets(source, stage, scenario), problem: null };
  } catch (error: unknown) {
    return { materialPresets: {}, problem: `The terrain materials could not be read: ${errorMessage(error)}` };
  }
}
