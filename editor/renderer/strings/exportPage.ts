/** The texts of the Export environment. */

import { shownNumber } from "../../../core/formats/numbers.ts";
import { counted } from "./counted.ts";
import { exportCheckLine } from "./exportChecks.ts";

export const exportTexts = {
  /** The Export page. */
  exportPage: {
    exportBnzmap: "Export bnzmap",
    exportBnzmapHelp: "Writes the mod in a .bnzmap file. You can share it, or install it with Kongrade Patcher.",
    details: "Details",
    patchText: "patch.bnzon",
    testInGame: {
      button: "Test in game",
      help: "Installs this mod alone and starts the game. Your other mods are put aside. They come back when you close the game. Your saves are not put aside: what you play is saved as usual.",
      idle: "Plays this mod in the game. Your other mods come back when you close it.",
      installing: (seconds: number, mod: string): string => `Installing for the test… ${seconds} s${mod === "" ? "" : ` (${mod})`}`,
      playing: "The game is open with this mod. Your other mods come back when you close the game. What you play is saved as usual.",
      restore: "Restore now",
      restoreHelp: "Puts your other mods back now. Use it when they did not come back by themselves. Close the game first.",
      restored: "Your mods folder is back as it was.",
      failed: "The test in game did not start. Your mods folder is as it was.",
    },
    testInstall: {
      button: "Test install",
      help: "Checks that Kongrade Patcher can install this mod. It does the whole install, but writes nothing in the game. It takes about half a minute. You can use the editor meanwhile.",
      idle: "Checks that Kongrade Patcher can install this mod. Nothing is written in the game.",
      running: (seconds: number, mod: string): string => `Installing in a test… ${seconds} s${mod === "" ? "" : ` (${mod})`}`,
      passed: (seconds: number, files: number): string => `Installed in a test: no error (${files} game files changed, ${shownNumber(seconds)} s).`,
      failed: (seconds: number): string =>
        `The test install failed${seconds > 0 ? ` (${shownNumber(seconds)} s)` : ""}: Kongrade Patcher would refuse the mod.`,
    },
    checks: {
      title: "Checks",
      running: "Checking the mod…",
      allGood: "No problem found.",
      error: "Error",
      warning: "Warning",
      line: exportCheckLine,
    },
    notYet: "Left out of the export",
    notYetHelp: "These parts of your mod will not be in the .bnzmap.",
    pending: {
      switches: (count: number): string =>
        `${counted(count, "NPC line")} that waits for a switch of the game. Choose a switch of the mod instead.`,
      dialogues: (count: number): string =>
        `${counted(count, "dialogue")} whose first text is empty in every language`,
      tunnels: (count: number): string => `${counted(count, "tunnel")} too many. A layer of the game has no tunnel IN, and one tunnel OUT at most.`,
      missing: (count: number): string => counted(count, "copy of an asset that is no longer in the catalogue", "copies of assets that are no longer in the catalogue"),
      cameras: (count: number): string =>
        `${counted(count, "script or NPC shows", "scripts or NPCs show")} a camera that is not chosen, or that was deleted. The view stays on DK.`,
    },
    /** Why the mod cannot be exported. `labels` names the elements to change. */
    blocked: {
      versions: (): string => "Choose the recomp's folder in Parameters. The .bnzmap must say which versions of the game and of the recomp it was made for.",
      details: (): string => "To export the mod, give it a name and an author, in Details.",
      bananaLines: (labels: readonly string[]): string =>
        `${labels.join(", ")}: ${labels.length === 1 ? "this NPC gives" : "these NPCs give"} a banana. Write ${labels.length === 1 ? "its" : "their"} three texts in at least one language, in the Dialogue tab.`,
      unknownCodes: (labels: readonly string[]): string =>
        `${labels.join(", ")}: a text holds a [[…]] mark that is not a code of the game. Take it out, or write it with single brackets.`,
      appearsThenDisappears: (labels: readonly string[]): string =>
        `${labels.join(", ")}: a script makes ${labels.length === 1 ? "this NPC" : "these NPCs"} appear and another makes ${labels.length === 1 ? "it" : "them"} disappear. The game cannot do that: an NPC that appears stays permanently. In Script, use "Replaces" with an NPC that is there from the start.`,
    },
    unnamed: "Unnamed mod",
    noMod: "Open a session, or make a mod in Create, to prepare its .bnzmap here.",
    noPreview: "No preview for this kind of file.",
    exported: (name: string): string => `Exported: ${name}`,
    preview: "Preview",
    noPreviewYet: "No preview yet. Kongrade Patcher shows it on the mod's card.",
    choosePreview: "Choose image…",
    choosePreviewHelp: "Choose a picture of your mod: PNG, JPEG or BMP. You then choose the part to keep. It is resized to 275 × 154.",
    removePreview: "Remove",
    cropTitle: "Crop the preview",
    cropHelp: "Drag the frame onto the part to keep. Drag its corner to make it larger or smaller. The picture is resized to 275 × 154.",
    cropCorner: "Drag to make the frame larger or smaller",
    cropConfirm: "Crop and resize",
    cropCancel: "Cancel",
  },
};
