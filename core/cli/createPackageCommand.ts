/**
 * Command line packer: builds a .bnzmap package from a .bnzon patch and, optionally, a folder of asset files.
 *
 *   node core/cli/createPackageCommand.ts <patch.bnzon> <creation.bnzmap> [assets folder]
 *
 * Every file of the assets folder goes into the package's "assets/" folder, at the same relative path (the patch names
 * them by that path). The patch is checked before it is packed: a broken patch never becomes a package.
 */

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { writeBnzmap } from "../bnzmap/bnzmapPackage.ts";

/** Every file below `folder`, by its relative path written with "/". */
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
    console.error("Usage: node core/cli/createPackageCommand.ts <patch.bnzon> <creation.bnzmap> [assets folder]");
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
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
