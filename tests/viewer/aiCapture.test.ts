/**
 * Checks what the AI can do in View: open a map, list its elements, ask for pictures and capture elements.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { GameWorld } from "../../core/game/gameWorldTypes.ts";
import { answerParts } from "../../editor/ai/mcpAnswer.ts";
import { capturedCard, elementsOfIds, mapElementList } from "../../editor/viewer/aiActions/mapElements.ts";
import { askedMap, mapList } from "../../editor/viewer/aiActions/openMap.ts";
import { askedPictures, cardPictures, elementPicture } from "../../editor/viewer/aiActions/pictures.ts";
import type { SceneObject } from "../../editor/viewer/gameMap/mapTypes.ts";
import { captured } from "../support/capture.ts";
import { jsonAt, objectsAt } from "../support/jsonQuery.ts";
import { sceneObject } from "../support/sceneObject.ts";

const WORLDS: readonly GameWorld[] = [
  {
    kind: "layers",
    key: "Lake",
    stage: "LakeLevelStage",
    layers: [],
    steps: 2,
    scenarios: [
      { number: 1, step: 1, openedBy: null },
      { number: 2, step: null, openedBy: null },
    ],
  },
  { kind: "battles", key: "VersusGushA", stage: "VersusGushAStage", layers: ["Lake"], steps: 0, scenarios: [{ number: 1, step: null, openedBy: null }] },
];

function object(id: string, unitName: string, more: Partial<SceneObject> = {}): SceneObject {
  return sceneObject({ id, unitName, className: "BreakMapParts", label: "BreakMapParts", position: [1.234, 0, 0], modelName: unitName, ...more });
}

test("a map is asked by its name or its stage, with a scenario it has", () => {
  assert.deepEqual(askedMap(WORLDS, { map: "lake" }), { stage: "LakeLevelStage", key: "Lake", scenario: 1, sublayer: null });
  assert.equal(askedMap(WORLDS, { map: "LakeLevelStage", scenario: 2, sublayer: 3 }).sublayer, 3);
  assert.throws(() => askedMap(WORLDS, { map: "Moon" }), /list_maps/);
  assert.throws(() => askedMap(WORLDS, { map: "Lake", scenario: 9 }), /scenarios 1, 2/);
  assert.throws(() => askedMap(WORLDS, { map: "Lake", sublayer: 1.5 }), /whole number/);
});

test("the maps are listed by kind, the layers when none is asked, and a map of any kind is opened by its name", () => {
  const kinds = { layers: 1, challenges: 0, trials: 0, battles: 1, bonus: 0, between: 0 };
  assert.deepEqual(mapList(WORLDS, {}), { kind: "layers", maps: [{ map: "Lake", stage: "LakeLevelStage", scenarios: [1, 2] }], kinds });
  assert.deepEqual(mapList(WORLDS, { kind: "battles" }), {
    kind: "battles",
    maps: [{ map: "VersusGushA", stage: "VersusGushAStage", layers: ["Lake"], scenarios: [1] }],
    kinds,
  });
  assert.throws(() => mapList(WORLDS, { kind: "caves" }), /kind must be one of/);
  assert.equal(askedMap(WORLDS, { map: "versusgusha" }).stage, "VersusGushAStage");
});

test("few elements are given one by one, many are counted by unit", () => {
  const many = [...Array.from({ length: 40 }, (_, at) => object(`a${at}`, "Tree00")), object("b", "Rock00")];
  const all = mapElementList(many, {});
  assert.equal(all["found"], 41);
  assert.deepEqual(objectsAt(all, "names").map((name) => [name["unit"], name["count"]]), [["Rock00", 1], ["Tree00", 40]]);
  const rocks = objectsAt(mapElementList(many, { search: "rock" }), "elements");
  assert.deepEqual(rocks.map((rock) => [rock["id"], jsonAt(rock, "position", 0)]), [["b", 1.2]]);
  assert.equal(mapElementList(many, { kind: "NPC" })["found"], 0);
});

test("a name the game wrote in Japanese never reaches the AI: the class is given instead", () => {
  const named = { ...object("n", "Cannon00"), label: "テスト用の名前", className: "CannonBarrel" };
  assert.equal(jsonAt(mapElementList([named], {}), "elements", 0, "name"), "CannonBarrel");
  assert.equal(mapElementList([named], { search: "テスト" })["found"], 0);
  assert.doesNotMatch(JSON.stringify(mapElementList(Array.from({ length: 60 }, (_, at) => ({ ...named, id: `n${at}` })), {})), /テスト/);
  assert.equal(elementPicture("n", named, null, null).name, "Cannon00");
});

test("only elements that View shows can be captured; one captured without what it needs says so", () => {
  const target = object("t", "Target00");
  const cannon = object("c", "Cannon00", {
    links: [
      {
        name: "Next",
        targetId: "t",
        linkType: "Normal",
        targetKind: "object",
        targetUnit: "Target00",
        targetClass: "",
        targetLabel: "",
        targetLinks: [],
      },
    ],
  });
  assert.throws(() => elementsOfIds([cannon], ["t"]), /has no element t\./);
  assert.throws(() => elementsOfIds([cannon], []), /at least one/);
  const alone = captured(["c"], [cannon, target], { withDependencies: false });
  const whole = captured(["c"], [cannon, target]);
  assert.match(JSON.stringify(capturedCard(alone, 1)), /Captured alone/);
  assert.doesNotMatch(JSON.stringify(capturedCard(whole, 1)), /Captured alone/);
  // The picture of its card, as MCP sends it.
  const card = { ...alone, picture: { image: "data:image/webp;base64,QUJD", frames: 8 } };
  const parts = answerParts({ pictures: cardPictures([card], [card.key]) });
  assert.match(JSON.stringify(parts[0]), /Cannon00/);
  assert.deepEqual(parts[1], { type: "image", data: "QUJD", mimeType: "image/webp" });
  assert.throws(() => cardPictures([card], ["other"]), /No card/);
});

test("pictures are asked for a few at a time; another tool's answer stays as it was", () => {
  assert.throws(() => askedPictures({}), /1 to 12/);
  assert.throws(() => askedPictures({ cards: Array.from({ length: 13 }, (_, at) => String(at)) }), /1 to 12/);
  assert.deepEqual(askedPictures({ elements: ["a", "a"] }), { cards: [], elements: ["a"] });
  assert.deepEqual(answerParts({ ok: true }), [{ type: "text", text: JSON.stringify({ ok: true }, null, 2) }]);
});
