/**
 * The names that a file of a package can have. The files come from other people, so a name must never lead out of the
 * folder where the package is opened.
 */

/** Windows sees these names as devices, whatever their extension. */
const DEVICE_NAME = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
/** The characters that Windows refuses in a name, and the control characters. */
const FORBIDDEN_CHARACTERS = /[<>:"|?*\\\u0000-\u001f]/;

/**
 * Why a name is not safe, or null when it is. A safe name is a simple path inside the folder, with "/" between its
 * parts.
 */
export function findUnsafeNameReason(name: string): string | null {
  if (name === "") {
    return "the name is empty";
  }
  if (name.startsWith("/")) {
    return "the name is an absolute path";
  }
  if (FORBIDDEN_CHARACTERS.test(name)) {
    return "the name holds a character that is not allowed (such as \\, : or a control character)";
  }
  return name.split("/").map(unsafePartReason).find((reason) => reason !== null) ?? null;
}

function unsafePartReason(part: string): string | null {
  if (part === "" || part === "." || part === "..") {
    return 'the name holds an empty, "." or ".." part';
  }
  if (DEVICE_NAME.test(part)) {
    return `"${part}" is a name that Windows reserves`;
  }
  if (part.endsWith(".") || part.endsWith(" ")) {
    return "a part of the name ends with a dot or a space, which Windows removes";
  }
  return null;
}
