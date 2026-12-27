/**
 * A folder that a test can write in.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";

/** The folder is deleted at the end of the test. */
export function temporaryFolder(context: TestContext): string {
  const folder = mkdtempSync(join(tmpdir(), "kongrade-test-"));
  context.after(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}
