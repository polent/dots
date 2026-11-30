import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const STITCH_EARTH_URL =
  "https://lh3.googleusercontent.com/aida/ALJJyrDskB7eA47yJ9LqJ05CLNXPTShO-iBbvscyFnwIt8HlTOpslGdhzBq-Zf66cNpMhFmnfUZb-MriaE57FQESbkqPsO1E091iI2z_AwoASU-m-Qg5JnslDmlupDNt1KJOSflJ8C2iimOpPUCLzxmMzBt0MebmcRJj9ldpHaQEb20G9e33ackLwaSSTkcw0fISORhjvd-SKrLPiA32jipLUw9dyCwgcJxqT8F9uLcPe9KMNW7Qg39eBzBh7DmxTcDB9Wxh0XEiBQ";

const outDir = path.join(process.cwd(), "src", "assets", "images");
const outFile = path.join(outDir, "earth_blue_marble.jpg");

function isValidImageBuffer(buf) {
  if (!buf || buf.length < 1024) return false;
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng = buf.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
  return isJpeg || isPng;
}

function generateFallbackEarthPng(size = 512) {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const t = Buffer.from(type, "ascii");
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  };

  const rgba = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.39;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - cx) / r;
      const dy = (y - cy) / r;
      const distSq = dx * dx + dy * dy;
      const idx = (y * size + x) * 4;
      if (distSq > 1.0) {
        rgba[idx] = 8;
        rgba[idx + 1] = 10;
        rgba[idx + 2] = 14;
        rgba[idx + 3] = 255;
        continue;
      }
      const z = Math.sqrt(Math.max(0, 1 - distSq));
      const lon = Math.atan2(dx, z);
      const lat = Math.asin(Math.max(-1, Math.min(1, dy)));
      const continent =
        Math.sin(lon * 2.4 + 0.5) * Math.cos(lat * 2.1) +
        0.5 * Math.cos(lon * 4.7 - lat * 3.1);
      const clouds = Math.sin(lon * 6.0 + lat * 5.0) * Math.cos(lat * 8.0);
      const shade = 0.55 + 0.45 * Math.max(0, 0.3 * dx - 0.25 * dy + 0.85 * z);

      let cr, cg, cb;
      if (Math.abs(lat) > 1.25) {
        cr = 232;
        cg = 240;
        cb = 246;
      } else if (continent > 0.28) {
        cr = 92;
        cg = 148;
        cb = 96;
      } else {
        cr = 58;
        cg = 132;
        cb = 198;
      }
      if (clouds > 0.42) {
        const mix = Math.min(0.85, (clouds - 0.42) * 1.6);
        cr = cr * (1 - mix) + 245 * mix;
        cg = cg * (1 - mix) + 248 * mix;
        cb = cb * (1 - mix) + 252 * mix;
      }
      rgba[idx] = Math.min(255, Math.round(cr * shade));
      rgba[idx + 1] = Math.min(255, Math.round(cg * shade));
      rgba[idx + 2] = Math.min(255, Math.round(cb * shade));
      rgba[idx + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const rowStride = size * 4;
  const raw = Buffer.alloc((rowStride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (rowStride + 1)] = 0;
    rgba.copy(raw, y * (rowStride + 1) + 1, y * rowStride, (y + 1) * rowStride);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  if (fs.existsSync(outFile)) {
    const existing = fs.readFileSync(outFile);
    if (isValidImageBuffer(existing)) {
      console.log(`Earth texture already present (${existing.length} bytes): ${outFile}`);
      return;
    }
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const res = await fetch(STITCH_EARTH_URL, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    if (!isValidImageBuffer(buf)) {
      throw new Error("Downloaded file is not a valid JPEG or PNG image");
    }
    fs.writeFileSync(outFile, buf);
    console.log(`Downloaded Stitch Earth Blue Marble (${buf.length} bytes) -> ${outFile}`);
  } catch (err) {
    console.warn(`Could not download Stitch Earth texture (${err.message}); generating deterministic fallback.`);
    fs.writeFileSync(outFile, generateFallbackEarthPng(512));
  }
}

main();
