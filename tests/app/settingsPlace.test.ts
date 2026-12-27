/**
 * Where the settings of the editor are (core/app/settingsPlace.ts). They are in the project when it runs from its
 * sources, and in the profile of the user when it is installed.
 * The file also tests the program that starts the two apps (start/main.ts).
 */

import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { appDataFolder, localSettingsPath } from "../../core/app/settingsPlace.ts";
import { parseJson } from "../../core/formats/json.ts";
import { findGameInstallFolder } from "../../core/game/gameInstallation.ts";
import { jsonAt } from "../support/jsonQuery.ts";
import { temporaryFolder } from "../support/temporaryFolder.ts";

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

test("installed, the game's folder is read from the profile, and settings without one stop nothing", (context) => {
  const profile = temporaryFolder(context);
  const environment = { APPDATA: profile, XDG_CONFIG_HOME: profile };
  const installed = join(profile, "Kongrade", "resources", "app.asar");
  const settings = localSettingsPath(installed, environment);
  assert.equal(findGameInstallFolder(installed, environment), null);
  mkdirSync(join(profile, "kongrade-editor"));
  writeFileSync(settings, JSON.stringify({ historySteps: 50 }));
  assert.equal(findGameInstallFolder(installed, environment), null);
  writeFileSync(settings, JSON.stringify({ recompInstallFolder: "E:\\Game" }));
  assert.equal(findGameInstallFolder(installed, environment), "E:\\Game");
});

test("one program starts both apps", () => {
  const text = readFileSync(new URL("../../start/main.ts", import.meta.url), "utf-8");
  // The test waits for it. What an app sets before Electron is ready would otherwise come too late.
  assert.match(text, /includes\("--patcher"\)[\s\S]*await import\("\.\.\/patcher\/main\.ts"\)[\s\S]*await import\("\.\.\/editor\/main\.ts"\)/);
  const project = parseJson(readFileSync(new URL("../../package.json", import.meta.url), "utf-8"));
  assert.equal(jsonAt(project, "main"), "build/start/main.js");
});
