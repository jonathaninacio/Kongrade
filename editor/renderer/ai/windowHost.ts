/**
 * The open window, for the tools of the AI. The AI and the user take turns in it: a change of the AI shows at once, and
 * it is a step of the same history, so the user can undo it.
 *
 * When an action opens a dialog (Open, the first Save, Export), the user answers it.
 */

import type { AiExporter, AiGame, AiHost, AiSession } from "../../viewer/aiTools/aiHost.ts";
import type { PlacingCard } from "../../viewer/catalogue/placeCard.ts";
import { sessionText } from "../../viewer/document/editorSession.ts";
import { withFrozenIdKey } from "../../viewer/document/modInfo.ts";
import { newSublayer } from "../../viewer/document/newMod.ts";
import { BUILT_IN_ASSETS, SOLID_TOOL_ASSETS } from "../catalogue/builtInCards.ts";
import { modelCards } from "../catalogue/catalogueCards.ts";
import { readGameNpcs } from "../catalogue/gameCharacters.ts";
import { addBuild } from "../create/builds.ts";
import { assetOfPlacement, pieceSlotsOf } from "../create/modElements.ts";
import { modScenePalettes, ownPaletteOf } from "../create/modPalettes.ts";
import { modState } from "../create/modState.ts";
import { bakeForAi } from "../create/terrainBake.ts";
import { redoEdit, undoEdit } from "../create/undoRedo.ts";
import { topOf } from "../creator/drawingBounds.ts";
import { mapState } from "../map/mapState.ts";
import { scenariosToOffer } from "../map/viewChoice.ts";
import { gameMaterials } from "../materials/gameMaterials.ts";
import { text } from "../strings.ts";
import { setEnvironment, setModDocument } from "../window/actions.ts";
import { frameMod } from "../window/environmentCameras.ts";
import { openSessionButton, statusText } from "../window/pageElements.ts";
import { sessionNow } from "../window/sessionFiles.ts";
import { flashSaved } from "../window/statusLine.ts";
import { userSettings } from "../window/userSettings.ts";
import { api } from "../window/viewerApi.ts";
import { windowState } from "../window/windowState.ts";
import { tellNews } from "./aiNews.ts";
import { goTo } from "./goTo.ts";
import { lookForAi } from "./lookForAi.ts";
import { captureElements, listMapElements, listMaps, openMap, picturesOfElements } from "./mapsForAi.ts";

const session: AiSession = {
  about: () => ({ mode: "window" }),
  mod: () => {
    if (modState.modDocument === null) {
      throw new Error("No mod is open in the editor: new_mod, or ask the user to open one.");
    }
    return modState.modDocument;
  },
  isOpen: () => modState.modDocument !== null,
  create: () => {
    void api.forgetSession();
    setModDocument(newSublayer(), "load");
    frameMod();
    statusText.textContent = text.newSublayerMade;
  },
  open: () => {
    openSessionButton.click();
    return "asked";
  },
  save: async () => {
    session.mod();
    const saved = await api.saveSession(sessionText(sessionNow()), false);
    if (saved === null) {
      throw new Error("The user did not choose a file: not saved.");
    }
    flashSaved(saved.name);
    return { saved: saved.name };
  },
  change: (next, news) => {
    setModDocument(next);
    if (news !== undefined) {
      tellNews(news, next);
    }
  },
  history: () => ({ canUndo: modState.editHistory.past.length > 0, canRedo: modState.editHistory.future.length > 0 }),
  undo: undoEdit,
  redo: redoEdit,
};

const game: AiGame = {
  get versions() {
    return userSettings.appVersions;
  },
  assetOf: assetOfPlacement,
  ownPaletteOf,
  topOf,
  pieceSlotsOf,
  materials: gameMaterials,
  scenePalettes: modScenePalettes,
  npcTexts: (asset) => api.npcTexts(asset.stage, asset.element.id),
  gameNameTexts: (asset, kind) => api.gameNameTexts(asset.stage, asset.element.id, kind.field),
  scenariosOf: async (mod) => {
    if (mapState.worlds.length === 0) {
      mapState.worlds = await api.worlds();
    }
    return scenariosToOffer(mod);
  },
  get textLanguage() {
    return userSettings.dialogueLanguage;
  },
};

const exporter: AiExporter = {
  checks: (made) => api.exportChecks(made.text, made.assets),
  testInstall: (made) => api.exportTestInstall(made.text, made.assets),
  write: async (made) => {
    setEnvironment("export");
    const name = await api.exportBnzmap(made.text, made.assets);
    if (name === null) {
      return { exported: null, note: "The user closed the Export dialog without choosing a file." };
    }
    if (modState.modDocument !== null) {
      modState.modDocument = withFrozenIdKey(modState.modDocument);
    }
    statusText.textContent = text.exportPage.exported(name);
    return { exported: name };
  },
};

/** The same cards as the catalogue shows. The characters of the game are read the first time. */
async function cards(): Promise<readonly PlacingCard[]> {
  await readGameNpcs();
  return [
    ...BUILT_IN_ASSETS.filter((item) => userSettings.riskyMode || item.riskyOnly !== true),
    ...SOLID_TOOL_ASSETS,
    ...modelCards(),
    ...modState.builds,
    ...modState.gameNpcs,
    ...modState.catalogue.assets,
  ];
}

export const windowHost: AiHost = {
  status: () => ({
    mode: "window",
    environment: windowState.environment,
    riskyMode: userSettings.riskyMode,
    catalogueAssets: modState.catalogue.assets.length,
    gameNpcs: modState.gameNpcs.length,
    modOpen: session.isOpen(),
  }),
  session,
  game,
  cards,
  clipboard: {
    copied: () => ({ placements: modState.copyClipboard, assets: modState.copyClipboardAssets }),
    copy: ({ placements, assets }) => {
      modState.copyClipboard = [...placements];
      modState.copyClipboardAssets = [...assets];
      statusText.textContent = text.copiesCopied(placements.length);
    },
  },
  exporter,
  window: { look: lookForAi, goTo, bakePreview: bakeForAi, listMaps, openMap, listMapElements, captureElements, picturesOfElements, keepBuild: addBuild },
};
