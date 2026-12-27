/** The texts of the Dialogue tab, and of the names of bananas and checkpoints. */

import { counted } from "./counted.ts";

export const dialogueTexts = {
  dialogueTab: "Dialogue",
  dialogue: {
    export: "Export texts",
    exportHelp: "Writes the texts of this element to a text file, to translate them. The file has all the languages of the game. The missing texts are empty. A guide at the top explains how to fill them.",
    import: "Import texts",
    importHelp: "Reads a file made with Export texts. Its texts replace those of this element. The other elements and the switches do not change.",
    clearAll: "Clear all texts",
    clearAllHelp: "Empties every text of this element, in all languages. The switches of an NPC stay.",
    clearAllTitle: "Clear all texts?",
    clearAllMessage: (name: string): string => `Every text of ${name} is emptied, in all languages. An NPC's switches stay. This cannot be undone.`,
    clearAllConfirm: "Clear all",
    cleared: (name: string): string => `Texts of ${name} cleared.`,
    nameTab: "Name",
    nameTitle: "Name",
    names: {
      bananaName: {
        loading: "Reading the game's names of this banana…",
        help: "The name the game's banana collection shows for this banana.",
        lengthHelp: (limit: number, language: string): string =>
          `One line of up to ${limit} characters in ${language}. That is the length of the longest banana name of the game in this language.`,
      },
      checkpointName: {
        loading: "Reading the game's names of this checkpoint…",
        help: "The name the game's map shows for this checkpoint.",
        lengthHelp: (limit: number, language: string): string =>
          `One line of up to ${limit} characters in ${language}. That is the length of the longest checkpoint name of the game in this language.`,
      },
    },
    language: "Language",
    loading: "Reading the game's lines of this NPC…",
    kinds: {
      balloon: "One balloon over the NPC. Once its switch is on, the balloon says another line.",
      balloon2: "One balloon over the NPC. It says a second line once switch 1 is on, and a third one once switch 2 is on.",
      balloon3: "One balloon over the NPC. It says another line once DK has hit the NPC, and another one once its switch is on.",
      conversation: "DK talks to the NPC, who turns to the camera. The text shows on the screen, page by page. Once its switch is on, the NPC has another conversation.",
      scene: "DK talks to the NPC. The view then goes to a camera while the script plays. It comes back to DK afterwards.",
      banana: "DK talks to the NPC, who offers him a banana and gives it. Once DK has it, the NPC says another line. The game remembers that the banana was given.",
    },
    type: "Type",
    typeHelp: "How the NPC talks. A balloon shows over it when DK passes by. A conversation starts when DK talks to it. The lines to write below depend on the type.",
    kindNames: {
      balloon: "One balloon",
      balloon2: "Two balloons",
      balloon3: "Three balloons",
      conversation: "Conversation",
      scene: "Shows a scene",
      banana: "Gives a banana",
    },
    ownKind: (name: string): string => `${name} (its own)`,
    kindChanged: (name: string): string => `The NPC now talks by: ${name}.`,
    chooseType: "Choose a Type",
    kindDropped: (name: string, count: number): string =>
      `The NPC now talks by: ${name}. ${counted(count, "text did not fit and was left out", "texts did not fit and were left out")}.`,
    conversationEmpty: "What the NPC says. An empty line starts a new page.",
    conversationCount: (pages: number, most: number, longest: number, limit: number): string => `${pages}/${most} pages · ${longest}/${limit}`,
    conversationHelp: (pages: number, lines: number, limit: number, language: string): string =>
      `Up to ${pages} pages, with ${lines} lines on each. A line has up to ${limit} characters in ${language}. An empty line starts the next page. These are the limits of the longest conversation of the game.`,
    lines: {
      TalkBalloon: "At first",
      TalkBalloon_SwitchOn: "Once its switch is on",
      TalkBalloon_SwitchLow: "Once switch 1 is on",
      TalkBalloon_SwitchHigh: "Once switch 2 is on",
      TalkBalloon_BreakOn: "Break",
      TalkMessage: "When DK talks to it",
      TalkMessage_SwitchOn: "Once its switch is on",
      BananaOffer: "When DK talks to it",
      BananaGiving: "As it gives the banana",
      BananaAlreadyGiven: "Once DK has the banana",
    },
    scene: "Scene",
    plays: "Plays",
    playsNothing: "No script yet. In Script, make one that starts when this conversation ends. It plays while the camera shows.",
    showScriptHelp: "Opens it in the Script environment.",
    givenBanana: "Its banana",
    givenBananaHelp: "The banana that this NPC gives. You do not place it yourself: it comes with the NPC. Its name shows in the banana collection of the game.",
    onceHit: "Said once DK has hit this NPC.",
    saidBy: "Said when this script asks for it:",
    openScript: "Select this Script block (Action mode)",
    notSaidYet: "Not said yet: no script asks the NPC to say it.",
    addScript: "Add a Script",
    addScriptHelp: "Adds a script that makes the NPC say this line, and selects it. Then choose what starts it: a banana taken, a block broken, a conversation ended…",
    scriptAdded: (npc: string): string => `A new script makes ${npc} say its next line. Choose what starts it, in its Properties.`,
    noScriptAction: "No script can make the NPC say this line yet. Choose another Type to use it.",
    modSwitches: "The mod's switches",
    newSwitch: "New switch…",
    newSwitchTitle: "New switch of the mod",
    switchName: "Name of the switch",
    switchNameTaken: "Another switch has this name",
    empty: "Empty",
    overview: "All languages",
    filled: (count: number, total: number): string => `${count}/${total} languages`,
    missing: "Missing",
    line1: "Line 1",
    line2: "Line 2",
    count: (length: number, limit: number): string => `${length}/${limit}`,
    lengthHelp: (limit: number, language: string): string =>
      `2 lines at most, each of up to ${limit} characters in ${language}. That is the longest line in the balloons of the game in this language.`,
    tokensHelp: "The [[…]] marks are codes of the game, for colours, pauses and icons. Keep them as they are. They do not count as characters.",
    nothingToExport: "This element has no texts yet.",
    exported: (name: string): string => `The texts of ${name} were exported.`,
    imported: (count: number, refused: number): string =>
      (count === 1 ? "1 text was imported." : `${count} texts were imported.`) +
      (refused === 0
        ? ""
        : refused === 1
          ? " 1 text was left out: too many lines, a line too long, or a [[…]] mark that is not a code of the game."
          : ` ${refused} texts were left out: too many lines, a line too long, or a [[…]] mark that is not a code of the game.`),
  },
};
