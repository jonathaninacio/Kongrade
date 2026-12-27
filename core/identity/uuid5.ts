/**
 * Makes identifiers from names (UUID version 5, RFC 4122). The same name in the same namespace always gives the same
 * identifier.
 * The objects that a patch adds need an "Id" and a "Guid". The game chooses its own ones at random. The ones of a patch
 * come from names, so the same patch always gives the same files.
 */

import { createHash } from "node:crypto";

/** The namespace that the standard keeps for the addresses and the texts that look like one (RFC 4122, appendix C). */
export const URL_NAMESPACE = "6ba7b811-9dad-11d1-80b4-00c04fd430c8";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isUuid(text: string): boolean {
  return UUID_PATTERN.test(text);
}

function uuidToBytes(uuid: string): Buffer {
  if (!isUuid(uuid)) {
    throw new Error(`"${uuid}" is not a UUID in its usual lower-case form.`);
  }
  return Buffer.from(uuid.replaceAll("-", ""), "hex");
}

function bytesToUuid(bytes: Uint8Array): string {
  const hex = Buffer.from(bytes).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/** The bits that say that a UUID follows RFC 4122, and that its version is 5. */
const VERSION_MASK = 0x0f;
const VERSION_5 = 0x50;
const VARIANT_MASK = 0x3f;
const VARIANT_RFC_4122 = 0x80;

export function computeUuid5(namespace: string, name: string): string {
  const digest = createHash("sha1").update(uuidToBytes(namespace)).update(name, "utf8").digest();
  const bytes = digest.subarray(0, 16);
  bytes[6] = ((bytes[6] ?? 0) & VERSION_MASK) | VERSION_5;
  bytes[8] = ((bytes[8] ?? 0) & VARIANT_MASK) | VARIANT_RFC_4122;
  return bytesToUuid(bytes);
}
