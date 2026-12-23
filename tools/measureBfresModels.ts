/**
 * Reads every model of the game (Model/*.bfres.zs, without the animation files) with the BFRES reader and decodes
 * every vertex attribute. It counts the files read, the errors, and a few facts that the reader relies on. It reads
 * the user's own game files.
 */

import { readBfres, readVertexAttribute } from "../core/formats/bfres.ts";
import { openConfiguredRomfs } from "../tests/support/gameFiles.ts";

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  console.log(configured.skipReason);
  process.exit(1);
}
const romfs = configured.romfs;
const paths = romfs.listPaths().filter((path) => path.startsWith("Model/") && path.endsWith(".bfres.zs") && !path.includes(".anim."));
const errors: string[] = [];
let shapes = 0;
let vertices = 0;
let triangles = 0;
let notFinite = 0;
let missingTextures = 0;
let textures = 0;
let badSkinIndex = 0;
const started = performance.now();
for (const path of paths) {
  try {
    const file = readBfres(romfs.readFile(path));
    for (const model of file.models) {
      for (const material of model.materials) {
        for (const texture of material.textureNames) {
          textures++;
          if (!romfs.has(`Tex/${texture}.bntx.zs`)) {
            missingTextures++;
          }
        }
      }
      for (const shape of model.shapes) {
        shapes++;
        vertices += shape.vertexCount;
        triangles += (shape.meshes[0]?.indices.length ?? 0) / 3;
        for (const attribute of shape.attributes) {
          const values = readVertexAttribute(attribute, shape.vertexCount);
          if (attribute.name.startsWith("_p") && values.some((value) => !Number.isFinite(value))) {
            notFinite++;
          }
          if (attribute.name === "_i0" && shape.vertexSkinCount > 0) {
            const limit = model.skeleton.matrixToBone.length;
            if (values.some((value) => value >= limit)) {
              badSkinIndex++;
            }
          }
        }
      }
    }
  } catch (error) {
    errors.push(`${path}: ${error instanceof Error ? error.message : String(error)}`);
  }
}
console.log(`${paths.length} model files read in ${((performance.now() - started) / 1000).toFixed(1)} s.`);
console.log(`${errors.length} errors.`);
for (const error of errors.slice(0, 20)) {
  console.log(`  ${error}`);
}
console.log(`${shapes} shapes, ${vertices} vertices, ${triangles} triangles (most detailed level).`);
console.log(`${notFinite} position attributes with a value that is not a finite number.`);
console.log(`${badSkinIndex} skin index attributes that go past the skeleton's matrix list.`);
console.log(`${textures} texture names, ${missingTextures} without a "Tex/<name>.bntx.zs" file.`);
