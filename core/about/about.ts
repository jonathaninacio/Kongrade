/**
 * What About shows, always the same in Kongrade Editor and Kongrade Patcher: the two apps' version (one project, one version: its package.json, read by
 * core/about/suiteVersion.ts), the recomp's and the game's, then the project's page. Each window draws these
 * rows with ui/aboutTable.ts. No DOM and no Node here: both the main processes and the windows read it.
 */

/** The project's page. About opens this address and no other, in the user's browser: the window never gives one. */
export const PROJECT_PAGE = "https://github.com/jonathaninacio/Kongrade";

/** The versions shown in About; null when not known (no recomp folder, or its record does not say). */
export interface AboutInfo {
  readonly appVersion: string;
  readonly recompVersion: string | null;
  readonly gameVersion: string | null;
}

/** One line of About: its name, its value. */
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

/** About's lines, in order. */
export function aboutRows(about: AboutInfo): readonly AboutRow[] {
  return [
    { label: ABOUT_WORDS.editor, value: about.appVersion },
    { label: ABOUT_WORDS.patcher, value: about.appVersion },
    { label: ABOUT_WORDS.recompVersion, value: about.recompVersion ?? ABOUT_WORDS.unknown },
    { label: ABOUT_WORDS.gameVersion, value: about.gameVersion ?? ABOUT_WORDS.unknown },
  ];
}
