/**
 * The AI in View (editor/viewer/aiCapture.ts): the map asked for, View's list in words, the elements to capture, the
 * pictures as MCP gives them. The window's own part (opening, drawing, capturing) was tried on the real game by hand.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { answerParts, askedMap, askedPictures, capturedCard, cardPictures, elementPicture, elementsOfIds, mapElementList, mapList } from "../../editor/viewer/aiCapture.ts";
import { captureAssets } from "../../editor/viewer/assetCatalogue.ts";
import type { GameWorld } from "../../core/game/gameWorldTypes.ts";
import type { SceneObject } from "../../editor/viewer/sceneData.ts";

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
  return {
    id,
    list: "ObjectList",
    className: "BreakMapParts",
    unitName,
    label: "BreakMapParts",
    position: [1.234, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    pieceGeometry: null,
    piecePrimitive: null,
    modelName: unitName,
    ignoredByGame: false,
    addedByPatch: false,
    changedByPatch: false,
    isEraser: false,
    carvedBy: [],
    materialChange: null,
    links: [],
    fields: {},
    ...more,
  };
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
  assert.deepEqual(mapList(WORLDS, { kind: "battles" }), { kind: "battles", maps: [{ map: "VersusGushA", stage: "VersusGushAStage", layers: ["Lake"], scenarios: [1] }], kinds });
  assert.throws(() => mapList(WORLDS, { kind: "caves" }), /kind must be one of/);
  assert.equal(askedMap(WORLDS, { map: "versusgusha" }).stage, "VersusGushAStage");
});

test("few elements are given one by one, many are counted by unit", () => {
  const many = [...Array.from({ length: 40 }, (_, at) => object(`a${at}`, "Tree00")), object("b", "Rock00")];
  const all = mapElementList(many, {}) as { found: number; names: { unit: string; count: number; example: string }[] };
  assert.equal(all.found, 41);
  assert.deepEqual(all.names.map(({ unit, count }) => [unit, count]), [["Rock00", 1], ["Tree00", 40]]);
  const rocks = mapElementList(many, { search: "rock" }) as { elements: { id: string; position: number[] }[] };
  assert.deepEqual(rocks.elements.map(({ id, position }) => [id, position[0]]), [["b", 1.2]]);
  assert.equal((mapElementList(many, { kind: "NPC" }) as { found: number }).found, 0);
});

test("a name the game wrote in Japanese never reaches the AI: the class is given instead", () => {
  const named = { ...object("n", "Cannon00"), label: "テスト用の名前", className: "CannonBarrel" };
  const { elements } = mapElementList([named], {}) as { elements: { name: string }[] };
  assert.equal(elements[0]?.name, "CannonBarrel");
  assert.equal((mapElementList([named], { search: "テスト" }) as { found: number }).found, 0);
  assert.doesNotMatch(JSON.stringify(mapElementList(Array.from({ length: 60 }, (_, at) => ({ ...named, id: `n${at}` })), {})), /テスト/);
  assert.equal(elementPicture("n", named, null, null).name, "Cannon00");
});

test("only elements that View shows can be captured; one captured without what it needs says so", () => {
  const target = object("t", "Target00");
  const cannon = object("c", "Cannon00", { links: [{ name: "Next", targetId: "t", targetKind: "object", targetUnit: "Target00", targetClass: "", targetLabel: "", targetLinks: [] } as unknown as SceneObject["links"][number]] });
  assert.throws(() => elementsOfIds([cannon], ["t"]), /has no element t/);
  assert.throws(() => elementsOfIds([cannon], []), /at least one/);
  const byId = new Map([cannon, target].map((entry) => [entry.id, entry]));
  const [alone] = captureAssets([cannon], byId, "LakeLevelStage", 1, "now", false);
  const [whole] = captureAssets([cannon], byId, "LakeLevelStage", 1, "now", true);
  assert.ok(alone !== undefined && whole !== undefined);
  assert.match(JSON.stringify(capturedCard(alone, 1)), /Captured alone/);
  assert.doesNotMatch(JSON.stringify(capturedCard(whole, 1)), /Captured alone/);
  // Its card's picture, as an MCP image.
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
