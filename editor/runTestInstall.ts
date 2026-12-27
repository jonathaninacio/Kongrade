/**
 * Installs a package for a test, as Kongrade Patcher does: after the mandatory mod. The work is done by another thread
 * (editor/installTestWorker.ts), because it would freeze the program for half a minute.
 */

import { Worker } from "node:worker_threads";
import type { TestInstallInput, TestInstallMessage } from "./installTestWorker.ts";
import type { TestInstallProgress, TestInstallResult } from "./viewer/checks/exportCheckTypes.ts";

/** Longer than any install. A test that takes this long is stopped. */
const LONGEST_MINUTES = 5;

let running = false;

/**
 * Always answers: an error of the thread, or a thread that never ends, is a test that failed. One test runs at a time.
 * `onProgress` hears how far the install is.
 */
export async function runTestInstall(
  input: TestInstallInput,
  onProgress: (progress: TestInstallProgress) => void = () => undefined,
): Promise<TestInstallResult> {
  if (running) {
    throw new Error("A test install is already running.");
  }
  running = true;
  try {
    return await runWorker(input, onProgress);
  } finally {
    running = false;
  }
}

function runWorker(input: TestInstallInput, onProgress: (progress: TestInstallProgress) => void): Promise<TestInstallResult> {
  // The tests run the sources (.ts). The apps run the built files (.js).
  const extension = import.meta.url.endsWith(".ts") ? "ts" : "js";
  const worker = new Worker(new URL(`./installTestWorker.${extension}`, import.meta.url), { workerData: input });
  return new Promise<TestInstallResult>((finish) => {
    const tooLong = setTimeout(() => {
      finish({ ok: false, seconds: LONGEST_MINUTES * 60, error: `The install did not end within ${LONGEST_MINUTES} minutes: it was stopped.` });
    }, LONGEST_MINUTES * 60_000);
    worker.on("message", (message: TestInstallMessage) => {
      if ("result" in message) {
        finish(message.result);
      } else {
        onProgress(message.progress);
      }
    });
    worker.on("error", (error) => finish({ ok: false, seconds: 0, error: error.message }));
    worker.on("exit", (code) => {
      clearTimeout(tooLong);
      finish({ ok: false, seconds: 0, error: `The test install stopped (code ${code}).` });
    });
  }).finally(() => void worker.terminate());
}
