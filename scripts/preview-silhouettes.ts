import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { deflateSync } from 'node:zlib';
import { GRID_SIZE, parseSilhouetteGrid, SILHOUETTES } from '../src/shared/silhouette.ts';

const OUTPUT_PATH = resolve(process.cwd(), 'docs/silhouettes-contact-sheet.png');

// Minimal 3x5 pixel font for labels (uppercase A-Z, 0-9, space, hyphen)
const FONT_3X5: Record<string, string[]> = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'],
  L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#.#', '###', '###', '#.#', '#.#'],
  N: ['###', '#.#', '#.#', '#.#', '#.#'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  Q: ['.#.', '#.#', '#.#', '.##', '..#'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'],
  V: ['#.#', '#.#', '#.#', '.#.', '.#.'],
  W: ['#.#', '#.#', '###', '###', '#.#'],
  X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  Z: ['###', '..#', '.#.', '#..', '###'],
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'],
  '3': ['###', '..#', '###', '..#', '###'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '###', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '.#.', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '###'],
  '-': ['...', '...', '###', '...', '...'],
  ' ': ['...', '...', '...', '...', '...'],
};

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i]!;
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Uint8Array): Uint8Array {
  const len = data.length;
  const out = new Uint8Array(8 + len + 4);
  const view = new DataView(out.buffer);
  view.setUint32(0, len, false);
  for (let i = 0; i < 4; i += 1) {
    out[4 + i] = type.charCodeAt(i);
  }
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + len));
  view.setUint32(8 + len, crc, false);
  return out;
}

function encodePng(width: number, height: number, rgba: Uint8Array): Uint8Array {
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = new Uint8Array(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter None
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), rowStart + 1);
  }

  const compressed = deflateSync(raw, { level: 6 });
  const ihdrChunk = makeChunk('IHDR', ihdr);
  const idatChunk = makeChunk('IDAT', compressed);
  const iendChunk = makeChunk('IEND', new Uint8Array(0));

  const png = new Uint8Array(
    signature.length + ihdrChunk.length + idatChunk.length + iendChunk.length
  );
  let offset = 0;
  png.set(signature, offset);
  offset += signature.length;
  png.set(ihdrChunk, offset);
  offset += ihdrChunk.length;
  png.set(idatChunk, offset);
  offset += idatChunk.length;
  png.set(iendChunk, offset);
  return png;
}

function setPixel(
  buf: Uint8Array,
  width: number,
  height: number,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number
): void {
  if (x < 0 || x >= width || y < 0 || y >= height) return;
  const idx = (y * width + x) * 4;
  buf[idx] = r;
  buf[idx + 1] = g;
  buf[idx + 2] = b;
  buf[idx + 3] = 255;
}

function fillRect(
  buf: Uint8Array,
  width: number,
  height: number,
  x0: number,
  y0: number,
  w: number,
  h: number,
  r: number,
  g: number,
  b: number
): void {
  for (let y = y0; y < y0 + h; y += 1) {
    for (let x = x0; x < x0 + w; x += 1) {
      setPixel(buf, width, height, x, y, r, g, b);
    }
  }
}

function drawText(
  buf: Uint8Array,
  width: number,
  height: number,
  text: string,
  x0: number,
  y0: number,
  scale: number,
  r: number,
  g: number,
  b: number
): void {
  const upper = text.toUpperCase();
  let cursorX = x0;
  for (let i = 0; i < upper.length; i += 1) {
    const glyph = FONT_3X5[upper[i] ?? ' '] ?? FONT_3X5[' ']!;
    for (let gy = 0; gy < 5; gy += 1) {
      const row = glyph[gy] ?? '';
      for (let gx = 0; gx < 3; gx += 1) {
        if (row[gx] === '#') {
          fillRect(buf, width, height, cursorX + gx * scale, y0 + gy * scale, scale, scale, r, g, b);
        }
      }
    }
    cursorX += 4 * scale;
  }
}

function main(): void {
  const cols = 7;
  const rows = Math.ceil(SILHOUETTES.length / cols);
  const cellPx = 8;
  const cardSize = GRID_SIZE * cellPx; // 128
  const pad = 20;
  const labelH = 26;
  const cardW = cardSize + pad * 2;
  const cardH = cardSize + pad * 2 + labelH;
  const width = cols * cardW + pad;
  const height = rows * cardH + pad;

  const rgba = new Uint8Array(width * height * 4);
  // Warm paper background #F1E7D3 (241, 231, 211)
  fillRect(rgba, width, height, 0, 0, width, height, 241, 231, 211);

  SILHOUETTES.forEach((sil, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const ox = pad + col * cardW;
    const oy = pad + row * cardH;

    // Card border in ink #1C1A17 (28, 26, 23)
    fillRect(rgba, width, height, ox, oy, cardSize + pad, cardSize + pad + labelH, 232, 220, 198);
    fillRect(rgba, width, height, ox, oy, cardSize + pad, 2, 28, 26, 23);
    fillRect(rgba, width, height, ox, oy + cardSize + pad + labelH - 2, cardSize + pad, 2, 28, 26, 23);
    fillRect(rgba, width, height, ox, oy, 2, cardSize + pad + labelH, 28, 26, 23);
    fillRect(rgba, width, height, ox + cardSize + pad - 2, oy, 2, cardSize + pad + labelH, 28, 26, 23);

    const grid = parseSilhouetteGrid(sil.grid);
    const gx0 = ox + pad / 2;
    const gy0 = oy + pad / 2;
    for (let y = 0; y < GRID_SIZE; y += 1) {
      for (let x = 0; x < GRID_SIZE; x += 1) {
        if (grid[y * GRID_SIZE + x] === 1) {
          fillRect(
            rgba,
            width,
            height,
            gx0 + x * cellPx,
            gy0 + y * cellPx,
            cellPx,
            cellPx,
            28,
            26,
            23
          );
        }
      }
    }

    drawText(rgba, width, height, sil.name, gx0, gy0 + cardSize + 8, 2, 28, 26, 23);
  });

  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  writeFileSync(OUTPUT_PATH, encodePng(width, height, rgba));
  console.log(`Wrote contact sheet to ${OUTPUT_PATH}`);
}

main();
