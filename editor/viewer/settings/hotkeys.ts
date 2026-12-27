/**
 * The keys that the user can choose for some actions of the window.
 */

import { isJsonObject, type JsonObject, type JsonValue } from "../../../core/formats/json.ts";

/** Choose a mode, or show and hide the info window, the labels and the look of the game. */
export const HOTKEY_ACTIONS = ["mode-scene", "mode-source", "mode-area", "mode-action", "info", "labels", "render"] as const;
export type HotkeyAction = (typeof HOTKEY_ACTIONS)[number];

/** The key of each action, as `hotkeyOf` gives it. It is empty when the action has no key. */
export type Hotkeys = Readonly<Record<HotkeyAction, string>>;

export const DEFAULT_HOTKEYS: Hotkeys = {
  "mode-scene": "1",
  "mode-source": "2",
  "mode-area": "3",
  "mode-action": "4",
  info: "i",
  labels: "l",
  render: "r",
};

const NO_HOTKEYS = HOTKEY_ACTIONS.reduce(withoutKey, DEFAULT_HOTKEYS);
const FUNCTION_KEY = /^F([1-9]|1[0-2])$/;

/** The modes that older versions of the editor had, or still have. */
const OLD_AND_NEW_MODES = ["mode-voxel", "mode-modifier", "mode-object", "mode-box", "mode-area", "mode-action", "mode-source", "mode-scene"];

/**
 * The name of a key that the user can choose: a letter, a digit, a sign, or F1 to F12. Null for the other keys, such as
 * Escape or Enter, because they have a use already. `key` is what the browser calls the key (`KeyboardEvent.key`).
 */
export function hotkeyOf(key: string): string | null {
  if (FUNCTION_KEY.test(key)) {
    return key;
  }
  return [...key].length === 1 && key.trim() !== "" ? key.toLowerCase() : null;
}

/** The key as the user reads it. */
export function hotkeyLabel(key: string): string {
  return key.length === 1 ? key.toUpperCase() : key;
}

/**
 * Gives a key to an action. The action that had this key has none any more. An empty key takes the key of the action
 * away.
 */
export function assignHotkey(hotkeys: Hotkeys, action: HotkeyAction, key: string): Hotkeys {
  const formerOwner = key === "" ? null : actionOfHotkey(hotkeys, key);
  const freed = formerOwner === null ? hotkeys : withoutKey(hotkeys, formerOwner);
  return { ...freed, [action]: key };
}

export function actionOfHotkey(hotkeys: Hotkeys, key: string): HotkeyAction | null {
  return HOTKEY_ACTIONS.find((action) => hotkeys[action] === key) ?? null;
}

function withoutKey(hotkeys: Hotkeys, action: HotkeyAction): Hotkeys {
  return { ...hotkeys, [action]: "" };
}

/**
 * Reads the keys. When a key is wrong, or when two actions have the same one, the answer is `current`. An action that
 * is missing gets its default key, unless another action has it.
 */
export function readHotkeys(stored: JsonValue | undefined, current: Hotkeys): Hotkeys {
  if (!isJsonObject(stored)) {
    return current;
  }
  const values = withoutOldModes(stored);
  const given = HOTKEY_ACTIONS.filter((action) => action in values);
  const missing = HOTKEY_ACTIONS.filter((action) => !given.includes(action) && given.every((other) => values[other] !== DEFAULT_HOTKEYS[action]));
  let hotkeys = missing.reduce((made, action) => assignHotkey(made, action, DEFAULT_HOTKEYS[action]), NO_HOTKEYS);
  for (const action of given) {
    const key = values[action];
    if (typeof key !== "string" || !isFreeKey(hotkeys, key)) {
      return current;
    }
    hotkeys = assignHotkey(hotkeys, action, key);
  }
  return hotkeys;
}

function isFreeKey(hotkeys: Hotkeys, key: string): boolean {
  return key === "" || (hotkeyOf(key) === key && actionOfHotkey(hotkeys, key) === null);
}

/**
 * The settings of an older version had keys for other modes. The keys of all the modes are then left out, and the modes
 * get their default keys.
 */
function withoutOldModes(values: JsonObject): JsonObject {
  if (!("mode-voxel" in values) && !("mode-box" in values)) {
    return values;
  }
  return Object.fromEntries(Object.entries(values).filter(([name]) => !OLD_AND_NEW_MODES.includes(name)));
}
