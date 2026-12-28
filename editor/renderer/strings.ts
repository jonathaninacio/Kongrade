/**
 * The texts of the window, in English. Each part of the window has its own file of texts in `strings/`.
 * Another language can be added later, as an object with the same keys.
 */

import { blockTexts } from "./strings/blocks.ts";
import { catalogueTexts } from "./strings/catalogue.ts";
import { createTexts } from "./strings/create.ts";
import { createPropertiesTexts } from "./strings/createProperties.ts";
import { dialogueTexts } from "./strings/dialogue.ts";
import { elementFactsTexts } from "./strings/elementFacts.ts";
import { elementListTexts } from "./strings/elementList.ts";
import { exportTexts } from "./strings/exportPage.ts";
import { mapTexts } from "./strings/map.ts";
import { scriptTexts } from "./strings/script.ts";
import { settingsTexts } from "./strings/settings.ts";
import { voxelizeTexts } from "./strings/voxelizePage.ts";
import { windowTexts } from "./strings/window.ts";

export const text = {
  ...blockTexts,
  ...catalogueTexts,
  ...createTexts,
  ...createPropertiesTexts,
  ...dialogueTexts,
  ...elementFactsTexts,
  ...elementListTexts,
  ...exportTexts,
  ...voxelizeTexts,
  ...mapTexts,
  ...scriptTexts,
  ...settingsTexts,
  ...windowTexts,
};
