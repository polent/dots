import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbaToPng(width, height, rgba) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rowStride = width * 4;
  const raw = Buffer.alloc((rowStride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (rowStride + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * rowStride, (y + 1) * rowStride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function buildMultiIco(pngEntries) {
  const count = pngEntries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(count, 4);

  let offset = 6 + count * 16;
  const dirEntries = [];
  const dataChunks = [];

  for (const { size, png } of pngEntries) {
    const dir = Buffer.alloc(16);
    dir[0] = size >= 256 ? 0 : size;
    dir[1] = size >= 256 ? 0 : size;
    dir[2] = 0;
    dir[3] = 0;
    dir.writeUInt16LE(1, 4);
    dir.writeUInt16LE(32, 6);
    dir.writeUInt32LE(png.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirEntries.push(dir);
    dataChunks.push(png);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...dataChunks]);
}

function blendPixel(rgba, w, h, x, y, r, g, b, alpha) {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= w || yi >= h) return;
  const idx = (yi * w + xi) * 4;
  const a = Math.max(0, Math.min(1, alpha));
  rgba[idx] = Math.round(rgba[idx] * (1 - a) + r * a);
  rgba[idx + 1] = Math.round(rgba[idx + 1] * (1 - a) + g * a);
  rgba[idx + 2] = Math.round(rgba[idx + 2] * (1 - a) + b * a);
  rgba[idx + 3] = 255;
}

function fillCircle(rgba, w, h, cx, cy, radius, color) {
  const [r, g, b] = color;
  const x0 = Math.max(0, Math.floor(cx - radius - 1));
  const y0 = Math.max(0, Math.floor(cy - radius - 1));
  const x1 = Math.min(w - 1, Math.ceil(cx + radius + 1));
  const y1 = Math.min(h - 1, Math.ceil(cy + radius + 1));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dist = Math.hypot(px - cx, py - cy);
      if (dist <= radius - 0.5) {
        blendPixel(rgba, w, h, px, py, r, g, b, 1);
      } else if (dist <= radius + 0.5) {
        blendPixel(rgba, w, h, px, py, r, g, b, radius + 0.5 - dist);
      }
    }
  }
}

function fillRect(rgba, w, h, x, y, rw, rh, color) {
  const [r, g, b] = color;
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(w, Math.ceil(x + rw));
  const y1 = Math.min(h, Math.ceil(y + rh));
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      const idx = (py * w + px) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = 255;
    }
  }
}

