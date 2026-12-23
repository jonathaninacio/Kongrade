/**
 * Reads what an animation graph plays ("AS/<model>.root.asb.zs", version 0x419, for example the miner monkeys'
 * "AS/MonkeyMiner.root.asb.zs"): its commands (the names the game asks for, such as "Wait", "WaitTalk",
 * "WaitSitting") and the skeletal animations each command can lead to.
 *
 * Only what the editor needs is read, learned from the game's files (2026-12-04), not from a description of the
 * format:
 * - Header: "ASB " (4 bytes), version (32 bits) +0x04, command count (32 bits) +0x0C, node count (32 bits) +0x10,
 *   string pool +0x24 (the offsets of names count from it). Commands start at 0x6C, 0x30 bytes each: name +0x00,
 *   node +0x2C. The nodes follow, 0x24 bytes each: type (16 bits) +0x00, body offset (32 bits) +0x08.
 * - A node of type 3 plays a skeletal animation: its name is at +0x04 of its body.
 * - A node with children has in its body, as 32-bit words, a count pair (n + n·2²⁴, then n·2⁸ + n·2²⁴, give or take
 *   a flag in the second word's third byte), then the offsets of its n entries (one more for a random choice, its
 *   default); an entry's last word is the child's node number (a random choice's entries are a flag, a weight and the
 *   child; its default is a lone node number).
 */

const HEADER_COMMANDS = 0x6c;
const COMMAND_SIZE = 0x30;
const NODE_SIZE = 0x24;
const SKELETAL_ANIMATION_NODE = 3;
/** Deeper than any graph of the game: a guard against loops. */
const MAX_DEPTH = 32;
const MAX_CHILDREN = 64;

export interface AsbGraph {
  /** The commands, in the file's order (alphabetical in the game's files). */
  readonly commands: readonly string[];
  /** The skeletal animations a command can lead to, in the order met (a command the graph lacks gives none). */
  animationsOf(command: string): string[];
}

export function readAsb(bytes: Uint8Array): AsbGraph {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = String.fromCharCode(...bytes.subarray(0, 4));
  if (magic !== "ASB ") {
    throw new Error(`This is not an animation graph: it starts with "${magic}".`);
  }
  const word = (at: number): number => {
    if (at < 0 || at + 4 > bytes.length) {
      throw new RangeError(`This animation graph is broken: it needs 4 bytes at ${at}, but it has ${bytes.length}.`);
    }
    return view.getUint32(at, true);
  };
  const commandCount = word(0x0c);
  const nodeCount = word(0x10);
  const pool = word(0x24);
  const text = (offset: number): string => {
    const start = pool + offset;
    const end = bytes.indexOf(0, start);
    if (start >= bytes.length || end < 0) {
      throw new RangeError(`This animation graph is broken: a name at ${offset} is outside its strings.`);
    }
    return new TextDecoder().decode(bytes.subarray(start, end));
  };
  const nodesAt = HEADER_COMMANDS + COMMAND_SIZE * commandCount;
  const commandNodes = new Map<string, number>();
  const commands = Array.from({ length: commandCount }, (_, index) => {
    const at = HEADER_COMMANDS + COMMAND_SIZE * index;
    const name = text(word(at));
    commandNodes.set(name, word(at + 0x2c));
    return name;
  });
  const bodyOf = (node: number): number => word(nodesAt + NODE_SIZE * node + 0x08);
  const typeOf = (node: number): number => view.getUint16(nodesAt + NODE_SIZE * node, true);
  // The end of a node's body: the next body in the file, or the string pool.
  const bodies = Array.from({ length: nodeCount }, (_, node) => bodyOf(node)).sort((a, b) => a - b);
  const endOf = (body: number): number => bodies.find((other) => other > body) ?? pool;

  const childrenOf = (node: number): number[] => {
    const body = bodyOf(node);
    const end = endOf(body);
    for (let at = body; at + 8 <= end; at += 4) {
      const first = word(at);
      const count = first & 0xff;
      const second = word(at + 4);
      if (count === 0 || count > MAX_CHILDREN || first >>> 24 !== count || second >>> 24 !== count || ((second >>> 8) & 0xff) !== count || (second & 0xff) !== 0) {
        continue;
      }
      const offsets: number[] = [];
      for (let next = at + 8; next + 4 <= end && offsets.length <= count; next += 4) {
        const value = word(next);
        if (value < body || value >= end) {
          break;
        }
        offsets.push(value);
      }
      // The n entries have one size (the gap between the first two); a default after them is a lone node number.
      const size = offsets.length >= 2 ? (offsets[1] ?? 0) - (offsets[0] ?? 0) : 4;
      return offsets
        .map((entry, index) => word(index < count ? entry + size - 4 : entry))
        .filter((child) => child < nodeCount);
    }
    return [];
  };

  return {
    commands,
    animationsOf(command: string): string[] {
      const start = commandNodes.get(command);
      const found: string[] = [];
      const seen = new Set<number>();
      const walk = (node: number, depth: number): void => {
        if (depth > MAX_DEPTH || seen.has(node) || node >= nodeCount) {
          return;
        }
        seen.add(node);
        if (typeOf(node) === SKELETAL_ANIMATION_NODE) {
          const name = text(word(bodyOf(node) + 4));
          if (name !== "" && !found.includes(name)) {
            found.push(name);
          }
        }
        childrenOf(node).forEach((child) => walk(child, depth + 1));
      };
      if (start !== undefined) {
        walk(start, 0);
      }
      return found;
    },
  };
}

/**
 * A copy of an animation graph in which skeletal animation nodes play another animation the graph already plays
 * elsewhere: `target` gives, for an animation's name, the one to play instead (or nothing). Only the nodes' name offsets
 * change (+0x04 of their body), to the offset of a name the string pool already holds; the file keeps its size.
 */
export function redirectAsbAnimations(bytes: Uint8Array, target: (animation: string) => string | undefined): { readonly data: Uint8Array; readonly redirected: number } {
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== "ASB ") {
    throw new Error("This is not an animation graph.");
  }
  const data = bytes.slice();
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const word = (at: number): number => view.getUint32(at, true);
  const commandCount = word(0x0c);
  const nodeCount = word(0x10);
  const pool = word(0x24);
  const nodesAt = HEADER_COMMANDS + COMMAND_SIZE * commandCount;
  const text = (offset: number): string => new TextDecoder().decode(data.subarray(pool + offset, data.indexOf(0, pool + offset)));
  const named: { readonly at: number; readonly name: string }[] = [];
  const offsets = new Map<string, number>();
  for (let node = 0; node < nodeCount; node += 1) {
    if (view.getUint16(nodesAt + NODE_SIZE * node, true) === SKELETAL_ANIMATION_NODE) {
      const at = word(nodesAt + NODE_SIZE * node + 0x08) + 4;
      const name = text(word(at));
      named.push({ at, name });
      offsets.set(name, word(at));
    }
  }
  let redirected = 0;
  for (const { at, name } of named) {
    const other = target(name);
    const offset = other === undefined ? undefined : offsets.get(other);
    if (offset !== undefined && other !== name) {
      view.setUint32(at, offset, true);
      redirected += 1;
    }
  }
  return { data, redirected };
}
