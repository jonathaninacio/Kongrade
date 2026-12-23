/**
 * An ASTC decoder (2D, LDR), written from the format's public specification (Khronos Data Format, "ASTC"): it turns
 * the compressed blocks of a texture into RGBA pixels. The game's terrain colours are stored in ASTC 8 × 8, which most
 * PC graphics cards cannot read; so the viewer decodes them itself.
 *
 * A block is 128 bits (bit 0 is the lowest bit of byte 0). It holds: a block mode (bits 0-10: the weight grid, its
 * range, one or two planes), the partition count (bits 11-12), the colour endpoint modes, the colour endpoints
 * (integer sequence encoded, from the bottom) and the weights (integer sequence encoded, from the top, bit-reversed).
 * Each texel's colour is its partition's two endpoints mixed by its weight. HDR endpoint modes are not decoded (the
 * texel is then magenta, the usual "error" colour); the terrain uses none.
 */

const ERROR_COLOR = [255, 0, 255, 255] as const;

/** The value ranges of integer sequence encoding, by quantization level, and how each is stored. */
const RANGES = [2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128, 160, 192, 256] as const;
interface Encoding {
  readonly trits: boolean;
  readonly quints: boolean;
  readonly bits: number;
}
function encodingOf(range: number): Encoding {
  if (range % 3 === 0) {
    return { trits: true, quints: false, bits: Math.log2(range / 3) };
  }
  if (range % 5 === 0) {
    return { trits: false, quints: true, bits: Math.log2(range / 5) };
  }
  return { trits: false, quints: false, bits: Math.log2(range) };
}

/** How many bits `count` values of `range` take. */
export function iseBitCount(count: number, range: number): number {
  const { trits, quints, bits } = encodingOf(range);
  return bits * count + (trits ? Math.ceil((8 * count) / 5) : 0) + (quints ? Math.ceil((7 * count) / 3) : 0);
}

class Bits {
  private readonly bytes: Uint8Array;
  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }
  /** `count` bits from bit `start`, lowest first (0 past the end). */
  read(start: number, count: number): number {
    let value = 0;
    for (let index = 0; index < count; index++) {
      const bit = start + index;
      if (bit >= 128) {
        break;
      }
      value |= (((this.bytes[bit >> 3] ?? 0) >> (bit & 7)) & 1) << index;
    }
    return value >>> 0;
  }
}

function reverseByte(value: number): number {
  let reversed = 0;
  for (let bit = 0; bit < 8; bit++) {
    reversed |= ((value >> bit) & 1) << (7 - bit);
  }
  return reversed;
}

function bit(value: number, index: number): number {
  return (value >> index) & 1;
}

/** The five trits packed in 8 bits. */
function decodeTrits(t: number): number[] {
  let c: number;
  let t4: number;
  let t3: number;
  if (((t >> 2) & 7) === 7) {
    c = (((t >> 5) & 7) << 2) | (t & 3);
    t4 = 2;
    t3 = 2;
  } else {
    c = t & 0x1f;
    if (((t >> 5) & 3) === 3) {
      t4 = 2;
      t3 = bit(t, 7);
    } else {
      t4 = bit(t, 7);
      t3 = (t >> 5) & 3;
    }
  }
  let t2: number;
  let t1: number;
  let t0: number;
  if ((c & 3) === 3) {
    t2 = 2;
    t1 = bit(c, 4);
    t0 = (bit(c, 3) << 1) | (bit(c, 2) & ~bit(c, 3) & 1);
  } else if (((c >> 2) & 3) === 3) {
    t2 = 2;
    t1 = 2;
    t0 = c & 3;
  } else {
    t2 = bit(c, 4);
    t1 = (c >> 2) & 3;
    t0 = (bit(c, 1) << 1) | (bit(c, 0) & ~bit(c, 1) & 1);
  }
  return [t0, t1, t2, t3, t4];
}

