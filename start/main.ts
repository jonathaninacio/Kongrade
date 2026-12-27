/**
 * Starts the installed program. The two apps share it, so that Electron is only once on the disk
 * (docs/developer/packaging.md).
 *
 * It opens Kongrade Editor, or Kongrade Patcher with "--patcher". The shortcut of the patcher gives this word.
 */

if (process.argv.includes("--patcher")) {
  await import("../patcher/main.ts");
} else {
  await import("../editor/main.ts");
}
