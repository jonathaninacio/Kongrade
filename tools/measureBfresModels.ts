/**
 * Reads every model of the game and every attribute of its vertices. It counts the files, the errors, and a few facts
 * that the reader relies on. It reads the game of the user.
 * node tools/measureBfresModels.ts
 */

import { errorMessage } from "../core/errorMessage.ts";
import type { BfresModel, BfresShape } from "../core/formats/bfres/modelTypes.ts";
import { readBfres } from "../core/formats/bfres/readBfres.ts";
import { readVertexAttribute } from "../core/formats/bfres/vertexAttributes.ts";
import type { RomfsReader } from "../core/game/RomfsReader.ts";
import { openInstalledGame } from "./support/installedGame.ts";

const ERRORS_SHOWN = 20;

class ModelCounts {
  shapes = 0;
  vertices = 0;
  triangles = 0;
  placesNotFinite = 0;
  bonesNotFound = 0;
  textures = 0;
  texturesNotFound = 0;
  readonly #romfs: RomfsReader;

  constructor(romfs: RomfsReader) {
    this.#romfs = romfs;
  }

  add(model: BfresModel): void {
    const textures = model.materials.flatMap((material) => material.textureNames);
    this.textures += textures.length;
    this.texturesNotFound += textures.filter((name) => !this.#romfs.has(`Tex/${name}.bntx.zs`)).length;
    model.shapes.forEach((shape) => this.#addShape(shape, model.skeleton.matrixToBone.length));
  }

  /** `boneCount` is how many bones a vertex can name. */
  #addShape(shape: BfresShape, boneCount: number): void {
    this.shapes++;
    this.vertices += shape.vertexCount;
    this.triangles += (shape.meshes[0]?.indices.length ?? 0) / 3;
    for (const attribute of shape.attributes) {
      const values = readVertexAttribute(attribute, shape.vertexCount);
      if (attribute.name.startsWith("_p") && values.some((value) => !Number.isFinite(value))) {
        this.placesNotFinite++;
      }
      if (attribute.name === "_i0" && shape.vertexSkinCount > 0 && values.some((value) => value >= boneCount)) {
        this.bonesNotFound++;
      }
    }
  }
}

const { romfs } = openInstalledGame();
const started = performance.now();
const paths = romfs.listPaths().filter((path) => path.startsWith("Model/") && path.endsWith(".bfres.zs") && !path.includes(".anim."));
const counts = new ModelCounts(romfs);
const errors: string[] = [];
for (const path of paths) {
  try {
    readBfres(romfs.readFile(path)).models.forEach((model) => counts.add(model));
  } catch (error) {
    errors.push(`${path}: ${errorMessage(error)}`);
  }
}
console.log(`${paths.length} files of models read in ${((performance.now() - started) / 1000).toFixed(1)} s, ${errors.length} errors.`);
errors.slice(0, ERRORS_SHOWN).forEach((error) => console.log(`  ${error}`));
console.log(`${counts.shapes} shapes, ${counts.vertices} vertices, ${counts.triangles} triangles in the most detailed level.`);
console.log(`${counts.placesNotFinite} shapes with a place that is not a number, ${counts.bonesNotFound} with a bone that their skeleton does not have.`);
console.log(`${counts.textures} names of textures, ${counts.texturesNotFound} without a file.`);