/** The three quints packed in 7 bits. */
function decodeQuints(q: number): number[] {
  if (((q >> 1) & 3) === 3 && ((q >> 5) & 3) === 0) {
    const q2 = (bit(q, 0) << 2) | ((bit(q, 4) & ~bit(q, 0) & 1) << 1) | (bit(q, 3) & ~bit(q, 0) & 1);
    return [4, 4, q2];
  }
  let q2: number;
  let c: number;
  if (((q >> 1) & 3) === 3) {
    q2 = 4;
    c = (((q >> 3) & 3) << 3) | ((~(q >> 5) & 3) << 1) | bit(q, 0);
  } else {
    q2 = (q >> 5) & 3;
    c = q & 0x1f;
  }
  let q1: number;
  let q0: number;
  if ((c & 7) === 5) {
    q1 = 4;
    q0 = (c >> 3) & 3;
  } else {
    q1 = (c >> 3) & 3;
    q0 = c & 7;
  }
  return [q0, q1, q2];
}

/** A decoded value: its trit or quint (0 without), and its plain bits. */
interface IseValue {
  readonly high: number;
  readonly low: number;
}

/** Reads `count` values of `range` from bit `start`. */
function decodeIse(bits: Bits, start: number, count: number, range: number): IseValue[] {
  const { trits, quints, bits: n } = encodingOf(range);
  const values: IseValue[] = [];
  let position = start;
  const take = (size: number): number => {
    const value = bits.read(position, size);
    position += size;
    return value;
  };
  if (trits) {
    // Groups of five: m0 T[1:0] m1 T[3:2] m2 T[4] m3 T[6:5] m4 T[7].
    for (let group = 0; group < count; group += 5) {
      const m: number[] = [];
      let t = 0;
      const tritBits = [2, 2, 1, 2, 1];
      let tritShift = 0;
      for (let index = 0; index < 5; index++) {
        m.push(take(n));
        const size = tritBits[index] ?? 0;
        t |= take(size) << tritShift;
        tritShift += size;
      }
      const decoded = decodeTrits(t);
      for (let index = 0; index < 5 && group + index < count; index++) {
        values.push({ high: decoded[index] ?? 0, low: m[index] ?? 0 });
      }
    }
  } else if (quints) {
    // Groups of three: m0 Q[2:0] m1 Q[4:3] m2 Q[6:5].
    for (let group = 0; group < count; group += 3) {
      const m: number[] = [];
      let q = 0;
      const quintBits = [3, 2, 2];
      let quintShift = 0;
      for (let index = 0; index < 3; index++) {
        m.push(take(n));
        const size = quintBits[index] ?? 0;
        q |= take(size) << quintShift;
        quintShift += size;
      }
      const decoded = decodeQuints(q);
      for (let index = 0; index < 3 && group + index < count; index++) {
        values.push({ high: decoded[index] ?? 0, low: m[index] ?? 0 });
      }
    }
  } else {
    for (let index = 0; index < count; index++) {
      values.push({ high: 0, low: take(n) });
    }
  }
  return values;
}

/** Spreads `value` (`from` bits) over `to` bits by repeating its bits. */
function replicate(value: number, from: number, to: number): number {
  if (from === 0) {
    return 0;
  }
  let result = 0;
  let filled = 0;
  while (filled < to) {
    const shift = to - filled - from;
    result |= shift >= 0 ? value << shift : value >> -shift;
    filled += from;
  }
  return result & ((1 << to) - 1);
}

