/** The files of sessions of the editor: written, read back, and refused when something is wrong. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type EditorSession, sessionText } from "../../editor/viewer/document/editorSession.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { readSession } from "../../editor/viewer/document/read/readSession.ts";
import { bareSublayer, withItsFloorBoxes } from "../support/exportedMods.ts";

describe("editor sessions", () => {
  const session: EditorSession = {
    view: { map: { stage: "RaceLevelStage", key: "Race", scenario: 3, sublayer: null }, camera: { position: [300, 300, 300], target: [0, 0, 0] } },
    create: {
      document: withItsFloorBoxes(withPlacement(bareSublayer(), {
        assetKey: "a|1|x|t|0",
        label: "Rock",
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      })),
      camera: { position: [0, 0, 400], target: [0, 0, 0] },
    },
  };

  it("writes and reads a session back unchanged", () => {
    assert.deepEqual(readSession(sessionText(session)), session);
  });

  it("writes the format bnz-editor-session, and still reads a session saved as dkb-editor-session", () => {
    assert.match(sessionText(session), /"format": "bnz-editor-session"/);
    assert.deepEqual(readSession(sessionText(session).replace('"bnz-editor-session"', '"dkb-editor-session"')), session);
  });

  it("reads an empty session (nothing loaded, no mod)", () => {
    const empty: EditorSession = { view: { map: null, camera: null }, create: { document: null, camera: null } };
    assert.deepEqual(readSession(sessionText(empty)), empty);
  });

  it("takes out of a stranger's session the characters that hide or deceive, written as they are or as \\u codes", () => {
    const named = (name: string): string => sessionText(session).replace('"label": "Rock"', () => `"label": ${name}`);
    for (const name of ['"Ro\\u202eck\\u0007"', '"Ro\u202eck"', '"Ro\\bck\u{e0041}"']) {
      assert.equal(readSession(named(name)).create.document?.placements.find((placement) => placement.assetKey === "a|1|x|t|0")?.label, "Rock", name);
    }
  });

  it("refuses files that are not sessions, or of another version, or with faulty fields", () => {
    assert.throws(() => readSession("not json"), /not JSON/);
    assert.throws(() => readSession(JSON.stringify({ format: "bnzon" })), /not a session/);
    assert.throws(() => readSession(sessionText(session).replace('"formatVersion": 1', '"formatVersion": 2')), /version 2/);
    assert.throws(() => readSession(sessionText(session).replace('"RaceLevelStage"', '"../x"')), /view\.map\.stage/);
    assert.throws(() => readSession(sessionText(session).replace('"kind": "sublayer"', '"kind": "tower"')), /create\.document\.kind/);
  });
});
