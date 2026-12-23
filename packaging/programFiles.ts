/**
 * The files of the installed program: what may be in its code file ("app.asar"), and what must be. Anything else (a
 * personal file, a draft, a backup) stops the making of the package (packaging/finish.ts).
 */

const ALLOWED: readonly RegExp[] = [
  /^package\.json$/,
  /^LICENSE$/,
  /^build\/(?:start|core|editor|patcher|ui)\/(?:[A-Za-z0-9]+\/)*[A-Za-z0-9]+\.c?js$/,
  /^(?:editor|patcher)\/renderer\/(?:index\.html|style\.css)$/,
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
  "build/patcher/installWorker.js",
  "build/patcher/renderer/patcher.js",
  "editor/renderer/index.html",
  "editor/renderer/style.css",
  "editor/icon/app-icon.ico",
  "patcher/renderer/index.html",
  "patcher/renderer/style.css",
  "patcher/icon/app-icon.ico",
  "patcher/modatory/RaceLevelExit.bnzmap",
  "ui/tokens.css",
  "ui/components.css",
  "node_modules/three/LICENSE",
  "node_modules/three/build/three.core.js",
  "node_modules/three/build/three.module.js",
];

/** Whether a file of the project (its path from the root, with "/") goes in the program. */
export function isProgramFile(path: string): boolean {
  return ALLOWED.some((allowed) => allowed.test(path));
}

/** What is wrong with the program's list of files; empty when nothing is. */
export function programProblems(paths: readonly string[]): string[] {
  const given = new Set(paths);
  return [
    ...paths.filter((path) => !isProgramFile(path)).map((path) => `"${path}" must not be in the program.`),
    ...REQUIRED.filter((path) => !given.has(path)).map((path) => `"${path}" is missing from the program.`),
  ];
}
