/**
 * What the characters of a mod say.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BALLOON_LINE_LENGTH } from "../../core/bnzon/balloonLength.ts";
import type { CatalogueAsset } from "../../editor/viewer/catalogue/capturedAsset.ts";
import type { ModDocument } from "../../editor/viewer/document/modDocument.ts";
import { withSwitch } from "../../editor/viewer/document/modSwitches.ts";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { readModDocument } from "../../editor/viewer/document/read/readModDocument.ts";
import { withDialogueKind } from "../../editor/viewer/texts/dialogue/changeDialogueKind.ts";
import { dialogueOwner, withTextsImported } from "../../editor/viewer/texts/dialogue/dialogueInTextsFile.ts";
import { dialogueKindOfAsset, dialogueOffer } from "../../editor/viewer/texts/dialogue/dialogueKinds.ts";
import { BALLOON_SHAPE, balloonLines, balloonText } from "../../editor/viewer/texts/dialogue/dialogueLines.ts";
import { newDialogue, type NpcDialogue, withGivenBananaName, withLineText, withoutTexts } from "../../editor/viewer/texts/dialogue/npcDialogue.ts";
import { readDialogue } from "../../editor/viewer/texts/dialogue/readDialogue.ts";
import { readTextsFile } from "../../editor/viewer/texts/textsFile/readTextsFile.ts";
import { textsFileExport } from "../../editor/viewer/texts/textsFile/textsFileExport.ts";
import { fitsShape } from "../../editor/viewer/texts/textShape.ts";
import { asSaved } from "../support/asSaved.ts";
import { capturedElement } from "../support/capturedElement.ts";

const FIRST_LINK = { name: "NewSwitchEventChangeSave", targetId: "451b348f", targetUnit: "StageSwitchSave" };
const SECOND_LINK = { name: "NewSwitchEventChange2Save", targetId: "1605a17c", targetUnit: "StageSwitchSave" };

const CONVERSATION: NpcDialogue = {
  kind: "conversation",
  lines: [
    { key: "TalkMessage", texts: { USen: "Hello.", EUfr: "Salut." }, switch: null },
    { key: "TalkMessage_SwitchOn", texts: {}, switch: null },
  ],
};

/** The card of a character that talks with this event file of the game. */
function characterCard(unitName: string, eventFile: string): Pick<CatalogueAsset, "element" | "leftOutLinks"> {
  return { element: capturedElement({ unitName, className: unitName, fields: { EventFileParamPath: eventFile } }) };
}

function kindsOf(unitName: string, eventFile: string, documentKind: ModDocument["kind"] = "sublayer"): readonly string[] | undefined {
  return dialogueOffer(characterCard(unitName, eventFile), documentKind)?.kinds;
}

describe("the kinds of dialogue", () => {
  it("the event file of a character says how it talks", () => {
    const kindOf = (eventFile: string): string | null => dialogueKindOfAsset(characterCard("Npc2AnimalTalkerZebra", eventFile));
    assert.equal(kindOf("SimpleBalloon_Balloon"), "balloon");
    assert.equal(kindOf("SimpleBalloon_2Balloon"), "balloon2");
    assert.equal(kindOf("SimpleBalloon_3Balloon"), "balloon3");
    assert.equal(kindOf("SimpleLookCameraTalk_LookCameraTalk"), "conversation");
    assert.equal(kindOf("SimpleTalkChoice3"), null);
    assert.equal(dialogueKindOfAsset(characterCard("Rock", "SimpleBalloon_Balloon")), null, "not a character");
  });

  it("a character can take one balloon, a conversation, a scene or a banana, and only keeps its own two or three balloons", () => {
    assert.deepEqual(kindsOf("Npc2AnimalTalkerZebra", "SimpleBalloon_Balloon"), ["balloon", "conversation", "scene", "banana"]);
    assert.deepEqual(kindsOf("Npc2AnimalTalkerZebra", "SimpleBalloon_2Balloon"), ["balloon2", "balloon", "conversation", "scene", "banana"]);
    assert.deepEqual(
      kindsOf("Npc2AnimalTalkerZebra", "SimpleBalloon_Balloon", "gameLayer"),
      ["balloon", "conversation", "scene"],
      "a game layer has no more bananas",
    );
  });

  it("the Grumpy of the building sites plays its own dialogue, and the one that talks does not", () => {
    assert.deepEqual(kindsOf("Npc2KongConstructionBossKong", "SimpleBalloon_Balloon"), ["balloon", "conversation"]);
    assert.deepEqual(kindsOf("Npc2KongConstructionBossKongSound", "SimpleBalloon_Balloon"), ["balloon", "conversation"]);
    assert.deepEqual(kindsOf("Npc2KongTalkerBossKong", "SimpleBalloon_Balloon"), ["balloon", "conversation", "scene", "banana"]);
  });

  it("a character that talks in a way of its own can only give a banana", () => {
    const cranky = characterCard("Npc2KongTalkerCrankyKong", "CrankyKong_Talk");
    assert.deepEqual(dialogueOffer(cranky, "sublayer"), { own: null, kinds: ["banana"] });
    assert.equal(dialogueOffer(cranky, "gameLayer"), null);
  });
});

