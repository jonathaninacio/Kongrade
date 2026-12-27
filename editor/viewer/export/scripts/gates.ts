/**
 * The gates: objects of the game that turn a switch on from the state of other switches. The game has two of them,
 * "AND" and "OR", and everything else is built from these two.
 */

import { readsSwitch, writesSwitch, type WrittenFields } from "../../../../core/bnzon/writtenValues.ts";
import type { Vector3 } from "../../../../core/geometry/vector3.ts";
import type { ScriptDraft, SwitchRef } from "./scriptDraft.ts";
import { SWITCH_AND_MODEL, SWITCH_OR_MODEL } from "./scriptObjects.ts";

/** "all": the gate waits for every input. "any": one input is enough. */
export type GateKind = "all" | "any";

const GATES = {
  all: { model: SWITCH_AND_MODEL, name: "AND" },
  any: { model: SWITCH_OR_MODEL, name: "OR" },
} as const;

/** The letters of the inputs. The game only reads a saved switch on G and H, and another one on A to F. */
const PLAIN_INPUTS = ["A", "B", "C", "D", "E", "F"];
const SAVED_INPUTS = ["G", "H"];

/** How a gate is named in the patch, and where it stands. */
export interface GatePlace {
  readonly seed: string;
  readonly at: Vector3;
  readonly comment: string;
}

/** Makes a gate, and gives the switch that it turns on. */
export function gate(draft: ScriptDraft, kind: GateKind, inputs: readonly SwitchRef[], isOutputSaved: boolean, place: GatePlace): SwitchRef {
  const { model, name } = GATES[kind];
  let parts = 0;
  // When there are more switches than inputs, the first ones go through a gate of their own.
  const fitted = (switches: readonly SwitchRef[], room: number, areSaved: boolean): readonly SwitchRef[] => {
    let left = switches;
    while (left.length > room) {
      parts++;
      left = [gate(draft, kind, left.slice(0, room), areSaved, { ...place, seed: `${place.seed}/part${parts}` }), ...left.slice(room)];
    }
    return left;
  };
  const saved = fitted(inputs.filter((input) => input.saved), SAVED_INPUTS.length, true);
  const plain = fitted(inputs.filter((input) => !input.saved), PLAIN_INPUTS.length, false);
  const comment = `${place.comment} (${name})`;
  const output = draft.newSwitch({ seed: `${place.seed}/out`, saved: isOutputSaved, comment });
  draft.addObject(model, place.seed, place.at, {
    comment: `MOD: ${comment}`,
    ...inputLinks("InputSwitch", PLAIN_INPUTS, plain),
    ...inputLinks("InputSwitchSave", SAVED_INPUTS, saved),
    [`Links.${isOutputSaved ? "OutputSwitchSaveOn" : "OutputSwitchOn"}`]: writesSwitch(output.seed),
  });
  return output;
}

function inputLinks(name: string, letters: readonly string[], switches: readonly SwitchRef[]): WrittenFields {
  return Object.fromEntries(switches.map((input, index) => [`Links.${name}${letters[index]}`, readsSwitch(input.seed)]));
}

/** A switch that the save keeps, on once `input` is on. It is made with a gate that has one input. */
export function keptSwitch(draft: ScriptDraft, input: SwitchRef, place: GatePlace): SwitchRef {
  return input.saved ? input : gate(draft, "all", [input], true, place);
}

/**
 * A switch on once `wanted` of the inputs are on, whichever they are. All the inputs are saved switches, and `wanted`
 * is from 2 to one less than their number.
 *
 * The inputs are read one after the other. "At least 3 of the first 5" is true in two cases: "at least 3 of the first
 * 4" is true, or "at least 2 of the first 4" is true and the fifth input is on.
 */
export function atLeast(draft: ScriptDraft, wanted: number, inputs: readonly SwitchRef[], place: GatePlace): SwitchRef {
  // The switch of "at least n of the inputs read so far", by n.
  let sums: ReadonlyMap<number, SwitchRef> = new Map();
  inputs.forEach((input, index) => {
    sums = withOneMore(draft, sums, input, { wanted, read: index + 1, left: inputs.length - index - 1 }, place);
  });
  const result = sums.get(wanted);
  if (result === undefined) {
    throw new Error(`no switch for ${wanted} of ${inputs.length} bananas.`);
  }
  return result;
}

/** How many inputs are wanted, how many are read, this one included, and how many are left to read. */
interface Progress {
  readonly wanted: number;
  readonly read: number;
  readonly left: number;
}

function withOneMore(
  draft: ScriptDraft,
  sums: ReadonlyMap<number, SwitchRef>,
  input: SwitchRef,
  { wanted, read, left }: Progress,
  place: GatePlace,
): ReadonlyMap<number, SwitchRef> {
  const next = new Map<number, SwitchRef>();
  // A lower sum could no longer reach `wanted`, even with every input that is left.
  const lowest = Math.max(1, wanted - left);
  for (let sum = lowest; sum <= Math.min(read, wanted); sum++) {
    const seed = `${place.seed}/${read}-${sum}`;
    const oneLess = sums.get(sum - 1);
    const withInput = oneLess === undefined ? input : gate(draft, "all", [oneLess, input], true, { ...place, seed: `${seed}-and` });
    const withoutInput = sums.get(sum);
    next.set(sum, withoutInput === undefined ? withInput : gate(draft, "any", [withoutInput, withInput], true, { ...place, seed }));
  }
  return next;
}
