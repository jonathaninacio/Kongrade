/**
 * The Render topic: how the game's look and its terrain are drawn.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { TEXTURE_SIZE } from "../../viewer/settings/appSettings.ts";
import { previewReductionOf, TERRAIN_DETAILS, type TerrainDetail } from "../../viewer/settings/terrainDetail.ts";
import { text } from "../strings.ts";
import { detailPreviewCanvas, drawDetailPreview } from "./detailPreview.ts";
import { settingHelp, settingRow, settingSlider, settingSwitch } from "./settingControls.ts";
import type { ShownSettings } from "./settingsActions.ts";

export function renderTopic(shown: ShownSettings): HTMLElement[] {
  const words = text.settingsPage;
  const { settings, actions } = shown;
  return [
    textureSize(shown),
    settingSwitch(words.shinyMaterials, settings.shinyMaterials, (shinyMaterials) => actions.change({ shinyMaterials })),
    settingHelp(words.shinyMaterialsHelp),
    settingSwitch(words.glass, settings.glass, (glass) => actions.change({ glass })),
    settingHelp(words.glassHelp),
    settingSwitch(words.showAllSublayers, settings.showAllSublayers, (showAllSublayers) => actions.change({ showAllSublayers })),
    settingHelp(words.showAllSublayersHelp),
    ...(settings.showAllSublayers ? [makeElement("p", words.showAllSublayersWarning, "setting-warning")] : []),
    terrainDetail(shown),
    settingHelp(words.terrainDetailHelp),
  ];
}

/** How many metres of the world one texture covers. */
function textureSize({ settings, actions }: ShownSettings): HTMLElement {
  const words = text.settingsPage;
  const { line } = settingSlider({
    id: "texture-size",
    range: TEXTURE_SIZE,
    value: settings.textureSize,
    inWords: (size) => words.textureSizeValue(size),
    choose: (size) => actions.change({ textureSize: size }),
  });
  return settingRow(words.textureSize, line, settingHelp(words.textureSizeHelp));
}

/**
 * How finely the terrain is drawn, from the lightest to the finest. A small teapot shows what a large piece becomes. It
 * follows the slider, and the map is only drawn again once the slider is let go.
 */
function terrainDetail({ settings, actions }: ShownSettings): HTMLElement {
  const words = text.settingsPage;
  const detailAt = (step: number): TerrainDetail => TERRAIN_DETAILS[step] ?? settings.terrainDetail;
  const caption = makeElement("span", "");
  const preview = makeElement("div", "", "terrain-detail-preview");
  preview.append(detailPreviewCanvas(), caption);
  const warning = makeElement("p", words.terrainDetailFullWarning, "setting-warning");
  const show = (step: number): void => {
    const detail = detailAt(step);
    const reduction = previewReductionOf(detail);
    warning.hidden = detail !== "full";
    caption.textContent = words.terrainDetailPreview(reduction);
    drawDetailPreview(reduction);
  };
  const firstStep = Math.max(0, TERRAIN_DETAILS.indexOf(settings.terrainDetail));
  const slider = settingSlider({
    id: "terrain-detail",
    range: { min: 0, max: TERRAIN_DETAILS.length - 1, step: 1 },
    value: firstStep,
    inWords: (step) => words.terrainDetailValue(detailAt(step)),
    moved: show,
    choose: (step) => actions.change({ terrainDetail: detailAt(step) }),
  });
  show(firstStep);
  const line = makeElement("div", "", "terrain-detail");
  line.append(slider.line, preview);
  const block = makeElement("div", "");
  block.append(settingRow(words.terrainDetail, line), warning);
  return block;
}