/** A colour endpoint value back to 0..255. */
function unquantizeColor(value: IseValue, range: number): number {
  const { trits, quints, bits: n } = encodingOf(range);
  if (!trits && !quints) {
    return replicate(value.low, n, 8);
  }
  const a = (value.low & 1) === 1 ? 0x1ff : 0;
  const b = value.low >> 1;
  const [b0, b1, b2, b3, b4] = [bit(b, 0), bit(b, 1), bit(b, 2), bit(b, 3), bit(b, 4)];
  let bValue = 0;
  let c = 0;
  if (trits) {
    switch (n) {
      case 1:
        c = 204;
        break;
      case 2:
        bValue = (b0 << 8) | (b0 << 4) | (b0 << 2) | (b0 << 1);
        c = 93;
        break;
      case 3:
        bValue = (b1 << 8) | (b0 << 7) | (b1 << 3) | (b0 << 2) | (b1 << 1) | b0;
        c = 44;
        break;
      case 4:
        bValue = (b2 << 8) | (b1 << 7) | (b0 << 6) | (b2 << 2) | (b1 << 1) | b0;
        c = 22;
        break;
      case 5:
        bValue = (b3 << 8) | (b2 << 7) | (b1 << 6) | (b0 << 5) | (b3 << 1) | b2;
        c = 11;
        break;
      case 6:
        bValue = (b4 << 8) | (b3 << 7) | (b2 << 6) | (b1 << 5) | (b0 << 4) | b4;
        c = 5;
        break;
    }
  } else {
    switch (n) {
      case 1:
        c = 113;
        break;
      case 2:
        bValue = (b0 << 8) | (b0 << 3) | (b0 << 2);
        c = 54;
        break;
      case 3:
        bValue = (b1 << 8) | (b0 << 7) | (b1 << 2) | (b0 << 1) | b1;
        c = 26;
        break;
      case 4:
        bValue = (b2 << 8) | (b1 << 7) | (b0 << 6) | (b2 << 1) | b1;
        c = 13;
        break;
      case 5:
        bValue = (b3 << 8) | (b2 << 7) | (b1 << 6) | (b0 << 5) | b3;
        c = 6;
        break;
    }
  }
  let t = value.high * c + bValue;
  t ^= a;
  return ((a & 0x80) | (t >> 2)) & 0xff;
}

/** A weight back to 0..64. */
function unquantizeWeight(value: IseValue, range: number): number {
  const { trits, quints, bits: n } = encodingOf(range);
  let result: number;
  if (!trits && !quints) {
    result = replicate(value.low, n, 6);
  } else if (n === 0) {
    result = trits ? ([0, 32, 63][value.high] ?? 0) : ([0, 16, 32, 47, 63][value.high] ?? 0);
  } else {
    const a = (value.low & 1) === 1 ? 0x7f : 0;
    const b = value.low >> 1;
    const [b0, b1] = [bit(b, 0), bit(b, 1)];
    let bValue = 0;
    let c = 0;
    if (trits) {
      if (n === 1) {
        c = 50;
      } else if (n === 2) {
        bValue = (b0 << 6) | (b0 << 2) | b0;
        c = 23;
      } else {
        bValue = (b1 << 6) | (b0 << 5) | (b1 << 1) | b0;
        c = 11;
      }
    } else if (n === 1) {
      c = 28;
    } else {
      bValue = (b0 << 6) | (b0 << 1) | b0;
      c = 13;
    }
    let t = value.high * c + bValue;
    t ^= a;
    result = (a & 0x20) | (t >> 2);
  }
  return result > 32 ? result + 1 : result;
}

interface BlockMode {
  readonly weightsX: number;
  readonly weightsY: number;
  readonly dualPlane: boolean;
  readonly weightRange: number;
}

/** The weight grid of a block mode, or null when the mode is reserved. */
function decodeBlockMode(mode: number): BlockMode | null {
  let baseQuant = (mode >> 4) & 1;
  let h = (mode >> 9) & 1;
  let d = (mode >> 10) & 1;
  const a = (mode >> 5) & 3;
  let x: number;
  let y: number;
  if ((mode & 3) !== 0) {
    baseQuant |= (mode & 3) << 1;
    let b = (mode >> 7) & 3;
    switch ((mode >> 2) & 3) {
      case 0:
        x = b + 4;
        y = a + 2;
        break;
      case 1:
        x = b + 8;
        y = a + 2;
        break;
      case 2:
        x = a + 2;
        y = b + 8;
        break;
      default:
        b &= 1;
        if ((mode & 0x100) !== 0) {
          x = b + 2;
          y = a + 2;
        } else {
          x = a + 2;
          y = b + 6;
        }
    }
  } else {
    baseQuant |= ((mode >> 2) & 3) << 1;
    if (((mode >> 2) & 3) === 0) {
      return null;
    }
    const b = (mode >> 9) & 3;
    switch ((mode >> 7) & 3) {
      case 0:
        x = 12;
        y = a + 2;
        break;
      case 1:
        x = a + 2;
        y = 12;
        break;
      case 2:
        x = a + 6;
        y = b + 6;
        d = 0;
        h = 0;
        break;
      default:
        if (a === 0) {
          x = 6;
          y = 10;
        } else if (a === 1) {
          x = 10;
          y = 6;
        } else {
          return null;
        }
    }
  }
  const weightRange = RANGES[baseQuant - 2 + 6 * h];
  if (weightRange === undefined) {
    return null;
  }
  return { weightsX: x, weightsY: y, dualPlane: d === 1, weightRange };
}

