import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const EARTH_TEXTURE_URLS = [
  "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/planets/earth_atmos_2048.jpg",
  "https://unpkg.com/three-globe@2.31.1/example/img/earth-blue-marble.jpg",
];

const outDir = path.join(process.cwd(), "src", "assets", "images");
const outFile = path.join(outDir, "earth_blue_marble.jpg");

const WEBP_VARIANTS = [
  { file: "earth_blue_marble-480.webp", width: 480, height: 240, quality: 74 },
  { file: "earth_blue_marble-720.webp", width: 720, height: 360, quality: 74 },
  { file: "earth_blue_marble-768.webp", width: 768, height: 384, quality: 74 },
  { file: "earth_blue_marble-1024.webp", width: 1024, height: 512, quality: 75 },
  { file: "earth_blue_marble.webp", width: 1024, height: 512, quality: 75 },
];

function isValidImageBuffer(buf) {
  if (!buf || buf.length < 1024) return false;
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng = buf.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
  return isJpeg || isPng;
}

function isValidWebpBuffer(buf) {
  return (
    Boolean(buf) &&
    buf.length >= 1024 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  );
}

function getImageDimensions(buf) {
  if (!isValidImageBuffer(buf)) return null;

  // PNG IHDR
  if (buf[0] === 0x89 && buf[1] === 0x50) {
    if (buf.length < 24 || buf.subarray(12, 16).toString("ascii") !== "IHDR") return null;
    return {
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20),
    };
  }

  // JPEG SOF0 (0xFFC0) or SOF2 (0xFFC2)
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = buf[i + 1];
    if (marker === 0xc0 || marker === 0xc2) {
      return {
        height: buf.readUInt16BE(i + 5),
        width: buf.readUInt16BE(i + 7),
      };
    }
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    if (i + 3 >= buf.length) break;
    const segLen = buf.readUInt16BE(i + 2);
    if (segLen < 2) break;
    i += 2 + segLen;
  }
  return null;
}

function isEquirectangular(buf) {
  const dims = getImageDimensions(buf);
  return Boolean(dims && dims.width >= 1024 && dims.width === dims.height * 2);
}

