/**
 * Makes the package of this system in "dist" (a Windows installer, or a Linux AppImage) and its SHA-256 beside it.
 * GitHub runs it (.github/workflows/package.yml); by hand, after "npm ci" here and in "packaging":
 *
 *   npm run package
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { finishProgram } from "./finish.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = join(root, "dist");
const windows = process.platform === "win32";
if (!windows && process.platform !== "linux") {
  throw new Error("The packages are made on Windows and on Linux only.");
}

function electronBuilder(...options: string[]): void {
  const program = join(root, "packaging", "node_modules", "electron-builder", "cli.js");
  const common = ["--projectDir", root, "--config", join("packaging", "electron-builder.yml"), "--publish", "never", windows ? "--win" : "--linux", "--x64"];
  execFileSync(process.execPath, [program, ...common, ...options], { cwd: root, stdio: "inherit" });
}

rmSync(output, { recursive: true, force: true });
electronBuilder("--dir");
const program = join(output, windows ? "win-unpacked" : "linux-unpacked");
finishProgram(program);
if (windows) {
  // Beside the shortcut "Kongrade Patcher", the program says which app it opens. Not by electron-builder's "executableName":
  // the installed folder and the uninstaller would take the editor's name too.
  renameSync(join(program, "Kongrade.exe"), join(program, "Kongrade Editor.exe"));
  // The shortcut of Kongrade Patcher needs its icon as a file (packaging/installer.nsh). Not by electron-builder's
  // "extraResources": it takes what it copies there out of the program, where the patcher's window needs the same icon.
  copyFileSync(join(root, "patcher", "icon", "app-icon.ico"), join(program, "resources", "patcher.ico"));
}
electronBuilder("--prepackaged", program);

const packages = readdirSync(output).filter((name) => name.endsWith(windows ? ".exe" : ".AppImage"));
if (packages.length !== 1) {
  throw new Error(`One package was expected in "dist", not ${packages.length}.`);
}
for (const name of packages) {
  const bytes = readFileSync(join(output, name));
  writeFileSync(join(output, `${name}.sha256`), `${createHash("sha256").update(bytes).digest("hex")}  ${name}\n`);
  console.log(`${name}: ${(bytes.length / 1024 / 1024).toFixed(1)} MB`);
}