function renderOrbitalScene(rgba, w, h, globeCx, globeCy, earthRadius, dotScale, seedStart = 421337) {
  // Subtle atmospheric halo
  const haloMax = earthRadius * 1.52;
  for (let py = Math.max(0, Math.floor(globeCy - haloMax)); py < Math.min(h, Math.ceil(globeCy + haloMax)); py++) {
    for (let px = Math.max(0, Math.floor(globeCx - haloMax)); px < Math.min(w, Math.ceil(globeCx + haloMax)); px++) {
      const d = Math.hypot(px - globeCx, py - globeCy);
      if (d < haloMax) {
        const t = 1 - d / haloMax;
        blendPixel(rgba, w, h, px, py, 160, 205, 236, t * t * 0.42);
      }
    }
  }

  // Earth disc
  const x0 = Math.max(0, Math.floor(globeCx - earthRadius - 2));
  const y0 = Math.max(0, Math.floor(globeCy - earthRadius - 2));
  const x1 = Math.min(w - 1, Math.ceil(globeCx + earthRadius + 2));
  const y1 = Math.min(h - 1, Math.ceil(globeCy + earthRadius + 2));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dx = (px - globeCx) / earthRadius;
      const dy = (py - globeCy) / earthRadius;
      const distSq = dx * dx + dy * dy;
      if (distSq <= 1.0) {
        const z = Math.sqrt(1 - distSq);
        const lon = Math.atan2(dx, z);
        const lat = Math.asin(Math.max(-1, Math.min(1, dy)));
        const continent = Math.sin(lon * 2.3 + 0.6) * Math.cos(lat * 2.0) + 0.45 * Math.cos(lon * 4.5 - lat * 2.8);
        const shade = 0.78 + 0.22 * Math.max(0, 0.3 * dx - 0.25 * dy + 0.85 * z);
        let r = continent > 0.25 ? 116 : 96;
        let g = continent > 0.25 ? 168 : 168;
        let b = continent > 0.25 ? 118 : 216;
        if (Math.abs(lat) > 1.24) {
          r = 235;
          g = 242;
          b = 248;
        }
        const edgeAlpha = distSq > 0.96 ? Math.max(0, (1 - Math.sqrt(distSq)) * 25) : 1;
        blendPixel(rgba, w, h, px, py, Math.round(r * shade), Math.round(g * shade), Math.round(b * shade), edgeAlpha);
      }
    }
  }

  // Orbital black dots
  let seed = seedStart;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const count = Math.round(520 * dotScale);
  for (let i = 0; i < count; i++) {
    const isPolar = i % 3 === 0;
    const inc = (isPolar ? 97.2 + (rand() - 0.5) * 8 : 53.0 + (rand() - 0.5) * 14) * (Math.PI / 180);
    const raan = rand() * Math.PI * 2;
    const phase = rand() * Math.PI * 2;
    const r = earthRadius * (1.06 + rand() * 0.24);
    const xOrb = Math.cos(phase);
    const yOrb = Math.sin(phase) * Math.cos(inc);
    const zOrb = Math.sin(phase) * Math.sin(inc);
    const x = xOrb * Math.cos(raan) - yOrb * Math.sin(raan);
    const y = zOrb;
    const z = xOrb * Math.sin(raan) + yOrb * Math.cos(raan);
    if (z < 0 && x * x + y * y < 0.96) continue;
    const px = globeCx + x * r;
    const py = globeCy - y * r;
    const dotR = Math.max(1.1, (z > 0.2 ? 2.1 : 1.5) * Math.sqrt(dotScale));
    fillCircle(rgba, w, h, px, py, dotR, [17, 18, 20]);
  }
}

function renderSquareIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  fillRect(rgba, size, size, 0, 0, size, size, [247, 247, 245]);

  if (size <= 48) {
    // Crisp high-contrast dot-shell emblem for small favicons
    const c = size / 2;
    fillCircle(rgba, size, size, c, c, size * 0.34, [132, 188, 226]);
    const dots = 12;
    for (let i = 0; i < dots; i++) {
      const a = (i / dots) * Math.PI * 2;
      const rx = Math.cos(a) * size * 0.42;
      const ry = Math.sin(a) * size * 0.22;
      const rot = 0.45;
      const px = c + rx * Math.cos(rot) - ry * Math.sin(rot);
      const py = c + rx * Math.sin(rot) + ry * Math.cos(rot);
      fillCircle(rgba, size, size, px, py, Math.max(1.1, size * 0.065), [17, 18, 20]);
    }
    fillCircle(rgba, size, size, c - size * 0.1, c + size * 0.06, Math.max(1.2, size * 0.07), [17, 18, 20]);
    fillCircle(rgba, size, size, c + size * 0.12, c - size * 0.08, Math.max(1.2, size * 0.07), [17, 18, 20]);
  } else {
    renderOrbitalScene(rgba, size, size, size / 2, size / 2, size * 0.31, size / 180);
  }
  return encodeRgbaToPng(size, size, rgba);
}

