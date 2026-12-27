/**
 * The settings of the app. The file gives them, and what is missing has a usual value. The window can only choose among
 * listed values. The last tests are about the patterns of the dithering.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_SETTINGS } from "../../editor/viewer/settings/appSettings.ts";
import { clusteredDitherMatrix } from "../../editor/viewer/settings/clusteredDither.ts";
import { actionOfHotkey, assignHotkey, DEFAULT_HOTKEYS, hotkeyOf } from "../../editor/viewer/settings/hotkeys.ts";
import { wheelDistanceFactor } from "../../editor/viewer/settings/mouseMoves.ts";
import { changeInterfaceSettings, readAppSettings } from "../../editor/viewer/settings/readAppSettings.ts";
import { maxSamplesOf } from "../../editor/viewer/settings/terrainDetail.ts";

test("keys saved before the four modes give the four modes their default keys; the other actions keep theirs", () => {
  const settings = readAppSettings({ hotkeys: { "mode-voxel": "1", "mode-object": "3", "mode-area": "4", "mode-action": "5", info: "k" } });
  assert.equal(settings.hotkeys["mode-scene"], "1");
  assert.equal(settings.hotkeys["mode-source"], "2");
  assert.equal(settings.hotkeys["mode-area"], "3");
  assert.equal(settings.hotkeys["mode-action"], "4");
  assert.equal(settings.hotkeys.info, "k");
  // An even older file, with the choice "mode-box".
  assert.equal(readAppSettings({ hotkeys: { "mode-area": "7", "mode-box": "8" } }).hotkeys["mode-area"], "3");
});

test("a settings file without parameters gives the defaults", () => {
  assert.deepEqual(readAppSettings({ lastMod: "x.bnzmap" }), DEFAULT_SETTINGS);
});

test("stored values that are not valid are replaced by their defaults", () => {
  const settings = readAppSettings({ ditherSize: 5, seeThrough: 30, mouseLayout: "nope", saveFolder: "" });
  assert.equal(settings.ditherSize, DEFAULT_SETTINGS.ditherSize);
  assert.equal(settings.seeThrough, 30);
  assert.equal(settings.mouseLayout, DEFAULT_SETTINGS.mouseLayout);
  assert.equal(settings.saveFolder, null);
});

test("the window changes only interface choices, only to listed values, never a folder", () => {
  const changed = changeInterfaceSettings(DEFAULT_SETTINGS, {
    mouseLayout: "pan-left",
    interfaceSize: 125,
    infoMaxWidth: 333,
    autosave: "yes",
    saveFolder: "C:\\Windows",
  });
  assert.equal(changed.mouseLayout, "pan-left");
  assert.equal(changed.interfaceSize, 125);
  assert.equal(changed.infoMaxWidth, DEFAULT_SETTINGS.infoMaxWidth);
  assert.equal(changed.autosave, DEFAULT_SETTINGS.autosave);
  assert.equal(changed.saveFolder, null);
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, null), DEFAULT_SETTINGS);
  assert.equal(DEFAULT_SETTINGS.menuIcons, "auto");
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { menuIcons: "large" }).menuIcons, "large");
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { menuIcons: "huge" }).menuIcons, "auto");
});

test("the 4 × 4 clustered dither is the pattern the viewer always had", () => {
  assert.deepEqual(clusteredDitherMatrix(4), [12, 5, 6, 13, 4, 0, 1, 7, 11, 3, 2, 8, 15, 10, 9, 14]);
});

test("every dither size uses each threshold once, growing from the middle", () => {
  for (const size of [2, 4, 6, 8, 10]) {
    const matrix = clusteredDitherMatrix(size);
    assert.deepEqual([...matrix].sort((a, b) => a - b), Array.from({ length: size * size }, (_, index) => index));
    const middle = Math.floor(size / 2) - 1;
    assert.ok((matrix[middle * size + middle] ?? Infinity) < 4, `${size}: the middle comes first`);
    assert.ok((matrix[0] ?? 0) >= size * size - 4, `${size}: the corners come last`);
  }
});

test("a shortcut is a letter, a digit, a sign or F1 to F12; other keys keep their own use", () => {
  assert.equal(hotkeyOf("I"), "i");
  assert.equal(hotkeyOf("7"), "7");
  assert.equal(hotkeyOf(";"), ";");
  assert.equal(hotkeyOf("F2"), "F2");
  for (const key of ["Escape", "Enter", "Tab", "ArrowUp", " ", "Shift", "F13"]) {
    assert.equal(hotkeyOf(key), null, key);
  }
});

test("giving a key to an action takes it from the action that had it", () => {
  const changed = assignHotkey(DEFAULT_HOTKEYS, "info", "l");
  assert.equal(changed.info, "l");
  assert.equal(changed.labels, "");
  assert.equal(actionOfHotkey(changed, "l"), "info");
  assert.equal(actionOfHotkey(changed, "i"), null);
  assert.equal(assignHotkey(DEFAULT_HOTKEYS, "render", "").render, "");
});

test("hotkeys from the window or the file are kept only when each key is valid and used once", () => {
  const swapped = { ...DEFAULT_HOTKEYS, info: "l", labels: "i" };
  assert.deepEqual(changeInterfaceSettings(DEFAULT_SETTINGS, { hotkeys: swapped }).hotkeys, swapped);
  const twice = { ...DEFAULT_HOTKEYS, info: "r" };
  assert.deepEqual(changeInterfaceSettings(DEFAULT_SETTINGS, { hotkeys: twice }).hotkeys, DEFAULT_HOTKEYS);
  const notAKey = { ...DEFAULT_HOTKEYS, render: "Escape" };
  assert.deepEqual(readAppSettings({ hotkeys: notAKey }).hotkeys, DEFAULT_HOTKEYS);
  assert.deepEqual(readAppSettings({ hotkeys: { ...DEFAULT_HOTKEYS, render: "" } }).hotkeys.render, "");
});

test("the zoom speed is kept between 0.2 and 3, in steps of 0.1", () => {
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { zoomSpeed: 1.73 }).zoomSpeed, 1.7);
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { zoomSpeed: 50 }).zoomSpeed, 3);
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { zoomSpeed: 0 }).zoomSpeed, 0.2);
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { zoomSpeed: "fast" }).zoomSpeed, 1);
  // The speed of the moves has the same limits.
  assert.equal(DEFAULT_SETTINGS.panSpeed, 1);
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { panSpeed: 2.04 }).panSpeed, 2);
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { panSpeed: 9 }).panSpeed, 3);
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { panSpeed: null }).panSpeed, 1);
  // The detail of the ground has a name, and is High at first. Full keeps all the samples.
  assert.equal(DEFAULT_SETTINGS.terrainDetail, "4");
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { terrainDetail: "full" }).terrainDetail, "full");
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { terrainDetail: "ultra" }).terrainDetail, "4");
  assert.equal(maxSamplesOf("1.5"), 1_500_000);
  assert.equal(maxSamplesOf("full"), Number.POSITIVE_INFINITY);
  // The names of the first versions become steps of the slider.
  assert.equal(readAppSettings({ terrainDetail: "light" }).terrainDetail, "1.5");
  assert.equal(readAppSettings({ terrainDetail: "high" }).terrainDetail, "4");
  // Space exchanges the buttons that turn and move the view. It is off at first, and can only be a yes or a no.
  assert.equal(DEFAULT_SETTINGS.spaceSwapsDrag, false);
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { spaceSwapsDrag: true }).spaceSwapsDrag, true);
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { spaceSwapsDrag: "yes" }).spaceSwapsDrag, false);
});

test("the texture size is kept between 0.5 and 16 metres, in steps of 0.5", () => {
  assert.equal(DEFAULT_SETTINGS.textureSize, 4);
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { textureSize: 2.7 }).textureSize, 2.5);
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { textureSize: 100 }).textureSize, 16);
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { textureSize: 0 }).textureSize, 0.5);
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { textureSize: "big" }).textureSize, 4);
});

test("one wheel notch zooms like the view: 0.95 to the power of the zoom speed", () => {
  assert.equal(wheelDistanceFactor(-100, 0, 1), 0.95);
  assert.ok(Math.abs(wheelDistanceFactor(100, 0, 1) - 1 / 0.95) < 1e-12);
  assert.ok(Math.abs(wheelDistanceFactor(-100, 0, 2) - 0.95 * 0.95) < 1e-12, "twice as strong");
  assert.equal(wheelDistanceFactor(-3, 1, 1), wheelDistanceFactor(-48, 0, 1), "lines count as 16 pixels");
  assert.equal(wheelDistanceFactor(0, 0, 1), 1);
});

test("hotkeys stored before a new action keep their keys; the new action gets its default key when it is free", () => {
  const { render: _render, ...before } = { ...DEFAULT_HOTKEYS, info: "f" };
  const read = readAppSettings({ hotkeys: before }).hotkeys;
  assert.equal(read.info, "f");
  assert.equal(read.render, DEFAULT_HOTKEYS.render);
  const { render: _again, ...taken } = { ...DEFAULT_HOTKEYS, info: DEFAULT_HOTKEYS.render };
  const readTaken = readAppSettings({ hotkeys: taken }).hotkeys;
  assert.equal(readTaken.info, DEFAULT_HOTKEYS.render);
  assert.equal(readTaken.render, "");
});

test("showing all the sublayers at once is off by default, and only a true or false changes it", () => {
  assert.equal(DEFAULT_SETTINGS.showAllSublayers, false);
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { showAllSublayers: true }).showAllSublayers, true);
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { showAllSublayers: "yes" }).showAllSublayers, false);
});

test("glass is drawn as glass by default, and only a true or false changes it", () => {
  assert.equal(DEFAULT_SETTINGS.glass, true);
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { glass: false }).glass, false);
  assert.equal(changeInterfaceSettings(DEFAULT_SETTINGS, { glass: "off" }).glass, true);
});