function generateFallbackEarthPng(width = 1024, height = 512) {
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

  const rgba = Buffer.alloc(width * height * 4);

  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    const lat = (0.5 - v) * Math.PI;
    const cosLat = Math.cos(lat);
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const lon = (u - 0.5) * Math.PI * 2;
      const idx = (y * width + x) * 4;

      const continent =
        Math.sin(lon * 2.1 + 0.4) * Math.cos(lat * 2.2) +
        0.55 * Math.cos(lon * 4.3 - lat * 2.7) +
        0.25 * Math.sin(lon * 7.5 + lat * 5.2);
      const clouds = Math.sin(lon * 5.0 + lat * 4.0) * Math.cos(lat * 6.5 + lon * 1.5);

      let cr, cg, cb;
      if (Math.abs(lat) > 1.24) {
        cr = 232;
        cg = 240;
        cb = 246;
      } else if (continent * cosLat > 0.22) {
        cr = 86;
        cg = 142;
        cb = 92;
      } else {
        cr = 44;
        cg = 116;
        cb = 186;
      }

      if (clouds > 0.44) {
        const mix = Math.min(0.85, (clouds - 0.44) * 1.6);
        cr = cr * (1 - mix) + 245 * mix;
        cg = cg * (1 - mix) + 248 * mix;
        cb = cb * (1 - mix) + 252 * mix;
      }

      rgba[idx] = Math.min(255, Math.round(cr));
      rgba[idx + 1] = Math.min(255, Math.round(cg));
      rgba[idx + 2] = Math.min(255, Math.round(cb));
      rgba[idx + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const rowStride = width * 4;
  const raw = Buffer.alloc((rowStride + 1) * height);
  for (let y = 0; y < height; y++) {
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

function findImageTool() {
  for (const cmd of ["magick", "convert", "ffmpeg"]) {
    try {
      execFileSync("which", [cmd], { stdio: "ignore" });
      return cmd;
    } catch {
      // Try next command
    }
  }
  return null;
}

function allVariantsPresent() {
  if (!fs.existsSync(outFile)) return false;
  const jpgBuf = fs.readFileSync(outFile);
  if (!isEquirectangular(jpgBuf) || jpgBuf.length > 120000) return false;
  for (const v of WEBP_VARIANTS) {
    const p = path.join(outDir, v.file);
    if (!fs.existsSync(p) || !isValidWebpBuffer(fs.readFileSync(p))) return false;
  }
  return true;
}

function buildResponsiveVariants(sourcePath) {
  const tool = findImageTool();
  if (!tool) {
    throw new Error("Neither ImageMagick (magick/convert) nor ffmpeg is installed to encode WebP variants.");
  }

  const tmpSource = `${sourcePath}.src.tmp`;
  fs.copyFileSync(sourcePath, tmpSource);

  try {
    for (const v of WEBP_VARIANTS) {
      const targetPath = path.join(outDir, v.file);
      if (tool === "magick" || tool === "convert") {
        execFileSync(tool, [
          tmpSource,
          "-resize",
          `${v.width}x${v.height}!`,
          "-strip",
          "-quality",
          String(v.quality),
          "-define",
          "webp:method=6",
          targetPath,
        ]);
      } else {
        execFileSync("ffmpeg", [
          "-y",
          "-loglevel",
          "error",
          "-i",
          tmpSource,
          "-vf",
          `scale=${v.width}:${v.height}`,
          "-c:v",
          "libwebp",
          "-quality",
          String(v.quality),
          targetPath,
        ]);
      }
      const stat = fs.statSync(targetPath);
      console.log(`Generated ${v.file} (${v.width}x${v.height}, ${stat.size} bytes)`);
    }

    // Optimize the 1024x512 JPEG fallback
    if (tool === "magick" || tool === "convert") {
      execFileSync(tool, [
        tmpSource,
        "-resize",
        "1024x512!",
        "-strip",
        "-interlace",
        "Plane",
        "-quality",
        "78",
        outFile,
      ]);
    } else {
      execFileSync("ffmpeg", [
        "-y",
        "-loglevel",
        "error",
        "-i",
        tmpSource,
        "-vf",
        "scale=1024:512",
        "-q:v",
        "5",
        outFile,
      ]);
    }
    const jpgStat = fs.statSync(outFile);
    console.log(`Optimized earth_blue_marble.jpg (1024x512, ${jpgStat.size} bytes)`);
  } finally {
    if (fs.existsSync(tmpSource)) fs.unlinkSync(tmpSource);
  }
}

async function downloadTexture(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (!isValidImageBuffer(buf)) {
      throw new Error("Downloaded file is not a valid JPEG or PNG image");
    }
    if (!isEquirectangular(buf)) {
      const dims = getImageDimensions(buf);
      throw new Error(
        `Image is not 2:1 equirectangular (${dims ? `${dims.width}x${dims.height}` : "unknown dimensions"})`
      );
    }
    return buf;
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });

  if (allVariantsPresent()) {
    const existing = fs.readFileSync(outFile);
    const dims = getImageDimensions(existing);
    console.log(
      `Equirectangular Earth assets already present (${dims.width}x${dims.height}, ${existing.length} bytes + ${WEBP_VARIANTS.length} WebP variants): ${outFile}`
    );
    return;
  }

  let hasEquirectSource = fs.existsSync(outFile) && isEquirectangular(fs.readFileSync(outFile));

  if (!hasEquirectSource) {
    for (const url of EARTH_TEXTURE_URLS) {
      try {
        const buf = await downloadTexture(url);
        const dims = getImageDimensions(buf);
        fs.writeFileSync(outFile, buf);
        console.log(
          `Downloaded NASA Blue Marble equirectangular texture (${dims.width}x${dims.height}, ${buf.length} bytes) -> ${outFile}`
        );
        hasEquirectSource = true;
        break;
      } catch (err) {
        console.warn(`Could not download ${url}: ${err.message}`);
      }
    }
  }

  if (!hasEquirectSource) {
    console.warn("All remote Earth texture downloads failed; generating deterministic 1024x512 equirectangular fallback.");
    fs.writeFileSync(outFile, generateFallbackEarthPng(1024, 512));
  }

  buildResponsiveVariants(outFile);
}

main();
