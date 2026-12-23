/**
 * Files damaged at random, to prove that whatever a file holds, reading it ends at once with a sentence, never with a
 * crash, a freeze or a wrong answer of the language (a TypeError is a check that was forgotten). The same seed gives the
 * same damage: a failure can be played again.
 */

/** Numbers from 0 to below 1, the same for the same seed (mulberry32). */
export function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Values made to surprise a reader, in the place of any other. */
export const NASTY: readonly unknown[] = [
  null, true, false, 0, -1, 1, 0.5, -0.0001, 1e9, -1e9, 1e300, 2 ** 31, 2 ** 53, "", " ", "0", "-1", "constructor", "__proto__", "toString", "hasOwnProperty", "../../x", "C:\\x", "\\\\server\\x", "NaN",
  "a".repeat(300), "[[0.3:0001]]", "[[999.1:ffff]]", "[[", "\u202e", "\ud800", "<img src=x onerror=alert(1)>", "${x}", "%s%n", [], {}, [[]], [null], { X: 1 }, { $f32: 1e39 }, { $i32: 1.5 }, { $node: "a" }, { $hash: {} }, [1, 2, 3], ["a", "a"],
];

/** A copy of a JSON value with 1 to 4 of its parts replaced, taken away, doubled or renamed. */
export function damagedJson(value: unknown, random: () => number): unknown {
  const copy: unknown = structuredClone(value);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)] as T;
  for (let times = 1 + Math.floor(random() * 4); times > 0; times--) {
    // Down from the top, one level after the other, stopping at random: a part of any size is reached.
    let holder: unknown = copy;
    let part: unknown = copy;
    let key: string | null = null;
    while (typeof part === "object" && part !== null && Object.keys(part).length > 0 && (key === null || random() > 0.15)) {
      holder = part;
      key = pick(Object.keys(part));
      part = (part as Record<string, unknown>)[key];
    }
    if (key === null) {
      return pick(NASTY);
    }
    const parent = holder as Record<string, unknown>;
    const way = random();
    if (way < 0.6) {
      parent[key] = structuredClone(pick(NASTY));
    } else if (way < 0.75) {
      if (Array.isArray(parent)) {
        parent.splice(Number(key), 1);
      } else {
        delete parent[key];
      }
    } else if (way < 0.85 && Array.isArray(parent)) {
      parent.push(structuredClone(part));
    } else if (typeof part === "number") {
      parent[key] = part * pick([-1, 0, 1e3, 1e6, 1e-6, 1e12]);
    } else if (typeof part === "string") {
      parent[key] = part.slice(0, Math.floor(random() * part.length)) + pick(NASTY.filter((nasty) => typeof nasty === "string"));
    } else {
      parent[String(pick(Array.isArray(parent) ? ["0", "1"] : ["constructor", "extra", "0", "length", "kind", "id"]))] = structuredClone(part);
    }
  }
  return copy;
}

/** A copy of a file with some bytes changed, cut, doubled or filled with extreme numbers. */
export function damagedBytes(bytes: Uint8Array, random: () => number): Uint8Array {
  let copy = new Uint8Array(bytes);
  const at = (): number => Math.floor(random() * copy.length);
  for (let times = 1 + Math.floor(random() * 6); times > 0 && copy.length > 0; times--) {
    const way = random();
    if (way < 0.4) {
      copy[at()] = Math.floor(random() * 256);
    } else if (way < 0.75) {
      // A size, a count or a place in the file, made extreme (most are in the first bytes).
      const place = random() < 0.6 ? Math.floor(random() * Math.min(copy.length, 128)) & ~3 : at() & ~3;
      copy.set([[255, 255, 255, 255], [255, 255, 255, 127], [0, 0, 0, 0], [0, 0, 0, 128], [1, 0, 0, 0]][Math.floor(random() * 5)]?.slice(0, Math.max(0, copy.length - place)) ?? [], place);
    } else if (way < 0.9) {
      copy = copy.slice(0, at());
    } else {
      const from = at();
      copy = new Uint8Array(Buffer.concat([copy, copy.slice(from, from + 1024)]));
    }
  }
  return copy;
}

/** What went wrong in reading a damaged file, or null: it was read, or refused with a sentence, soon enough. */
export function readingProblem(read: () => unknown, longest = 3000): string | null {
  const started = performance.now();
  let problem: string | null = null;
  // What core/binary/ByteReader.ts says of a file cut short: a RangeError with a sentence of ours.
  const ours = (error: Error): boolean => error instanceof RangeError && /^(?:Cannot read|The string at offset)/.test(error.message);
  try {
    read();
  } catch (error: unknown) {
    if (!(error instanceof Error) || error instanceof TypeError || error instanceof ReferenceError || (error instanceof RangeError && !ours(error)) || error.message.trim() === "") {
      problem = error instanceof Error ? `${error.name}: ${error.message}\n${(error.stack ?? "").split("\n").slice(1, 4).join("\n")}` : `threw ${String(error)}`;
    }
  }
  const time = performance.now() - started;
  return problem ?? (time > longest ? `took ${Math.round(time)} ms` : null);
}
