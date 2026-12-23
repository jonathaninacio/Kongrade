/**
 * The words of Kongrade Patcher's window, in one place.
 */

export const text = {
  appName: "Kongrade Patcher",
  game: "game",
  recomp: "recomp",
  unknownVersion: "?",
  gameOpen: "game open",
  gameClosed: "game closed",
  noInstallFolder: "no recomp folder: choose it in Parameters",
  /** At the start, when no game files are found. */
  noGameFiles: {
    title: "No game files found",
    message:
      "Kongrade Patcher needs the game's install folder (the recomp's) to work: no game files were found. Choose the recomp's install folder in Parameters, at Install folder.",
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
  /** What each tag of a card means (its tooltip). */
  tips: {
    mandatory:
      "Mandatory: this mod comes with Kongrade Patcher and is always installed, first of its map's chain. It adds the exit tunnel at the bottom of the game map. It cannot be moved or removed.",
    risky:
      "Risky: this mod changes what the game already has (its maps' own objects, its data lists), not only what it adds. It can break the game's progression. Kongrade Patcher installs one only when the risky mode is on (Parameters, About), except its mandatory one.",
    noStack:
      "No stack: this risky mod has no tunnel OUT, so no sublayer mod can go under it. Kongrade Patcher refuses to install a sublayer mod that comes after it.",
    strata:
      "Strata: how many layers of the map this mod adds, one under the other. They stay together as one block of the chain.",
    installed: "Installed: this version of the mod is in your game files, as it is here.",
    update: "Update: your game has an older or different version of this mod. Install puts this one in its place.",
    notInstalled: "Not installed: this mod is on the list but not in your game files yet. Install puts it there.",
  },
  /** Above the chains, always shown: an install is long. */
  installNotice: {
    title: "Disclaimer",
    message:
      "To install, Kongrade Patcher rebuilds the game maps entirely from the recipes in the mods. This can take a while: this is normal during an install, there is nothing to worry about. A message tells you when the install is over.",
  },
  /** Import mod: what the mod chosen changes, before it is added. */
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
    /** Counted one by one; nothing to count: null. */
    contents: (land: number, objects: number, bananas: number, characters: number): string => {
      const parts = ([[land, "piece of land", "pieces of land"], [objects, "object", "objects"], [bananas, "banana", "bananas"], [characters, "character", "characters"]] as const)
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
    `"${name}" is taken off the list and its copy in Kongrade Patcher goes to the recycle bin. The game keeps it until the next Install.`,
  removeConfirm: "Remove",
  cancel: "Cancel",
  grip: "Drag to change the order",
  locked: "The modatory mod stays first",
  refusedTitle: "Kongrade Patcher can't do that",
  installingTitle: "Installing…",
  installing: "The mods are applied to your game files. This can take several minutes.",
  /** A time in words: "41 s", "2 min 41 s", "1 h 3 min". */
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
  /** While a mod builds its voxel pieces, the long part of an install: the bar moves piece by piece. */
  progressPiece: (name: string, index: number, count: number, piece: number, pieces: number): string =>
    `Applying "${name}" (${index + 1} of ${count}): building piece ${piece + 1} of ${pieces}…`,
  progressCompress: (done: number, count: number): string => `Compressing the game files (${done} of ${count})…`,
  progressWrite: (count: number): string => `Writing ${count} files into the mods folder…`,
  installDone: (count: number): string => `Installed: ${count} mod${count === 1 ? "" : "s"}.`,
  installFailed: "Install stopped: nothing was changed.",
  installedReport: (names: readonly string[], files: number): string => `${names.join(", ")}: ${files.toLocaleString("en-US")} game files written into your mod folder.`,
  startGame: "Start the game to play them.",
  setAside: (folder: string): string => `Your former mods folder was set aside: "${folder}".`,
  recompFolder: "Recomp install folder",
  /** The risky mode only: the mandatory mod deactivated (left out of the install), or activated again. */
  leftOut: {
    badge: "Deactivated",
    tip: "Deactivated: the risky mode keeps this mandatory mod out of the install. Without its exit tunnel, the sublayer mods cannot be installed.",
    active: "Active",
    leaveTip: "Untick to deactivate the mandatory mod: it is not installed until you tick it again",
    title: "Deactivate the mandatory mod?",
    message: (name: string): string =>
      `"${name}" will not be installed: its exit tunnel at the bottom of the game map is gone at the next Install, and the sublayer mods cannot be installed without it.`,
    confirm: "Deactivate",
    putBackTip: "Tick to activate the mandatory mod again: it is installed at the next Install",
  },
  /** At the start, and at Install, while the disclaimer is not accepted. */
  readFirst: {
    title: "Read the disclaimer first",
    message: 'Before you install mods, read the disclaimer in Parameters (the gear, top right) and click "I have read and I accept". Until then, Kongrade Patcher installs nothing.',
    open: "Read the disclaimer",
    later: "Later",
  },
  /** The risky mode, at the end of About (as the editor's). */
  riskyMode: {
    zone: "Risky mode",
    mode: "Turn on the risky mode?",
    help: "This mode lets Kongrade Patcher import and install risky mods (other than its mandatory one): they change what the game already has and can break the game's progression.",
    sure: "Are you sure?",
    sureText: "Risky mods change what the game already has. They can break the game's progression and your saves. Your saves are copied before each install (Parameters, Saves).",
    yes: "Yes",
  },
  /** Parameters' table of contents. */
  topics: { disclaimer: "Disclaimer", saves: "Saves", install: "Install folder", about: "About" },
  /** Parameters, Saves: the copies of the game's saves (patcher/saveCopies.ts). */
  saves: {
    title: "Copies of your saves",
    intro: "Kongrade Patcher copies the game's saves before each install, and Kongrade Editor before each test in game. The ten latest copies are kept, and the very first one, made before your first mod. If something goes wrong, close the game and put a copy back.",
    none: "No copy yet: the first one is made at your first install.",
    first: "First copy, before your first mod",
    reason: { install: "Before an install", testInGame: "Before a test in game", restore: "Before a restore" },
    restore: "Restore",
    restoreTitle: "Put these saves back?",
    restoreMessage: (when: string): string => `Your saves become the ones copied on ${when}. Your saves as they are now are copied first, so you can come back to them.`,
    restoredTitle: "Saves put back",
    restored: (when: string): string => `Your saves are the ones copied on ${when}. Your former saves are the latest copy.`,
  },
  disclaimer: {
    title: "Before you install mods",
    risks: [
      "Mods change what the game loads: Kongrade Patcher writes changed game files into the recomp's mods folder. Mods are made by players: the game's developers do not make, test or support them.",
      "A mod can make the game crash, show things wrongly, or block your progression. A risky mod changes what the game already has, and can break the game's progression.",
      "A mod can damage your saves: a save made with a mod may not load, or not as before, once the mod is removed or updated.",
      "An update of the game or of the recomp can stop a mod from working.",
      "You install mods at your own risk.",
    ],
    adviceTitle: "Your saves are copied before each install",
    advice: "Kongrade Patcher copies the recomp's save folder before each install: the ten latest copies, and the very first one. If something goes wrong, put one back in Parameters, Saves.",
    saveFolder: (folder: string): string => `Your saves: ${folder}`,
    accept: "I have read and I accept",
    accepted: "You have read and accepted this disclaimer: Kongrade Patcher can install mods.",
    acceptFirst: "Until you click it, Kongrade Patcher installs nothing.",
    noSaveFolder: "Your saves are in the folder profile\\save of the recomp's install folder (choose it in Install folder).",
  },
  noFolder: "None found yet.",
  choose: "Choose…",
  problem: "Problem",
} as const;