const FONT_5X7 = {
  A: [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  B: [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
  C: [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  D: [0b11100, 0b10010, 0b10001, 0b10001, 0b10001, 0b10010, 0b11100],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  F: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  G: [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01110],
  H: [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  I: [0b01110, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  K: [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  M: [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  N: [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  O: [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  P: [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  R: [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  T: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  U: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  V: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
  W: [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b11011, 0b10001],
  Y: [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  "0": [0b01110, 0b10011, 0b10101, 0b10101, 0b11001, 0b10001, 0b01110],
  "1": [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  "2": [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
  "4": [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  "8": [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
  ".": [0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b01100, 0b01100],
  "-": [0b00000, 0b00000, 0b00000, 0b11111, 0b00000, 0b00000, 0b00000],
  "+": [0b00000, 0b00100, 0b00100, 0b11111, 0b00100, 0b00100, 0b00000],
  " ": [0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00000],
};

function drawPixelText(rgba, w, h, text, x, y, scale, color) {
  let cursor = x;
  for (const ch of text.toUpperCase()) {
    const glyph = FONT_5X7[ch] || FONT_5X7[" "];
    for (let row = 0; row < 7; row++) {
      const bits = glyph[row];
      for (let col = 0; col < 5; col++) {
        if ((bits >> (4 - col)) & 1) {
          fillRect(rgba, w, h, cursor + col * scale, y + row * scale, scale, scale, color);
        }
      }
    }
    cursor += 6 * scale;
  }
}

function renderSocialCard(width, height) {
  const rgba = Buffer.alloc(width * height * 4);
  fillRect(rgba, width, height, 0, 0, width, height, [247, 247, 245]);

  // Hairline editorial border
  fillRect(rgba, width, height, 28, 28, width - 56, 2, [220, 220, 214]);
  fillRect(rgba, width, height, 28, height - 30, width - 56, 2, [220, 220, 214]);
  fillRect(rgba, width, height, 28, 28, 2, height - 56, [220, 220, 214]);
  fillRect(rgba, width, height, width - 30, 28, 2, height - 56, [220, 220, 214]);

  // Orbital Earth preview on right half
  renderOrbitalScene(rgba, width, height, width * 0.74, height * 0.5, height * 0.28, 1.8);

  // Left editorial typography
  fillCircle(rgba, width, height, 92, 134, 10, [17, 18, 20]);
  drawPixelText(rgba, width, height, "DOTS.POLENTE.DE", 118, 114, 6, [17, 18, 20]);
  drawPixelText(rgba, width, height, "SHELL OF BLACK DOTS", 80, 216, 5, [74, 77, 82]);
  drawPixelText(rgba, width, height, "2018 - 2040 ORBITAL SIM", 80, 286, 4, [89, 93, 99]);

  // Telemetry pill
  fillRect(rgba, width, height, 80, 384, 420, 68, [255, 255, 255]);
  fillRect(rgba, width, height, 80, 384, 420, 2, [220, 220, 214]);
  fillRect(rgba, width, height, 80, 450, 420, 2, [220, 220, 214]);
  drawPixelText(rgba, width, height, "1,042,000+ LEO SATS", 104, 405, 4, [17, 18, 20]);

  return encodeRgbaToPng(width, height, rgba);
}

const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect width="64" height="64" rx="14" fill="#f7f7f5"/>
  <circle cx="32" cy="32" r="18" fill="#7ab8e0" stroke="#111214" stroke-width="1.5"/>
  <ellipse cx="32" cy="32" rx="26" ry="11" fill="none" stroke="#111214" stroke-width="1.5" transform="rotate(-24 32 32)"/>
  <circle cx="15" cy="24" r="3" fill="#111214"/>
  <circle cx="49" cy="40" r="3" fill="#111214"/>
  <circle cx="28" cy="21" r="2.5" fill="#111214"/>
  <circle cx="38" cy="42" r="2.5" fill="#111214"/>
  <circle cx="25" cy="38" r="2.2" fill="#111214"/>
  <circle cx="42" cy="26" r="2.2" fill="#111214"/>
</svg>`;

const safariPinnedSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <circle cx="32" cy="32" r="16" fill="none" stroke="#000000" stroke-width="3"/>
  <ellipse cx="32" cy="32" rx="26" ry="11" fill="none" stroke="#000000" stroke-width="2.5" transform="rotate(-24 32 32)"/>
  <circle cx="15" cy="24" r="3.5" fill="#000000"/>
  <circle cx="49" cy="40" r="3.5" fill="#000000"/>
  <circle cx="32" cy="14" r="3" fill="#000000"/>
</svg>`;

const ogSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
  <rect width="1200" height="630" fill="#f7f7f5"/>
  <rect x="28" y="28" width="1144" height="574" rx="12" fill="#ffffff" stroke="#dcdcd6" stroke-width="2"/>
  <circle cx="885" cy="315" r="230" fill="#b4d7f0" fill-opacity="0.32"/>
  <circle cx="885" cy="315" r="165" fill="#6aaee0" stroke="#111214" stroke-width="2"/>
  <ellipse cx="885" cy="315" rx="225" ry="96" fill="none" stroke="#111214" stroke-width="1.5" stroke-dasharray="4 10" transform="rotate(-28 885 315)"/>
  <ellipse cx="885" cy="315" rx="210" ry="88" fill="none" stroke="#111214" stroke-width="1.5" stroke-dasharray="3 9" transform="rotate(64 885 315)"/>
  <circle cx="104" cy="150" r="9" fill="#111214"/>
  <text x="128" y="160" font-family="ui-monospace, Menlo, monospace" font-size="34" font-weight="700" fill="#111214">dots.polente.de</text>
  <text x="95" y="252" font-family="Georgia, serif" font-size="52" font-weight="700" fill="#111214">A Shell of Black Dots</text>
  <text x="95" y="314" font-family="ui-sans-serif, system-ui, sans-serif" font-size="26" fill="#4a4d52">Tracking planned satellite megaconstellations</text>
  <text x="95" y="352" font-family="ui-sans-serif, system-ui, sans-serif" font-size="26" fill="#4a4d52">around Earth from 2018 to 2040.</text>
  <rect x="95" y="420" width="430" height="72" rx="8" fill="#efefec" stroke="#dcdcd6"/>
  <text x="120" y="465" font-family="ui-monospace, Menlo, monospace" font-size="24" font-weight="700" fill="#111214">2018: ~400  →  2040: 1,042,000+</text>
</svg>`;

const srcDir = path.join(process.cwd(), "src");
const iconsDir = path.join(srcDir, "assets", "icons");
fs.mkdirSync(iconsDir, { recursive: true });

const png16 = renderSquareIcon(16);
const png32 = renderSquareIcon(32);
const png48 = renderSquareIcon(48);
const png96 = renderSquareIcon(96);
const png150 = renderSquareIcon(150);
const png180 = renderSquareIcon(180);
const png192 = renderSquareIcon(192);
const png512 = renderSquareIcon(512);
const ico = buildMultiIco([
  { size: 16, png: png16 },
  { size: 32, png: png32 },
  { size: 48, png: png48 },
]);

fs.writeFileSync(path.join(srcDir, "favicon.ico"), ico);
fs.writeFileSync(path.join(srcDir, "apple-touch-icon.png"), png180);
fs.writeFileSync(path.join(srcDir, "apple-touch-icon-precomposed.png"), png180);

fs.writeFileSync(path.join(iconsDir, "favicon.ico"), ico);
fs.writeFileSync(path.join(iconsDir, "favicon-16x16.png"), png16);
fs.writeFileSync(path.join(iconsDir, "favicon-32x32.png"), png32);
fs.writeFileSync(path.join(iconsDir, "favicon-48x48.png"), png48);
fs.writeFileSync(path.join(iconsDir, "favicon-96x96.png"), png96);
fs.writeFileSync(path.join(iconsDir, "apple-touch-icon.png"), png180);
fs.writeFileSync(path.join(iconsDir, "apple-touch-icon-precomposed.png"), png180);
fs.writeFileSync(path.join(iconsDir, "android-chrome-192x192.png"), png192);
fs.writeFileSync(path.join(iconsDir, "android-chrome-512x512.png"), png512);
fs.writeFileSync(path.join(iconsDir, "mstile-150x150.png"), png150);
fs.writeFileSync(path.join(iconsDir, "og-image.png"), renderSocialCard(1200, 630));
fs.writeFileSync(path.join(iconsDir, "twitter-card.png"), renderSocialCard(1200, 600));
fs.writeFileSync(path.join(iconsDir, "favicon.svg"), faviconSvg, "utf8");
fs.writeFileSync(path.join(iconsDir, "safari-pinned-tab.svg"), safariPinnedSvg, "utf8");
fs.writeFileSync(path.join(iconsDir, "og-image.svg"), ogSvg, "utf8");

console.log("Generated favicons, app icons, and OpenGraph/Twitter PNGs for dots.polente.de.");
