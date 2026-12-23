/**
 * Name-based identifiers (UUID version 5, RFC 4122): the same namespace and name always give the same identifier.
 *
 * Objects added by a patch need new identifiers ("Id", "Guid"). The game's own identifiers are random (UUID version 4),
 * but ours are computed from a name, so applying the same patch twice gives exactly the same files.
 */

import { createHash } from "node:crypto";

/** The standard namespace for names that are URLs or URL-like texts (RFC 4122, appendix C). */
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

/** Bits that mark a UUID as version 5 and as an RFC 4122 UUID. */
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
