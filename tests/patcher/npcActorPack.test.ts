/**
 * The actor that the mod gives to a character. The first tests use small invented actors. The last ones use all the
 * characters of the game that talk.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { errorMessage } from "../../core/errorMessage.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { type BymlHash, isBymlArray, isBymlHash } from "../../core/formats/byml/bymlTypes.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { actorPackGamePath } from "../../core/patcher/actors/gameActor.ts";
import { makeNpcActorFiles, type NpcActorRequest } from "../../core/patcher/actors/npcActorPack.ts";
import { parameterFileGamePath, parameterFileListedPath } from "../../core/patcher/dialogues/parameterFiles.ts";
import { testsOnGame } from "../support/gameFiles.ts";
import { inventedGame, OWN_LIST, PARENT_LIST, RIDER_SUB_ACTORS, subActor } from "../support/npcActorPacks.ts";

function request(gameActor: string, actorName = `${gameActor}Mod`): NpcActorRequest {
  return { gameActor, actorName, parameterFile: { name: "OurSettings", data: new Uint8Array([1, 2, 3]), model: "SomeModel" }, withoutSubActors: [] };
}

/** An actor of the mod that only takes parts away. */
function withoutRequest(gameActor: string, withoutSubActors: readonly string[]): NpcActorRequest {
  return { gameActor, actorName: `${gameActor}Mod`, parameterFile: null, withoutSubActors };
}

function hashOf(data: Uint8Array | undefined): BymlHash {
  assert.ok(data !== undefined);
  const root = readByml(data).root;
  assert.ok(root !== null && isBymlHash(root));
  return root;
}

function listOf(settings: BymlHash): string[] {
  const list = settings.entries.get("EvfcParams");
  assert.ok(list !== undefined && isBymlArray(list));
  return list.items.filter((item): item is string => typeof item === "string");
}

/** The files of the pack that the patcher makes. */
function madePack(made: ReturnType<typeof makeNpcActorFiles>, actorName: string): ReadonlyMap<string, Uint8Array> {
  const data = made.files.get(actorPackGamePath(actorName));
  assert.ok(data !== undefined);
  return readSarc(data).files;
}

test("the new actor keeps every member of the game actor and adds its three own", () => {
  const game = inventedGame();
  const made = makeNpcActorFiles(game, request("Owner"));
  const members = madePack(made, "OwnerMod");
  for (const [member, data] of readSarc(game.readFile(actorPackGamePath("Owner"))).files) {
    assert.deepEqual(members.get(member), data, member);
  }
  assert.ok(members.has("Component/EventFlow/OwnerMod.al__Actor__EventFlowParam.bgyml"));
  assert.ok(members.has("Actor/OwnerMod.al__Actor__ActorParam.bgyml"));
  assert.deepEqual(members.get(parameterFileGamePath("OurSettings")), new Uint8Array([1, 2, 3]));
});

test("an actor with a list of its own gets that list plus the mod's parameter file, at the end", () => {
  const game = inventedGame();
  const settings = hashOf(madePack(makeNpcActorFiles(game, request("Owner")), "OwnerMod").get("Component/EventFlow/OwnerMod.al__Actor__EventFlowParam.bgyml"));
  assert.deepEqual(listOf(settings), [...OWN_LIST, parameterFileListedPath("OurSettings")]);
  assert.equal(settings.entries.get("$parent"), "Work/Component/EventFlow/NpcBase.al__Actor__EventFlowParam.gyml");
  assert.equal(settings.entries.get("CameraSubTarget"), "Work/Event/CameraSubTargetParam/Npc.gyml");
});

test("an actor that inherits its parent's list gets a list of its own: the parent's names, then the mod's file", () => {
  const game = inventedGame();
  const settings = hashOf(madePack(makeNpcActorFiles(game, request("Heir")), "HeirMod").get("Component/EventFlow/HeirMod.al__Actor__EventFlowParam.bgyml"));
  assert.deepEqual(listOf(settings), [...PARENT_LIST, parameterFileListedPath("OurSettings")]);
});

test("an actor that shares another actor's EventFlow settings, through its parent, gets its own copy of them", () => {
  const game = inventedGame();
  const made = makeNpcActorFiles(game, request("Sharer"));
  const members = madePack(made, "SharerMod");
  assert.deepEqual(listOf(hashOf(members.get("Component/EventFlow/SharerMod.al__Actor__EventFlowParam.bgyml"))), [
    ...OWN_LIST,
    parameterFileListedPath("OurSettings"),
  ]);
  const components = hashOf(members.get("Actor/SharerMod.al__Actor__ActorParam.bgyml")).entries.get("Components");
  assert.ok(components !== undefined && isBymlHash(components));
  // Only the component "Event" is added. The other ones still come from the parent.
  assert.deepEqual(Object.fromEntries(components.entries), {
    Event: "Work/Component/EventFlow/SharerMod.al__Actor__EventFlowParam.gyml",
    Model: "Work/Component/Model/Sharer.al__Actor__ModelParam.gyml",
  });
  assert.deepEqual(made.packMemberTemplates.get("Component/EventFlow/SharerMod.al__Actor__EventFlowParam.bgyml"), {
    pack: actorPackGamePath("Sharer"),
    member: "Component/EventFlow/Shared.al__Actor__EventFlowParam.bgyml",
  });
});

