/**
 * What the elements of a build say of each other, and of the switches and the models they use.
 *
 * They say it with ids. The ids change when a build is placed, because the mod can have the same ids already.
 */

import { withoutUndefined } from "../../../../core/objects.ts";
import { modelIdOf, modelKey } from "../../document/importedModel.ts";
import type { ModPlacement } from "../../document/modDocument.ts";
import { withEachScriptTarget } from "../../scripts/renameTargets.ts";
import type { DialogueLine, NpcDialogue } from "../../texts/dialogue/npcDialogue.ts";

/** The new id of each thing, by its old id. What was left out has no new id. */
export interface NewIds {
  readonly placements: ReadonlyMap<string, string>;
  readonly switches: ReadonlyMap<string, string>;
  readonly models: ReadonlyMap<string, string>;
}

/**
 * The ids of the imported models that an element uses: the one it is a copy of, and the one that gives a block its
 * shape.
 */
export function modelIdsOf(placement: ModPlacement): string[] {
  return [modelIdOf(placement), placement.solid?.model].filter((id) => id !== undefined);
}

/** The ids of the switches of the mod that an element uses. */
export function switchIdsOf({ switchLinks = {}, dialogue }: ModPlacement): string[] {
  const lineSwitches = dialogue?.lines.flatMap((line) => (line.switch?.kind === "mod" ? [line.switch.id] : [])) ?? [];
  return [...Object.values(switchLinks), ...lineSwitches];
}

/** The element with the new ids. What it said of something left out becomes empty: the user chooses again. */
export function withNewIds(placement: ModPlacement, ids: NewIds): ModPlacement {
  const { script, dialogue } = placement;
  const newTarget = (id: string): string => ids.placements.get(id) ?? "";
  return withoutUndefined({
    ...placement,
    ...withNewModels(placement, ids.models),
    switchLinks: withNewSwitches(placement.switchLinks, ids.switches),
    script: script === undefined ? undefined : withEachScriptTarget(script, newTarget),
    dialogue: dialogue === undefined ? undefined : withNewLines(dialogue, ids.switches, newTarget),
  });
}

/** A model always comes with the build. If its id is unknown all the same, the element keeps the old one. */
function withNewModels({ assetKey, solid }: ModPlacement, models: NewIds["models"]): Pick<ModPlacement, "assetKey" | "solid"> {
  const copied = models.get(modelIdOf({ assetKey }) ?? "");
  const shape = models.get(solid?.model ?? "");
  return {
    assetKey: copied === undefined ? assetKey : modelKey(copied),
    solid: solid === undefined || shape === undefined ? solid : { ...solid, model: shape },
  };
}

/** The slots without a switch are left out. */
function withNewSwitches(switchLinks: ModPlacement["switchLinks"] = {}, switches: NewIds["switches"]): ModPlacement["switchLinks"] {
  const slots = Object.entries(switchLinks).flatMap(([slot, id]) => {
    const newId = switches.get(id);
    return newId === undefined ? [] : [[slot, newId] as const];
  });
  return slots.length === 0 ? undefined : Object.fromEntries(slots);
}

function withNewLines(dialogue: NpcDialogue, switches: NewIds["switches"], newTarget: (id: string) => string): NpcDialogue {
  const { scene } = dialogue;
  const lines = dialogue.lines.map((line) => withNewSwitch(line, switches));
  return { ...dialogue, lines, ...(scene === undefined ? {} : { scene: { ...scene, camera: newTarget(scene.camera) } }) };
}

function withNewSwitch(line: DialogueLine, switches: NewIds["switches"]): DialogueLine {
  if (line.switch?.kind !== "mod") {
    return line;
  }
  const id = switches.get(line.switch.id);
  return { ...line, switch: id === undefined ? null : { kind: "mod", id } };
}