describe("the lines of a dialogue", () => {
  it("a copy says what the character says in the game, and listens to the same saved switches", () => {
    const english = { TalkBalloon: "A big, flying dirt pile", TalkBalloon_SwitchLow: "Welcome back!", TalkBalloon_SwitchHigh: "Welcome back!" };
    const otherLink = { name: "LinkAddDemoRegister", targetId: "b0b9", targetUnit: "DemoRegister" };
    const { lines } = newDialogue("balloon2", { USen: english, EUfr: { TalkBalloon: "Un gros tas" } }, [FIRST_LINK, SECOND_LINK, otherLink]);
    assert.deepEqual(lines, [
      { key: "TalkBalloon", texts: { USen: "A big, flying dirt pile", EUfr: "Un gros tas" }, switch: null },
      { key: "TalkBalloon_SwitchLow", texts: { USen: "Welcome back!" }, switch: { kind: "game", id: "451b348f" } },
      { key: "TalkBalloon_SwitchHigh", texts: { USen: "Welcome back!" }, switch: { kind: "game", id: "1605a17c" } },
    ]);
  });

  it("a switch that belongs to its map is left out", () => {
    const { lines } = newDialogue("balloon", {}, [{ name: "NewSwitchEventChange", targetId: "x", targetUnit: "StageSwitch" }]);
    assert.equal(lines[1]?.switch, null);
  });

  it("a text changes in one language, and an empty one is taken away", () => {
    const greeting = withLineText(newDialogue("balloon", { USen: { TalkBalloon: "Hi" } }, []), "TalkBalloon", "EUfr", "Salut");
    assert.deepEqual(greeting.lines[0]?.texts, { USen: "Hi", EUfr: "Salut" });
    assert.deepEqual(withLineText(greeting, "TalkBalloon", "USen", "").lines[0]?.texts, { EUfr: "Salut" });
  });

  it("a balloon has two lines of the length of its language", () => {
    assert.deepEqual(balloonLines("one\ntwo\nthree"), ["one", "two three"]);
    assert.deepEqual(balloonLines("one"), ["one", ""]);
    assert.equal(balloonText("one", "two"), "one\ntwo");
    assert.equal(balloonText("", "two"), "two");
    assert.equal(balloonText("one", ""), "one");
    const longest = "x".repeat(BALLOON_LINE_LENGTH.USen);
    assert.ok(fitsShape(`${longest}[[0.3:0001]]\n${longest}`, "USen", BALLOON_SHAPE));
    assert.ok(!fitsShape(`${longest}x`, "USen", BALLOON_SHAPE));
    assert.ok(!fitsShape("a\nb\nc", "USen", BALLOON_SHAPE));
    assert.ok(!fitsShape(longest, "JPja", BALLOON_SHAPE));
  });
});

