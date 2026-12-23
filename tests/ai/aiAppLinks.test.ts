/**
 * The AI apps linked in one click (editor/ai/aiAppLinks.ts), on folders made for the test in place of the user's:
 * Claude desktop's settings changed by one entry only, a copy kept, a file that cannot be read never written; Claude
 * Code's own command found (the newest Claude desktop brings), its settings only read.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { aiAppsView, changeClaudeDesktop, claudeCodeCommand, claudeDesktopSettings, run, serverStart, userPlaces, type UserPlaces } from "../../editor/ai/aiAppLinks.ts";
import { AiEditor } from "../../editor/ai/editorCommands.ts";

function withPlaces(run: (places: UserPlaces, root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), "ai-apps-"));
  try {
    const places: UserPlaces = { appData: join(root, "Roaming"), localAppData: join(root, "Local"), home: join(root, "home"), claudeConfigDir: null, path: [] };
    for (const folder of [places.appData, places.localAppData, places.home]) {
      mkdirSync(folder, { recursive: true });
    }
    run(places, root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const START = serverStart("C:/editor/electron.exe", "C:/editor");

function stateOf(places: UserPlaces, app: string): string | undefined {
  return aiAppsView(places, START).apps.find((view) => view.app === app)?.state;
}

test("a command of Windows gets each word whole, whatever the folders are named", { skip: process.platform !== "win32" }, async () => {
  const root = mkdtempSync(join(tmpdir(), "ai run & echo hacked "));
  try {
    // A ".cmd" that gives back the words it was given, as claude.cmd gives them to its program.
    const command = join(root, "claude.cmd");
    writeFileSync(join(root, "words.cjs"), "process.stdout.write(JSON.stringify(process.argv.slice(2)));");
    writeFileSync(command, `@"${process.execPath}" "%~dp0words.cjs" %*\r\n`);
    const words = ["mcp", "add", "--", "C:\\my apps & co\\electron.exe", "a|b>c^d", "one two"];
    const answer = await run(command, words, process.env);
    assert.deepEqual(JSON.parse(answer.output), words);
    await assert.rejects(run(command, ["%PATH%"], process.env), /holds a character that a Windows command cannot take/);
    await assert.rejects(run(command, ['a" & echo hacked "'], process.env), /holds a character that a Windows command cannot take/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("Claude Code is never looked for in the current folder", () => {
  assert.deepEqual(userPlaces({ PATH: [".", "", "bin", resolve("tools")].join(delimiter) }, "home").path, [resolve("tools")]);
});

test("the AI cannot name a file of another computer", () => {
  const ai = new AiEditor({} as ConstructorParameters<typeof AiEditor>[0]);
  for (const path of ["\\\\server\\share\\mod.bnzsession", "//server/share/mod.bnzsession", "\\\\?\\UNC\\server\\share\\mod.bnzsession"]) {
    assert.throws(() => ai.openMod(path), /a network share cannot be named here/, path);
    assert.throws(() => ai.newMod(path), /a network share cannot be named here/, path);
  }
});

test("Claude desktop: not found, found, linked, unlinked, with nothing else of its settings changed", () => {
  withPlaces((places) => {
    assert.equal(claudeDesktopSettings(places), null);
    assert.equal(stateOf(places, "claudeDesktop"), "absent");
    mkdirSync(join(places.appData, "Claude"));
    const file = join(places.appData, "Claude", "claude_desktop_config.json");
    assert.equal(claudeDesktopSettings(places), file);
    assert.equal(stateOf(places, "claudeDesktop"), "found");
    const before = { preferences: { theme: "dark" }, mcpServers: { other: { command: "other.exe" } } };
    writeFileSync(file, JSON.stringify(before), "utf-8");
    changeClaudeDesktop(file, START);
    const linked = JSON.parse(readFileSync(file, "utf-8")) as Record<string, unknown>;
    assert.deepEqual(linked, { ...before, mcpServers: { other: { command: "other.exe" }, "kongrade-editor": { command: START.command, args: START.args, env: { ELECTRON_RUN_AS_NODE: "1" } } } });
    assert.deepEqual(JSON.parse(readFileSync(`${file}.kongrade-backup`, "utf-8")), before);
    assert.equal(stateOf(places, "claudeDesktop"), "linked");
    // Linked by a copy of the editor that is in another folder: told apart, and Link takes its place.
    changeClaudeDesktop(file, serverStart("C:/former/electron.exe", "C:/former"));
    assert.equal(stateOf(places, "claudeDesktop"), "elsewhere");
    changeClaudeDesktop(file, START);
    assert.equal(stateOf(places, "claudeDesktop"), "linked");
    changeClaudeDesktop(file, null);
    assert.deepEqual(JSON.parse(readFileSync(file, "utf-8")), before);
    assert.equal(stateOf(places, "claudeDesktop"), "found");
  });
});

test("Claude desktop: a file that cannot be read is never written; the most recently changed of its folders is used", () => {
  withPlaces((places) => {
    mkdirSync(join(places.appData, "Claude"));
    const old = join(places.appData, "Claude", "claude_desktop_config.json");
    writeFileSync(old, "{ not json", "utf-8");
    assert.throws(() => changeClaudeDesktop(old, START), /could not be read: nothing was changed/);
    assert.equal(readFileSync(old, "utf-8"), "{ not json");
    assert.equal(stateOf(places, "claudeDesktop"), "found");
    const moved = join(places.localAppData, "Claude-Data", "claude_abc");
    mkdirSync(moved, { recursive: true });
    writeFileSync(join(moved, "claude_desktop_config.json"), "{}", "utf-8");
    utimesSync(old, new Date(2020, 0, 1), new Date(2020, 0, 1));
    assert.equal(claudeDesktopSettings(places), join(moved, "claude_desktop_config.json"));
  });
});

test("Claude Code: its command on the PATH first, else the newest Claude desktop brings; linked when its settings start this copy of the editor", () => {
  withPlaces((places, root) => {
    assert.equal(claudeCodeCommand(places), null);
    assert.equal(stateOf(places, "claudeCode"), "absent");
    const name = process.platform === "win32" ? "claude.exe" : "claude";
    const brought = join(places.localAppData, "Claude-Data", "claude_abc", "claude-code");
    for (const [version, build] of [["2.1.347", "aa"], ["2.1.352", "bb"], ["2.1.40", "cc"]] as const) {
      mkdirSync(join(brought, version, build), { recursive: true });
      writeFileSync(join(brought, version, build, name), "", "utf-8");
    }
    assert.equal(claudeCodeCommand(places), join(brought, "2.1.352", "bb", name));
    assert.equal(stateOf(places, "claudeCode"), "found");
    const onPath = join(root, "bin");
    mkdirSync(onPath);
    writeFileSync(join(onPath, name), "", "utf-8");
    assert.equal(claudeCodeCommand({ ...places, path: [onPath] }), join(onPath, name));
    const linkedTo = (entry: unknown): string | undefined => {
      writeFileSync(join(places.home, ".claude.json"), JSON.stringify({ projects: {}, mcpServers: { "kongrade-editor": entry } }), "utf-8");
      return stateOf(places, "claudeCode");
    };
    assert.equal(linkedTo({ command: START.command, args: START.args }), "linked");
    // The same program with the server of another folder, another program, an entry of another shape: not this copy.
    assert.equal(linkedTo({ command: START.command, args: serverStart("", "C:/former").args }), "elsewhere");
    assert.equal(linkedTo({ command: "C:/former/electron.exe", args: START.args }), "elsewhere");
    for (const entry of [{ command: "x" }, { command: START.command, args: "text" }, null, "text"]) {
      assert.equal(linkedTo(entry), "elsewhere");
    }
    if (process.platform === "win32") {
      assert.equal(linkedTo({ command: START.command.replaceAll("/", "\\").toUpperCase(), args: START.args }), "linked", "the same file, written another way");
    }
  });
});

test("the settings for another AI app start the built server with the editor's Electron run as Node", () => {
  const view = aiAppsView({ appData: "", localAppData: "", home: "", claudeConfigDir: null, path: [] }, START);
  const entry = JSON.parse(`{${view.settings}}`) as Record<string, { command: string; args: string[]; env: Record<string, string> }>;
  assert.equal(entry["kongrade-editor"]?.command, "C:/editor/electron.exe");
  assert.deepEqual(entry["kongrade-editor"]?.args, [join("C:/editor", "build", "editor", "ai", "mcpServer.js")]);
  assert.deepEqual(entry["kongrade-editor"]?.env, { ELECTRON_RUN_AS_NODE: "1" });
});
