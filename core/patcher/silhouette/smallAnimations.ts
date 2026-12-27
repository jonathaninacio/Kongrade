/**
 * Makes the animations of a character with a silhouette. The game has a second version of most movements, with "Small"
 * at the end of their name. The eyes move the least with them, so they stay on the body.
 */

import { redirectAsbAnimations } from "../../formats/asb.ts";
import { fieldOf } from "../../formats/byml/bymlEdits.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import type { ActorPackFiles } from "../actors/actorPack.ts";
import { actorSettingsMember, COMPONENTS, type GameActor, wholeSetting } from "../actors/gameActor.ts";

/** The component that names the animation graph of an actor. */
const ANIMATION_GRAPH = "AS";
const SMALL = "Small";
/** These movements have no small version, or are one already. */
const WITHOUT_SMALL = /Small|Arrow|Gate|Quiz/;

export interface SmallAnimations {
  /** The components of the carrier that name the new graph. */
  readonly references: ReadonlyMap<string, string>;
  readonly files: ActorPackFiles;
}

/** A copy of the animation graph of the character, where each movement plays its small version. */
export function smallAnimations(source: GameFileSource, game: GameActor, actorName: string): SmallAnimations {
  const graph = graphOf(game);
  const gamePath = `AS/${graph}.root.asb.zs`;
  const path = `AS/${actorName}.root.asb.zs`;
  if (source.has(path)) {
    throw new Error(`the game already has an animation graph "${actorName}": the mod's needs a name of its own.`);
  }
  const { data, redirected } = redirectAsbAnimations(source.readFile(gamePath), (name) => (WITHOUT_SMALL.test(name) ? undefined : `${name}${SMALL}`));
  if (redirected === 0) {
    throw new Error(`the animation graph of "${game.name}" has no "${SMALL}" animations.`);
  }
  // The game finds the sounds and the effects of the movements by the name of the graph. The new graph has the same
  // ones.
  const gameEvents = `AnimationEvent/AsNode/${graph}.root.baev.zs`;
  const events = `AnimationEvent/AsNode/${actorName}.root.baev.zs`;
  const hasEvents = source.has(gameEvents);
  const eventFiles: (readonly [string, Uint8Array])[] = hasEvents ? [[events, source.readFile(gameEvents)]] : [];
  const eventTemplates: (readonly [string, string])[] = hasEvents ? [[events, gameEvents]] : [];
  const files = new Map([[path, data], ...eventFiles]);
  return {
    references: new Map([[ANIMATION_GRAPH, `Work/AS/Root/${actorName}.root.as`]]),
    files: {
      files,
      sizeTemplates: new Map([[path, gamePath], ...eventTemplates]),
      packMemberTemplates: new Map(),
      preloadPaths: [...files.keys()].map((file) => file.replace(/\.zs$/, "")),
    },
  };
}

/** The name of the animation graph of an actor. */
function graphOf(game: GameActor): string {
  const { root } = wholeSetting(game.files, actorSettingsMember(game.name));
  const reference = fieldOf(root.entries.get(COMPONENTS), ANIMATION_GRAPH);
  const graph = typeof reference === "string" ? /^Work\/AS\/Root\/(.+)\.root\.as$/.exec(reference)?.[1] : undefined;
  if (graph === undefined) {
    throw new Error(`the actor "${game.name}" of the game has no animation graph.`);
  }
  return graph;
}
