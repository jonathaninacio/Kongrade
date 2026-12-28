/**
 * "Voxelize": the open draft becomes voxels, and Create can place it.
 */

import { withVoxelsMade } from "../../viewer/catalogue/models/myModels.ts";
import { importedModelMesh } from "../../viewer/gameModels/importedModelMesh.ts";
import { errorText } from "../window/statusLine.ts";
import { type VoxelizeState, words } from "./pageState.ts";

/** How long the window has to draw the message before a long work, in milliseconds. */
const TIME_TO_DRAW = 40;

/** A large model takes a second or more, and the window does not answer meanwhile. So a message shows first. */
export async function makeVoxels(page: VoxelizeState, id: string): Promise<void> {
  page.parts.status(words.voxelizing);
  await new Promise((resolve) => setTimeout(resolve, TIME_TO_DRAW));
  const mine = page.parts.mine();
  const draft = mine.drafts.find((candidate) => candidate.id === id);
  if (draft === undefined) {
    return;
  }
  const started = performance.now();
  const made = withVoxelsMade(mine, id);
  try {
    const model = made.models.find((candidate) => candidate.id === id);
    if (model === undefined || importedModelMesh(model).materials.every(({ indices }) => indices.length === 0)) {
      page.notices.set(draft, words.noVoxels);
      page.parts.status("");
      page.refresh();
      return;
    }
  } catch (error: unknown) {
    page.parts.status(errorText(error));
    page.refresh();
    return;
  }
  page.parts.changeModels(made);
  page.parts.status(words.voxelsMade((performance.now() - started) / 1000));
}
