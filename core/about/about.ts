/**
 * What "About" shows, the same in both apps: the version of the apps, of the recomp and of the game, then the page of
 * the project.
 * The main programs and the windows read this file, so it needs neither the page nor Node.
 */

/** The page of the project. About opens this address in the browser of the user, and it can open no other one. */
export const PROJECT_PAGE = "https://github.com/jonathaninacio/Kongrade";

/** Null: the version is not known. */
export interface AboutInfo {
  readonly appVersion: string;
  readonly recompVersion: string | null;
  readonly gameVersion: string | null;
}

/** A line of About: a name and a value. */
export interface AboutRow {
  readonly label: string;
  readonly value: string;
}

export const ABOUT_WORDS = {
  editor: "Kongrade Editor",
  patcher: "Kongrade Patcher",
  recompVersion: "Recomp (in use now)",
  gameVersion: "Game",
  unknown: "Unknown",
  projectPage: "Project page",
} as const;

/** The lines of About, in their order. */
export function aboutRows(about: AboutInfo): readonly AboutRow[] {
  return [
    { label: ABOUT_WORDS.editor, value: about.appVersion },
    { label: ABOUT_WORDS.patcher, value: about.appVersion },
    { label: ABOUT_WORDS.recompVersion, value: about.recompVersion ?? ABOUT_WORDS.unknown },
    { label: ABOUT_WORDS.gameVersion, value: about.gameVersion ?? ABOUT_WORDS.unknown },
  ];
}