function hash52(input: number): number {
  let p = input >>> 0;
  p ^= p >>> 15;
  p = (p - (p << 17)) >>> 0;
  p = (p + (p << 7)) >>> 0;
  p = (p + (p << 4)) >>> 0;
  p ^= p >>> 5;
  p = (p + (p << 16)) >>> 0;
  p ^= p >>> 7;
  p ^= p >>> 3;
  p = (p ^ (p << 6)) >>> 0;
  p ^= p >>> 17;
  return p >>> 0;
}

/** Which partition texel (x, y) belongs to (the specification's hash). */
export function selectPartition(seed: number, x: number, y: number, partitionCount: number, smallBlock: boolean): number {
  if (smallBlock) {
    x <<= 1;
    y <<= 1;
  }
  const z = 0;
  seed += (partitionCount - 1) * 1024;
  const rnum = hash52(seed);
  const seeds = [
    rnum & 0xf, (rnum >>> 4) & 0xf, (rnum >>> 8) & 0xf, (rnum >>> 12) & 0xf, (rnum >>> 16) & 0xf, (rnum >>> 20) & 0xf,
    (rnum >>> 24) & 0xf, (rnum >>> 28) & 0xf, (rnum >>> 18) & 0xf, (rnum >>> 22) & 0xf, (rnum >>> 26) & 0xf,
    ((rnum >>> 30) | (rnum << 2)) & 0xf,
  ].map((value) => value * value);
  let sh1: number;
  let sh2: number;
  if ((seed & 1) !== 0) {
    sh1 = (seed & 2) !== 0 ? 4 : 5;
    sh2 = partitionCount === 3 ? 6 : 5;
  } else {
    sh1 = partitionCount === 3 ? 6 : 5;
    sh2 = (seed & 2) !== 0 ? 4 : 5;
  }
  const sh3 = (seed & 0x10) !== 0 ? sh1 : sh2;
  const s = (index: number, shift: number): number => (seeds[index] ?? 0) >> shift;
  let a = s(0, sh1) * x + s(1, sh2) * y + s(10, sh3) * z + (rnum >>> 14);
  let b = s(2, sh1) * x + s(3, sh2) * y + s(11, sh3) * z + (rnum >>> 10);
  let c = s(4, sh1) * x + s(5, sh2) * y + s(8, sh3) * z + (rnum >>> 6);
  let d = s(6, sh1) * x + s(7, sh2) * y + s(9, sh3) * z + (rnum >>> 2);
  a &= 0x3f;
  b &= 0x3f;
  c &= 0x3f;
  d &= 0x3f;
  if (partitionCount < 4) {
    d = 0;
  }
  if (partitionCount < 3) {
    c = 0;
  }
  if (a >= b && a >= c && a >= d) {
    return 0;
  }
  if (b >= c && b >= d) {
    return 1;
  }
  return c >= d ? 2 : 3;
}

type Rgba = [number, number, number, number];

const clamp255 = (value: number): number => Math.min(255, Math.max(0, value));

function blueContract(r: number, g: number, b: number, a: number): Rgba {
  return [(r + b) >> 1, (g + b) >> 1, b, a];
}

/** Moves the top bit of `b`'s pair into `a`, making `a` a signed offset (the specification's bit_transfer_signed). */
function transferSigned(a: number, b: number): [number, number] {
  b >>= 1;
  b |= a & 0x80;
  a >>= 1;
  a &= 0x3f;
  if ((a & 0x20) !== 0) {
    a -= 0x40;
  }
  return [a, b];
}

