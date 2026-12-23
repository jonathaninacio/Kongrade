import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classWords, explainGameSwitch } from "../../editor/viewer/gameSwitchExplanation.ts";
import { readDialogue, withoutTexts, type NpcDialogue } from "../../editor/viewer/npcDialogue.ts";
import { newGameLayer, withPlacement, withPlacementDialogue, type ModDocument } from "../../editor/viewer/modDocument.ts";

describe("the explanation of a game's saved switch", () => {
  it("reads class names as words", () => {
    assert.equal(classWords("SinkholeGenerator"), "sinkhole generator");
    assert.equal(classWords("Npc2AnimalTalkerZebra"), "npc 2 animal talker zebra");
    assert.equal(classWords("NPCTalker"), "npc talker");
  });

  it("says what turns it on and what reads it, with the start of its Id, in English only", () => {
    const explained = explainGameSwitch("1605a17c-aec9-4f4f-8cb4-117be6754083", ["SinkholeGenerator"], ["Npc2AnimalTalkerZebra", "DoorOneWay"]);
    assert.equal(explained, "Saved switch, turned on by sinkhole generator, read by npc 2 animal talker zebra and door one way (1605a17c)");
    assert.doesNotMatch(explained, /[぀-ヿ一-鿿]/);
  });

  it("shortens long lists and says when nothing is known", () => {
    assert.equal(explainGameSwitch("abcdef0123", [], ["A", "B", "C", "D"]), "Saved switch, read by a, b and 2 more (abcdef01)");
    assert.equal(explainGameSwitch("abcdef0123", [], []), "Saved switch, of the game (abcdef01)");
  });

  it("keeps only the Id of a game switch in a session (an older session's comment is read, then left out)", () => {
    const dialogue = readDialogue(
      { kind: "balloon", lines: [{ key: "TalkBalloon", texts: {} }, { key: "TalkBalloon_SwitchOn", texts: {}, switch: { kind: "game", id: "1605a17c", label: "テスト用スイッチ" } }] },
      "dialogue",
    );
    const line = dialogue.lines.find((candidate) => candidate.switch !== null);
    assert.deepEqual(line?.switch, { kind: "game", id: "1605a17c" });
    assert.equal(JSON.stringify(dialogue).includes("テスト"), false);
  });

  it("clears every line of the selected NPC only, and keeps its switches and the other NPCs' lines", () => {
    const dialogue: NpcDialogue = {
      kind: "balloon",
      lines: [
        { key: "TalkBalloon", texts: { USen: "Hello", JPja: "x" }, switch: null },
        { key: "TalkBalloon_SwitchOn", texts: { USen: "Bye" }, switch: { kind: "mod", id: "s1" } },
      ],
    };
    assert.deepEqual(withoutTexts(dialogue).lines.map((line) => [line.texts, line.switch]), [
      [{}, null],
      [{}, { kind: "mod", id: "s1" }],
    ]);
    let document: ModDocument = newGameLayer("RaceLevelStage", 3, null);
    const copy = { assetKey: "npc", label: "npc", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] } as const;
    document = withPlacement(withPlacement(document, copy), copy);
    document = withPlacementDialogue(withPlacementDialogue(document, "p1", dialogue), "p2", dialogue);
    // What "Clear all dialogs" does to the selected NPC (p1): its own dialogue, emptied.
    const cleared = withPlacementDialogue(document, "p1", withoutTexts(dialogue));
    assert.deepEqual(cleared.placements[0]?.dialogue, withoutTexts(dialogue));
    assert.deepEqual(cleared.placements[1]?.dialogue, dialogue);
    assert.deepEqual(document.placements[0]?.dialogue, dialogue);
  });
});
