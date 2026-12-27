/**
 * What the check of the AI's work finds in a mod, and what the guide of the expected work says.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { GAME_LANGUAGES, type TextsByLanguage } from "../../core/bnzon/gameLanguages.ts";
import { QUALITY_GUIDE } from "../../editor/viewer/aiTools/qualityGuide.ts";
import { workReview } from "../../editor/viewer/aiTools/workReview.ts";
import { RETURN_CANNON_KEY } from "../../editor/viewer/blocks/blockKeys.ts";
import type { ModDocument, ModPlacement } from "../../editor/viewer/document/modDocument.ts";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { SCRIPT, withNewMod, WRITE } from "../support/aiOnFile.ts";

const ALL_LANGUAGES: TextsByLanguage = Object.fromEntries(GAME_LANGUAGES.map((language) => [language, "Hi"]));

/** A new sublayer whose return cannon was moved. */
function withCannonAt(x: number, z: number): ModDocument {
  const mod = newSublayer();
  return {
    ...mod,
    placements: mod.placements.map((placement) =>
      (placement.assetKey === RETURN_CANNON_KEY ? { ...placement, position: [x, -100, z] } : placement)),
  };
}

/** A new sublayer that needs no advice, because its return cannon is under its arrival tunnel. */
function goodSublayer(): ModDocument {
  const [x, , z] = newSublayer().arrival.position;
  return withCannonAt(x, z);
}

function withCopy(fields: Partial<ModPlacement>): ModDocument {
  const placed = withPlacement(goodSublayer(), { assetKey: "game", label: "Monkey", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  return {
    ...placed,
    placements: placed.placements.map((placement, index) =>
      (index === placed.placements.length - 1 ? { ...placement, ...fields } : placement)),
  };
}

test("a new sublayer with its return cannon under the arrival tunnel has nothing to say", () => {
  assert.deepEqual(workReview(goodSublayer()), []);
});

test("the languages left empty are told. A line that no language has is left unused on purpose", () => {
  const talking = (texts: TextsByLanguage): ModDocument =>
    withCopy({ dialogue: { kind: "balloon", lines: [{ key: "TalkBalloon", texts, switch: null }, { key: "TalkBalloon_SwitchOn", texts: {}, switch: null }] } });
  assert.deepEqual(workReview(talking(ALL_LANGUAGES)), []);
  assert.match(workReview(talking({ USen: "Hi", EUfr: "Salut" })).join(), /Monkey \(.*\): its line TalkBalloon misses 15 of 17/);
  assert.match(workReview(withCopy({ bananaName: { texts: { USen: "Hi" } } })).join(), /its banana name misses 16 of 17/);
  assert.match(workReview(withCopy({ checkpointName: { texts: { USen: "Hi" } } })).join(), /its checkpoint name misses 16 of 17/);
});

test("the return cannon stands exactly under the arrival tunnel", () => {
  const [x, , z] = newSublayer().arrival.position;
  assert.deepEqual(workReview(withCannonAt(x + 0.3, z + 0.4)), []);
  assert.match(workReview(withCannonAt(x - 60, z)).join(), new RegExp(`60 m from the arrival tunnel's axis.*x ${x}, z ${z}`));
  assert.match(workReview(withCannonAt(x, z - 3)).join(), /3 m from/);
});

test("bare cubes and automatic names are told, shaped and named blocks are not", () =>
  withNewMod(async (ai) => {
    const [x, , z] = ai.view().tunnels?.arrival.position ?? [0, 0, 0];
    await ai.use("transform_element", { id: ai.idOf(RETURN_CANNON_KEY), position: [x, 0, z] });
    const [block, script] = [await ai.place(WRITE), await ai.place(SCRIPT)];
    const review = async (): Promise<string> => workReview(ai.host.session.mod()).join("\n");
    assert.match(await review(), new RegExp(`automatic name.*: ${block}, ${script}\\.\nBare cubes.*: ${block}\\.`));
    await ai.use("set_block", { id: block, name: "Cave mouth", rounding: 3 });
    await ai.use("set_script", { id: script, name: "Statue rises" });
    assert.equal(await review(), "");
  }));

test("the guide says how to make land look natural, how to lay grass, and to name everything", () => {
  const lineOf = (subject: string): string => QUALITY_GUIDE.find((line) => line.startsWith(`${subject}:`)) ?? "";
  for (const noise of ["perlin", "worley", "value"]) {
    assert.match(lineOf("LAND"), new RegExp(noise));
  }
  assert.match(lineOf("GRASS ON ROCKS"), /CustomRain.*set_rain/);
  assert.match(lineOf("NAMES"), /set_block.*set_script/);
});
