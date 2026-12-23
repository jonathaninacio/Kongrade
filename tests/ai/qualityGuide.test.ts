import assert from "node:assert/strict";
import { test } from "node:test";
import { QUALITY_GUIDE, workReview } from "../../editor/ai/qualityGuide.ts";
import { GAME_LANGUAGES } from "../../editor/viewer/gameTexts.ts";

const all = Object.fromEntries(GAME_LANGUAGES.map((language) => [language, "Hi"]));
const mod = (...elements: object[]): object => ({ tunnels: { arrival: { position: [60, 100, 0], radius: 15, direction: 270 } }, elements });
const cannon = (position: readonly number[], turn: number): object => ({ id: "p1", name: "Return cannon", card: "builtin:ReturnCannon", position, rotation: [0, turn, 0] });

test("the review finds the languages left empty, a line left unused being allowed", () => {
  const npc = (texts: object): object => ({ id: "p2", name: "Monkey", card: "npc", dialogue: { kind: "balloon", lines: [{ key: "TalkBalloon", texts }, { key: "TalkBalloon_SwitchOn", texts: {} }] } });
  assert.deepEqual(workReview(mod(npc(all))), []);
  const review = workReview(mod(npc({ USen: "Hi", EUfr: "Salut" }), { id: "p3", name: "Banana", card: "x", bananaName: { USen: "Hi" } }));
  assert.equal(review.length, 2);
  assert.match(review[0] ?? "", /TalkBalloon misses 15 of 17/);
  assert.match(review[1] ?? "", /banana name misses 16 of 17/);
});

test("the return cannon stands exactly under the arrival tunnel, however it is turned", () => {
  assert.deepEqual(workReview(mod(cannon([60, -100, 0], 90))), []);
  assert.deepEqual(workReview(mod(cannon([60.3, -100, 0.4], 270))), []);
  assert.match(workReview(mod(cannon([0, -100, 0], 90)))[0] ?? "", /60 m from the arrival tunnel's axis.*x 60, z 0/);
  assert.match(workReview(mod(cannon([60, -100, -3], 90)))[0] ?? "", /3 m from/);
});

test("the directives say how to make land look natural: the noises, and grass by material rains", () => {
  const land = QUALITY_GUIDE.find((line) => line.startsWith("LAND:")) ?? "";
  for (const noise of ["perlin", "worley", "value"]) {
    assert.match(land, new RegExp(noise));
  }
  assert.match(QUALITY_GUIDE.find((line) => line.startsWith("GRASS ON ROCKS:")) ?? "", /CustomRain.*set_rain/);
});

test("bare cubes are told, shaped ones are not", () => {
  const cube = (id: string, more: object): object => ({ id, name: `Wall ${id}`, card: "builtin:VoxelSolid", block: { form: "cube", effect: "write", ...more } });
  assert.deepEqual(workReview(mod(cube("p1", { rounding: 3 }), cube("p2", { relief: { noise: "perlin" } }), { ...cube("p3", {}), block: { form: "cube", effect: "erase" } })), []);
  assert.match(workReview(mod(cube("p4", {})))[0] ?? "", /p4/);
});

test("blocks and scripts left with their automatic names are told, named ones are not", () => {
  const block = (id: string, name: string): object => ({ id, name, card: "builtin:VoxelSolid", block: { form: "sphere", effect: "erase" } });
  const script = (id: string, name: string): object => ({ id, name, card: "builtin:Script" });
  const area = (id: string, name: string): object => ({ id, name, card: "builtin:TriggerArea" });
  assert.deepEqual(workReview(mod(block("p1", "Cave mouth"), script("p2", "Statue rises"), area("p6", "Statue terrace"))), []);
  const told = workReview(mod(block("p3", "Sphere Erase"), script("p4", "Script"), area("p5", "Trigger area 2")));
  assert.equal(told.length, 1);
  assert.match(told[0] ?? "", /automatic name.*p3, p4, p5/);
  assert.ok(QUALITY_GUIDE.some((line) => line.startsWith("NAMES:") && line.includes("set_block name") && line.includes("set_script name")));
});
