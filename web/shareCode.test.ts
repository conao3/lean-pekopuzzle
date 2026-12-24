import assert from "node:assert/strict";
import { test } from "node:test";
import { Pekopuzzle } from "./src/_lean/Pekopuzzle/Api.ts";
import {
  DIFFICULTY_CONFIG,
  SIZE,
  isRegionConnected,
  loadSharedPuzzle,
  type Difficulty,
} from "./src/generator.ts";
import { RESERVE } from "./src/puzzlePool.ts";
import { decodeBoardCode, encodeBoardCode } from "./src/shareCode.ts";

const CELL_COUNT = SIZE * SIZE;
const BYTE_LENGTH = 33;
const MAX_VALUE = 9n ** BigInt(CELL_COUNT);
const B64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function encodeRawBigInt(value: bigint): string {
  const bytes = new Uint8Array(BYTE_LENGTH);
  let acc = value;
  for (let i = BYTE_LENGTH - 1; i >= 0; i--) {
    bytes[i] = Number(acc & 0xffn);
    acc >>= 8n;
  }
  let out = "";
  for (let i = 0; i < BYTE_LENGTH; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out +=
      B64URL[(n >> 18) & 63] +
      B64URL[(n >> 12) & 63] +
      B64URL[(n >> 6) & 63] +
      B64URL[n & 63];
  }
  return out;
}

test("round-trips all 15 reserve boards and trims surrounding whitespace on decode", () => {
  for (const diff of Object.keys(DIFFICULTY_CONFIG) as Difficulty[]) {
    for (const code of RESERVE[diff]) {
      assert.equal(code.length, 44);
      const flat = decodeBoardCode(code);
      assert.ok(flat);
      assert.equal(flat.length, CELL_COUNT);
      assert.equal(encodeBoardCode(flat), code);
      assert.deepEqual(decodeBoardCode(`  \t${code}\r\n `), flat);
    }
  }
});

test("accepts minimum and maximum valid base-9 integers containing all 9 regions and rejects >= MAX_VALUE", () => {
  const lowestValid = [...Array<number>(CELL_COUNT - 8).fill(0), 1, 2, 3, 4, 5, 6, 7, 8];
  const highestValid = [...Array<number>(CELL_COUNT - 8).fill(8), 7, 6, 5, 4, 3, 2, 1, 0];

  assert.deepEqual(decodeBoardCode(encodeBoardCode(lowestValid)), lowestValid);
  assert.deepEqual(decodeBoardCode(encodeBoardCode(highestValid)), highestValid);

  // MAX_VALUE - 1n consists solely of digit 8 (missing regions 0..7) and must be rejected.
  assert.equal(decodeBoardCode(encodeRawBigInt(MAX_VALUE - 1n)), null);
  // Exact boundary acc === MAX_VALUE (9n ** 81n) and above must be rejected immediately.
  assert.equal(decodeBoardCode(encodeRawBigInt(MAX_VALUE)), null);
  assert.equal(decodeBoardCode(encodeRawBigInt(MAX_VALUE + 1n)), null);
  assert.equal(decodeBoardCode("_".repeat(44)), null);
});

test("rejects a shared board with a disconnected region even though Lean solves it", () => {
  const code = "ABIc9Q1BUUxkSFz4QVoQ6SbW5JIgBsx7FmzvR4x6qVQK";
  const flat = decodeBoardCode(code)!;
  const grid = Array.from({ length: SIZE }, (_, r) => flat.slice(r * SIZE, (r + 1) * SIZE));
  assert.ok(Array.from({ length: SIZE }, (_, reg) => reg).some((reg) => !isRegionConnected(grid, reg)));
  assert.equal(Pekopuzzle.solveFlat(SIZE, 5, flat).solved, true);
  assert.equal(loadSharedPuzzle(code), null);
});

test("rejects boards missing any one of the 9 regions", () => {
  for (let missing = 0; missing < SIZE; missing++) {
    const present = Array.from({ length: SIZE }, (_, r) => r).filter((r) => r !== missing);
    const flat = Array.from({ length: CELL_COUNT }, (_, idx) => present[idx % present.length]);
    const code = encodeBoardCode(flat);
    assert.equal(decodeBoardCode(code), null, `Expected missing region ${missing} to be rejected`);
  }
});

test("rejects wrong lengths, non-ASCII characters, and non-Base64url symbols", () => {
  const valid = RESERVE.normal[0];
  assert.equal(decodeBoardCode(""), null);
  assert.equal(decodeBoardCode("   "), null);
  assert.equal(decodeBoardCode(valid.slice(0, 43)), null);
  assert.equal(decodeBoardCode(`${valid}A`), null);

  for (const badChar of ["+", "/", "=", " ", "あ", "é", "\u0080", "\u0000"]) {
    const mutated = `${valid.slice(0, 10)}${badChar}${valid.slice(11)}`;
    assert.equal(decodeBoardCode(mutated), null, `Expected ${JSON.stringify(badChar)} to fail`);
  }
});

test("encodeBoardCode validates cell count and integer region bounds", () => {
  const valid = decodeBoardCode(RESERVE.easy[0])!;
  assert.throws(() => encodeBoardCode(valid.slice(0, 80)), /Expected 81 cells/);
  assert.throws(() => encodeBoardCode([...valid, 0]), /Expected 81 cells/);

  for (const badRegion of [-1, 9, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    const copy = valid.slice();
    copy[40] = badRegion;
    assert.throws(() => encodeBoardCode(copy), /Invalid region index/);
  }
});