/** The two endpoints of a colour endpoint mode, or null for HDR modes. */
function decodeEndpoints(mode: number, v: number[]): [Rgba, Rgba] | null {
  const at = (index: number): number => v[index] ?? 0;
  switch (mode) {
    case 0:
      return [[at(0), at(0), at(0), 255], [at(1), at(1), at(1), 255]];
    case 1: {
      const l0 = (at(0) >> 2) | (at(1) & 0xc0);
      const l1 = Math.min(255, l0 + (at(1) & 0x3f));
      return [[l0, l0, l0, 255], [l1, l1, l1, 255]];
    }
    case 4:
      return [[at(0), at(0), at(0), at(2)], [at(1), at(1), at(1), at(3)]];
    case 5: {
      const [o1, b0] = transferSigned(at(1), at(0));
      const [o3, b2] = transferSigned(at(3), at(2));
      return [[b0, b0, b0, b2], [clamp255(b0 + o1), clamp255(b0 + o1), clamp255(b0 + o1), clamp255(b2 + o3)]];
    }
    case 6:
      return [
        [(at(0) * at(3)) >> 8, (at(1) * at(3)) >> 8, (at(2) * at(3)) >> 8, 255],
        [at(0), at(1), at(2), 255],
      ];
    case 8: {
      if (at(1) + at(3) + at(5) >= at(0) + at(2) + at(4)) {
        return [[at(0), at(2), at(4), 255], [at(1), at(3), at(5), 255]];
      }
      return [blueContract(at(1), at(3), at(5), 255), blueContract(at(0), at(2), at(4), 255)];
    }
    case 9: {
      const [o1, b0] = transferSigned(at(1), at(0));
      const [o3, b2] = transferSigned(at(3), at(2));
      const [o5, b4] = transferSigned(at(5), at(4));
      if (o1 + o3 + o5 >= 0) {
        return [[b0, b2, b4, 255], [clamp255(b0 + o1), clamp255(b2 + o3), clamp255(b4 + o5), 255]];
      }
      const first = blueContract(clamp255(b0 + o1), clamp255(b2 + o3), clamp255(b4 + o5), 255);
      return [first, blueContract(b0, b2, b4, 255)];
    }
    case 10:
      return [
        [(at(0) * at(3)) >> 8, (at(1) * at(3)) >> 8, (at(2) * at(3)) >> 8, at(4)],
        [at(0), at(1), at(2), at(5)],
      ];
    case 12: {
      if (at(1) + at(3) + at(5) >= at(0) + at(2) + at(4)) {
        return [[at(0), at(2), at(4), at(6)], [at(1), at(3), at(5), at(7)]];
      }
      return [blueContract(at(1), at(3), at(5), at(7)), blueContract(at(0), at(2), at(4), at(6))];
    }
    case 13: {
      const [o1, b0] = transferSigned(at(1), at(0));
      const [o3, b2] = transferSigned(at(3), at(2));
      const [o5, b4] = transferSigned(at(5), at(4));
      const [o7, b6] = transferSigned(at(7), at(6));
      if (o1 + o3 + o5 >= 0) {
        return [[b0, b2, b4, b6], [clamp255(b0 + o1), clamp255(b2 + o3), clamp255(b4 + o5), clamp255(b6 + o7)]];
      }
      const first = blueContract(clamp255(b0 + o1), clamp255(b2 + o3), clamp255(b4 + o5), clamp255(b6 + o7));
      return [first, blueContract(b0, b2, b4, b6)];
    }
    default:
      return null;
  }
}

