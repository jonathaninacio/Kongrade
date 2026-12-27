/** The sounds of the game (BWAV): 16-bit samples, and samples pressed as DSP ADPCM. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeBwav } from "../../core/formats/decodeBwav.ts";

/** A BWAV sound with one channel. Its data comes right after its header. */
function bwav(codec: number, samples: number, data: number[], coefficients: number[] = []): Uint8Array {
  const bytes = new Uint8Array(0x10 + 0x4c + data.length);
  const view = new DataView(bytes.buffer);
  bytes.set([0x42, 0x57, 0x41, 0x56], 0);
  view.setUint16(0x0e, 1, true);
  view.setUint16(0x10, codec, true);
  view.setUint32(0x14, 48000, true);
  view.setUint32(0x1c, samples, true);
  coefficients.forEach((value, index) => view.setInt16(0x20 + index * 2, value, true));
  view.setUint32(0x40, 0x5c, true);
  bytes.set(data, 0x5c);
  return bytes;
}

test("a BWAV of 16-bit samples is read as it is", () => {
  const sound = decodeBwav(bwav(0, 2, [0x34, 0x12, 0xff, 0xff]));
  assert.equal(sound.sampleRate, 48000);
  assert.deepEqual([...(sound.channels[0] ?? [])], [0x1234, -1]);
});

test("a DSP ADPCM frame is decoded with its scale and predictor", () => {
  // With the predictor 0 and the scale 1, each number is added to the sample before it. The numbers are 1, 2 and −1.
  const sound = decodeBwav(bwav(1, 3, [0x00, 0x12, 0xf0, 0, 0, 0, 0, 0], [2048, 0]));
  assert.deepEqual([...(sound.channels[0] ?? [])], [1, 3, 2]);
});

test("a file that is not a BWAV, or holds only the start of its sound, is refused", () => {
  assert.throws(() => decodeBwav(new Uint8Array(32)), /not a BWAV/);
  const prefetch = bwav(0, 1, [0, 0]);
  new DataView(prefetch.buffer).setUint16(0x0c, 1, true);
  assert.throws(() => decodeBwav(prefetch), /prefetch/);
});
