/** The moods a sublayer may borrow, read from the user's game. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readEnvironmentMoods } from "../../core/game/environmentMoods.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

test("in game files: the levels' moods, without cut scenes, presentation shots, maps nor the Rhinodrome itself", (context) => {
  const opened = openConfiguredRomfs();
  if ("skipReason" in opened) {
    context.skip(opened.skipReason);
    return;
  }
  const moods = readEnvironmentMoods(opened.romfs);
  const of = (environment: string): readonly string[] | undefined => moods.find((level) => level.environment === environment)?.profiles;
  assert.ok(of("IceLevel")?.includes("IceLevel03"));
  assert.ok(of("DesertLevel")?.includes("DesertLevel01Black"));
  assert.equal(of("RaceLevel"), undefined);
  assert.equal(of("IceLevelMap"), undefined);
  for (const level of moods) {
    assert.ok(!level.profiles.some((profile) => profile.startsWith("Demo") || profile === "LevelStart"), level.environment);
  }
});
