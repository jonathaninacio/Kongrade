/** All the words that the window of Kongrade Patcher shows. */

export const text = {
  appName: "Kongrade Patcher",
  game: "game",
  recomp: "recomp",
  unknownVersion: "?",
  gameOpen: "game open",
  gameClosed: "game closed",
  noInstallFolder: "no recomp folder: choose it in Parameters",
  /** Said when the window opens. */
  noGameFiles: {
    title: "No game files found",
    message:
      "No game files were found. Kongrade Patcher needs the install folder of the recomp to work. Choose it in Parameters, at Install folder.",
  },
  importMod: "Import mod",
  install: "Install",
  parameters: "Parameters",
  close: "Close",
  ok: "OK",
  entryTube: "— entry tube of the game map",
  by: "by",
  mandatory: "Mandatory",
  risky: "Risky",
  noStack: "No stack",
  strata: (count: number): string => `${count} strata, one block`,
  installed: "Installed",
  notInstalled: "Not installed",
  update: (from: string | null, to: string | null): string => `Update: ${from === null ? "?" : `v${from}`} → ${to === null ? "?" : `v${to}`}`,
  noDescription: "No description.",
  releaseNotes: (version: string | null): string => (version === null ? "What's new" : `What's new in v${version}`),
  /** The tooltips of the tags of a card. */
  tips: {
    mandatory:
      "Mandatory: this mod comes with Kongrade Patcher and is always installed first. It adds the exit tunnel at the bottom of the game's map. The other mods need this tunnel. You cannot move or remove it.",
    risky:
      "Risky: this mod changes things that the game already has. It can break the progression of the game. To install a risky mod, turn on the risky mode in Parameters, About.",
    noStack:
      "No stack: this mod has no exit tunnel, so no other mod can go under it.",
    strata:
      "Strata: how many layers this mod adds, one under the other. They always stay together.",
    installed: "Installed: this version of the mod is in your game.",
    update: "Update: your game has an older or different version of this mod. Install puts this one in its place.",
    notInstalled: "Not installed: this mod is on the list, but not in your game yet. Click Install to put it there.",
  },
  /** The box that is always above the mods. */
  installNotice: {
    title: "Disclaimer",
    message:
      "To install the mods, Kongrade Patcher builds the maps of the game again. This can take a while. It is normal, and there is nothing to worry about. A message tells you when the install is over.",
  },
  /** The window that asks whether to add the chosen mod. */
  proposal: {
    addTitle: (name: string): string => `Add "${name}"?`,
    updateTitle: (name: string): string => `Update "${name}"?`,
    otherTitle: (name: string): string => `"${name}" is already in your list`,
    otherAuthor: "This file is the same mod, by another author.",
    otherHelp: "Replace: this file takes its place. Add a copy: both stay, this one below the other.",
    inList: "In your list",
    thisFile: "This file",
    mod: (version: string | null, author: string): string => `${version === null ? "" : `v${version}, `}by ${author}`,
    layers: "New layers",
    layersUnder: (count: number, map: string): string => `${count}, under ${map}`,
    noLayer: "None",
    gameLayers: "The game's own layers",
    unchanged: "Not changed",
    changed: (maps: readonly string[]): string => `Changed: ${maps.join(", ")}`,
    changedData: "Changed: the game's own lists",
    holds: "What it holds",
    /** Only names what there is at least one of. */
    contents: (land: number, objects: number, bananas: number, characters: number): string => {
      const parts = ([
        [land, "piece of land", "pieces of land"],
        [objects, "object", "objects"],
        [bananas, "banana", "bananas"],
        [characters, "character", "characters"],
      ] as const)
        .filter(([count]) => count > 0)
        .map(([count, one, many]) => `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`);
      return parts.length === 0 ? "Nothing new" : parts.join(", ");
    },
    madeFor: "Made for",
    versions: (game: string, recomp: string): string => `game ${game}, recomp ${recomp}`,
    sameVersions: "Same as yours",
    unknownVersions: "Yours are not known: choose the install folder in Parameters",
    otherVersion: (game: string | null, recomp: string | null): string =>
      `Different version: you have ${[game === null ? null : `game ${game}`, recomp === null ? null : `recomp ${recomp}`].filter((part) => part !== null).join(" and ")}. It may not work.`,
    add: "Add",
    update: "Update",
    replace: "Replace",
    copy: "Add a copy",
  },
  endOfChain: "End of the chain: closed exit tunnel",
  empty: "Import a mod (.bnzmap) to start.",
  remove: "Remove this mod",
  removeTitle: "Remove the mod?",
  removeMessage: (name: string): string =>
    `"${name}" is taken off the list. Its file in Kongrade Patcher goes to the recycle bin. The mod stays in the game until the next Install.`,
  removeConfirm: "Remove",
  cancel: "Cancel",
  grip: "Drag to change the order",
  locked: "The modatory mod stays first",
  refusedTitle: "Kongrade Patcher can't do that",
  installingTitle: "Installing…",
  installing: "The mods are applied to your game files. This can take several minutes.",
  /** Gives "41 s", "2 min 41 s" or "1 h 3 min". */
  duration: (seconds: number): string => {
    const whole = Math.max(0, Math.round(seconds));
    const minutes = Math.floor(whole / 60);
    if (minutes === 0) {
      return `${whole} s`;
    }
    return minutes < 60 ? `${minutes} min ${whole % 60} s` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  },
  installedTitle: (duration: string): string => `Installed in ${duration}`,
  progressMod: (name: string, index: number, count: number): string => `Applying "${name}" (${index + 1} of ${count})…`,
  /** Building the ground is the longest part of an install. */
  progressPiece: (name: string, index: number, count: number, piece: number, pieces: number): string =>
    `Applying "${name}" (${index + 1} of ${count}): building piece ${piece + 1} of ${pieces}…`,
  progressCompress: (done: number, count: number): string => `Compressing the game files (${done} of ${count})…`,
  progressWrite: (count: number): string => `Writing ${count} files into the mods folder…`,
  installDone: (count: number): string => `Installed: ${count} mod${count === 1 ? "" : "s"}.`,
  installFailed: "Install stopped: nothing was changed.",
  installedReport: (names: readonly string[], files: number): string =>
    `${names.join(", ")}: ${files.toLocaleString("en-US")} game files written into your mod folder.`,
  startGame: "Start the game to play them.",
  setAside: (folder: string): string => `Your former mods folder was set aside: "${folder}".`,
  recompFolder: "Recomp install folder",
  /** The checkbox "Active" of the mandatory mod, in the risky mode. */
  leftOut: {
    badge: "Deactivated",
    tip: "Deactivated: this mandatory mod will not be installed. Without its exit tunnel, the sublayer mods cannot be installed either.",
    active: "Active",
    leaveTip: "Untick to deactivate the mandatory mod. It is not installed until you tick it again.",
    title: "Deactivate the mandatory mod?",
    message: (name: string): string =>
      `"${name}" will not be installed any more. At the next Install, its exit tunnel leaves the bottom of the game's map. Without this tunnel, the sublayer mods cannot be installed.`,
    confirm: "Deactivate",
    putBackTip: "Tick to activate the mandatory mod again. The next Install puts it back.",
  },
  /** Said when the window opens and at Install, until the user accepts the disclaimer. */
  readFirst: {
    title: "Read the disclaimer first",
    message: 'Before you install mods, read the disclaimer in Parameters, then click "I have read and I accept". Until then, Kongrade Patcher installs nothing.',
    open: "Read the disclaimer",
    later: "Later",
  },
  /** The red box at the end of About. */
  riskyMode: {
    zone: "Risky mode",
    mode: "Turn on the risky mode?",
    help: "This mode lets you import and install risky mods. These mods change things that the game already has. They can break the progression of the game.",
    sure: "Are you sure?",
    sureText: "Risky mods change things that the game already has. They can break the progression of the game and your saves. Your saves are copied before each install. The copies are in Parameters, Saves.",
    yes: "Yes",
  },
  /** The topics of Parameters. */
  topics: { disclaimer: "Disclaimer", saves: "Saves", install: "Install folder", about: "About" },
  /** The page "Saves" of Parameters. */
  saves: {
    title: "Copies of your saves",
    intro: "Kongrade Patcher copies your saves before each install. Kongrade Editor copies them before each test in game. The ten latest copies are kept, and also the very first one, from before your first mod. If something goes wrong, close the game and put a copy back.",
    none: "No copy yet: the first one is made at your first install.",
    first: "First copy, before your first mod",
    reason: { install: "Before an install", testInGame: "Before a test in game", restore: "Before a restore" },
    restore: "Restore",
    restoreTitle: "Put these saves back?",
    restoreMessage: (when: string): string =>
      `Your saves will be as they were on ${when}. Your saves of today are copied first, so you can come back to them.`,
    restoredTitle: "Saves put back",
    restored: (when: string): string => `Your saves are the ones copied on ${when}. Your former saves are the latest copy.`,
  },
  disclaimer: {
    title: "Before you install mods",
    risks: [
      "Mods change what the game loads. Kongrade Patcher writes changed files of the game into the mods folder of the recomp. Mods are made by players. The developers of the game do not make, test or support them.",
      "A mod can make the game crash, show things wrongly or block your progression. A risky mod is more likely to do so, because it changes things that the game already has.",
      "A mod can damage your saves. When you remove or update a mod, a save made with it may not load, or may be different.",
      "An update of the game or of the recomp can stop a mod from working.",
      "You install mods at your own risk.",
    ],
    adviceTitle: "Your saves are copied before each install",
    advice: "Kongrade Patcher copies your saves before each install. It keeps the ten latest copies, and the very first one. If something goes wrong, put one back in Parameters, Saves.",
    saveFolder: (folder: string): string => `Your saves: ${folder}`,
    accept: "I have read and I accept",
    accepted: "You have read and accepted this disclaimer: Kongrade Patcher can install mods.",
    acceptFirst: "Until you click it, Kongrade Patcher installs nothing.",
    noSaveFolder: "Your saves are in the install folder of the recomp, in profile\\save. Choose this install folder in Parameters, at Install folder.",
  },
  noFolder: "None found yet.",
  choose: "Choose…",
  problem: "Problem",
} as const;
