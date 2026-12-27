/** The moods that a sublayer can take from the game of the user. */

import assert from "node:assert/strict";
import { readEnvironmentMoods } from "../../core/game/environmentMoods.ts";
import { testOnGame } from "../support/gameFiles.ts";

testOnGame("in game files: the levels' moods, without cut scenes, presentation shots, maps nor the Rhinodrome itself", ({ romfs }) => {
  const moods = readEnvironmentMoods(romfs);
  const of = (environment: string): readonly string[] | undefined => moods.find((level) => level.environment === environment)?.profiles;
  assert.ok(of("IceLevel")?.includes("IceLevel03"));
  assert.ok(of("DesertLevel")?.includes("DesertLevel01Black"));
  assert.equal(of("RaceLevel"), undefined);
  assert.equal(of("IceLevelMap"), undefined);
  for (const level of moods) {
    assert.ok(!level.profiles.some((profile) => profile.startsWith("Demo") || profile === "LevelStart"), level.environment);
  }
});
