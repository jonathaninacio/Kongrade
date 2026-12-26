/**
 * The editor driven by an AI (editor/ai/editorCommands.ts): each command does what the window does, with its refusals
 * (no super power for the AI). Without the game: the export's own checks are tested
 * with the window's (modExport.test.ts, exportChecks.test.ts).
 */

import { spawn } from "node:child_process";
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AiEditor, userWorkspace, type Workspace } from "../../editor/ai/editorCommands.ts";
import { readBuildsFile, writeBuildsFile } from "../../editor/buildsStore.ts";
import { allowedChanges, buildToAdd, presentInView, withDetailsChanged } from "../../editor/viewer/aiCommands.ts";
import { withScriptChanged } from "../../editor/viewer/aiScripts.ts";
import { DEFAULT_LANES, DEFAULT_SCRIPT, SCRIPT_KEY } from "../../editor/viewer/scriptBlock.ts";
import { withPlacement, withScript } from "../../editor/viewer/modDocument.ts";
import { BUILT_IN_CARDS, placedCard, SOLID_CARDS } from "../../editor/viewer/assetPlacing.ts";
import { readSession } from "../../editor/viewer/editorSession.ts";
import { EMPTY_CATALOGUE } from "../../editor/viewer/assetCatalogue.ts";
import { BUILDS_FILE_NAME } from "../../editor/viewer/myBuilds.ts";
import { INTRO_CAMERA_KEY, newGameLayer, newSublayer, RETURN_CANNON_KEY, TUNNEL_OUT_KEY } from "../../editor/viewer/modDocument.ts";

function workspace(riskyMode: boolean): Workspace {
  return {
    game: null,
    versions: { recompVersion: null, gameVersion: null },
    riskyMode,
    historySteps: 100,
    catalogue: EMPTY_CATALOGUE,
    gameProblem: null,
    installFolder: null,
    modatoryFolder: "",
  };
}

