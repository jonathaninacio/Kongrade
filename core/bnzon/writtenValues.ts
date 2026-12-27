/**
 * The game's values as the text of a patch holds them, and the functions that write them.
 *
 * A patch is JSON, and JSON has one kind of number. The game has several. So a patch says the kind of each number, in
 * an object with one key: `{ "$f32": 1.5 }`. The reader (core/bnzon/taggedValue.ts) explains every kind.
 *
 * They are types, not interfaces: only a type can be given where any JSON value is expected (core/formats/json.ts).
 *
 * The editor's window uses this file, so it imports nothing that needs Node.
 */

import type { Vector3 } from "../geometry/vector3.ts";

/** A number with a decimal part, on 32 bits: most of the game's numbers. */
export type WrittenFloat = {
  readonly $f32: number;
};

/** A whole number on 32 bits. */
export type WrittenInteger = {
  readonly $i32: number;
};

export type WrittenBoolean = {
  readonly $bool: boolean;
};

/** An entry of a link: the object it leads to, named by the seed of the operation that makes it. */
export type WrittenLink = {
  readonly $node: string;
  readonly LinkType?: "Read" | "Write" | "Normal";
  /** The name the game's own editor shows for this link. It is a fixed label of the game, copied as it is. */
  readonly LinkLabel?: string;
};

/**
 * The kinds of values that Kongrade never makes itself. It only writes them again when it copies them from the game.
 */
type CopiedValue =
  | { readonly $f64: number }
  | { readonly $u32: number }
  | { readonly $i64: string }
  | { readonly $u64: string }
  | { readonly $null: null }
  | { readonly $binary: string }
  | { readonly $raw: { readonly type: number; readonly hex: string } }
  | { readonly $hash: WrittenFields };

/** Any value a patch can give to a field of the game: a text, a number, a link, a list, or an object with fields. */
export type WrittenValue =
  | string
  | WrittenFloat
  | WrittenInteger
  | WrittenBoolean
  | WrittenLink
  | CopiedValue
  | readonly WrittenValue[]
  | WrittenFields;

/**
 * Fields and their values. In a "set", a name can be a path: "Links.SwitchKeepOpen.0.Rotate.Y". A field that is
 * `undefined` is left out of the text.
 */
export interface WrittenFields {
  readonly [field: string]: WrittenValue | undefined;
}

/** A place, a size or a turn: plain numbers, because the patch format knows their kind. */
export type WrittenPoint = {
  readonly X: number;
  readonly Y: number;
  readonly Z: number;
};

export function writtenFloat(value: number): WrittenFloat {
  return { $f32: value };
}

export function writtenInteger(value: number): WrittenInteger {
  return { $i32: value };
}

export function writtenBoolean(value: boolean): WrittenBoolean {
  return { $bool: value };
}

export function writtenPoint([x, y, z]: Vector3): WrittenPoint {
  return { X: x, Y: y, Z: z };
}

/** The value of a link that reads a switch: the object that has it reacts to the switch. */
export function readsSwitch(seed: string): readonly WrittenLink[] {
  return [{ $node: seed, LinkType: "Read" }];
}

/** The value of a link that writes a switch: the object that has it turns the switch on. */
export function writesSwitch(seed: string): readonly WrittenLink[] {
  return [{ $node: seed, LinkType: "Write" }];
}

/**
 * The three fields of a vector of the game, one per axis: "Rotate.X", "Rotate.Y" and "Rotate.Z" for the path "Rotate".
 */
export function vectorFields(path: string, [x, y, z]: Vector3): WrittenFields {
  return { [`${path}.X`]: writtenFloat(x), [`${path}.Y`]: writtenFloat(y), [`${path}.Z`]: writtenFloat(z) };
}

/** The fields that turn and size an object of the game. */
export function turnAndSize(rotation: Vector3, scale: Vector3): WrittenFields {
  return { ...vectorFields("Rotate", rotation), ...vectorFields("Scale", scale) };
}
