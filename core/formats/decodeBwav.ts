/**
 * Reads a sound of the game: a file "Sound/Resource/Stream/<name>.bwav".
 *
 * A sound has one or more channels, and each one has its own samples. They are either plain, or compressed as ADPCM. In
 * ADPCM, a sample only says how far it is from the value that the two samples before it announce.
 */

import { ByteReader } from "../binary/ByteReader.ts";

export interface DecodedSound {
  /** How many samples there are in a second. */
  readonly sampleRate: number;
  /** The samples of each channel. */
  readonly channels: readonly Int16Array[];
}

/** The places of the fields of the file. The channels come right after the header. */
const HEADER = { isOnlyStart: 0x0c, channelCount: 0x0e, size: 0x10 } as const;
const CHANNEL = { codec: 0x00, sampleRate: 0x04, sampleCount: 0x0c, coefficients: 0x10, samples: 0x30, size: 0x4c } as const;

const PLAIN = 0;
const ADPCM = 1;
/** A pack of ADPCM has one byte of settings, then 14 samples of 4 bits. */
const PACK = { size: 8, samples: 14 } as const;
/** How many pairs of coefficients a channel has. Each pack chooses one of them. */
const COEFFICIENT_PAIRS = 8;
/** The coefficients are fractions with 11 bits after the point. */
const FRACTION_BITS = 11;
const HALF = 1 << (FRACTION_BITS - 1);

export function decodeBwav(bytes: Uint8Array): DecodedSound {
  const reader = new ByteReader(bytes);
  if (bytes.length < HEADER.size || reader.readAscii(0, 4) !== "BWAV") {
    throw new Error("This is not a BWAV sound file.");
  }
  if (reader.readUint16(HEADER.isOnlyStart) !== 0) {
    throw new Error("This BWAV only holds the start of its sound (prefetch).");
  }
  const channelCount = reader.readUint16(HEADER.channelCount);
  if (channelCount === 0) {
    throw new Error("This BWAV has no channel.");
  }
  const channels = Array.from({ length: channelCount }, (_, channel) => readChannel(reader, HEADER.size + CHANNEL.size * channel));
  return { sampleRate: reader.readUint32(HEADER.size + CHANNEL.sampleRate), channels };
}

function readChannel(reader: ByteReader, channel: number): Int16Array {
  const codec = reader.readUint16(channel + CHANNEL.codec);
  const sampleCount = reader.readUint32(channel + CHANNEL.sampleCount);
  const start = reader.readUint32(channel + CHANNEL.samples);
  switch (codec) {
    case PLAIN:
      return readPlainSamples(reader.readBytes(start, 2 * sampleCount));
    case ADPCM: {
      const packs = reader.readBytes(start, PACK.size * Math.ceil(sampleCount / PACK.samples));
      return readAdpcmSamples(packs, sampleCount, readCoefficients(reader, channel + CHANNEL.coefficients));
    }
    default:
      throw new Error(`This BWAV's codec (${codec}) cannot be read.`);
  }
}

function readPlainSamples(bytes: Uint8Array): Int16Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return Int16Array.from({ length: bytes.length / 2 }, (_, index) => view.getInt16(2 * index, true));
}

/** How much the two samples before a sample count: the last one, then the one before it. */
type Coefficients = readonly [number, number];

function readCoefficients(reader: ByteReader, start: number): readonly Coefficients[] {
  const bytes = reader.readBytes(start, 4 * COEFFICIENT_PAIRS);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return Array.from({ length: COEFFICIENT_PAIRS }, (_, pair) => [view.getInt16(4 * pair, true), view.getInt16(4 * pair + 2, true)]);
}

function readAdpcmSamples(packs: Uint8Array, sampleCount: number, coefficients: readonly Coefficients[]): Int16Array {
  const samples = new Int16Array(sampleCount);
  for (let index = 0; index < sampleCount; index++) {
    const pack = PACK.size * Math.floor(index / PACK.samples);
    const inPack = index % PACK.samples;
    const settings = packs[pack] ?? 0;
    const [ofLast, ofBefore] = coefficients[settings >> 4] ?? [0, 0];
    const pair = packs[pack + 1 + (inPack >> 1)] ?? 0;
    const step = signedHalfByte(inPack % 2 === 0 ? pair >> 4 : pair & 0xf) * (1 << (settings & 0xf));
    const announced = ofLast * (samples[index - 1] ?? 0) + ofBefore * (samples[index - 2] ?? 0);
    samples[index] = limitedSample(((step << FRACTION_BITS) + HALF + announced) >> FRACTION_BITS);
  }
  return samples;
}

/** Reads 4 bits as a number from -8 to 7. */
function signedHalfByte(bits: number): number {
  return bits >= 8 ? bits - 16 : bits;
}

/** Keeps a sample in what 16 bits can have. */
function limitedSample(value: number): number {
  return Math.max(-0x8000, Math.min(0x7fff, value));
}