function withFolder(run: (folder: string) => void): void {
  const folder = mkdtempSync(join(tmpdir(), "kongrade-ai-"));
  try {
    run(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

interface Described {
  readonly elements: readonly { readonly id: string; readonly name: string; readonly card: string; readonly position: readonly number[]; readonly rotation: readonly number[]; readonly can: { readonly delete: boolean } }[];
  readonly canUndo: boolean;
}

test("a new mod is the window's new sublayer, saved at once, never over a file", () => {
  withFolder((folder) => {
    const editor = new AiEditor(workspace(false));
    const path = join(folder, "mod.bnzsession");
    const made = editor.newMod(path) as Described;
    assert.equal(made.elements.length, newSublayer().placements.length);
    assert.ok(existsSync(path));
    assert.throws(() => editor.newMod(path), /exists already/);
    assert.throws(() => editor.newMod(join(folder, "mod.json")), /\.bnzsession/);
    writeFileSync(join(folder, "other.bnzsession"), "x");
    assert.throws(() => editor.newMod(join(folder, "other.bnzsession")), /exists already/);
  });
});

test("the cards are the window's: the risky ones only in the risky mode", () => {
  const keys = (risky: boolean): string[] => {
    let listed: string[] = [];
    withFolder((folder) => {
      const editor = new AiEditor(workspace(risky));
      editor.newMod(join(folder, "mod.bnzsession"));
      listed = (editor.catalogue("") as { key: string }[]).map((card) => card.key);
    });
    return listed;
  };
  assert.ok(!keys(false).includes(TUNNEL_OUT_KEY));
  assert.ok(keys(true).includes(TUNNEL_OUT_KEY));
  assert.deepEqual(keys(true), [...BUILT_IN_CARDS, ...SOLID_CARDS].map((card) => card.key));
});

test("placing refuses what the window refuses", () => {
  withFolder((folder) => {
    const editor = new AiEditor(workspace(true));
    editor.newMod(join(folder, "mod.bnzsession"));
    assert.throws(() => editor.addElement(INTRO_CAMERA_KEY, [0, 0, 0]), /already/);
    assert.throws(() => editor.addElement(TUNNEL_OUT_KEY, [0, 0, 0]), /tunnel OUT already/);
    assert.throws(() => editor.addElement("builtin:Nothing", [0, 0, 0]), /No card/);
    assert.throws(() => editor.addElement(SOLID_CARDS[0]?.key, [0, Number.NaN, 0]), /three numbers/);
    const added = editor.addElement(SOLID_CARDS[0]?.key, [1.23456, 2, 3]) as { added: string };
    const placed = (editor.describe() as Described).elements.find((element) => element.id === added.added);
    // Kept to a millimetre, as the window keeps it.
    assert.deepEqual(placed?.position, [1.235, 2, 3]);
    // The same as the window's own placing.
    assert.equal(typeof placedCard(newSublayer(), { builtIn: true, key: INTRO_CAMERA_KEY, name: "Intro camera" }, "Intro camera", [0, 0, 0]), "string");
  });
});

test("moving, turning and stretching follow the window's tools", () => {
  withFolder((folder) => {
    const editor = new AiEditor(workspace(false));
    const made = editor.newMod(join(folder, "mod.bnzsession")) as Described;
    const cannon = made.elements.find((element) => element.card === RETURN_CANNON_KEY);
    const camera = made.elements.find((element) => element.card === INTRO_CAMERA_KEY);
    assert.ok(cannon !== undefined && camera !== undefined);
    assert.throws(() => editor.transformElement(cannon.id, { rotation: [10, 45, 0] }), /vertical only/);
    assert.throws(() => editor.transformElement(cannon.id, { scale: [2, 2, 2] }), /stretched/);
    editor.transformElement(cannon.id, { rotation: [0, 405, 0] });
    assert.deepEqual((editor.describe() as Described).elements.find((element) => element.id === cannon.id)?.rotation, [0, 45, 0]);
    assert.throws(() => editor.transformElement(camera.id, { rotation: [0, 10, 0] }), /cannot be turned/);
    assert.throws(() => editor.transformElement(camera.id, { scale: [2, 2, 2] }), /stretched/);
    assert.throws(() => editor.transformElement("arrival", { scale: [2, 2, 2] }), /never stretched/);
    editor.transformElement("arrival", { position: [5, 6, 7], rotation: [0, 90, 0] });
    assert.throws(() => editor.transformElement("p999", { position: [0, 0, 0] }), /No element/);
  });
});

test("deleting leaves the blocks a sublayer always has", () => {
  withFolder((folder) => {
    const editor = new AiEditor(workspace(false));
    const made = editor.newMod(join(folder, "mod.bnzsession")) as Described;
    const fixed = made.elements.filter((element) => !element.can.delete).map((element) => element.id);
    assert.ok(fixed.length >= 4);
    assert.throws(() => editor.removeElements([fixed[0]]), /cannot be deleted/);
    const cannon = made.elements.find((element) => element.card === RETURN_CANNON_KEY);
    editor.removeElements([cannon?.id]);
    assert.equal((editor.describe() as Described).elements.length, made.elements.length - 1);
    for (const placement of newSublayer().placements) {
      assert.equal(allowedChanges(placement).delete, !fixed.includes(placement.id));
    }
  });
});

test("undo, redo and save keep the session as the window does", () => {
  withFolder((folder) => {
    const path = join(folder, "mod.bnzsession");
    const editor = new AiEditor(workspace(false));
    editor.newMod(path);
    assert.throws(() => editor.undo(), /Nothing to undo/);
    editor.setDetails({ name: "A mod", author: "Someone" });
    editor.addElement(SOLID_CARDS[0]?.key, [0, 0, 0]);
    editor.undo();
    assert.equal((editor.describe() as Described).elements.length, newSublayer().placements.length);
    editor.redo();
    editor.save();
    const saved = readSession(readFileSync(path, "utf-8"));
    assert.equal(saved.create.document?.info?.name, "A mod");
    assert.equal(saved.create.document?.placements.length, newSublayer().placements.length + 1);
    const again = new AiEditor(workspace(false));
    assert.equal((again.openMod(path) as Described).elements.length, newSublayer().placements.length + 1);
  });
});

test("without the game, export is refused as in the window (the versions are not known)", () => {
  withFolder((folder) => {
    const editor = new AiEditor(workspace(false));
    editor.newMod(join(folder, "mod.bnzsession"));
    assert.match(String((editor.check() as { blocker: string | null }).blocker), /versions/);
    assert.throws(() => editor.exportBnzmap(join(folder, "mod.bnzmap")), /versions/);
    assert.equal(existsSync(join(folder, "mod.bnzmap")), false);
  });
});

test("the open window runs every tool the AI is offered, and no other", () => {
  const root = join(import.meta.dirname, "..", "..");
  const server = readFileSync(join(root, "editor", "ai", "mcpServer.ts"), "utf-8");
  const window = readFileSync(join(root, "editor", "renderer", "viewer.ts"), "utf-8");
  const offered = [...server.matchAll(/\bname: "([a-z_]+)"/g)].map((match) => match[1]).sort();
  const start = window.indexOf("async function runAiCommand");
  const body = window.slice(start, window.indexOf("\napi.onAiCommand", start));
  const run = [...body.matchAll(/case "([a-z_]+)":/g)].map((match) => match[1]).sort();
  assert.ok(offered.length >= 15);
  assert.deepEqual(run, offered);
  // Only the user turns the risky mode on or off: no tool for it, nor for the Parameters.
  assert.ok(offered.every((name) => name !== undefined && !/risky|setting|parameter/.test(name)), "a tool changes the Parameters");
  assert.ok(!/changeSettings|riskyMode\s*=/.test(body), "the window's AI actions change the risky mode");
});

test("the mod's details: a game layer is in the scenarios ticked, the one it was opened from always; a sublayer has none", () => {
  const layer = newGameLayer("RaceLevelStage", 3, null);
  const offered = (): readonly number[] => [1, 2, 3];
  const everywhere = withDetailsChanged(layer, { name: "Race", presentIn: [3, 1, 2] }, offered);
  assert.equal(everywhere.info?.name, "Race");
  assert.deepEqual(presentInView(everywhere), { presentIn: [3, 1, 2] });
  assert.deepEqual(presentInView(withDetailsChanged(everywhere, { author: "Me" }, offered)), { presentIn: [3, 1, 2] }, "not given: it stays");
  assert.deepEqual(presentInView(withDetailsChanged(everywhere, { presentIn: [3] }, offered)), { presentIn: [3] });
  assert.throws(() => withDetailsChanged(layer, { presentIn: [1, 2] }, offered), /opened from scenario 3/);
  for (const wrong of [[3, 4], ["3"], 3, null]) {
    assert.throws(() => withDetailsChanged(layer, { presentIn: wrong }, offered), /presentIn must be a list of RaceLevelStage's scenarios: 1, 2, 3/);
  }
  assert.throws(() => withDetailsChanged(newSublayer(), { presentIn: [1] }, offered), /for a mod that changes a game map/);
  assert.deepEqual(presentInView(newSublayer()), {});
});

interface FullElement {
  readonly id: string;
  readonly group: string | null;
  readonly pinned: boolean;
  readonly position: readonly number[];
  readonly can: { readonly delete: boolean };
  readonly block?: { readonly form: string; readonly effect: string; readonly sides?: number; readonly rounding?: number; readonly relief?: { readonly strength: number; readonly noise: string }; readonly reliefOff?: true; readonly cellSize?: number };
  readonly worldReset?: { readonly fog: boolean; readonly glow?: boolean; readonly envEffect?: string; readonly mood?: { readonly environment: string; readonly settings?: Readonly<Record<string, unknown>> } };
}

test("a block's Properties, the World mood's, the pin, groups, copy and paste: as the window offers them", () => {
  withFolder((folder) => {
    const editor = new AiEditor(workspace(false));
    editor.newMod(join(folder, "mod.bnzsession"));
    const elements = (): readonly FullElement[] => (editor.describe() as { elements: readonly FullElement[] }).elements;
    const write = (editor.addElement("builtin:VoxelSolid/write", [0, 0, 0]) as { added: string }).added;
    // The block: a cylinder's sides, a rounding by 0.25, a relief from the window's steps, a Write block's cell size.
    assert.throws(() => editor.setBlock(write, { sides: 6 }), /Only a cylinder/);
    editor.setBlock(write, { form: "cylinder", sides: 6, rounding: 1.25, relief: { strength: 4, noise: "worley" }, cellSize: 0.5 });
    let block = elements().find((element) => element.id === write)?.block;
    assert.deepEqual([block?.form, block?.sides, block?.rounding, block?.relief?.strength, block?.relief?.noise, block?.cellSize], ["cylinder", 6, 1.25, 4, "worley", 0.5]);
    assert.throws(() => editor.setBlock(write, { rounding: 1.1 }), /by 0\.25/);
    assert.throws(() => editor.setBlock(write, { relief: { strength: 3 } }), /strength must be one of/);
    assert.throws(() => editor.setBlock(write, { cellSize: 0.7 }), /cellSize must be one of/);
    assert.throws(() => editor.setBlock(write, { form: "model" }), /no imported model/);
    editor.setBlock(write, { reliefOn: false });
    assert.equal(elements().find((element) => element.id === write)?.block?.reliefOff, true);
    editor.setBlock(write, { effect: "erase" });
    block = elements().find((element) => element.id === write)?.block;
    assert.equal(block?.cellSize, undefined);
    assert.throws(() => editor.setBlock(write, { cellSize: 1 }), /Only a Write block/);
    // The World mood: what it takes away, a preset (which takes the glow away too), back to none.
    const reset = elements().find((element) => element.worldReset !== undefined);
    assert.ok(reset !== undefined);
    assert.throws(() => editor.setBlock(reset.id, { effect: "dig" }), /not a Write/);
    editor.setWorldReset(reset.id, { fog: false, preset: "racoonCity" });
    let shown = elements().find((element) => element.id === reset.id)?.worldReset;
    assert.deepEqual([shown?.fog, shown?.glow, shown?.mood !== undefined], [false, true, true]);
    assert.throws(() => editor.setWorldReset(reset.id, { preset: "sunny" }), /preset must be one of/);
    editor.setWorldReset(reset.id, { preset: "none" });
    shown = elements().find((element) => element.id === reset.id)?.worldReset;
    assert.equal(shown?.mood, undefined);
    // No mist, no haze; no confetti; both given back.
    editor.setWorldReset(reset.id, { noMist: true, confetti: true });
    shown = elements().find((element) => element.id === reset.id)?.worldReset;
    assert.deepEqual([shown?.envEffect, shown?.mood?.settings?.["63aadc70"]], ["none", 100000]);
    editor.setWorldReset(reset.id, { noMist: false, confetti: false });
    shown = elements().find((element) => element.id === reset.id)?.worldReset;
    assert.deepEqual([shown?.envEffect, shown?.mood], [undefined, undefined]);
    assert.throws(() => editor.setWorldReset(reset.id, { noMist: "yes" }), /noMist/);
    // The pin, a group, copy and paste (the group copied whole is a new group).
    editor.pinElement(write, true);
    assert.equal(elements().find((element) => element.id === write)?.pinned, true);
    const other = (editor.addElement("builtin:VoxelSolid/write", [20, 0, 0]) as { added: string }).added;
    assert.throws(() => editor.groupElements([write]), /two elements/);
    const { group } = editor.groupElements([write, other]) as { group: string };
    assert.throws(() => editor.groupElements([write, other]), /already the group/);
    assert.throws(() => editor.paste(undefined), /Nothing to paste/);
    const fixed = elements().filter((element) => !element.can.delete).map((element) => element.id);
    assert.throws(() => editor.copyElements(fixed), /cannot/);
    editor.copyElements([write, other]);
    const { pasted } = editor.paste([0, 0, 30]) as { pasted: string[] };
    const copies = elements().filter((element) => pasted.includes(element.id));
    assert.equal(copies.length, 2);
    assert.ok(copies.every((element) => element.group !== null && element.group !== group && element.pinned === false));
    assert.deepEqual(copies.find((element) => element.position[0] === 20)?.position, [20, 0, 30]);
    editor.ungroup(group);
    assert.ok(elements().filter((element) => element.id === write || element.id === other).every((element) => element.group === null));
    assert.throws(() => editor.ungroup(group), /no group/);
  });
});

test("bake together and apart, as the window's right-click menu: one piece, its material shared, the same refusals", () => {
  withFolder((folder) => {
    const editor = new AiEditor(workspace(false));
    editor.newMod(join(folder, "mod.bnzsession"));
    type Shown = { id: string; group: string | null; bakedTogether?: true; solid?: { material: string } };
    const shown = (id: string): Shown | undefined => (editor.describe() as unknown as { elements: readonly Shown[] }).elements.find((element) => element.id === id);
    const add = (card: string, x: number): string => (editor.addElement(card, [x, 0, 0]) as { added: string }).added;
    const [a, b, c] = [add("builtin:VoxelSolid/write", 0), add("builtin:VoxelSolid/write", 5), add("builtin:VoxelSolid/write", 10)];
    const erase = add("builtin:VoxelSolid/erase", 5);
    assert.throws(() => editor.bakeTogether({}), /Give ids/);
    assert.throws(() => editor.bakeTogether({ ids: [a] }), /Choose two or more/);
    assert.throws(() => editor.bakeTogether({ ids: [a, erase] }), /is not a Write block/);
    const made = editor.bakeTogether({ ids: [a, b] }) as { group: string; members: string[]; pieces: number };
    assert.deepEqual([made.members, made.pieces], [[a, b], 1]);
    assert.deepEqual([a, b, c].map((id) => shown(id)?.bakedTogether), [true, true, undefined]);
    assert.throws(() => editor.bakeTogether({ group: made.group }), /already baked together/);
    assert.throws(() => editor.groupElements([a, c]), /bake it apart first/);
    assert.throws(() => editor.addToGroup([erase], made.group), /is not a Write block/);
    // Another cell size is refused; the piece's own goes to all its blocks.
    editor.setBlock(c, { cellSize: 0.5 });
    assert.throws(() => editor.addToGroup([c], made.group), /cells of 0\.5 m/);
    editor.setBlock(b, { cellSize: 0.5 });
    assert.equal((editor.addToGroup([c], made.group) as { members: string[] }).members.length, 3);
    // A script is offered the piece once, under its group's name; one that used it is told when it is baked apart.
    const script = add("builtin:Script", 30);
    const other = add("builtin:VoxelSolid/write", 60);
    editor.setScript(script, { start: { kind: "broken", target: other }, steps: [{ then: [{ kind: "break", target: a }] }] });
    const apart = editor.bakeApart(made.group) as { bakedApart: string; note?: string };
    assert.equal(apart.bakedApart, made.group);
    assert.match(apart.note ?? "", /1 script used the piece/);
    assert.deepEqual([shown(a)?.bakedTogether, shown(a)?.group], [undefined, made.group]);
    assert.throws(() => editor.bakeApart(made.group), /is not baked together/);
    editor.undo();
    assert.equal(shown(a)?.bakedTogether, true);
  });
});

test("a Water block: placed, its type and look changed, turned around the vertical only, as the window offers it", () => {
  withFolder((folder) => {
    const editor = new AiEditor(workspace(false));
    editor.newMod(join(folder, "mod.bnzsession"));
    const water = (editor.addElement("builtin:Water", [0, 10, 0]) as { added: string }).added;
    const shown = (): { water?: { type: string; look: string }; can: { rotate: string } } | undefined =>
      (editor.describe() as { elements: readonly { id: string; water?: { type: string; look: string }; can: { rotate: string } }[] }).elements.find((element) => element.id === water);
    assert.deepEqual([shown()?.water, shown()?.can.rotate], [{ type: "normal", look: "melt" }, "vertical"]);
    editor.setWater(water, { type: "icy", look: "iceTrial" });
    assert.deepEqual(shown()?.water, { type: "icy", look: "iceTrial" });
    assert.throws(() => editor.setWater(water, { type: "lava" }), /type must be one of normal, poison, icy/);
    assert.throws(() => editor.setWater(water, { look: "sea" }), /look must be one of/);
    assert.throws(() => editor.transformElement(water, { rotation: [10, 0, 0] }), /around the vertical only/);
    const reset = (editor.describe() as { elements: readonly { id: string; worldReset?: object }[] }).elements.find((element) => element.worldReset !== undefined);
    assert.throws(() => editor.setWater(reset?.id, { type: "poison" }), /not a Water block/);
  });
});

interface RainElement {
  readonly id: string;
  readonly position: readonly number[];
  readonly rain?: { readonly model: string; readonly interval: number; readonly height: number; readonly behaviour: string; readonly digDepth: number; readonly target: string | null; readonly seed: number; readonly priority: number };
}

test("a custom rain's Properties: its shape, its sliders by their steps, what it does, what it falls on", () => {
  withFolder((folder) => {
    const editor = new AiEditor(workspace(false));
    editor.newMod(join(folder, "mod.bnzsession"));
    const rain = (editor.addElement("builtin:CustomRain", [0, 0, 0]) as { added: string }).added;
    const other = (editor.addElement("builtin:CustomRain", [50, 0, 0]) as { added: string }).added;
    const shown = (): RainElement | undefined => (editor.describe() as { elements: readonly RainElement[] }).elements.find((element) => element.id === rain);
    const y = shown()?.position[1] ?? 0;
    // A cylinder stands on its place: the same space, its base moved down by half its height (40 m tall).
    editor.setRain(rain, { shape: "cylinder", interval: 2.5, height: 0.3, seed: 42, priority: -3 });
    let read = shown();
    assert.deepEqual([read?.rain?.model, read?.position[1], read?.rain?.interval, read?.rain?.height, read?.rain?.seed, read?.rain?.priority], ["AreaCylinderBase", y - 20, 2.5, 0.3, 42, -3]);
    assert.throws(() => editor.setRain(rain, { interval: 1.1 }), /interval must be 0\.25 to 20, by 0\.25/);
    assert.throws(() => editor.setRain(rain, { slopeLimit: 92 }), /by 5/);
    assert.throws(() => editor.setRain(rain, { seed: 1.5 }), /whole number/);
    assert.throws(() => editor.setRain(rain, { behaviour: "flood" }), /paint, onTop, dig/);
    // The dig depth only for a digging rain, as the slider shows only then.
    assert.throws(() => editor.setRain(rain, { digDepth: 1 }), /Only a digging rain/);
    editor.setRain(rain, { behaviour: "dig", digDepth: 1.25 });
    // It falls on any material, or on one the mod has (without the game: what the rains leave).
    assert.throws(() => editor.setRain(rain, { target: "Lava_Type_00" }), /Snow_Type_00/);
    editor.setRain(rain, { target: "Snow_Type_00" });
    read = shown();
    assert.deepEqual([read?.rain?.behaviour, read?.rain?.digDepth, read?.rain?.target], ["dig", 1.25, "Snow_Type_00"]);
    editor.setRain(rain, { target: null, shape: "box" });
    assert.deepEqual([shown()?.rain?.target, shown()?.rain?.model, shown()?.position[1]], [null, "AreaCubeCenter", y]);
    assert.throws(() => editor.setRain("p1", { seed: 2 }), /is not a custom rain/);
    assert.ok(other !== rain);
  });
});

interface ScriptElement {
  readonly id: string;
  readonly script?: {
    readonly form: string;
    readonly remembered: boolean;
    readonly color: string;
    readonly start: { readonly kind: string; readonly target: string } | null;
    readonly steps: readonly { readonly wait: number; readonly then: readonly { readonly kind: string; readonly target: string }[] }[];
    readonly rules: readonly { readonly id: string; readonly when: string; readonly events: readonly { readonly kind: string; readonly target: string }[] }[];
  };
}

test("a Script block's Properties: memory, colour, form, start, steps and rules, with the window's choices", () => {
  withFolder((folder) => {
    const editor = new AiEditor(workspace(false));
    editor.newMod(join(folder, "mod.bnzsession"));
    const script = (editor.addElement("builtin:Script", [0, 0, 0]) as { added: string }).added;
    const other = (editor.addElement("builtin:Script", [20, 0, 0]) as { added: string }).added;
    const wall = (editor.addElement("builtin:VoxelSolid/write", [40, 0, 0]) as { added: string }).added;
    const shown = (): ScriptElement["script"] => (editor.describe() as { elements: readonly ScriptElement[] }).elements.find((element) => element.id === script)?.script;
    editor.setScript(script, { remembered: false, color: "teal", start: { kind: "broken", target: wall }, steps: [{ wait: 2.5, then: [{ kind: "disappear", target: wall }] }, { then: [] }] });
    let read = shown();
    assert.deepEqual([read?.remembered, read?.color, read?.start?.target, read?.steps.length, read?.steps[0]?.wait, read?.steps[0]?.then[0]?.kind, read?.steps[1]?.wait], [false, "teal", wall, 2, 2.5, "disappear", 0]);
    // The window's menus: a start is a banana taken, a Write block broken or a talk ended; each kind names what fits it.
    assert.throws(() => editor.setScript(script, { start: { kind: "rule", target: "r1" } }), /start\.kind must be one of taken, bananas, entered, beaten, broken, objectBroken, talked\./);
    assert.throws(() => editor.setScript(script, { start: { kind: "taken", target: wall } }), /nothing in the mod yet/);
    assert.throws(() => editor.setScript(script, { steps: [{ wait: 0, then: [{ kind: "break", target: other }] }] }), new RegExp(`${wall} \\(Cube Write\\)`));
    assert.throws(() => editor.setScript(script, { steps: [{ wait: 601 }] }), /0 to 600/);
    assert.throws(() => editor.setScript(script, { color: "black" }), /amber, red/);
    assert.throws(() => editor.setScript(script, { steps: Array.from({ length: 33 }, () => ({})) }), /at most 32/);
    // Rules: a rule waits for others of the script, or for another Script block's end, never for itself.
    editor.setScript(script, {
      form: "rules",
      rules: [
        { when: "any", events: [{ kind: "broken", target: wall }, { kind: "script", target: other }], wait: 1, then: [{ kind: "appear", target: wall }] },
        { events: [{ kind: "rule", target: "r1" }], then: [{ kind: "disappear", target: wall }] },
      ],
    });
    read = shown();
    assert.deepEqual([read?.form, read?.rules.map((rule) => rule.id), read?.rules[0]?.when, read?.rules[1]?.events[0]?.target, read?.steps.length], ["rules", ["r1", "r2"], "any", "r1", 2]);
    assert.throws(() => editor.setScript(script, { rules: [{ id: "r1", events: [{ kind: "rule", target: "r1" }] }] }), /nothing in the mod yet/);
    assert.throws(() => editor.setScript(script, { rules: [{ events: [{ kind: "script", target: script }] }] }), new RegExp(`${other} \\(Script\\)`));
    assert.throws(() => editor.setScript(script, { form: "lanes" }), /form must be one of steps, rules/);
    assert.throws(() => editor.setScript(wall, { color: "red" }), /is not a Script block/);
  });
});

test("a script starts when DK enters a Trigger area, or once the mod's bananas are taken: as the window's menus", () => {
  withFolder((folder) => {
    const editor = new AiEditor(workspace(false));
    editor.newMod(join(folder, "mod.bnzsession"));
    const script = (editor.addElement("builtin:Script", [0, 0, 0]) as { added: string }).added;
    const start = (): object | null | undefined => (editor.describe() as { elements: readonly ScriptElement[] }).elements.find((element) => element.id === script)?.script?.start;
    assert.throws(() => editor.setScript(script, { start: { kind: "entered", target: "p99" } }), /nothing in the mod yet/);
    const area = (editor.addElement("builtin:TriggerArea", [40, 0, 0]) as { added: string }).added;
    editor.rename({ id: area, name: "Statue terrace" });
    editor.transformElement(area, { scale: [20, 12, 20], rotation: [0, 45, 0] });
    editor.setScript(script, { start: { kind: "entered", target: area } });
    assert.deepEqual(start(), { kind: "entered", target: area });
    assert.throws(() => editor.setScript(script, { start: { kind: "entered", target: script } }), new RegExp(`${area} \\(Statue terrace\\)`));
    // All the bananas can be chosen before there is one; a number of them, only among those there are.
    editor.setScript(script, { start: { kind: "bananas" } });
    assert.deepEqual(start(), { kind: "bananas", target: "" });
    assert.throws(() => editor.setScript(script, { start: { kind: "bananas", count: 2 } }), /start\.count: the mod has no banana to count yet/);
    assert.throws(() => editor.setScript(script, { start: { kind: "entered", target: area, count: 2 } }), /start\.count is only for/);
    // An area is not shown nor hidden: the game has nothing there to show.
    assert.throws(() => editor.setScript(script, { steps: [{ then: [{ kind: "appear", target: area }] }] }), /target/);
  });
});

test("a Dig block's material is one of the Write blocks', as its Properties' list", () => {
  withFolder((folder) => {
    const editor = new AiEditor(workspace(false));
    editor.newMod(join(folder, "mod.bnzsession"));
    const write = (editor.addElement("builtin:VoxelSolid/write", [0, 0, 0]) as { added: string }).added;
    const dig = (editor.addElement("builtin:VoxelSolid/dig", [0, 0, 0]) as { added: string }).added;
    // A Write block's material is chosen in a palette (set_material); here the dig's list only.
    const blocks = (): readonly { readonly id: string; readonly block?: { readonly material?: string } }[] => (editor.describe() as { elements: readonly { readonly id: string; readonly block?: { readonly material?: string } }[] }).elements;
    assert.throws(() => editor.setBlock(write, { material: "Rock_Type_00" }), /Only a Dig block/);
    assert.throws(() => editor.setBlock(dig, { material: "Lava_Type_00" }), /Rock_Type_00/);
    editor.setBlock(dig, { material: "Rock_Type_00" });
    assert.equal(blocks().find((element) => element.id === dig)?.block?.material, "Rock_Type_00");
  });
});

test("a script made in the Script environment offers only its memory and colour in Properties", () => {
  const placed = withPlacement(newSublayer(), { assetKey: SCRIPT_KEY, label: "Script", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const id = placed.placements.at(-1)?.id ?? "";
  const lanes = withScript(placed, id, { ...DEFAULT_SCRIPT, form: "lanes", lanes: DEFAULT_LANES });
  const changed = withScriptChanged(lanes, () => undefined, id, { remembered: false, color: "pink" });
  assert.deepEqual([changed.placements.at(-1)?.script?.remembered, changed.placements.at(-1)?.script?.color], [false, "pink"]);
  assert.throws(() => withScriptChanged(lanes, () => undefined, id, { form: "steps" }), /Script environment \(lanes\).*not form/);
});

interface RegionView {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly description: string;
  readonly tasks: readonly { readonly text: string; readonly done: boolean }[];
  readonly box: { readonly min: readonly number[]; readonly max: readonly number[] };
}

test("a region: placed, sized, its Properties and To do list changed with the window's refusals, never turned; what is inside", () => {
  withFolder((folder) => {
    const editor = new AiEditor(workspace(false));
    editor.newMod(join(folder, "mod.bnzsession"));
    const region = (editor.addElement("builtin:Region", [0, 10, 0]) as { added: string }).added;
    const shown = (): RegionView | undefined => (editor.describe() as { regions: readonly RegionView[] }).regions.find((candidate) => candidate.id === region);
    assert.deepEqual(shown(), { id: region, name: "Region 1", color: "blue", description: "", tasks: [], box: { min: [-20, 8, -20], max: [20, 28, 20] } });
    const element = (editor.describe() as { elements: readonly { id: string; can: { rotate: string; scale: boolean } }[] }).elements.find((candidate) => candidate.id === region);
    assert.deepEqual([element?.can.rotate, element?.can.scale], ["no", true]);
    assert.throws(() => editor.transformElement(region, { rotation: [0, 45, 0] }), /cannot be turned/);
    editor.transformElement(region, { position: [5, 10, 5], scale: [10, 0, 10] });
    assert.deepEqual(shown()?.box, { min: [0, 9.5, 0], max: [10, 10.5, 10] });
    editor.setRegion(region, { name: " Village ", color: "amber", description: "Houses.", addTasks: ["Flatten", "Lamps", "Snow"] });
    editor.setRegion(region, { done: [0, 2], removeTasks: [1] });
    assert.deepEqual(shown(), {
      id: region,
      name: "Village",
      color: "amber",
      description: "Houses.",
      tasks: [
        { text: "Flatten", done: true },
        { text: "Snow", done: true },
      ],
      box: { min: [0, 9.5, 0], max: [10, 10.5, 10] },
    });
    editor.setRegion(region, { undone: [1] });
    assert.equal(shown()?.tasks[1]?.done, false);
    assert.throws(() => editor.setRegion(region, { name: "  " }), /needs a name/);
    assert.throws(() => editor.setRegion(region, { color: "gold" }), /color must be one of blue, teal/);
    assert.throws(() => editor.setRegion(region, { done: [7] }), /no task at this place/);
    assert.throws(() => editor.setRegion(region, { addTasks: [""] }), /needs a text/);
    assert.throws(() => editor.setRegion(region, { removeTasks: ["one"] }), /task numbers/);
    const cannon = (editor.describe() as Described).elements.find((candidate) => candidate.card === RETURN_CANNON_KEY);
    assert.throws(() => editor.setRegion(cannon?.id, { name: "x" }), /is not a region/);
    // Inside: what stands in its box (away from the sublayer's own blocks, which would be inside too).
    editor.transformElement(region, { position: [500, 500, 500], scale: [40, 40, 40] });
    const solid = (editor.addElement(SOLID_CARDS[0]?.key, [500, 500, 500]) as { added: string }).added;
    const inside = editor.regionElements(region) as { region: string; inside: readonly { id: string; card: string }[] };
    assert.equal(inside.region, "Village");
    assert.deepEqual(inside.inside.map((entry) => entry.id), [solid]);
    assert.throws(() => editor.regionElements(solid), /is not a region/);
    // Undo takes back the AI's last change, as the user's.
    editor.undo();
    assert.equal((editor.describe() as Described).elements.some((candidate) => candidate.id === solid), false);
  });
});

test("the MCP server started on its own answers in JSON only, and ends when the AI client closes its input", async () => {
  const root = join(import.meta.dirname, "..", "..");
  const server = spawn(process.execPath, [join(root, "editor", "ai", "mcpServer.ts")], { stdio: ["pipe", "pipe", "pipe"] });
  let output = "";
  server.stdout.setEncoding("utf-8").on("data", (chunk: string) => {
    output += chunk;
  });
  server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} })}\n`);
  server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" })}\n`);
  server.stdin.end();
  const code = await new Promise<number | null>((done) => server.on("exit", done));
  assert.equal(code, 0);
  const answers = output.trim().split("\n").map((line) => JSON.parse(line) as { id: number; result: { serverInfo?: { name: string }; tools?: unknown[] } });
  assert.deepEqual(answers.map((answer) => answer.id), [1, 2]);
  assert.equal(answers[0]?.result.serverInfo?.name, "kongrade-editor");
  assert.ok((answers[1]?.result.tools?.length ?? 0) >= 15);
});

test("Rename and Add to group follow the right-click menu, with its refusals", () => {
  withFolder((folder) => {
    const editor = new AiEditor(workspace(false));
    const made = editor.newMod(join(folder, "mod.bnzsession")) as Described;
    const cannon = made.elements.find((element) => element.card === RETURN_CANNON_KEY);
    const camera = made.elements.find((element) => element.card === INTRO_CAMERA_KEY);
    assert.ok(cannon !== undefined && camera !== undefined);
    const block = (): string => (editor.addElement("builtin:VoxelSolid/write", [0, 0, 0]) as { added: string }).added;
    const [first, second, third] = [block(), block(), block()];
    const group = (editor.groupElements([first, second]) as { group: string }).group;
    assert.deepEqual(editor.rename({ group, name: "Snowmen" }), { renamed: group, name: "Snowmen" });
    assert.deepEqual(editor.addToGroup([third], "Snowmen"), { group: "Snowmen", members: [first, second, third] });
    assert.throws(() => editor.addToGroup([third], "Snowmen"), /already in the group/);
    assert.throws(() => editor.addToGroup([third], group), /no group/);
    editor.rename({ id: cannon.id, name: "Cannon back to the layer above" });
    assert.equal((editor.describe() as Described).elements.find((element) => element.id === cannon.id)?.name, "Cannon back to the layer above");
    assert.throws(() => editor.rename({ id: camera.id, name: "Mine" }), /keeps its name/);
    assert.throws(() => editor.rename({ id: first, name: " " }), /1 to 60/);
    assert.throws(() => editor.rename({ name: "Nothing" }), /one of the two/);
    const other = (editor.groupElements([block(), block()]) as { group: string }).group;
    assert.throws(() => editor.rename({ group: other, name: "Snowmen" }), /Another group/);
  });
});

test("not affected by rain, as the Properties' checkbox: a Write block, a whole baked piece, and nothing a rain never paints", () => {
  withFolder((folder) => {
    const editor = new AiEditor(workspace(false));
    editor.newMod(join(folder, "mod.bnzsession"));
    type Shown = { id: string; notAffectedByRain?: true };
    const refusing = (): string[] => (editor.describe() as unknown as { elements: readonly Shown[] }).elements.filter((element) => element.notAffectedByRain === true).map((element) => element.id);
    const add = (card: string, x: number): string => (editor.addElement(card, [x, 0, 0]) as { added: string }).added;
    const [gift, knot, loop] = [add("builtin:VoxelSolid/write", 0), add("builtin:VoxelSolid/write", 20), add("builtin:VoxelSolid/write", 25)];
    const [erase, rain] = [add("builtin:VoxelSolid/erase", 40), add("builtin:CustomRain", 0)];
    editor.bakeTogether({ ids: [knot, loop] });
    assert.deepEqual(editor.setNotAffectedByRain({ ids: [gift, loop], notAffected: true }), { changed: [gift, knot, loop], notAffected: true });
    assert.deepEqual(refusing(), [gift, knot, loop]);
    editor.save();
    editor.openMod(join(folder, "mod.bnzsession"));
    assert.deepEqual(refusing(), [gift, knot, loop], "kept in the session");
    editor.setNotAffectedByRain({ ids: [knot], notAffected: false });
    assert.deepEqual(refusing(), [gift]);
    for (const id of [erase, rain]) {
      assert.throws(() => editor.setNotAffectedByRain({ ids: [id], notAffected: true }), /takes no rain/);
    }
    assert.throws(() => editor.setNotAffectedByRain({ ids: [gift] }), /true or false/);
    assert.throws(() => editor.setNotAffectedByRain({ ids: ["p99"], notAffected: true }));
  });
});

test("the user's builds: listed, placed whole, still baked, as a click on their card; adding one is the window's", () => {
  withFolder((folder) => {
    // A bow of two blocks baked together, kept from a first mod.
    const first = new AiEditor(workspace(false));
    first.newMod(join(folder, "first.bnzsession"));
    const write = SOLID_CARDS[0]!.key;
    const ids = [[0, 0, 0], [4, 0, 0]].map((position) => (first.addElement(write, position) as { added: string }).added);
    const { group } = first.bakeTogether({ ids }) as { group: string };
    first.rename({ group, name: "Gift bow" });
    first.save();
    const document = readSession(readFileSync(join(folder, "first.bnzsession"), "utf-8")).create.document!;
    const build = { ...buildToAdd(document, "Gift bow", "2026-12-22T12:00:00.000Z"), picture: { image: "data:image/webp;base64,AAAA", frames: 8 } };
    assert.throws(() => buildToAdd(document, "Gift", ""), /group must be the name/);
    assert.throws(() => first.inView(), /open/);

    // Read from the user's folder, beside the catalogue, as the window keeps them.
    writeBuildsFile(join(folder, BUILDS_FILE_NAME), { version: 1, builds: [build] });
    const second = new AiEditor(userWorkspace(folder, { BNZ_VIEWER_CATALOGUE_FILE: join(folder, "catalogue.json") }));
    second.newMod(join(folder, "second.bnzsession"));
    const card = (second.catalogue("gift") as { key: string }[])[0]!;
    assert.deepEqual(card, { key: build.key, name: "Gift bow", from: "My builds", elements: 2, baked: true });
    assert.deepEqual(second.showPictures({ cards: [card.key] }), { pictures: [{ of: card.key, name: "Gift bow", image: build.picture.image }] });
    const placed = second.addElement(card.key, [10, 5, 0]) as { added: string[]; group: string };
    assert.equal(placed.group, "Gift bow");
    const elements = (second.describe() as Described).elements.filter((element) => placed.added.includes(element.id));
    assert.deepEqual(elements.map((element) => element.position), [[8, 5, 0], [12, 5, 0]]);
    const count = (): number => (second.describe() as Described).elements.length;
    const before = count();
    assert.equal((second.addElement(card.key, [30, 5, 0]) as { group: string }).group, "Gift bow 2");
    assert.equal(count(), before + 2);
    second.undo();
    assert.equal(count(), before, "one step of the history");
  });
});

test("the builds' file: a damaged one is copied beside before it is written over", () => {
  withFolder((folder) => {
    const path = join(folder, BUILDS_FILE_NAME);
    assert.deepEqual(readBuildsFile(path), []);
    writeFileSync(path, "{ not json");
    assert.deepEqual(readBuildsFile(path), []);
    writeBuildsFile(path, { version: 1, builds: [] });
    assert.equal(readFileSync(`${path}.unread`, "utf-8"), "{ not json");
    assert.deepEqual(JSON.parse(readFileSync(path, "utf-8")), { version: 1, builds: [] });
  });
});
