/**
 * The server that an AI app starts, and the list of tools that it offers.
 */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";
import { isJsonObject, type JsonObject, parseJson } from "../../core/formats/json.ts";
import { answerParts } from "../../editor/ai/mcpAnswer.ts";
import { AI_TOOLS } from "../../editor/viewer/aiTools/allTools.ts";

const SERVER = join(import.meta.dirname, "..", "..", "editor", "ai", "mcpServer.ts");

/** Starts the server, sends it these lines, closes its input, and gives what it answers. */
async function answersTo(lines: readonly string[]): Promise<JsonObject[]> {
  const server = spawn(process.execPath, [SERVER], { stdio: ["pipe", "pipe", "pipe"] });
  let output = "";
  server.stdout.setEncoding("utf-8").on("data", (piece: string) => (output += piece));
  server.stdin.end(lines.map((line) => `${line}\n`).join(""));
  assert.equal(await new Promise((done) => server.on("exit", done)), 0, "it ends when its input is closed");
  return output
    .trim()
    .split("\n")
    .map((line) => {
      const answer = parseJson(line);
      assert.ok(isJsonObject(answer), line);
      return answer;
    });
}

const request = (id: number, method: string, params: JsonObject = {}): string => JSON.stringify({ jsonrpc: "2.0", id, method, params });

test("the server started on its own answers in JSON only, in order", async () => {
  const answers = await answersTo([
    request(1, "initialize"),
    JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    request(2, "tools/list"),
    request(3, "tools/call", { name: "no_such_tool" }),
    request(4, "nothing"),
    "not json",
  ]);
  const errorOf = (id: number | null): JsonObject => {
    const error = answers.find((answer) => answer["id"] === id)?.["error"];
    assert.ok(isJsonObject(error));
    return error;
  };
  const [first, second] = answers.filter((answer) => isJsonObject(answer["result"])).map((answer) => answer["result"]);
  assert.ok(isJsonObject(first) && isJsonObject(second));
  assert.ok(isJsonObject(first["serverInfo"]));
  assert.equal(first["serverInfo"]["name"], "kongrade-editor");
  assert.deepEqual(second["tools"], AI_TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })));
  assert.equal(errorOf(3)["code"], -32602);
  assert.equal(errorOf(4)["code"], -32601);
  assert.equal(errorOf(null)["code"], -32700);
  assert.equal(answers.length, 5, "a notification has no answer");
});

test("each tool has one name, and none changes the Parameters: only the user turns the risky mode on", () => {
  const names = AI_TOOLS.map((tool) => tool.name);
  assert.equal(new Set(names).size, names.length);
  assert.ok(names.length > 40);
  for (const { name, description } of AI_TOOLS) {
    assert.match(name, /^[a-z_]+$/);
    assert.doesNotMatch(name, /risky|setting|parameter/);
    assert.ok(description.length > 0);
  }
});

test("an answer is its text, then each picture under its name", () => {
  const picture = { of: "p1", name: "Rock", image: "data:image/png;base64,AAAA", size: [1.234, 2, 3] };
  assert.deepEqual(answerParts({ ok: true }), [{ type: "text", text: JSON.stringify({ ok: true }, null, 2) }]);
  assert.deepEqual(answerParts({ pictures: [picture, { ...picture, image: null, size: undefined }] }), [
    { type: "text", text: "Rock (p1), 1.2 x 2 x 3 m (width, height, depth), seen from all around:" },
    { type: "image", data: "AAAA", mimeType: "image/png" },
    { type: "text", text: "Rock (p1): no picture" },
  ]);
  assert.equal(answerParts({ card: "x", pictures: [] }).length, 1);
});
