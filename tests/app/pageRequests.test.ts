/**
 * What an app takes from its page: only requests of its own page, and only JSON or files.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { pageAddress } from "../../core/app/localOnly.ts";
import { ownPageRequests, type PageRequests } from "../../core/app/pageRequests.ts";

interface Sender {
  readonly senderFrame: { readonly url: string; readonly parent: object | null } | null;
}

const PAGE = pageAddress("patcher");
const OWN_PAGE: Sender = { senderFrame: { url: `${PAGE}#mods`, parent: null } };

/** Sends a request as a page does, and gives what the app answers. */
function send(sender: Sender, answerWith: (requests: PageRequests<Sender>) => void, ...given: unknown[]): unknown {
  let ask: (request: Sender, ...given: unknown[]) => unknown = () => assert.fail("No request is answered.");
  answerWith(ownPageRequests<Sender>({ handle: (_channel, listener) => (ask = listener) }, PAGE));
  return ask(sender, ...given);
}

const answerJson = (requests: PageRequests<Sender>): void => requests.onRequest("install", (_request, value) => value);
const answerFiles = (requests: PageRequests<Sender>): void => requests.onFileRequest("export", (_request, value) => value);

test("an app answers its own page only", () => {
  assert.equal(send(OWN_PAGE, answerJson, "it"), "it");
  const strangers: Sender["senderFrame"][] = [
    null,
    { url: PAGE, parent: {} },
    { url: "https://example.com/index.html", parent: null },
    { url: pageAddress("editor"), parent: null },
    { url: "app://kongrade/ui/index.html", parent: null },
    { url: "file:///C:/kongrade/patcher/renderer/index.html", parent: null },
    { url: "about:blank", parent: null },
  ];
  for (const senderFrame of strangers) {
    assert.throws(() => send({ senderFrame }, answerJson, "it"), /does not come from the app's own page/);
  }
});

test("a page sends JSON only", () => {
  for (const value of ["a", 1, true, null, undefined, [1, "a", null], { a: { b: [1] }, c: undefined }]) {
    assert.deepEqual(send(OWN_PAGE, answerJson, value), value);
  }
  for (const value of [1n, () => 1, new Date(), new Map(), new Uint8Array(2), [undefined], { a: new Date() }]) {
    assert.throws(() => send(OWN_PAGE, answerJson, value), /not JSON/);
  }
});

test("a page sends files where the app asks for them", () => {
  const files = new Map([["models/a.stl", new Uint8Array([1, 2])]]);
  assert.equal(send(OWN_PAGE, answerFiles, files), files);
  const bytes = new Uint8Array([3]);
  assert.equal(send(OWN_PAGE, answerFiles, bytes), bytes);
  assert.equal(send(OWN_PAGE, answerFiles, "text"), "text");
  for (const value of [new Map([["a", "text"]]), new Map([[1, bytes]]), new Date()]) {
    assert.throws(() => send(OWN_PAGE, answerFiles, value), /not JSON/);
  }
});
