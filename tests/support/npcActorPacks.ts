/** An invented game with five small actors, for the tests of the actors that a mod gives to its characters. */

import type { BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import { writeByml } from "../../core/formats/byml/bymlWriter.ts";
import { writeSarc } from "../../core/formats/sarc.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import { actorPackGamePath } from "../../core/patcher/actors/gameActor.ts";

const BYML_VERSION = 7;

export const PARENT_LIST = [
  "Work/Event/EvfcParam/SimpleNpc/A.ss__EventFlow__EvfcParamSimpleNpc.gyml",
  "Work/Event/EvfcParam/SimpleNpc/B.ss__EventFlow__EvfcParamSimpleNpc.gyml",
];

export const OWN_LIST = ["Work/Event/EvfcParam/SimpleNpc/C.ss__EventFlow__EvfcParamSimpleNpc.gyml"];

function bymlFile(entries: readonly [string, BymlValue][]): Uint8Array {
  return writeByml({ kind: "hash", entries: new Map(entries) }, { version: BYML_VERSION });
}

/**
 * The pack of an actor of the game: its settings, its EventFlow settings and the ones of its parent. The EventFlow
 * settings can have a list of their own.
 */
function inventedPack(actor: string, withOwnList: boolean): Uint8Array {
  const ownList: [string, BymlValue] = ["EvfcParams", { kind: "array", items: OWN_LIST }];
  const parentReference = "Work/Component/EventFlow/NpcBase.al__Actor__EventFlowParam.gyml";
  return writeSarc(
    new Map([
      [`Actor/${actor}.al__Actor__ActorParam.bgyml`, bymlFile([
        ["Category", "Npc"],
        ["Components", { kind: "hash", entries: new Map<string, BymlValue>([
          ["Event", `Work/Component/EventFlow/${actor}.al__Actor__EventFlowParam.gyml`],
          ["Model", `Work/Component/Model/${actor}.al__Actor__ModelParam.gyml`],
        ]) }],
      ])],
      [`Component/EventFlow/${actor}.al__Actor__EventFlowParam.bgyml`, bymlFile([
        ["$parent", parentReference],
        ["CameraSubTarget", "Work/Event/CameraSubTargetParam/Npc.gyml"],
        ...(withOwnList ? [ownList] : []),
      ])],
      ["Component/EventFlow/NpcBase.al__Actor__EventFlowParam.bgyml", bymlFile([["EvfcParams", { kind: "array", items: PARENT_LIST }]])],
      [`Component/Model/${actor}.al__Actor__ModelParam.bgyml`, bymlFile([["Name", actor]])],
    ]),
  );
}

/**
 * An actor that only has a model. The rest comes from its parent, whose EventFlow settings are shared by several
 * actors. The monkeys of the game are made so.
 */
function sharingPack(): Uint8Array {
  return writeSarc(
    new Map([
      ["Actor/Sharer.al__Actor__ActorParam.bgyml", bymlFile([
        ["$parent", "Work/Actor/SharerBase.al__Actor__ActorParam.gyml"],
        ["Components", { kind: "hash", entries: new Map<string, BymlValue>([["Model", "Work/Component/Model/Sharer.al__Actor__ModelParam.gyml"]]) }],
      ])],
      ["Actor/SharerBase.al__Actor__ActorParam.bgyml", bymlFile([
        ["Components", { kind: "hash", entries: new Map<string, BymlValue>([["Event", "Work/Component/EventFlow/Shared.al__Actor__EventFlowParam.gyml"]]) }],
      ])],
      ["Component/EventFlow/Shared.al__Actor__EventFlowParam.bgyml", bymlFile([["EvfcParams", { kind: "array", items: OWN_LIST }]])],
    ]),
  );
}

/** An actor that does not talk, because it has no component "Event". */
function silentPack(): Uint8Array {
  return writeSarc(new Map([["Actor/Silent.al__Actor__ActorParam.bgyml", bymlFile([["Category", "MapObj"]])]]));
}

export const RIDER_SUB_ACTORS = "ActorData/Component/SubActor/Npc/Rider.al__Actor__SubActorParam.bgyml";
export const subActor = (name: string): BymlValue => ({
  kind: "hash",
  entries: new Map<string, BymlValue>([["ArchiveName", name], ["ClassName", `${name}Class`]]),
});

/**
 * An actor that talks and makes two other actors, as the plain Void makes its pod that flies. Its settings are in a
 * folder of their own.
 */
function riderPack(): Uint8Array {
  return writeSarc(
    new Map([
      ["Actor/Rider.al__Actor__ActorParam.bgyml", bymlFile([
        ["Category", "Npc"],
        ["Components", { kind: "hash", entries: new Map<string, BymlValue>([
          ["Event", "Work/Component/EventFlow/Rider.al__Actor__EventFlowParam.gyml"],
          ["SubActor", `Work/${RIDER_SUB_ACTORS.replace(/\.bgyml$/, ".gyml")}`],
        ]) }],
      ])],
      ["Component/EventFlow/Rider.al__Actor__EventFlowParam.bgyml", bymlFile([["EvfcParams", { kind: "array", items: OWN_LIST }]])],
      [RIDER_SUB_ACTORS, bymlFile([["CreatorList", { kind: "array", items: [subActor("RiderPod"), subActor("RiderHat")] }], ["Note", "kept"]])],
    ]),
  );
}

/**
 * A game with five actors. "Owner" has a list of its own, and "Heir" has the one of its parent. The others are
 * "Sharer", "Silent" and "Rider".
 */
export function inventedGame(): GameFileSource {
  const files = new Map([
    [actorPackGamePath("Owner"), inventedPack("Owner", true)],
    [actorPackGamePath("Heir"), inventedPack("Heir", false)],
    [actorPackGamePath("Sharer"), sharingPack()],
    [actorPackGamePath("Silent"), silentPack()],
    [actorPackGamePath("Rider"), riderPack()],
  ]);
  return {
    has: (path) => files.has(path),
    readFile: (path) => {
      const data = files.get(path);
      if (data === undefined) {
        throw new Error(`no ${path}`);
      }
      return data;
    },
  };
}
