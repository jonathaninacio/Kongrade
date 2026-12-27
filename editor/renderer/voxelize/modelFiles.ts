/**
 * Reads the STL files that the user gives: they make a new model, or they are new parts of the open one.
 */

import { errorMessage } from "../../../core/errorMessage.ts";
import { readStl } from "../../../core/formats/stl.ts";
import { type WorkedModel, withDraftChanged, withNewDraft, workedModels } from "../../viewer/catalogue/models/myModels.ts";
import { type ImportedModelElement, MODEL_CELL_SIZE_ADVISED, MODEL_ELEMENTS_MAX, MODEL_NAME_MAX } from "../../viewer/document/importedModel.ts";
import { paletteOfParts, USUAL_MODEL_MATERIAL } from "../../viewer/document/modelMaterials.ts";
import { firstScale, NEW_MODEL_TURNS } from "../../viewer/document/modelShape.ts";
import { encodeTriangles } from "../../viewer/document/modelTriangles.ts";
import { changeModels, openModel, type VoxelizeState, words } from "./pageState.ts";
import { usualPalette } from "./partMaterial.ts";

interface ReadFile {
  readonly name: string;
  readonly triangles: Float32Array;
}

const STL_ENDING = /\.stl$/i;

export async function addNewModel(page: VoxelizeState, files: readonly File[]): Promise<void> {
  const read = await readFiles(page, files, MODEL_ELEMENTS_MAX);
  if (read.length === 0) {
    return;
  }
  const elements = newParts(read, await usualPalette());
  const id = crypto.randomUUID();
  page.openId = id;
  page.openCards.clear();
  changeModels(page, (mine) =>
    withNewDraft(mine, {
      id,
      name: freeName(read.length === 1 ? (read[0]?.name ?? "") : "", workedModels(mine).map(nameOf)),
      cellSize: MODEL_CELL_SIZE_ADVISED,
      turns: NEW_MODEL_TURNS,
      scale: firstScale(read.map(({ triangles }) => triangles)),
      elements,
    }),
  );
}

export async function addParts(page: VoxelizeState, files: readonly File[]): Promise<void> {
  const before = openModel(page)?.draft;
  if (before === null || before === undefined) {
    return;
  }
  const read = await readFiles(page, files, MODEL_ELEMENTS_MAX - before.elements.length);
  if (read.length > 0) {
    const elements = newParts(read, paletteOfParts(before.elements) ?? (await usualPalette()));
    changeModels(page, (mine) => withDraftChanged(mine, before.id, { elements: [...before.elements, ...elements] }));
  }
}

/** A file that cannot be read is left out, and the status bar says why. `most` is how many parts still fit. */
async function readFiles(page: VoxelizeState, files: readonly File[], most: number): Promise<ReadFile[]> {
  const read: ReadFile[] = [];
  const problems: string[] = files.length > most ? [words.tooManyParts(MODEL_ELEMENTS_MAX)] : [];
  for (const file of files.slice(0, most)) {
    if (!STL_ENDING.test(file.name)) {
      problems.push(words.notStl(file.name));
      continue;
    }
    try {
      read.push({ name: file.name.replace(STL_ENDING, "").slice(0, MODEL_NAME_MAX), triangles: readStl(new Uint8Array(await file.arrayBuffer())) });
    } catch (error: unknown) {
      problems.push(words.readError(file.name, errorMessage(error)));
    }
  }
  page.parts.status(problems.join(" "));
  return read;
}

function newParts(files: readonly ReadFile[], palette: string): ImportedModelElement[] {
  return files.map(({ name, triangles }) => ({ name, material: USUAL_MODEL_MATERIAL, palette, triangles: encodeTriangles(triangles) }));
}

function nameOf({ draft, voxels }: WorkedModel): string {
  return (draft ?? voxels).name;
}

/** `wanted`, or the usual name of a model when it is empty. A name that is taken gets a number. */
function freeName(wanted: string, taken: readonly string[]): string {
  const start = wanted.trim() === "" ? words.defaultName : wanted;
  let name = start;
  for (let number = 2; taken.includes(name); number++) {
    const end = ` ${number}`;
    name = `${start.slice(0, MODEL_NAME_MAX - end.length)}${end}`;
  }
  return name;
}