/** Decodes one block into `blockWidth` × `blockHeight` RGBA texels (row by row, 4 bytes each). */
export function decodeAstcBlock(block: Uint8Array, blockWidth: number, blockHeight: number, srgb: boolean): Uint8Array {
  const texelCount = blockWidth * blockHeight;
  const out = new Uint8Array(texelCount * 4);
  const fill = (color: readonly number[]): Uint8Array => {
    for (let texel = 0; texel < texelCount; texel++) {
      out.set(color, texel * 4);
    }
    return out;
  };
  const bits = new Bits(block);
  const modeBits = bits.read(0, 11);
  // A void-extent block: one colour for the whole block (four 16-bit values in its top half).
  if ((modeBits & 0x1ff) === 0x1fc) {
    if ((modeBits & 0x200) !== 0) {
      return fill(ERROR_COLOR);
    }
    return fill([0, 1, 2, 3].map((channel) => bits.read(64 + 16 * channel, 16) >> 8));
  }
  const mode = decodeBlockMode(modeBits);
  if (mode === null) {
    return fill(ERROR_COLOR);
  }
  const { weightsX, weightsY, dualPlane, weightRange } = mode;
  const weightCount = weightsX * weightsY * (dualPlane ? 2 : 1);
  const weightBits = iseBitCount(weightCount, weightRange);
  if (weightCount > 64 || weightBits < 24 || weightBits > 96 || weightsX > blockWidth || weightsY > blockHeight) {
    return fill(ERROR_COLOR);
  }
  const partitionCount = bits.read(11, 2) + 1;
  if (dualPlane && partitionCount === 4) {
    return fill(ERROR_COLOR);
  }

  // Colour endpoint modes, and where the colour data ends.
  let belowWeights = 128 - weightBits;
  const modes: number[] = [];
  let colorStart: number;
  let partitionSeed = 0;
  if (partitionCount === 1) {
    modes.push(bits.read(13, 4));
    colorStart = 17;
  } else {
    partitionSeed = bits.read(13, 10);
    colorStart = 29;
    const highSize = 3 * partitionCount - 4;
    belowWeights -= highSize;
    const encoded = bits.read(23, 6) | (bits.read(belowWeights, highSize) << 6);
    const baseClass = encoded & 3;
    if (baseClass === 0) {
      const same = (encoded >> 2) & 0xf;
      for (let partition = 0; partition < partitionCount; partition++) {
        modes.push(same);
      }
      belowWeights += highSize;
    } else {
      let position = 2;
      for (let partition = 0; partition < partitionCount; partition++) {
        modes.push((((encoded >> position) & 1) + baseClass - 1) << 2);
        position++;
      }
      for (let partition = 0; partition < partitionCount; partition++) {
        modes[partition] = (modes[partition] ?? 0) | ((encoded >> position) & 3);
        position += 2;
      }
    }
  }
  let plane2Component = -1;
  if (dualPlane) {
    belowWeights -= 2;
    plane2Component = bits.read(belowWeights, 2);
  }
  const colorValueCount = modes.reduce((sum, colorMode) => sum + 2 * ((colorMode >> 2) + 1), 0);
  const colorBits = belowWeights - colorStart;
  if (colorValueCount > 18) {
    return fill(ERROR_COLOR);
  }
  let colorRange: number | undefined;
  for (let index = RANGES.length - 1; index >= 0; index--) {
    const range = RANGES[index] ?? 2;
    if (iseBitCount(colorValueCount, range) <= colorBits) {
      colorRange = range;
      break;
    }
  }
  if (colorRange === undefined || colorRange < 6) {
    return fill(ERROR_COLOR);
  }
  const colorValues = decodeIse(bits, colorStart, colorValueCount, colorRange).map((value) => unquantizeColor(value, colorRange));
  const endpoints: [Rgba, Rgba][] = [];
  let next = 0;
  for (const colorMode of modes) {
    const count = 2 * ((colorMode >> 2) + 1);
    const pair = decodeEndpoints(colorMode, colorValues.slice(next, next + count));
    next += count;
    if (pair === null) {
      return fill(ERROR_COLOR);
    }
    endpoints.push(pair);
  }

  // Weights: read from the top of the block, bit-reversed, then spread over the texels.
  const reversed = new Uint8Array(16);
  for (let index = 0; index < 16; index++) {
    reversed[index] = reverseByte(block[15 - index] ?? 0);
  }
  const gridWeights = decodeIse(new Bits(reversed), 0, weightCount, weightRange).map((value) => unquantizeWeight(value, weightRange));
  const planes = dualPlane ? 2 : 1;
  const texelWeights = [0, 1].slice(0, planes).map((plane) => {
    const weights = new Uint8Array(texelCount);
    const stepS = Math.floor((1024 + Math.floor(blockWidth / 2)) / Math.max(1, blockWidth - 1));
    const stepT = Math.floor((1024 + Math.floor(blockHeight / 2)) / Math.max(1, blockHeight - 1));
    const grid = (index: number): number => gridWeights[index * planes + plane] ?? 0;
    for (let t = 0; t < blockHeight; t++) {
      for (let s = 0; s < blockWidth; s++) {
        const gs = (stepS * s * (weightsX - 1) + 32) >> 6;
        const gt = (stepT * t * (weightsY - 1) + 32) >> 6;
        const js = gs >> 4;
        const fs = gs & 0xf;
        const jt = gt >> 4;
        const ft = gt & 0xf;
        const v0 = js + jt * weightsX;
        const w11 = (fs * ft + 8) >> 4;
        const w10 = ft - w11;
        const w01 = fs - w11;
        const w00 = 16 - fs - ft + w11;
        const p00 = grid(v0);
        const p01 = js + 1 < weightsX ? grid(v0 + 1) : 0;
        const p10 = jt + 1 < weightsY ? grid(v0 + weightsX) : 0;
        const p11 = js + 1 < weightsX && jt + 1 < weightsY ? grid(v0 + weightsX + 1) : 0;
        weights[t * blockWidth + s] = (p00 * w00 + p01 * w01 + p10 * w10 + p11 * w11 + 8) >> 4;
      }
    }
    return weights;
  });

  const smallBlock = texelCount < 31;
  for (let t = 0; t < blockHeight; t++) {
    for (let s = 0; s < blockWidth; s++) {
      const texel = t * blockWidth + s;
      const partition = partitionCount > 1 ? selectPartition(partitionSeed, s, t, partitionCount, smallBlock) : 0;
      const [e0, e1] = endpoints[partition] ?? endpoints[0] ?? [ERROR_COLOR, ERROR_COLOR];
      for (let channel = 0; channel < 4; channel++) {
        const weight = (channel === plane2Component ? texelWeights[1] : texelWeights[0])?.[texel] ?? 0;
        const c0 = e0[channel] ?? 0;
        const c1 = e1[channel] ?? 0;
        // Endpoints to 16 bits (sRGB textures put 0x80 in the low byte), mixed, then the top byte.
        const wide0 = (c0 << 8) | (srgb ? 0x80 : c0);
        const wide1 = (c1 << 8) | (srgb ? 0x80 : c1);
        out[texel * 4 + channel] = ((wide0 * (64 - weight) + wide1 * weight + 32) >> 6) >> 8;
      }
    }
  }
  return out;
}

/** Decodes a whole image (its blocks in row order) into RGBA pixels, `width` × `height`. */
export function decodeAstc(
  data: Uint8Array,
  width: number,
  height: number,
  blockWidth: number,
  blockHeight: number,
  srgb: boolean,
): Uint8Array {
  const blocksX = Math.ceil(width / blockWidth);
  const blocksY = Math.ceil(height / blockHeight);
  const pixels = new Uint8Array(width * height * 4);
  for (let by = 0; by < blocksY; by++) {
    for (let bx = 0; bx < blocksX; bx++) {
      const offset = (by * blocksX + bx) * 16;
      const texels = decodeAstcBlock(data.subarray(offset, offset + 16), blockWidth, blockHeight, srgb);
      for (let t = 0; t < blockHeight; t++) {
        const y = by * blockHeight + t;
        if (y >= height) {
          break;
        }
        for (let s = 0; s < blockWidth; s++) {
          const x = bx * blockWidth + s;
          if (x < width) {
            pixels.set(texels.subarray((t * blockWidth + s) * 4, (t * blockWidth + s) * 4 + 4), (y * width + x) * 4);
          }
        }
      }
    }
  }
  return pixels;
}
