/**
 * Makes a .bnzmap package from a patch, on the command line. A folder of files can go with it:
 * node core/cli/createPackageCommand.ts <patch.bnzon> <mod.bnzmap> [folder of the files]
 * The files go in the "assets" folder of the package, with the same paths. The patch names them by these paths.
 * The patch is checked first, so a broken patch never becomes a package.
 */

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { writeBnzmap } from "../bnzmap/bnzmapPackage.ts";
import { errorMessage } from "../errorMessage.ts";

/** Every file of `folder` and of its folders, by its path written with "/". */
function readAssetFolder(folder: string): Map<string, Uint8Array> {
  const assets = new Map<string, Uint8Array>();
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) {
      continue;
    }
    const fullPath = join(entry.parentPath, entry.name);
    assets.set(relative(folder, fullPath).split(sep).join("/"), readFileSync(fullPath));
  }
  return assets;
}

function run(argumentsList: readonly string[]): number {
  const [patchPath, packagePath, assetFolder] = argumentsList;
  if (patchPath === undefined || packagePath === undefined || !packagePath.toLowerCase().endsWith(".bnzmap")) {
    console.error("Usage: node core/cli/createPackageCommand.ts <patch.bnzon> <mod.bnzmap> [assets folder]");
    return 2;
  }
  let patchText: string;
  try {
    patchText = readFileSync(patchPath, "utf-8");
  } catch {
    console.error(`Cannot read the patch file "${resolve(patchPath)}". Check its name and folder.`);
    return 1;
  }
  const assets = assetFolder === undefined ? new Map<string, Uint8Array>() : readAssetFolder(assetFolder);
  const bytes = writeBnzmap(patchText, assets);
  writeFileSync(packagePath, bytes);
  console.log(`Wrote ${resolve(packagePath)} (${bytes.length} bytes, ${assets.size} asset file(s)).`);
  return 0;
}

try {
  process.exitCode = run(process.argv.slice(2));
} catch (error: unknown) {
  console.error(errorMessage(error));
  process.exitCode = 1;
}
