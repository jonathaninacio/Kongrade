/**
 * The page only runs the scripts of the project. Its import map is in the page itself, and the security policy allows
 * it by its hash. So the hash must change with the map.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pagePath = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "editor", "renderer", "index.html");

test("the pages of both apps load only our own files, and nothing written in them runs", () => {
  for (const app of ["editor", "patcher"]) {
    const page = readFileSync(resolve(dirname(pagePath), "..", "..", app, "renderer", "index.html"), "utf-8");
    const policy = /http-equiv="Content-Security-Policy"\s+content="([^"]*)"/.exec(page)?.[1] ?? "";
    const rules = new Map(policy.split(";").map((rule) => [rule.trim().split(/\s+/)[0] ?? "", rule.trim().split(/\s+/).slice(1)]));
    assert.deepEqual(rules.get("default-src"), ["'self'"], app);
    assert.deepEqual(rules.get("style-src"), ["'self'"], app);
    assert.deepEqual(rules.get("img-src"), ["'self'", "data:"], app);
    for (const closed of ["object-src", "base-uri", "form-action", "connect-src", "frame-src", "worker-src", "media-src"]) {
      assert.deepEqual(rules.get(closed), ["'none'"], `${app}: ${closed}`);
    }
    assert.ok(rules.get("script-src")?.every((source) => source === "'self'" || source.startsWith("'sha256-")), app);
    assert.doesNotMatch(page, /\son[a-z]+=/, `${app}: no code written in the page`);
  }
});

test("the security policy of the viewer page allows exactly its import map", () => {
  const page = readFileSync(pagePath, "utf-8");
  const importMap = /<script type="importmap">([\s\S]*?)<\/script>/.exec(page)?.[1];
  assert.ok(importMap !== undefined, "the page has an import map");
  const hash = createHash("sha256").update(importMap, "utf-8").digest("base64");
  assert.ok(page.includes(`'sha256-${hash}'`), `the policy must allow 'sha256-${hash}'`);
  assert.ok(!page.includes("'unsafe-inline'") && !page.includes("'unsafe-eval'"));
});
