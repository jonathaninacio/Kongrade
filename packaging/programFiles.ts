/**
 * The files that the installed program has: the ones that can be in it, and the ones that must be in it.
 * Any other file, such as a draft, a backup or a personal file, stops the making of the package (packaging/finish.ts).
 */

const ALLOWED: readonly RegExp[] = [
  /^package\.json$/,
  /^LICENSE$/,
  /^build\/(?:start|core|editor|patcher|ui)\/(?:[A-Za-z0-9]+\/)*[A-Za-z0-9]+\.c?js$/,
  /^(?:editor|patcher)\/renderer\/index\.html$/,
  /^(?:editor|patcher)\/renderer\/styles\/[a-zA-Z]+\.css$/,
  /^editor\/renderer\/fruits\/(?:[a-z]+\.png|CREDITS\.md)$/,
  /^(?:editor|patcher)\/icon\/app-icon\.(?:ico|png)$/,
  /^patcher\/modatory\/RaceLevelExit\.bnzmap$/,
  /^ui\/[a-z]+\.css$/,
  /^node_modules\/three\/(?:package\.json|LICENSE|build\/three\.(?:core|module)\.js|examples\/jsm\/(?:controls|environments|postprocessing|shaders|utils)\/.+\.js)$/,
];

const REQUIRED: readonly string[] = [
  "package.json",
  "LICENSE",
  "build/start/main.js",
  "build/editor/main.js",
  "build/editor/preload.cjs",
  "build/editor/installTestWorker.js",
  "build/editor/ai/mcpServer.js",
  "build/editor/renderer/viewer.js",
  "build/patcher/main.js",
  "build/patcher/preload.cjs",
  "build/patcher/install/installWorker.js",
  "build/patcher/renderer/patcher.js",
  "editor/renderer/index.html",
  "editor/renderer/styles/theme.css",
  "editor/icon/app-icon.ico",
  "patcher/renderer/index.html",
  "patcher/renderer/styles/chains.css",
  "patcher/icon/app-icon.ico",
  "patcher/modatory/RaceLevelExit.bnzmap",
  "ui/tokens.css",
  "ui/components.css",
  "node_modules/three/LICENSE",
  "node_modules/three/build/three.core.js",
  "node_modules/three/build/three.module.js",
];

/**
 * Whether a file of the project goes in the program. `path` starts at the root of the project, and is written with "/".
 */
export function isProgramFile(path: string): boolean {
  return ALLOWED.some((allowed) => allowed.test(path));
}

/** What is wrong with the list of files. It is empty when nothing is. */
export function programProblems(paths: readonly string[]): string[] {
  const given = new Set(paths);
  return [
    ...paths.filter((path) => !isProgramFile(path)).map((path) => `"${path}" must not be in the program.`),
    ...REQUIRED.filter((path) => !given.has(path)).map((path) => `"${path}" is missing from the program.`),
  ];
}
