// Solana Pay requests fit in QR version 9-L (53 modules, 230 byte payload).
// ISO/IEC 18004 byte mode: two blocks of 116 data and 30 parity codewords.
const SIZE = 53;
const BLOCK = 116;
const PARITY = 30;

function multiply(x, y) {
  let product = 0;
  for (let bit = 7; bit >= 0; bit--) {
    product = (product << 1) ^ ((product >>> 7) * 0x11d);
    if ((y >>> bit) & 1) product ^= x;
  }
  return product;
}

function parity(block) {
  const polynomial = new Uint8Array(PARITY);
  polynomial[PARITY - 1] = 1;
  let root = 1;
  for (let i = 0; i < PARITY; i++, root = multiply(root, 2)) {
    for (let j = 0; j < PARITY; j++) polynomial[j] = multiply(polynomial[j], root) ^ (polynomial[j + 1] ?? 0);
  }
  const result = new Uint8Array(PARITY);
  for (const word of block) {
    const factor = word ^ result[0];
    result.copyWithin(0, 1);
    result[PARITY - 1] = 0;
    for (let j = 0; j < PARITY; j++) result[j] ^= multiply(polynomial[j], factor);
  }
  return result;
}

function encode(value) {
  const bytes = new TextEncoder().encode(value);
  if (bytes.length > 230) return null;
  const bits = [];
  const append = (n, width) => { for (let i = width - 1; i >= 0; i--) bits.push((n >>> i) & 1); };
  append(4, 4); // byte mode
  append(bytes.length, 8);
  for (const byte of bytes) append(byte, 8);
  append(0, 4); // terminator; the stream is now byte-aligned
  const words = [];
  for (let i = 0; i < bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((acc, bit) => (acc << 1) | bit, 0));
  for (let i = 0; words.length < 2 * BLOCK; i++) words.push(i % 2 ? 0x11 : 0xec);
  const first = words.slice(0, BLOCK), second = words.slice(BLOCK);
  const interleave = (a, b) => a.flatMap((word, i) => [word, b[i]]);
  return [...interleave(first, second), ...interleave(Array.from(parity(first)), parity(second))];
}

function functionModules() {
  const cells = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  const mark = (x, y, value) => { if (x >= 0 && x < SIZE && y >= 0 && y < SIZE) cells[y][x] = Number(value); };
  for (let i = 0; i < SIZE; i++) { mark(6, i, i % 2 === 0); mark(i, 6, i % 2 === 0); }
  for (const [x, y] of [[3, 3], [SIZE - 4, 3], [3, SIZE - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      mark(x + dx, y + dy, d !== 2 && d !== 4);
    }
  }
  for (const y of [6, 26, 46]) for (const x of [6, 26, 46]) {
    if ((x === 6 && y !== 26) || (x === 46 && y === 6)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      mark(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }
  const version = 9;
  let remainder = version;
  for (let i = 0; i < 12; i++) remainder = (remainder << 1) ^ ((remainder >>> 11) * 0x1f25);
  const bits = (version << 12) | remainder;
  for (let i = 0; i < 18; i++) {
    const a = SIZE - 11 + i % 3, b = Math.floor(i / 3), bit = (bits >>> i) & 1;
    mark(a, b, bit); mark(b, a, bit);
  }
  return cells;
}

function format(cells, mask) {
  const code = 8 | mask; // error correction level L
  let remainder = code;
  for (let i = 0; i < 10; i++) remainder = (remainder << 1) ^ ((remainder >>> 9) * 0x537);
  const bits = ((code << 10) | remainder) ^ 0x5412;
  const bit = i => (bits >>> i) & 1;
  for (let i = 0; i <= 5; i++) cells[i][8] = bit(i);
  cells[7][8] = bit(6); cells[8][8] = bit(7); cells[8][7] = bit(8);
  for (let i = 9; i < 15; i++) cells[8][14 - i] = bit(i);
  for (let i = 0; i < 8; i++) cells[8][SIZE - 1 - i] = bit(i);
  for (let i = 8; i < 15; i++) cells[SIZE - 15 + i][8] = bit(i);
  cells[SIZE - 8][8] = 1;
}

function maskedGrid(words, mask, pattern) {
  const cells = functionModules();
  format(cells, mask);
  let i = 0;
  for (let right = SIZE - 1; right >= 1; right -= 2) {
    if (right === 6) right--;
    for (let row = 0; row < SIZE; row++) {
      const y = ((right + 1) & 2) === 0 ? SIZE - 1 - row : row;
      for (let x = right; x >= right - 1; x--) {
        if (cells[y][x] !== null) continue;
        cells[y][x] = ((words[i >>> 3] >>> (7 - (i & 7))) & 1) ^ Number(pattern(x, y));
        i++;
      }
    }
  }
  return cells;
}

function penalty(cells) {
  let score = 0, dark = 0;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const v = cells[y][x];
      dark += v;
      if (x > 0 && y > 0 && cells[y-1][x] === v && cells[y][x-1] === v && cells[y-1][x-1] === v) score += 3;
    }
    const row = cells[y].join(''), column = cells.map(r => r[y]).join('');
    for (const line of [row, column]) {
      for (const run of line.match(/0{5,}|1{5,}/g) ?? []) score += run.length - 2;
      for (let i = 0; i <= SIZE - 11; i++) {
        const segment = line.slice(i, i + 11);
        if (segment === '10111010000' || segment === '00001011101') score += 40;
      }
    }
  }
  return score + 10 * Math.floor(Math.abs(20 * dark - 10 * SIZE * SIZE) / (SIZE * SIZE));
}

const masks = [
  (x, y) => (x + y) % 2 === 0, (_x, y) => y % 2 === 0, x => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
  (x, y) => (x*y % 2 + x*y % 3) === 0, (x, y) => (x*y % 2 + x*y % 3) % 2 === 0,
  (x, y) => ((x + y) % 2 + x*y % 3) % 2 === 0,
];

export function solanaPayQr(value) {
  const words = encode(value);
  if (!words) return null;
  let grid, best = Infinity;
  masks.forEach((pattern, mask) => {
    const candidate = maskedGrid(words, mask, pattern), score = penalty(candidate);
    if (score < best) { grid = candidate; best = score; }
  });
  return grid;
}