test("the new actor's settings name its own EventFlow settings and keep the rest", () => {
  const game = inventedGame();
  const settings = hashOf(madePack(makeNpcActorFiles(game, request("Owner")), "OwnerMod").get("Actor/OwnerMod.al__Actor__ActorParam.bgyml"));
  const components = settings.entries.get("Components");
  assert.ok(components !== undefined && isBymlHash(components));
  assert.equal(components.entries.get("Event"), "Work/Component/EventFlow/OwnerMod.al__Actor__EventFlowParam.gyml");
  assert.equal(components.entries.get("Model"), "Work/Component/Model/Owner.al__Actor__ModelParam.gyml");
  assert.equal(settings.entries.get("Category"), "Npc");
});

test("the size table and the preload list learn about the new pack and its new members", () => {
  const made = makeNpcActorFiles(inventedGame(), request("Owner"));
  assert.equal(made.sizeTemplates.get(actorPackGamePath("OwnerMod")), actorPackGamePath("Owner"));
  assert.deepEqual([...made.packMemberTemplates.keys()].sort(), [
    "Actor/OwnerMod.al__Actor__ActorParam.bgyml",
    "Component/EventFlow/OwnerMod.al__Actor__EventFlowParam.bgyml",
    parameterFileGamePath("OurSettings"),
  ].sort());
  assert.deepEqual(made.preloadPaths, ["Pack/Actor/OwnerMod.pack"]);
});

test("a missing game actor, an actor that does not talk, a name the game already uses, or a file already listed is refused", () => {
  const game = inventedGame();
  assert.throws(() => makeNpcActorFiles(game, request("Missing")), /no actor "Missing"/);
  assert.throws(() => makeNpcActorFiles(game, request("Silent")), /does not talk/);
  assert.throws(() => makeNpcActorFiles(game, request("Owner", "Heir")), /already has an actor "Heir"/);
  assert.throws(
    () => makeNpcActorFiles(game, { ...request("Owner"), parameterFile: { name: "C", data: new Uint8Array([1]), model: "SomeModel" } }),
    /already lists/,
  );
});

test("an actor without one of its sub-actors: its own sub-actor settings without it, the rest of the game actor kept", () => {
  const game = inventedGame();
  const made = makeNpcActorFiles(game, withoutRequest("Rider", ["RiderPod"]));
  const members = madePack(made, "RiderMod");
  const gameMembers = readSarc(game.readFile(actorPackGamePath("Rider"))).files;
  for (const [member, data] of gameMembers) {
    assert.deepEqual(members.get(member), data, member);
  }
  assert.deepEqual([...members.keys()].filter((member) => !gameMembers.has(member)).sort(), [
    "Actor/RiderMod.al__Actor__ActorParam.bgyml",
    "Component/SubActor/RiderMod.al__Actor__SubActorParam.bgyml",
  ]);
  const subActors = hashOf(members.get("Component/SubActor/RiderMod.al__Actor__SubActorParam.bgyml"));
  const list = subActors.entries.get("CreatorList");
  assert.ok(list !== undefined && isBymlArray(list));
  assert.deepEqual(list.items, [subActor("RiderHat")]);
  assert.equal(subActors.entries.get("Note"), "kept");
  const components = hashOf(members.get("Actor/RiderMod.al__Actor__ActorParam.bgyml")).entries.get("Components");
  assert.ok(components !== undefined && isBymlHash(components));
  // It keeps the EventFlow settings of the actor of the game, so it has no parameter file.
  assert.deepEqual(Object.fromEntries(components.entries), {
    Event: "Work/Component/EventFlow/Rider.al__Actor__EventFlowParam.gyml",
    SubActor: "Work/Component/SubActor/RiderMod.al__Actor__SubActorParam.gyml",
  });
  assert.deepEqual(made.packMemberTemplates.get("Component/SubActor/RiderMod.al__Actor__SubActorParam.bgyml"), {
    pack: actorPackGamePath("Rider"),
    member: RIDER_SUB_ACTORS,
  });
  assert.deepEqual([...made.packMemberTemplates.keys()], [
    "Actor/RiderMod.al__Actor__ActorParam.bgyml",
    "Component/SubActor/RiderMod.al__Actor__SubActorParam.bgyml",
  ]);
  assert.deepEqual(made.preloadPaths, ["Pack/Actor/RiderMod.pack"]);
  // The two other actors are taken away, so the list is empty.
  const none = hashOf(madePack(makeNpcActorFiles(game, withoutRequest("Rider", ["RiderHat", "RiderPod"])), "RiderMod").get(
    "Component/SubActor/RiderMod.al__Actor__SubActorParam.bgyml",
  ));
  assert.deepEqual(none.entries.get("CreatorList"), { kind: "array", items: [] });
});

