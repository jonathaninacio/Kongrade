/**
 * Reads what an animation graph plays. The graph of a character is in "AS/<character>.root.asb.zs".
 *
 * The game asks a graph for a command, such as "Wait" or "WaitTalk". The command starts at one node of the graph, and
 * each node can lead to others. Some nodes play an animation of the skeleton. This file finds the animations that a
 * command can lead to.
 *
 * The format has no public description. The places below were found in the files of the game, which have the version
 * 0x419.
 */

import { ByteReader } from "../binary/ByteReader.ts";

/** The parts of a graph: the places of their fields and their sizes, in bytes. */
const HEADER = { commandCount: 0x0c, nodeCount: 0x10, names: 0x24, size: 0x6c } as const;
const COMMAND = { name: 0x00, node: 0x2c, size: 0x30 } as const;
const NODE = { type: 0x00, body: 0x08, size: 0x24 } as const;
/** The place of the name in the body of a node that plays an animation. */
const ANIMATION_NAME = 0x04;
const WORD = 4;

/** The type of the nodes that play an animation of the skeleton. */
const PLAYS_ANIMATION = 3;
/** No graph of the game is as deep as this. The limit protects from a broken file. */
const DEPTH_LIMIT = 32;
const CHILD_LIMIT = 64;

/** The part of the file that describes one node. */
interface NodeBody {
  readonly start: number;
  readonly end: number;
}

/** Finds the commands, the nodes and the names in the file. */
class GraphFile {
  readonly nodeCount: number;
  /** The first node of each command, in the order of the file. */
  readonly commands: ReadonlyMap<string, number>;
  readonly #reader: ByteReader;
  readonly #names: number;
  readonly #nodes: number;
  /** Where the bodies start, in order. The names come after them. */
  readonly #bodyStarts: readonly number[];

  constructor(bytes: Uint8Array) {
    this.#reader = new ByteReader(bytes, "little");
    const signature = this.#reader.readAscii(0, 4);
    if (signature !== "ASB ") {
      throw new Error(`This is not an animation graph: it starts with "${signature}".`);
    }
    const commandCount = this.word(HEADER.commandCount);
    this.nodeCount = this.word(HEADER.nodeCount);
    this.#names = this.word(HEADER.names);
    this.#nodes = HEADER.size + COMMAND.size * commandCount;
    this.commands = new Map(
      Array.from({ length: commandCount }, (_, index) => {
        const command = HEADER.size + COMMAND.size * index;
        return [this.nameAt(command + COMMAND.name), this.word(command + COMMAND.node)];
      }),
    );
    const starts = Array.from({ length: this.nodeCount }, (_, node) => this.#bodyStart(node));
    this.#bodyStarts = [...starts, this.#names].sort((first, second) => first - second);
  }

  /** The number at this place. */
  word(place: number): number {
    return this.#reader.readUint32(place);
  }

  /** The name that the word at this place leads to. */
  nameAt(place: number): string {
    return this.#reader.readZeroTerminatedString(this.#names + this.word(place));
  }

  #bodyStart(node: number): number {
    return this.word(this.#nodes + NODE.size * node + NODE.body);
  }

  bodyOf(node: number): NodeBody {
    const start = this.#bodyStart(node);
    return { start, end: this.#bodyStarts.find((other) => other > start) ?? this.#names };
  }

  /** Where the name of the animation of a node is. Null: the node plays none. */
  animationPlace(node: number): number | null {
    const type = this.#reader.readUint16(this.#nodes + NODE.size * node + NODE.type);
    return type === PLAYS_ANIMATION ? this.#bodyStart(node) + ANIMATION_NAME : null;
  }
}

export interface AsbGraph {
  /** The commands, in the order of the file. */
  readonly commands: readonly string[];
  /** The animations that a command can lead to. It is empty when the graph does not have the command. */
  animationsOf(command: string): string[];
}

export function readAsb(bytes: Uint8Array): AsbGraph {
  const file = new GraphFile(bytes);
  return {
    commands: [...file.commands.keys()],
    animationsOf(command: string): string[] {
      const start = file.commands.get(command);
      const nodes = start === undefined ? [] : nodesFrom(file, start);
      const names = nodes.map((node) => file.animationPlace(node)).filter((place) => place !== null).map((place) => file.nameAt(place));
      return [...new Set(names)].filter((name) => name !== "");
    },
  };
}

/** The nodes that a node leads to, itself included, in the order they are met. */
function nodesFrom(file: GraphFile, start: number): number[] {
  const met = new Set<number>();
  const visit = (node: number, depth: number): void => {
    if (depth <= DEPTH_LIMIT && !met.has(node) && node < file.nodeCount) {
      met.add(node);
      childrenOf(file, node).forEach((child) => visit(child, depth + 1));
    }
  };
  visit(start, 0);
  return [...met];
}

/**
 * The nodes that come right after a node.
 *
 * Their list is somewhere in the body of the node, and nothing says where. But it starts with two words that repeat the
 * number of its entries, and no other part of a body looks like them.
 */
function childrenOf(file: GraphFile, node: number): number[] {
  const body = file.bodyOf(node);
  for (let place = body.start; place + 2 * WORD <= body.end; place += WORD) {
    const count = entryCount(file.word(place), file.word(place + WORD));
    if (count !== null) {
      return readChildren(file, body, place + 2 * WORD, count).filter((child) => child < file.nodeCount);
    }
  }
  return [];
}

/** The number of entries that the two words at the start of a list repeat. Null: this is not the start of a list. */
function entryCount(first: number, second: number): number | null {
  const count = first & 0xff;
  const isRepeated = first >>> 24 === count && second >>> 24 === count && ((second >>> 8) & 0xff) === count && (second & 0xff) === 0;
  return isRepeated && count > 0 && count <= CHILD_LIMIT ? count : null;
}

/**
 * Reads a list of nodes. It gives the place of each entry, and the last word of an entry is the number of a node. A
 * node that chooses at random has one more entry, for its default choice, which is only the number of a node.
 */
function readChildren(file: GraphFile, body: NodeBody, list: number, count: number): number[] {
  const entries: number[] = [];
  for (let place = list; place + WORD <= body.end && entries.length <= count; place += WORD) {
    const entry = file.word(place);
    if (entry < body.start || entry >= body.end) {
      break;
    }
    entries.push(entry);
  }
  // All the entries have the same size.
  const [first = 0, second = first + WORD] = entries;
  return entries.map((entry, index) => file.word(index < count ? entry + second - first - WORD : entry));
}

/**
 * Makes a copy of a graph where some nodes play another animation. `target` gives the animation to play instead of
 * another one, or nothing. The graph must already play the new animation somewhere, because its name must be in the
 * file.
 */
export function redirectAsbAnimations(
  bytes: Uint8Array,
  target: (animation: string) => string | undefined,
): { readonly data: Uint8Array; readonly redirected: number } {
  const file = new GraphFile(bytes);
  const places = Array.from({ length: file.nodeCount }, (_, node) => file.animationPlace(node)).filter((place) => place !== null);
  const nameWords = new Map(places.map((place) => [file.nameAt(place), file.word(place)]));
  const data = bytes.slice();
  const view = new DataView(data.buffer);
  let redirected = 0;
  for (const place of places) {
    const name = file.nameAt(place);
    const wanted = target(name);
    const nameWord = wanted === undefined || wanted === name ? undefined : nameWords.get(wanted);
    if (nameWord !== undefined) {
      view.setUint32(place, nameWord, true);
      redirected += 1;
    }
  }
  return { data, redirected };
}
