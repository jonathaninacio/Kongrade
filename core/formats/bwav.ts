/**
 * BWAV, the game's sound files (a stream "Sound/Resource/Stream/<name>.bwav", or a sound inside a ".bars" archive):
 * read into 16-bit samples, one list per channel. Two codecs are read: 0 (16-bit samples as they are) and 1 (DSP ADPCM:
 * frames of 8 bytes, a header byte, the predictor and the scale, then 14 samples of 4 bits). Layout (header 0x10 bytes,
 * then 0x4C bytes per channel): "BWAV", byte order mark, version, checksum, prefetch flag (0x0C), channel count (0x0E);
 * for a channel: codec (0x00), pan, sample rate (0x04), samples (0x0C), 16 predictor coefficients (0x10), where its
 * samples start in the file (0x30). A prefetch file only holds the start of its sound; it is refused.
 */

/** A sound: its sample rate and its samples, one list per channel. */
export interface DecodedSound {
  readonly sampleRate: number;
  readonly channels: readonly Int16Array[];
}

const CHANNEL_INFO = 0x4c;

export function decodeBwav(bytes: Uint8Array): DecodedSound {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 0x10 || String.fromCharCode(...bytes.subarray(0, 4)) !== "BWAV") {
    throw new Error("This is not a BWAV sound file.");
  }
  if (view.getUint16(0x0c, true) !== 0) {
    throw new Error("This BWAV only holds the start of its sound (prefetch).");
  }
  const count = view.getUint16(0x0e, true);
  if (count === 0 || bytes.byteLength < 0x10 + count * CHANNEL_INFO) {
    throw new Error("This BWAV has no channel.");
  }
  let sampleRate = 0;
  const channels: Int16Array[] = [];
  for (let channel = 0; channel < count; channel++) {
    const info = 0x10 + channel * CHANNEL_INFO;
    const codec = view.getUint16(info, true);
    sampleRate = view.getUint32(info + 0x04, true);
    const samples = view.getUint32(info + 0x0c, true);
    const start = view.getUint32(info + 0x30, true);
    const out = new Int16Array(samples);
    if (codec === 0) {
      if (start + samples * 2 > bytes.byteLength) {
        throw new Error("This BWAV is cut short.");
      }
      for (let index = 0; index < samples; index++) {
        out[index] = view.getInt16(start + index * 2, true);
      }
    } else if (codec === 1) {
      if (start + Math.ceil(samples / 14) * 8 > bytes.byteLength) {
        throw new Error("This BWAV is cut short.");
      }
      const coefficients = Array.from({ length: 16 }, (_, index) => view.getInt16(info + 0x10 + index * 2, true));
      let previous = 0;
      let beforePrevious = 0;
      let at = start;
      for (let index = 0; index < samples; at += 8) {
        const header = bytes[at] ?? 0;
        const first = coefficients[(header >> 4) * 2] ?? 0;
        const second = coefficients[(header >> 4) * 2 + 1] ?? 0;
        const scale = 1 << (header & 15);
        for (let nibble = 0; nibble < 14 && index < samples; nibble++) {
          const byte = bytes[at + 1 + (nibble >> 1)] ?? 0;
          const raw = nibble % 2 === 0 ? byte >> 4 : byte & 15;
          const signed = raw >= 8 ? raw - 16 : raw;
          const value = Math.max(-32768, Math.min(32767, (((signed * scale) << 11) + 1024 + first * previous + second * beforePrevious) >> 11));
          out[index++] = value;
          beforePrevious = previous;
          previous = value;
        }
      }
    } else {
      throw new Error(`This BWAV's codec (${codec}) cannot be read.`);
    }
    channels.push(out);
  }
  return { sampleRate, channels };
}
