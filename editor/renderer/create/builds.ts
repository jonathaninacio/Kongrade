/**
 * The groups that the user keeps in the catalogue to place them again.
 */

import { withCard } from "../../viewer/catalogue/assetCatalogue.ts";
import type { Build } from "../../viewer/catalogue/builds/build.ts";
import { buildOfGroup } from "../../viewer/catalogue/builds/buildOfGroup.ts";
import type { AssetPicture } from "../../viewer/catalogue/capturedAsset.ts";
import { buildPicture } from "../catalogue/buildPicture.ts";
import { showCatalogue } from "../catalogue/catalogueCards.ts";
import { text } from "../strings.ts";
import { statusText } from "../window/pageElements.ts";
import { errorText } from "../window/statusLine.ts";
import { api } from "../window/viewerApi.ts";
import { modState } from "./modState.ts";

/** Adds a build to "My builds", with its picture. The answer is the build as the catalogue keeps it. */
export async function addBuild(build: Build): Promise<Build> {
  statusText.textContent = text.myBuilds.adding(build.name);
  let picture: AssetPicture | null = null;
  let done = text.myBuilds.added(build.name);
  try {
    picture = await buildPicture(build);
  } catch (error: unknown) {
    // The build is kept without its picture. Its card then shows an icon.
    done = text.myBuilds.noPicture(build.name, errorText(error));
  }
  modState.builds = await api.saveBuilds(withCard(modState.builds, { ...build, picture }));
  showCatalogue();
  statusText.textContent = done;
  const added = modState.builds.at(-1);
  if (added === undefined) {
    throw new Error("The build could not be kept.");
  }
  return added;
}

/** "Add to catalogue", in the menu of a group. */
export async function addGroupToCatalogue(group: string): Promise<void> {
  const build = modState.modDocument === null ? null : buildOfGroup(modState.modDocument, group, new Date().toISOString());
  if (build === null) {
    return;
  }
  try {
    await addBuild(build);
  } catch (error: unknown) {
    statusText.textContent = errorText(error);
  }
}

/** Runs once, when the window opens. */
export function setUpBuilds(): void {
  void api.builds().then(
    (stored) => {
      modState.builds = stored;
      showCatalogue();
    },
    (error: unknown) => {
      statusText.textContent = errorText(error);
    },
  );
}
