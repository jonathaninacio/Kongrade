/**
 * Name-based identifiers must match the standard (RFC 4122) and the identifiers our first mods already use in the game.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { computeUuid5, isUuid, URL_NAMESPACE } from "../../core/identity/uuid5.ts";

const DNS_NAMESPACE = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";

test("a known example of the standard gives the known identifier", () => {
  // The example used by many UUID libraries: version 5, DNS namespace, name "python.org".
  assert.equal(computeUuid5(DNS_NAMESPACE, "python.org"), "886313e1-3b8a-5372-9b90-0c9aee199e5d");
});

test("the identifiers of the prototype's sub-layer are found again", () => {
  // The prototype computed its namespace from "dkb-mod/ModTestStage", then the protection's Id and Guid from
  // "subfloor-v71/death-ignore/id" and ".../guid". These are the values its game map holds.
  const namespace = computeUuid5(URL_NAMESPACE, "dkb-mod/ModTestStage");
  assert.equal(computeUuid5(namespace, "subfloor-v71/death-ignore/id"), "70bb2e7f-cfc2-58cc-b510-b64452354eee");
  assert.equal(computeUuid5(namespace, "subfloor-v71/death-ignore/guid"), "00ba5d73-cbd7-5f42-86d7-03679a073270");
});

test("the same name always gives the same identifier, a different name another one", () => {
  const first = computeUuid5(URL_NAMESPACE, "a");
  assert.equal(computeUuid5(URL_NAMESPACE, "a"), first);
  assert.notEqual(computeUuid5(URL_NAMESPACE, "b"), first);
  assert.ok(isUuid(first));
  assert.equal(first[14], "5", "the version digit must be 5");
});

test("a namespace that is not a UUID is refused", () => {
  assert.throws(() => computeUuid5("not-a-uuid", "name"), /is not a UUID/);
});
