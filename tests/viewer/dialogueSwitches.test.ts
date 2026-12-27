/** The switches of a dialogue: what a session keeps of them, and what stays when the lines are cleared. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ModDocument } from "../../editor/viewer/document/modDocument.ts";
import { newGameLayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { withPlacementDialogue } from "../../editor/viewer/document/placementSettings.ts";
import { type NpcDialogue, withoutTexts } from "../../editor/viewer/texts/dialogue/npcDialogue.ts";
import { readDialogue } from "../../editor/viewer/texts/dialogue/readDialogue.ts";

describe("the switches of a dialogue", () => {
  it("keeps only the Id of a game switch in a session (an older session's comment is read, then left out)", () => {
    const dialogue = readDialogue(
      {
        kind: "balloon",
        lines: [
          { key: "TalkBalloon", texts: {} },
          { key: "TalkBalloon_SwitchOn", texts: {}, switch: { kind: "game", id: "1605a17c", label: "テスト用スイッチ" } },
        ],
      },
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
    // "Clear all dialogs" gives the selected character (p1) a dialogue of its own, which is empty.
    const cleared = withPlacementDialogue(document, "p1", withoutTexts(dialogue));
    assert.deepEqual(cleared.placements[0]?.dialogue, withoutTexts(dialogue));
    assert.deepEqual(cleared.placements[1]?.dialogue, dialogue);
    assert.deepEqual(document.placements[0]?.dialogue, dialogue);
  });
});