describe("a dialogue in another kind", () => {
  const balloon: NpcDialogue = {
    kind: "balloon",
    lines: [
      { key: "TalkBalloon", texts: { USen: "Hi there.", EUfr: "Salut." }, switch: null },
      { key: "TalkBalloon_SwitchOn", texts: { USen: "Thanks!" }, switch: { kind: "mod", id: "s1" } },
    ],
  };

  it("a line keeps its text and its switch", () => {
    const { dialogue, dropped } = withDialogueKind(balloon, "conversation");
    assert.equal(dropped, 0);
    assert.deepEqual(dialogue, {
      kind: "conversation",
      lines: [
        { key: "TalkMessage", texts: { USen: "Hi there.", EUfr: "Salut." }, switch: null },
        { key: "TalkMessage_SwitchOn", texts: { USen: "Thanks!" }, switch: { kind: "mod", id: "s1" } },
      ],
    });
    assert.equal(withDialogueKind(balloon, "balloon").dialogue, balloon, "the same kind changes nothing");
    const { lines } = withDialogueKind(balloon, "balloon2").dialogue;
    assert.deepEqual(lines.map(({ texts }) => texts), [{ USen: "Hi there.", EUfr: "Salut." }, {}, {}]);
  });

  it("a text that is too long for its new line is lost, and counted", () => {
    const longer = withLineText(withDialogueKind(balloon, "conversation").dialogue, "TalkMessage", "USen", "Page one.\n\nPage two.");
    const { dialogue, dropped } = withDialogueKind(longer, "balloon");
    assert.equal(dropped, 1);
    assert.deepEqual(dialogue.lines[0]?.texts, { EUfr: "Salut." });
  });

  it("the first line becomes the offer of a banana, and the name of the banana is lost on the way back", () => {
    const { dialogue: giver, dropped } = withDialogueKind(CONVERSATION, "banana");
    assert.equal(dropped, 0);
    assert.deepEqual(giver, {
      kind: "banana",
      bananaName: {},
      lines: [
        { key: "BananaOffer", texts: { USen: "Hello.", EUfr: "Salut." }, switch: null },
        { key: "BananaGiving", texts: {}, switch: null },
        { key: "BananaAlreadyGiven", texts: {}, switch: null },
      ],
    });
    assert.deepEqual(withDialogueKind(balloon, "banana").dialogue.lines[0]?.texts, { USen: "Hi there.", EUfr: "Salut." });

    const named = withGivenBananaName(withGivenBananaName(giver, "USen", "Golden one"), "EUfr", "La doree");
    assert.deepEqual(named.bananaName, { USen: "Golden one", EUfr: "La doree" });
    assert.deepEqual(withoutTexts(named).bananaName, {});
    const back = withDialogueKind(named, "conversation");
    assert.equal(back.dropped, 2);
    assert.deepEqual(back.dialogue, CONVERSATION);
  });
});

describe("a dialogue that is saved", () => {
  it("comes back from a session as it was", () => {
    const threeBalloons = newDialogue("balloon3", { USen: { TalkBalloon_BreakOn: "Ouch" } }, [SECOND_LINK]);
    assert.deepEqual(readDialogue(asSaved(threeBalloons), "d"), threeBalloons);
    assert.deepEqual(readDialogue(asSaved(CONVERSATION), "d"), CONVERSATION);
    assert.throws(() => readDialogue({ kind: "gift", lines: [] }, "d"), /d\.kind must be one of balloon, .*, conversation, scene, banana/);
  });

  it("goes to the file of texts with the name of its banana, and comes back", () => {
    const giver = withGivenBananaName(
      withLineText(withDialogueKind(CONVERSATION, "banana").dialogue, "BananaGiving", "USen", "Here it is!"),
      "USen",
      "Golden one",
    );
    const file = textsFileExport(dialogueOwner("n1", "Zebra", giver), "USen");
    assert.match(file, /---- BananaOffer /);
    assert.match(file, /---- BananaName /);
    const { dialogue } = withTextsImported(withoutTexts(giver), readTextsFile(file).get("n1"));
    assert.deepEqual(dialogue.bananaName, { USen: "Golden one" });
    assert.equal(dialogue.lines[1]?.texts.USen, "Here it is!");
  });

  it("is kept in its element, beside the switches of the mod", () => {
    const first = withSwitch(newSublayer(), "  Door opened  ");
    const { document } = withSwitch(first.document, "");
    assert.deepEqual(document.switches, [
      { id: "s1", name: "Door opened", saved: true },
      { id: "s2", name: "s2", saved: true },
    ]);
    const giver = withDialogueKind(CONVERSATION, "banana").dialogue;
    const mod = withPlacement(document, { assetKey: "npc", label: "Zebra", position: [1, 2, 3], rotation: [0, 0, 0], scale: [1, 1, 1], dialogue: giver });
    assert.deepEqual(readModDocument(asSaved(mod), "document"), mod);
  });

  it("a mod saved without switches has none", () => {
    const { switches: _switches, ...old } = newSublayer();
    assert.deepEqual(readModDocument(asSaved(old), "document").switches, []);
  });
});
