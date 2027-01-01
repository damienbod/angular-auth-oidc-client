// SHAKE256 (FIPS 202). Only for hashing public or already known values such as at_hash.
const MASK = (1n << 64n) - 1n;
const RATE = 136; // bytes
const ROTATIONS = [
  1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 2, 14, 27, 41, 56, 8, 25, 43, 62, 18, 39,
  61, 20, 44,
];
const LANES = [
  10, 7, 11, 17, 18, 3, 5, 16, 8, 21, 24, 4, 15, 23, 19, 13, 12, 2, 20, 14, 22,
  9, 6, 1,
];

function rotateLeft(value: bigint, bits: number): bigint {
  return ((value << BigInt(bits)) | (value >> BigInt(64 - bits))) & MASK;
}

function roundConstants(): bigint[] {
  const constants: bigint[] = [];
  let lfsr = 1;

  for (let round = 0; round < 24; round++) {
    let constant = 0n;

    for (let j = 0; j < 7; j++) {
      if (lfsr & 1) {
        constant |= 1n << BigInt((1 << j) - 1);
      }
      lfsr = lfsr & 0x80 ? (lfsr << 1) ^ 0x171 : lfsr << 1;
    }
    constants.push(constant);
  }

  return constants;
}

const ROUND_CONSTANTS = roundConstants();

function keccakF(state: bigint[]): void {
  for (const constant of ROUND_CONSTANTS) {
    const parity = [0, 1, 2, 3, 4].map(
      (x) =>
        state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20]
    );

    for (let i = 0; i < 25; i++) {
      state[i] ^= parity[(i + 4) % 5] ^ rotateLeft(parity[(i + 1) % 5], 1);
    }

    let current = state[1];

    LANES.forEach((lane, i) => {
      const next = state[lane];

      state[lane] = rotateLeft(current, ROTATIONS[i]);
      current = next;
    });

    for (let y = 0; y < 25; y += 5) {
      const row = state.slice(y, y + 5);

      for (let x = 0; x < 5; x++) {
        state[y + x] = row[x] ^ (~row[(x + 1) % 5] & MASK & row[(x + 2) % 5]);
      }
    }

    state[0] ^= constant;
  }
}

export function shake256(
  message: Uint8Array,
  outputLength: number
): Uint8Array {
  const padded = new Uint8Array((Math.floor(message.length / RATE) + 1) * RATE);

  padded.set(message);
  padded[message.length] = 0x1f;
  padded[padded.length - 1] |= 0x80;

  const state = new Array<bigint>(25).fill(0n);

  for (let offset = 0; offset < padded.length; offset += RATE) {
    for (let i = 0; i < RATE; i++) {
      state[i >> 3] ^= BigInt(padded[offset + i]) << BigInt((i % 8) * 8);
    }
    keccakF(state);
  }

  const output = new Uint8Array(outputLength);

  for (let i = 0; i < outputLength; i++) {
    if (i > 0 && i % RATE === 0) {
      keccakF(state);
    }
    output[i] = Number((state[(i % RATE) >> 3] >> BigInt((i % 8) * 8)) & 0xffn);
  }

  return output;
}
