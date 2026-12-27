/**
 * The identifiers made from names follow the standard (RFC 4122). They are also the ones that the first mods already
 * have in the game.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { computeUuid5, isUuid, URL_NAMESPACE } from "../../core/identity/uuid5.ts";

const DNS_NAMESPACE = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";

test("a known example of the standard gives the known identifier", () => {
  // The example that many UUID libraries give: version 5, the namespace DNS, and the name "python.org".
  assert.equal(computeUuid5(DNS_NAMESPACE, "python.org"), "886313e1-3b8a-5372-9b90-0c9aee199e5d");
});

test("the identifiers of the prototype's sub-layer are found again", () => {
  // The first mods took their namespace from "dkb-mod/ModTestStage". The Id and the Guid of the protection came from
  // "subfloor-v71/death-ignore/id" and ".../guid". The map of these mods has these values.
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
