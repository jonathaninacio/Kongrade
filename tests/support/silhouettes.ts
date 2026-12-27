/**
 * The voxel characters whose body is a model of the mod: the patch that copies them, and a reader of what the patcher
 * makes.
 */

import assert from "node:assert/strict";
import type { PatchResult } from "../../core/bnzon/apply/patchRun.ts";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { JsonObject, JsonValue } from "../../core/formats/json.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { writeStl } from "../../core/formats/stl.ts";
import { RomfsReader } from "../../core/game/RomfsReader.ts";
import { actorPackGamePath } from "../../core/patcher/actors/gameActor.ts";
import { boxTriangles } from "./boxTriangles.ts";
import { objectAt, objectsAt } from "./jsonQuery.ts";
import { madeFile, madeRaceMap, objectsOfAllScenarios, racePatchText, settingIn } from "./madeFiles.ts";
import { present } from "./present.ts";

/** The voxel character of the game that the tests copy. */
export const GAME_ACTOR = "Npc2VoxelTalkerDefault";

/** The body of the copies: from their feet, 5 m wide, 1 to 5 m up and 1 m deep. Its front is 1.5 m before the feet. */
const BODY_FILES = new Map([["box.stl", writeStl(boxTriangles([-2.5, 1, 0.5], [2.5, 5, 1.5]))]]);

/** A copy of a voxel character of the arena, turned by some degrees around the vertical. */
export function voxelCopy(idSeed: string, silhouette: JsonObject | null, degrees?: number): JsonObject {
  return {
    operation: "addTalkingNpc",
    map: "RaceLevelStage",
    fromMap: "ArenaLevelStage",
    copyOf: "53f98f24-2784-4358-b05b-2c63b76f240e",
    idSeed,
    moveTo: { X: 228, Y: -295, Z: 111 },
    line: `I am ${idSeed}.`,
    ...(silhouette === null ? {} : { silhouette }),
    ...(degrees === undefined ? {} : { set: { Rotate: { X: { $f32: 0 }, Y: { $f32: degrees }, Z: { $f32: 0 } } } }),
  };
}

/** What the patcher makes from these copies. */
export function installedCopies(copies: readonly JsonObject[], romfs: RomfsReader): PatchResult {
  return applyBnzonPatch(parseBnzon(racePatchText(copies)), romfs, null, BODY_FILES);
}

/** The voxel characters with a balloon at the end of each list of the map: the copies of the patch. */
export function placedCopies(made: PatchResult, count: number): readonly JsonObject[] {
  const isCopy = (object: JsonObject): boolean =>
    /^Npc2VoxelTalkerDefault(Kg|$)/.test(String(object["UnitConfigName"])) && object["EventFileParamPath"] === "SimpleBalloon_Balloon";
  return objectsOfAllScenarios(madeRaceMap(made)).filter(isCopy).slice(-count);
}

/** A character made for the mod, and what makes it different from the others of the test. */
export interface SilhouetteCase {
  readonly actor: string;
  /** The game's 0, or the number that the mod asks for. */
  readonly materialId: number;
  /** The voxel material of its body. */
  readonly colour: string;
  /** How far its eyes are from the place that the game gives them. Null: they are there. */
  readonly eyesMoved: { readonly up: number; readonly front: number } | null;
}

/**
 * The copies of these tests: two that are the same, one with another colour and other eyes that is turned, and one
 * without a silhouette.
 */
export class SilhouetteCopies {
  readonly made: PatchResult;
  readonly placed: readonly JsonObject[];
  readonly cases: readonly [front: SilhouetteCase, side: SilhouetteCase];

  constructor(romfs: RomfsReader) {
    const box: JsonObject = { models: ["box.stl"] };
    const sideBox: JsonObject = { ...box, materialId: 9, materials: { "box.stl": "VoxelNPC012" }, eyesAt: [0, 2.5, 1.6] };
    const copies = [voxelCopy("front", box, 0), voxelCopy("again", box, 0), voxelCopy("side", sideBox, 90), voxelCopy("plain", null)];
    this.made = installedCopies(copies, romfs);
    this.placed = placedCopies(this.made, copies.length);
    const actorAt = (place: number): string => String(this.placed[place]?.["UnitConfigName"]);
    this.cases = [
      { actor: actorAt(0), materialId: 0, colour: "VoxelNPC000", eyesMoved: null },
      { actor: actorAt(2), materialId: 9, colour: "VoxelNPC012", eyesMoved: { up: 2.5 - 3.706, front: 1.6 - 1.04 } },
    ];
  }
}

/** Reads the actors and the geometries of the voxel characters of a mod. */
export class SilhouetteReader {
  readonly #made: PatchResult;

  constructor(made: PatchResult) {
    this.#made = made;
  }

  file(path: string): Uint8Array {
    return madeFile(this.#made, path);
  }

  packOf(actor: string): ReadonlyMap<string, Uint8Array> {
    return readSarc(this.file(actorPackGamePath(actor))).files;
  }

  componentsOf(actor: string): JsonObject {
    return settingIn(this.packOf(actor).get(actorFile(actor)), "Components");
  }

  /** The setting that an actor names for a component. It is in the pack of the actor. */
  componentOf(actor: string, component: string): JsonObject {
    return settingIn(this.packOf(actor).get(settingFile(this.componentsOf(actor)[component])));
  }

  /** The actors that an actor makes. */
  madeBy(actor: string): readonly JsonObject[] {
    return objectsAt(this.componentOf(actor, "SubActor"), "CreatorList");
  }

  /** The part made of voxels of the body of a character. */
  bodyPartOf(actor: string): JsonObject {
    const [part, ...others] = Object.values(objectAt(this.componentOf(`${actor}Body`, "VoxelParts"), "VoxelPartsMap"));
    assert.deepEqual(others, []);
    return objectAt(part);
  }

  /** The name of the geometry of the body of a character. */
  geometryOf(actor: string): string {
    const named = String(this.bodyPartOf(actor)["Geometry"]);
    return present(/^Work\/Voxel\/Geometry\/(KongradeSilhouette[0-9a-f]{8})\.al__gen__VoxelGeometry\.gyml$/.exec(named)?.[1]);
  }

  shapeOf(actor: string): JsonObject {
    const geometry = this.geometryOf(actor);
    return settingIn(readSarc(this.file(`Voxel/Geometry/${geometry}.alsarc.zs`)).files.get(`${geometry}.al__gen__VoxelGeometry.bgyml`));
  }
}

export function actorFile(name: string): string {
  return `Actor/${name}.al__Actor__ActorParam.bgyml`;
}

export function subActorFile(name: string): string {
  return `Component/SubActor/${name}.al__Actor__SubActorParam.bgyml`;
}

/** The file that a setting of the game names, such as "Work/Component/….gyml". */
export function settingFile(named: JsonValue | undefined): string {
  return String(named).replace("Work/", "").replace(".gyml", ".bgyml");
}
