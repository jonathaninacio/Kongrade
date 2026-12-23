/**
 * Where the editor's settings are (core/app/settingsPlace.ts): in the project from the sources, in the user's profile
 * once installed. And the one program both apps start from (start/main.ts).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { appDataFolder, localSettingsPath } from "../../core/app/settingsPlace.ts";
import { findGameInstallFolder } from "../../core/game/gameInstallation.ts";

test("from the sources, the settings are the project's; installed, they are in the user's profile", () => {
  const profile = resolve("profile");
  const environment = { APPDATA: profile, XDG_CONFIG_HOME: profile };
  assert.equal(localSettingsPath(resolve("project"), environment), join(resolve("project"), "local-settings.json"));
  assert.equal(localSettingsPath(resolve("Kongrade", "resources", "app.asar"), environment), join(profile, "kongrade-editor", "local-settings.json"));
});

test("the folder of the user's programs is the system's own", () => {
  const profile = resolve("profile");
  assert.equal(appDataFolder({ APPDATA: profile }, "win32"), profile);
  assert.equal(appDataFolder({}, "win32"), null);
  assert.equal(appDataFolder({ APPDATA: "relative" }, "win32"), null);
  assert.equal(appDataFolder({ XDG_CONFIG_HOME: profile }, "linux", resolve("home")), profile);
  assert.equal(appDataFolder({}, "linux", resolve("home")), join(resolve("home"), ".config"));
});

test("installed, the game's folder is read from the profile, and settings without one stop nothing", () => {
  const profile = mkdtempSync(join(tmpdir(), "kongrade profile "));
  try {
    const environment = { APPDATA: profile, XDG_CONFIG_HOME: profile };
    const installed = join(profile, "Kongrade", "resources", "app.asar");
    const settings = localSettingsPath(installed, environment);
    assert.equal(findGameInstallFolder(installed, environment), null);
    mkdirSync(join(profile, "kongrade-editor"));
    writeFileSync(settings, JSON.stringify({ historySteps: 50 }));
    assert.equal(findGameInstallFolder(installed, environment), null);
    writeFileSync(settings, JSON.stringify({ recompInstallFolder: "E:\\Game" }));
    assert.equal(findGameInstallFolder(installed, environment), "E:\\Game");
  } finally {
    rmSync(profile, { recursive: true, force: true });
  }
});

test("one program starts both apps", () => {
  const text = readFileSync(new URL("../../start/main.ts", import.meta.url), "utf-8");
  // Waited for: what an app sets before Electron is ready would otherwise come too late.
  assert.match(text, /includes\("--patcher"\)[\s\S]*await import\("\.\.\/patcher\/main\.ts"\)[\s\S]*await import\("\.\.\/editor\/main\.ts"\)/);
  const project = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf-8")) as { main: string };
  assert.equal(project.main, "build/start/main.js");
});
