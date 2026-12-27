/**
 * What the Parameters page asks the rest of the editor for, and what each of its topics receives.
 */

import type { AiApp, AiAppsView } from "../../viewer/aiLink/aiAppTypes.ts";
import type { InterfaceSettings, SettingsView } from "../../viewer/settings/appSettings.ts";
import type { HotkeyAction } from "../../viewer/settings/hotkeys.ts";
import type { ClearablePart, StorageView } from "../../viewer/settings/storageTypes.ts";

export interface SettingsActions {
  readonly change: (change: Partial<InterfaceSettings>) => void;
  readonly chooseRecompInstallFolder: () => void;
  readonly aiApps: () => Promise<AiAppsView>;
  readonly linkAiApp: (app: AiApp, link: boolean) => Promise<AiAppsView>;
  readonly copyAiSettings: () => Promise<void>;
  readonly storage: () => Promise<StorageView>;
  readonly clearStorage: (part: ClearablePart) => Promise<StorageView>;
  /** How many 3D models the catalogue has. */
  readonly modelCount: () => number;
  /** Deletes all the 3D models of the catalogue. */
  readonly deleteModels: () => Promise<StorageView>;
  /** Opens the page of the project in the user's browser. */
  readonly openProjectPage: () => void;
}

export interface ShownSettings {
  readonly view: SettingsView;
  readonly settings: SettingsView["settings"];
  readonly actions: SettingsActions;
  /** The shortcut that waits for its new key, or null. */
  readonly recording: HotkeyAction | null;
  readonly recordFor: (action: HotkeyAction | null) => void;
}
