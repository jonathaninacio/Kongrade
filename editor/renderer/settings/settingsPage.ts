/**
 * The Parameters page: its topics on the left, and the settings of the chosen topic beside them.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import type { SettingsView } from "../../viewer/settings/appSettings.ts";
import { assignHotkey, type HotkeyAction, hotkeyOf } from "../../viewer/settings/hotkeys.ts";
import { text } from "../strings.ts";
import { aboutTopic } from "./aboutTopic.ts";
import { aiTopic } from "./aiTopic.ts";
import { controlsTopic } from "./controlsTopic.ts";
import { renderTopic } from "./renderTopic.ts";
import type { SettingsActions, ShownSettings } from "./settingsActions.ts";
import { historyTopic, installTopic, languageTopic, saveTopic, sizeTopic, windowTopic } from "./shortTopics.ts";
import { storageTopic } from "./storageTopic.ts";
import { transparencyTopic } from "./transparencyTopic.ts";

/** The topics in their order. "About" is always the last one. */
const TOPICS = ["install", "controls", "transparency", "render", "size", "window", "save", "history", "storage", "language", "ai", "about"] as const;
export type SettingsTopic = (typeof TOPICS)[number];

const TOPIC_CONTENTS: Readonly<Record<SettingsTopic, (shown: ShownSettings) => readonly HTMLElement[]>> = {
  install: installTopic,
  controls: controlsTopic,
  transparency: transparencyTopic,
  render: renderTopic,
  size: sizeTopic,
  window: windowTopic,
  save: saveTopic,
  history: historyTopic,
  storage: storageTopic,
  language: languageTopic,
  ai: aiTopic,
  about: aboutTopic,
};

export class SettingsPage {
  readonly #body: HTMLElement;
  readonly #actions: SettingsActions;
  readonly #topicButtons = new Map<SettingsTopic, HTMLButtonElement>();
  #topic: SettingsTopic = "install";
  #view: SettingsView | null = null;
  /** The shortcut that waits for its new key. */
  #recording: HotkeyAction | null = null;

  constructor(nav: HTMLElement, body: HTMLElement, actions: SettingsActions) {
    this.#body = body;
    this.#actions = actions;
    // The page reads the keys before the rest of the window. While a new key is awaited, no shortcut works.
    window.addEventListener("keydown", (event) => this.#recordKey(event), true);
    for (const topic of TOPICS) {
      const button = makeElement("button", text.settingsPage.topics[topic]);
      button.id = `settings-topic-${topic}`;
      button.addEventListener("click", () => this.showTopic(topic));
      nav.append(button);
      this.#topicButtons.set(topic, button);
    }
  }

  /** Shows the settings again after a change. */
  show(view: SettingsView): void {
    this.#view = view;
    this.#render();
  }

  showTopic(topic: SettingsTopic): void {
    this.#topic = topic;
    this.#recordFor(null);
  }

  #render(): void {
    for (const [topic, button] of this.#topicButtons) {
      button.classList.toggle("selected", topic === this.#topic);
    }
    const title = makeElement("h2", text.settingsPage.topics[this.#topic]);
    if (this.#view === null) {
      this.#body.replaceChildren(title);
      return;
    }
    const shown: ShownSettings = {
      view: this.#view,
      settings: this.#view.settings,
      actions: this.#actions,
      recording: this.#recording,
      recordFor: (action) => this.#recordFor(action),
    };
    this.#body.replaceChildren(title, ...TOPIC_CONTENTS[this.#topic](shown));
  }

  /** Waits for the new key of a shortcut, or stops waiting. */
  #recordFor(action: HotkeyAction | null): void {
    this.#recording = action;
    this.#render();
  }

  /** Escape keeps the old key. Backspace and Delete leave the shortcut without a key. */
  #recordKey(event: KeyboardEvent): void {
    const action = this.#recording;
    if (action === null || this.#view === null) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.key === "Escape") {
      this.#recordFor(null);
      return;
    }
    const key = event.key === "Backspace" || event.key === "Delete" ? "" : hotkeyOf(event.key);
    if (key !== null) {
      this.#recording = null;
      this.#actions.change({ hotkeys: assignHotkey(this.#view.settings.hotkeys, action, key) });
    }
  }
}
