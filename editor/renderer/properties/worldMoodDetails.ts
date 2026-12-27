/**
 * The properties of a World mood block: what it takes away from the level above, and the mood of a sublayer.
 */

import { OWN_MOOD } from "../../../core/game/moodSettings.ts";
import { makeElement, makeOption } from "../../../ui/makeElement.ts";
import type { ModDocument, ModPlacement } from "../../viewer/document/modDocument.ts";
import { MOOD_PRESETS, presetOf } from "../../viewer/mood/moodPresets.ts";
import { isTakenAway, withMoodPreset, withTakenAway, type WorldResetChoice, type WorldResetMood, worldResetOf } from "../../viewer/mood/worldMood.ts";
import { modState } from "../create/modState.ts";
import { text } from "../strings.ts";
import { showCopyDetails } from "../window/actions.ts";
import { createDetails } from "../window/pageElements.ts";
import { api } from "../window/viewerApi.ts";
import { changeWorldReset, isOwnMood } from "./changeMood.ts";
import { captionedControl, factList, menu, mutedText, placeFacts } from "./controls.ts";
import { moodSettingsBlock } from "./moodSettings.ts";

export function showWorldMoodDetails(placement: ModPlacement, kind: ModDocument["kind"]): void {
  const words = text.createInfo;
  createDetails.append(
    mutedText(words.worldResetHelp),
    factList(placeFacts(placement)),
    takenAwayBox(placement, "fog", words.worldResetFog, words.worldResetFogHelp),
    takenAwayBox(placement, "actorDecor", words.worldResetDecor, words.worldResetDecorHelp),
  );
  // The glow, the confetti and the mood belong to a whole sublayer. A game layer keeps those of its map.
  if (kind === "sublayer") {
    createDetails.append(
      takenAwayBox(placement, "glow", words.worldResetGlow, words.worldResetGlowHelp),
      takenAwayBox(placement, "effect", words.worldResetConfetti, words.worldResetConfettiHelp),
      moodSection(placement),
    );
  }
}

function takenAwayBox(placement: ModPlacement, choice: WorldResetChoice, name: string, help: string): HTMLElement {
  const box = makeElement("input");
  box.type = "checkbox";
  box.checked = isTakenAway(worldResetOf(placement), choice);
  box.addEventListener("change", () => changeWorldReset(placement, (reset) => withTakenAway(reset, choice, box.checked)));
  const line = makeElement("label", "", "shown-as");
  line.title = help;
  line.append(makeElement("span", name), box, makeElement("span", text.createInfo.worldResetTakenAway, "muted"));
  return line;
}

// ---------- The mood of a sublayer ----------

function moodSection(placement: ModPlacement): HTMLElement {
  const { mood } = worldResetOf(placement);
  const section = makeElement("div", "", "mood");
  section.append(presetLine(placement, mood), moodLine(placement, mood), moodSettingsBlock(placement, mood ?? OWN_MOOD));
  return section;
}

/** Gives a mood to the sublayer. Null gives back the mood of the level above, without any change. */
function chooseMood(placement: ModPlacement, mood: WorldResetMood | null): void {
  changeWorldReset(placement, (reset) => ({ ...reset, mood: mood ?? undefined }));
  showCopyDetails();
}

/** The presets of the editor. */
function presetLine(placement: ModPlacement, mood: WorldResetMood | undefined): HTMLElement {
  const words = text.createInfo;
  const choices = [["", words.worldResetPresetNone] as const, ...MOOD_PRESETS.map(({ key }) => [key, words.moodPresets[key]] as const)];
  const chosen = mood === undefined ? null : presetOf(mood.settings, mood);
  const presets = menu(choices, chosen ?? "", (key) => {
    const preset = MOOD_PRESETS.find((candidate) => candidate.key === key) ?? null;
    changeWorldReset(placement, (reset) => withMoodPreset(reset, preset));
    showCopyDetails();
  });
  return captionedControl(makeElement("span", words.worldResetPreset), words.worldResetPresetHelp, presets);
}

/** The mood of another level of the game. Choosing one forgets the settings changed by hand. */
function moodLine(placement: ModPlacement, mood: WorldResetMood | undefined): HTMLElement {
  const words = text.createInfo;
  const chosen = mood === undefined || isOwnMood(mood) ? "" : `${mood.environment}/${mood.profile}`;
  const moods = makeElement("select");
  moods.append(makeOption("", words.worldResetMoodOwn));
  if (mood !== undefined && chosen !== "") {
    // The one chosen shows at once, before the list of the game is read.
    moods.append(makeOption(chosen, `${mood.environment} · ${mood.profile}`));
  }
  moods.value = chosen;
  moods.addEventListener("change", () => {
    const [environment, profile] = moods.value.split("/");
    chooseMood(placement, environment === undefined || profile === undefined ? null : { environment, profile });
  });
  void fillWithGameMoods(moods, chosen);
  return captionedControl(makeElement("span", words.worldResetMood), words.worldResetMoodHelp, moods);
}

async function fillWithGameMoods(moods: HTMLSelectElement, chosen: string): Promise<void> {
  modState.environmentMoodsRead ??= api.environmentMoods();
  let levels: Awaited<ReturnType<typeof api.environmentMoods>>;
  try {
    levels = await modState.environmentMoodsRead;
  } catch {
    // Without the game's files, only the mood already chosen is offered.
    return;
  }
  const groups = levels.map(({ environment, profiles }) => {
    const group = makeElement("optgroup");
    group.label = environment;
    group.append(...profiles.map((profile) => makeOption(`${environment}/${profile}`, profile)));
    return group;
  });
  moods.replaceChildren(makeOption("", text.createInfo.worldResetMoodOwn), ...groups);
  moods.value = chosen;
}
