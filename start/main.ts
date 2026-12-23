/**
 * The start of the installed program, one for both apps: Kongrade Editor, or Kongrade Patcher with "--patcher" (its
 * shortcut gives it). One program and one Electron on the disk for two apps (docs/DEVELOPER.md "The installer").
 */

if (process.argv.includes("--patcher")) {
  await import("../patcher/main.ts");
} else {
  await import("../editor/main.ts");
}
