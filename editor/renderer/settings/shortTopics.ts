/**
 * The topics of the Parameters page that only have a few choices.
 */

import { GAME_LANGUAGES } from "../../../core/bnzon/gameLanguages.ts";
import { HISTORY_STEPS } from "../../viewer/document/editHistory.ts";
import { AUTOSAVE_MINUTES, INFO_MAX_WIDTHS, INTERFACE_SIZES, MENU_ICON_SIZES } from "../../viewer/settings/appSettings.ts";
import { LANGUAGE_NAMES } from "../../viewer/texts/languages.ts";
import { text } from "../strings.ts";
import { settingChoices, settingFolder, settingHelp, settingSwitch } from "./settingControls.ts";
import type { ShownSettings } from "./settingsActions.ts";

export function installTopic({ view, actions }: ShownSettings): HTMLElement[] {
  const words = text.settingsPage;
  return [settingFolder(words.recompInstallFolder, view.recompInstallFolder, () => actions.chooseRecompInstallFolder()), settingHelp(words.recompInstallHelp)];
}

export function sizeTopic({ settings, actions }: ShownSettings): HTMLElement[] {
  const words = text.settingsPage;
  const sizes = INTERFACE_SIZES.map((size) => ({ value: size, name: `${size} %` }));
  const iconSizes = MENU_ICON_SIZES.map((size) => ({ value: size, name: words.menuIconSizes[size] }));
  return [
    settingChoices(words.interfaceSize, sizes, settings.interfaceSize, (interfaceSize) => actions.change({ interfaceSize })),
    settingChoices(words.menuIcons, iconSizes, settings.menuIcons, (menuIcons) => actions.change({ menuIcons })),
    settingHelp(settings.menuIcons === "auto" ? words.menuIconsAuto : words.menuIconsFixed),
  ];
}

export function windowTopic({ settings, actions }: ShownSettings): HTMLElement[] {
  const words = text.settingsPage;
  const widths = INFO_MAX_WIDTHS.map((width) => ({ value: width, name: width === 0 ? words.noLimit : `${width} px` }));
  return [
    settingChoices(words.infoMaxWidth, widths, settings.infoMaxWidth, (infoMaxWidth) => actions.change({ infoMaxWidth })),
    settingHelp(words.infoMaxWidthHelp),
  ];
}

export function saveTopic({ settings, actions }: ShownSettings): HTMLElement[] {
  const words = text.settingsPage;
  const minutes = AUTOSAVE_MINUTES.map((each) => ({ value: each, name: `${each} min` }));
  return [
    settingFolder(words.saveFolder, settings.saveFolder, null),
    settingHelp(words.saveFolderSoon),
    settingSwitch(words.autosave, settings.autosave, (autosave) => actions.change({ autosave })),
    settingChoices(words.autosaveEvery, minutes, settings.autosaveMinutes, (autosaveMinutes) => actions.change({ autosaveMinutes })),
    settingHelp(words.autosaveHelp),
  ];
}

export function historyTopic({ settings, actions }: ShownSettings): HTMLElement[] {
  const words = text.settingsPage;
  const steps = HISTORY_STEPS.map((count) => ({ value: count, name: String(count) }));
  return [settingChoices(words.historySteps, steps, settings.historySteps, (historySteps) => actions.change({ historySteps })), settingHelp(words.historyHelp)];
}

/** The language that the texts of the mods show in. The editor itself is in English. */
export function languageTopic({ settings, actions }: ShownSettings): HTMLElement[] {
  const words = text.settingsPage;
  const languages = GAME_LANGUAGES.map((language) => ({ value: language, name: LANGUAGE_NAMES[language] }));
  return [
    settingChoices(words.dialogueLanguage, languages, settings.dialogueLanguage, (dialogueLanguage) => actions.change({ dialogueLanguage })),
    settingHelp(words.dialogueLanguageHelp),
  ];
}
