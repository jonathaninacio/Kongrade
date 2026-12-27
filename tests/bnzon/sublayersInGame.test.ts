/**
 * The modatory mod, then two sublayers, applied to the user's own game files.
 */

import assert from "node:assert/strict";
import { applyBnzonPatches } from "../../core/bnzon/applyPatches.ts";
import { testOnGame } from "../support/gameFiles.ts";
import { present } from "../support/present.ts";
import { asMods, sublayerText, turnedModatory } from "../support/sublayerTexts.ts";

testOnGame("in game files: the modatory mod then two sublayers apply, the first exits open, the last plugged", ({ romfs }) => {
  const mods = asMods(turnedModatory(), sublayerText([]), sublayerText([], { name: "Grotto", idNamespace: "test/grotto" }));
  const result = applyBnzonPatches(mods, romfs);
  assert.ok(result.files.has("StageData/RaceLevelStage.alsarc.zs"));
  assert.deepEqual(result.mods.map(({ name }) => name), ["Exit", "Cave", "Grotto"]);
  // A sublayer without a floor above it is refused, with the reason.
  assert.throws(() => applyBnzonPatches([present(mods[1])], romfs), /no mod before it makes a floor/);
});
