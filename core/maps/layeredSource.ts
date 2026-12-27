/**
 * The files of a game with changed files over them. A patch reads them as if they were the game.
 */

import type { GameFileSource } from "./stageMapFile.ts";

export class LayeredSource implements GameFileSource {
  /** The changed files, by their path in the game. They are not compressed. */
  readonly changed = new Map<string, Uint8Array>();
  readonly #game: GameFileSource;

  constructor(game: GameFileSource) {
    this.#game = game;
  }

  has(gamePath: string): boolean {
    return this.changed.has(gamePath) || this.#game.has(gamePath);
  }

  readFile(gamePath: string): Uint8Array {
    return this.changed.get(gamePath) ?? this.#game.readFile(gamePath);
  }

  /** The files of the game only. The ones that were added are not in this list. */
  listPaths(): string[] {
    return this.#game.listPaths?.() ?? [];
  }
}
