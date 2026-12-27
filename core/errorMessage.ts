/**
 * What went wrong, in words. JavaScript can throw anything, so what is caught is not always an Error.
 */

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
