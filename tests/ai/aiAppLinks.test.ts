/** The links with the AI apps of the user. Each test has folders of its own, in place of the user's. */

import assert from "node:assert/strict";
import { mkdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { delimiter, dirname, join, resolve } from "node:path";
import { test, type TestContext } from "node:test";
import { type JsonValue, parseJson } from "../../core/formats/json.ts";
import { aiAppsView } from "../../editor/ai/appLinks/aiAppLinks.ts";
import { claudeCodeCommand } from "../../editor/ai/appLinks/claudeCode.ts";
import { claudeDesktopSettings, linkClaudeDesktop, unlinkClaudeDesktop } from "../../editor/ai/appLinks/claudeDesktop.ts";
import { serverStart } from "../../editor/ai/appLinks/editorEntry.ts";
import { runCommand } from "../../editor/ai/appLinks/runCommand.ts";
import { userPlaces, type UserPlaces } from "../../editor/ai/appLinks/userPlaces.ts";
import type { AiApp, AiAppLinkState } from "../../editor/viewer/aiLink/aiAppTypes.ts";
import { temporaryFolder } from "../support/temporaryFolder.ts";

const START = serverStart("C:/editor/electron.exe", "C:/editor");
const ENTRY = { command: START.command, args: START.args, env: { ELECTRON_RUN_AS_NODE: "1" } };
const isWindows = process.platform === "win32";
const COMMAND_NAME = isWindows ? "claude.exe" : "claude";

function placesFor(context: TestContext): UserPlaces {
  const root = temporaryFolder(context);
  return { appData: join(root, "Roaming"), localAppData: join(root, "Local"), home: join(root, "home"), claudeConfigDir: null, path: [] };
}

function stateOf(places: UserPlaces, app: AiApp): AiAppLinkState | undefined {
  return aiAppsView(places, START).apps.find((view) => view.app === app)?.state;
}

function writeFile(path: string, text: string): string {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return path;
}

function readJsonFile(path: string): JsonValue | undefined {
  return parseJson(readFileSync(path, "utf-8"));
}

test("a command of Windows gets each word whole, whatever the folders are named", { skip: !isWindows }, async (context) => {
  const root = join(temporaryFolder(context), "ai run & echo hacked folder");
  writeFile(join(root, "words.cjs"), "process.stdout.write(JSON.stringify(process.argv.slice(2)));");
  const command = writeFile(join(root, "claude.cmd"), `@"${process.execPath}" "%~dp0words.cjs" %*\r\n`);
  const words = ["mcp", "add", "--", "C:\\my apps & co\\electron.exe", "a|b>c^d", "one two"];

  const answer = await runCommand(command, words, process.env);

  assert.deepEqual(parseJson(answer.output), words);
  for (const word of ["%PATH%", 'a" & echo hacked "']) {
    await assert.rejects(runCommand(command, [word], process.env), /holds a character that a Windows command cannot take/);
  }
});

test("Claude Code is never looked for in the current folder", () => {
  const { path } = userPlaces({ PATH: [".", "", "bin", resolve("tools")].join(delimiter) }, "home");
  assert.deepEqual(path, [resolve("tools")]);
});

test("a computer without Claude has no app to link", (context) => {
  const places = placesFor(context);
  assert.equal(claudeDesktopSettings(places), null);
  assert.equal(claudeCodeCommand(places), null);
  assert.equal(stateOf(places, "claudeDesktop"), "absent");
  assert.equal(stateOf(places, "claudeCode"), "absent");
});

test("Claude desktop can be linked before it has any settings", (context) => {
  const places = placesFor(context);
  const file = join(places.appData, "Claude", "claude_desktop_config.json");
  mkdirSync(dirname(file), { recursive: true });
  assert.equal(claudeDesktopSettings(places), file);
  assert.equal(stateOf(places, "claudeDesktop"), "found");

  linkClaudeDesktop(file, START);

  assert.equal(stateOf(places, "claudeDesktop"), "linked");
});

test("a link with Claude desktop changes nothing else in its settings", (context) => {
  const places = placesFor(context);
  const before = { preferences: { theme: "dark" }, mcpServers: { other: { command: "other.exe" } } };
  const file = writeFile(join(places.appData, "Claude", "claude_desktop_config.json"), JSON.stringify(before));

  linkClaudeDesktop(file, START);
  assert.deepEqual(readJsonFile(file), { ...before, mcpServers: { ...before.mcpServers, "kongrade-editor": ENTRY } });
  assert.deepEqual(readJsonFile(`${file}.kongrade-backup`), before);

  unlinkClaudeDesktop(file);
  assert.deepEqual(readJsonFile(file), before);
  assert.equal(stateOf(places, "claudeDesktop"), "found");
});

test("a link with another copy of the editor is seen, and can be replaced", (context) => {
  const places = placesFor(context);
  const file = writeFile(join(places.appData, "Claude", "claude_desktop_config.json"), "{}");
  linkClaudeDesktop(file, serverStart("C:/former/electron.exe", "C:/former"));
  assert.equal(stateOf(places, "claudeDesktop"), "elsewhere");

  linkClaudeDesktop(file, START);

  assert.equal(stateOf(places, "claudeDesktop"), "linked");
});

test("settings of Claude desktop that cannot be read are never written", (context) => {
  const places = placesFor(context);
  const file = writeFile(join(places.appData, "Claude", "claude_desktop_config.json"), "{ not json");
  assert.throws(() => linkClaudeDesktop(file, START), /could not be read: nothing was changed/);
  assert.equal(readFileSync(file, "utf-8"), "{ not json");
  assert.equal(stateOf(places, "claudeDesktop"), "found");
});

test("the settings of Claude desktop are the ones changed last", (context) => {
  const places = placesFor(context);
  const old = writeFile(join(places.appData, "Claude", "claude_desktop_config.json"), "{}");
  const moved = writeFile(join(places.localAppData, "Claude-Data", "claude_abc", "claude_desktop_config.json"), "{}");
  const longAgo = new Date(2020, 0, 1);
  utimesSync(old, longAgo, longAgo);
  assert.equal(claudeDesktopSettings(places), moved);
});

test("the user's own command of Claude Code comes before the newest one of Claude desktop", (context) => {
  const places = placesFor(context);
  const versions = join(places.localAppData, "Claude-Data", "claude_abc", "claude-code");
  const commands = ["2.1.347", "2.1.352", "2.1.40"].map((version) => writeFile(join(versions, version, "build", COMMAND_NAME), ""));
  assert.equal(claudeCodeCommand(places), commands[1]);
  assert.equal(stateOf(places, "claudeCode"), "found");

  const own = writeFile(join(places.home, "bin", COMMAND_NAME), "");

  assert.equal(claudeCodeCommand({ ...places, path: [dirname(own)] }), own);
});

test("Claude Code is linked when its settings start this copy of the editor", (context) => {
  const places = placesFor(context);
  writeFile(join(places.home, ".local", "bin", COMMAND_NAME), "");
  const stateWith = (entry: JsonValue): AiAppLinkState | undefined => {
    writeFile(join(places.home, ".claude.json"), JSON.stringify({ projects: {}, mcpServers: { "kongrade-editor": entry } }));
    return stateOf(places, "claudeCode");
  };
  assert.equal(stateWith({ command: START.command, args: START.args }), "linked");
  if (isWindows) {
    const samePath = START.command.replaceAll("/", "\\").toUpperCase();
    assert.equal(stateWith({ command: samePath, args: START.args }), "linked");
  }
  const otherEntries: readonly JsonValue[] = [
    { command: START.command, args: serverStart("", "C:/former").args },
    { command: "C:/former/electron.exe", args: START.args },
    { command: "x" },
    { command: START.command, args: "text" },
    null,
    "text",
  ];
  for (const entry of otherEntries) {
    assert.equal(stateWith(entry), "elsewhere", JSON.stringify(entry));
  }
});

test("another AI app gets the settings that start the editor's server", () => {
  const { settings } = aiAppsView({ appData: "", localAppData: "", home: "", claudeConfigDir: null, path: [] }, START);
  assert.deepEqual(parseJson(`{${settings}}`), { "kongrade-editor": ENTRY });
});