test("an actor can list the mod's parameter file and leave out a sub-actor at once", () => {
  const made = makeNpcActorFiles(inventedGame(), { ...request("Rider"), withoutSubActors: ["RiderPod"] });
  const components = hashOf(madePack(made, "RiderMod").get("Actor/RiderMod.al__Actor__ActorParam.bgyml")).entries.get("Components");
  assert.ok(components !== undefined && isBymlHash(components));
  assert.equal(components.entries.get("Event"), "Work/Component/EventFlow/RiderMod.al__Actor__EventFlowParam.gyml");
  assert.equal(components.entries.get("SubActor"), "Work/Component/SubActor/RiderMod.al__Actor__SubActorParam.gyml");
  assert.deepEqual([...made.packMemberTemplates.keys()].sort(), [
    "Actor/RiderMod.al__Actor__ActorParam.bgyml",
    "Component/EventFlow/RiderMod.al__Actor__EventFlowParam.bgyml",
    "Component/SubActor/RiderMod.al__Actor__SubActorParam.bgyml",
    parameterFileGamePath("OurSettings"),
  ].sort());
});

test("a sub-actor the actor does not make, an actor without sub-actors, or an actor with nothing changed is refused", () => {
  const game = inventedGame();
  assert.throws(() => makeNpcActorFiles(game, withoutRequest("Rider", ["Missing"])), /makes no sub-actor "Missing" of its own \(its own: RiderPod, RiderHat\)/);
  assert.throws(() => makeNpcActorFiles(game, withoutRequest("Owner", ["RiderPod"])), /has no sub-actors to leave out/);
  assert.throws(() => makeNpcActorFiles(game, withoutRequest("Rider", [])), /nothing changed/);
});

testsOnGame("actors of the mod made from the game's NPC actors", (configured) => {
  test("every NPC actor of the game that talks can be copied, and its copy lists the mod's file last", () => {
    const romfs = configured.romfs;
    const npcActors = romfs
      .listPaths()
      .filter((path) => /^Pack\/Actor\/Npc2[^/]*\.pack\.zs$/.test(path))
      .map((path) => path.slice("Pack/Actor/".length, -".pack.zs".length));
    const copied: string[] = [];
    for (const actor of npcActors) {
      let made;
      try {
        made = makeNpcActorFiles(romfs, request(actor, `${actor}KgTest`));
      } catch (error: unknown) {
        assert.match(errorMessage(error), /does not talk/, actor);
        continue;
      }
      const list = listOf(hashOf(madePack(made, `${actor}KgTest`).get(`Component/EventFlow/${actor}KgTest.al__Actor__EventFlowParam.bgyml`)));
      assert.equal(list.at(-1), parameterFileListedPath("OurSettings"), actor);
      assert.ok(list.length > 1, `${actor}: the game's names are kept`);
      copied.push(actor);
    }
    // Characters of the game that talk: Cranky, the zebra, the monkeys and the voxel ones. The last two kinds share
    // their settings.
    for (const actor of ["Npc2KongTalkerCrankyKong", "Npc2AnimalTalkerZebra", "Npc2AnimalTalkerMonkeyMiner", "Npc2VoxelTalkerLion"]) {
      assert.ok(copied.includes(actor), actor);
    }
  });

  test("the plain Void without its flying pod: an empty list of sub-actors, every member of the game's Void kept", () => {
    const romfs = configured.romfs;
    const made = makeNpcActorFiles(romfs, withoutRequest("Npc2KongTalkerVoid", ["Npc2KongTalkerVoidPod"]));
    const members = madePack(made, "Npc2KongTalkerVoidMod");
    const gameMembers = readSarc(romfs.readFile(actorPackGamePath("Npc2KongTalkerVoid"))).files;
    for (const [member, data] of gameMembers) {
      assert.deepEqual(members.get(member), data, member);
    }
    assert.equal(members.size, gameMembers.size + 2);
    const subActors = hashOf(members.get("Component/SubActor/Npc2KongTalkerVoidMod.al__Actor__SubActorParam.bgyml"));
    assert.deepEqual(subActors.entries.get("CreatorList"), { kind: "array", items: [] });
    const components = hashOf(members.get("Actor/Npc2KongTalkerVoidMod.al__Actor__ActorParam.bgyml")).entries.get("Components");
    const gameComponents = hashOf(gameMembers.get("Actor/Npc2KongTalkerVoid.al__Actor__ActorParam.bgyml")).entries.get("Components");
    assert.ok(components !== undefined && isBymlHash(components) && gameComponents !== undefined && isBymlHash(gameComponents));
    for (const [component, value] of gameComponents.entries) {
      assert.deepEqual(
        components.entries.get(component),
        component === "SubActor" ? "Work/Component/SubActor/Npc2KongTalkerVoidMod.al__Actor__SubActorParam.gyml" : value,
        component,
      );
    }
    assert.equal(components.entries.size, gameComponents.entries.size);
  });
});
