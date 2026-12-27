/**
 * Damages files at random.
 * Whatever a file holds, reading it must end at once with a sentence. It must never crash, freeze or fail with an error
 * of the language: a TypeError means that a check was forgotten.
 * The same seed gives the same damage, so a failure can be made again.
 */

import type { JsonValue } from "../../core/formats/json.ts";

/** Numbers from 0 to 1, without 1. The same seed gives the same ones (mulberry32). */
export function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** JSON that can be changed. */
type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

/** Values that a reader does not expect. They take the place of any other. */
const NASTY: readonly Json[] = [
  ...[null, true, false, [], {}, [[]], [null], [1, 2, 3], ["a", "a"]],
  ...[0, -1, 1, 0.5, -0.0001, 1e9, -1e9, 1e300, 2 ** 31, 2 ** 53],
  ...["", " ", "0", "-1", "constructor", "__proto__", "toString", "hasOwnProperty", "NaN"],
  ...["../../x", "C:\\x", "\\\\server\\x", "a".repeat(300), "\u202e", "\ud800"],
  ...["[[0.3:0001]]", "[[999.1:ffff]]", "[[", "<img src=x onerror=alert(1)>", "${x}", "%s%n"],
  ...[{ X: 1 }, { $f32: 1e39 }, { $i32: 1.5 }, { $node: "a" }, { $hash: {} }],
];

const NASTY_TEXTS = NASTY.filter((value) => typeof value === "string");
/** Names that every object of the language has, and others that the readers look for. */
const NASTY_KEYS = ["constructor", "extra", "0", "length", "kind", "id"];

/** A copy of a JSON value. From 1 to 4 of its parts are replaced, taken away, doubled or renamed. */
export function damagedJson(value: JsonValue | object, random: () => number): JsonValue {
  const copy: Json = JSON.parse(JSON.stringify(value));
  for (let times = 1 + Math.floor(random() * 4); times > 0; times--) {
    const place = placeIn(copy, random);
    if (place === null) {
      return pick(NASTY, random);
    }
    damagePart(place, random);
  }
  return copy;
}

/** A part of a value: `holder[key]`, whether the holder is an object or a list. */
interface Place {
  readonly holder: { [key: string]: Json };
  readonly key: string;
  readonly part: Json;
}

/** Goes down from the top, one level after the other, and stops at random: a part of any size is reached. */
function placeIn(top: Json, random: () => number): Place | null {
  let place: Place | null = null;
  for (let part: Json | undefined = top; isHolder(part) && Object.keys(part).length > 0 && (place === null || random() > 0.15); part = place.part) {
    const key: string = pick(Object.keys(part), random);
    place = { holder: part, key, part: part[key] ?? null };
  }
  return place;
}

/** ⚠️ A list is taken as an object with the keys "0", "1"… The language does the same. */
function isHolder(value: Json | undefined): value is { [key: string]: Json } {
  return typeof value === "object" && value !== null;
}

function damagePart({ holder, key, part }: Place, random: () => number): void {
  const way = random();
  if (way < 0.6) {
    holder[key] = structuredClone(pick(NASTY, random));
  } else if (way < 0.75) {
    removePart(holder, key);
  } else if (way < 0.85 && Array.isArray(holder)) {
    holder.push(structuredClone(part));
  } else if (typeof part === "number") {
    holder[key] = part * pick([-1, 0, 1e3, 1e6, 1e-6, 1e12], random);
  } else if (typeof part === "string") {
    holder[key] = part.slice(0, Math.floor(random() * part.length)) + pick(NASTY_TEXTS, random);
  } else {
    holder[pick(Array.isArray(holder) ? ["0", "1"] : NASTY_KEYS, random)] = structuredClone(part);
  }
}

function removePart(holder: { [key: string]: Json }, key: string): void {
  if (Array.isArray(holder)) {
    holder.splice(Number(key), 1);
  } else {
    delete holder[key];
  }
}

function pick<Item>(list: readonly Item[], random: () => number): Item {
  const item = list[Math.floor(random() * list.length)];
  if (item === undefined) {
    throw new Error("There is nothing to pick in an empty list.");
  }
  return item;
}

/** A copy of a file. Some of its bytes are changed, cut, doubled, or replaced by very large numbers. */
export function damagedBytes(bytes: Uint8Array, random: () => number): Uint8Array {
  let copy = new Uint8Array(bytes);
  const at = (): number => Math.floor(random() * copy.length);
  for (let times = 1 + Math.floor(random() * 6); times > 0 && copy.length > 0; times--) {
    const way = random();
    if (way < 0.4) {
      copy[at()] = Math.floor(random() * 256);
    } else if (way < 0.75) {
      // Writes a very large number in the place of a size, of a count or of an offset. Most of them are in the
      // first bytes.
      const place = random() < 0.6 ? Math.floor(random() * Math.min(copy.length, 128)) & ~3 : at() & ~3;
      copy.set(
        [[255, 255, 255, 255], [255, 255, 255, 127], [0, 0, 0, 0], [0, 0, 0, 128], [1, 0, 0, 0]][Math.floor(random() * 5)]?.slice(
            0,
            Math.max(0, copy.length - place),
          ) ??
          [],
        place,
      );
    } else if (way < 0.9) {
      copy = copy.slice(0, at());
    } else {
      const from = at();
      copy = new Uint8Array(Buffer.concat([copy, copy.slice(from, from + 1024)]));
    }
  }
  return copy;
}

/** What went wrong with a damaged file. Null: it was read, or it was refused soon enough with a sentence. */
export function readingProblem(read: () => void, longest = 3000): string | null {
  const started = performance.now();
  let problem: string | null = null;
  // What core/binary/ByteReader.ts says of a file that is cut: a RangeError with a sentence of the project.
  const ours = (error: Error): boolean => error instanceof RangeError && /^(?:Cannot read|The string at offset)/.test(error.message);
  try {
    read();
  } catch (error: unknown) {
    if (!(error instanceof Error) ||
      error instanceof TypeError ||
      error instanceof ReferenceError ||
      (error instanceof RangeError && !ours(error)) ||
      error.message.trim() === "") {
      problem = error instanceof Error
        ? `${error.name}: ${error.message}\n${(error.stack ?? "").split("\n").slice(1, 4).join("\n")}`
        : `threw ${String(error)}`;
    }
  }
  const time = performance.now() - started;
  return problem ?? (time > longest ? `took ${Math.round(time)} ms` : null);
}
