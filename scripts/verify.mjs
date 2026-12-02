import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const rootDir = process.cwd();
const siteDir = path.join(rootDir, "_site");

function readSiteFile(relPath) {
  const fullPath = path.join(siteDir, relPath);
  assert.ok(fs.existsSync(fullPath), `Expected built file to exist: ${fullPath}`);
  return fs.readFileSync(fullPath, "utf8");
}

function assertPng(relPath, expectedW, expectedH) {
  const fullPath = path.join(siteDir, relPath);
  assert.ok(fs.existsSync(fullPath), `Missing PNG file: ${relPath}`);
  const buf = fs.readFileSync(fullPath);
  assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `Invalid PNG signature: ${relPath}`);
  assert.equal(buf.subarray(12, 16).toString("ascii"), "IHDR", `Missing IHDR chunk: ${relPath}`);
  assert.equal(buf.readUInt32BE(16), expectedW, `${relPath} width mismatch`);
  assert.equal(buf.readUInt32BE(20), expectedH, `${relPath} height mismatch`);
}

function assertIco(relPath, expectedCount) {
  const fullPath = path.join(siteDir, relPath);
  assert.ok(fs.existsSync(fullPath), `Missing ICO file: ${relPath}`);
  const buf = fs.readFileSync(fullPath);
  assert.equal(buf.readUInt16LE(0), 0, `Invalid ICO reserved field: ${relPath}`);
  assert.equal(buf.readUInt16LE(2), 1, `Invalid ICO type field: ${relPath}`);
  assert.equal(buf.readUInt16LE(4), expectedCount, `ICO icon count mismatch: ${relPath}`);
}

// 1. HTML, CSS & JS output checks
const indexHtml = readSiteFile("index.html");
const disclaimerHtml = readSiteFile("disclaimer.html");
const compatDisclaimerHtml = readSiteFile("why-this-matters/disclaimer.html");

for (const [name, html] of [
  ["index.html", indexHtml],
  ["disclaimer.html", disclaimerHtml],
  ["why-this-matters/disclaimer.html", compatDisclaimerHtml],
]) {
  assert.ok(!html.includes("\n  "), `${name} should be minified without indented newlines`);
  assert.ok(html.includes("<style>"), `${name} should inline minified CSS`);
  assert.match(html, /src="(?:\.\.\/)?assets\/js\/main\.[a-f0-9]{10}\.min\.js"/, `${name} missing hashed JS bundle`);
}

const rootHtaccess = readSiteFile(".htaccess");
assert.ok(rootHtaccess.includes("FileETag MTime Size"), "Missing FileETag in root .htaccess");
assert.ok(rootHtaccess.includes("must-revalidate"), "Missing HTML revalidation Cache-Control in root .htaccess");
const assetsHtaccess = readSiteFile("assets/.htaccess");
assert.ok(assetsHtaccess.includes("FileETag MTime Size"), "Missing FileETag in assets/.htaccess");
assert.ok(assetsHtaccess.includes("max-age=31536000"), "Missing Cache-Control in assets/.htaccess");
assert.ok(assetsHtaccess.includes("webp"), "Missing webp in assets/.htaccess Cache-Control");
const earthTexPath = path.join(siteDir, "assets", "images", "earth_blue_marble.jpg");
assert.ok(fs.existsSync(earthTexPath), "Missing Earth JPEG fallback in _site");
assert.ok(fs.statSync(earthTexPath).size <= 120000, `Earth JPEG exceeds 120 KB budget: ${fs.statSync(earthTexPath).size}`);
for (const [file, maxBytes] of [
  ["earth_blue_marble.webp", 55000],
  ["earth_blue_marble-480.webp", 20000],
  ["earth_blue_marble-720.webp", 28000],
  ["earth_blue_marble-768.webp", 32000],
  ["earth_blue_marble-1024.webp", 55000],
]) {
  const full = path.join(siteDir, "assets", "images", file);
  assert.ok(fs.existsSync(full), `Missing responsive WebP asset in _site: ${file}`);
  const size = fs.statSync(full).size;
  assert.ok(size <= maxBytes, `${file} exceeds ${maxBytes} byte budget (${size} bytes)`);
  assert.match(indexHtml, new RegExp(`${file.replace(".", "\\.")}\\?v=[a-f0-9]{10}`), `Missing cache-busting hash for ${file}`);
}
assert.ok(
  indexHtml.includes('rel="preload" as="image" type="image/webp"') &&
    indexHtml.includes("imagesrcset=") &&
    indexHtml.includes("imagesizes="),
  "index.html missing responsive WebP LCP preload"
);
assert.match(
  indexHtml,
  /earth_blue_marble-720\.webp\?v=[a-f0-9]{10} 720w/,
  "index.html #earthImg missing hashed 720w srcset"
);
assert.ok(
  indexHtml.includes('sizes="(max-width: 600px) 98vw, 734px"'),
  "index.html #earthImg missing responsive sizes"
);
assert.match(
  compatDisclaimerHtml,
  /\.\.\/assets\/icons\/favicon-32x32\.png\?v=[a-f0-9]{10}/,
  "why-this-matters/disclaimer.html missing relative hashed icon path"
);
(function assertEquirectangularEarth(filePath) {
  const buf = fs.readFileSync(filePath);
  let dims = null;
  if (buf[0] === 0x89 && buf[1] === 0x50) {
    dims = { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  } else {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i++;
        continue;
      }
      const marker = buf[i + 1];
      if (marker === 0xc0 || marker === 0xc2) {
        dims = { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        break;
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
  }
  assert.ok(dims && dims.width >= 1024 && dims.width === dims.height * 2, `Earth texture must be 2:1 equirectangular (>=1024px wide), got ${dims ? `${dims.width}x${dims.height}` : "unknown"}`);
})(earthTexPath);

const cssMin = readSiteFile("assets/css/main.min.css");
assert.ok(cssMin.length > 1000, "Minified CSS should be non-empty");
assert.ok(!cssMin.includes("/*"), "Minified CSS should not contain comments");
assert.ok(cssMin.includes("prefers-color-scheme:dark"), "CSS must support dark color scheme");
assert.ok(cssMin.includes("prefers-reduced-motion:reduce"), "CSS must support prefers-reduced-motion");
assert.ok(cssMin.includes("focus-visible"), "CSS must define focus-visible styles");

const jsMin = readSiteFile("assets/js/main.min.js");
assert.ok(jsMin.length > 1000, "Minified JS should be non-empty");
assert.ok(jsMin.includes("Float32Array"), "JS must include TypedArray orbital particle engine");
assert.match(jsMin, /1042000|1042e3/, "JS must include 2040 Black Star satellite target");

// 2. Stitch fidelity checks (IDs, milestones, constellations, editorial sources)
const requiredSimIds = [
  "main-stage",
  "yearReadout",
  "milestoneContext",
  "satCount",
  "telemetryLive",
  "debrisMetricWrap",
  "globeContainer",
  "earthDisc",
  "earthImg",
  "earthGlobeCanvas",
  "orbitalCanvas",
  "satTooltip",
  "debrisCount",
  "debrisLegendItem",
  "playPauseBtn",
  "yearSlider",
  "debrisSwitch",
  "kesslerBtn",
  "kesslerBtnLabel",
  "kesslerEndCard",
  "kesslerEndTitle",
  "kesslerEndStats",
  "kesslerResetBtn",
  "kesslerPanel",
  "kesslerPhaseBadge",
  "kesslerChartCanvas",
  "colSSReadout",
  "colDSReadout",
  "colDDReadout",
  "lethalDebrisReadout",
  "impactRateReadout",
  "doublingTimeReadout",
  "speedSlider",
  "speedReadout",
  "elapsedReadout",
  "collisionReadout",
  "themeToggle",
  "themeLive",
];
for (const id of requiredSimIds) {
  assert.ok(indexHtml.includes(`id="${id}"`), `Missing Stitch element id="${id}" in index.html`);
}

for (const year of [2018, 2019, 2026, 2033, 2038, 2040]) {
  assert.ok(indexHtml.includes(`data-year="${year}"`), `Missing milestone button for ${year}`);
  assert.ok(disclaimerHtml.includes(`<td>${year}</td>`), `Missing milestone table row for ${year}`);
}
for (const satType of ["starlink", "starmind", "others"]) {
  assert.ok(indexHtml.includes(`data-sat-type="${satType}"`), `Missing legend button for ${satType}`);
}
assert.ok(indexHtml.includes("231,000,000+"), "Missing ESA debris metric");
assert.ok(disclaimerHtml.includes("European Space Agency (ESA)"), "Missing ESA source");
assert.ok(disclaimerHtml.includes("US Federal Communications Commission (FCC)"), "Missing FCC source");
assert.ok(disclaimerHtml.includes("CelesTrak"), "Missing CelesTrak source");
assert.ok(disclaimerHtml.includes("NASA Visible Earth"), "Missing NASA Blue Marble source");
assert.ok(disclaimerHtml.includes('id="kessler-syndrome"'), "Missing Kessler Syndrome section");
assert.ok(disclaimerHtml.includes("Kessler Syndrome"), "Missing Kessler Syndrome heading");
for (const url of [
  "https://www.esa.int/",
  "https://www.fcc.gov/",
  "https://celestrak.org/",
  "https://planet4589.org/",
  "https://orbitaldebris.jsc.nasa.gov/",
  "https://visibleearth.nasa.gov/",
]) {
  assert.ok(disclaimerHtml.includes(url), `Missing primary resource link containing ${url}`);
}

// 3. SEO & Icon Suite verification
assertIco("favicon.ico", 3);
assertIco("assets/icons/favicon.ico", 3);
assertPng("apple-touch-icon.png", 180, 180);
assertPng("apple-touch-icon-precomposed.png", 180, 180);
assertPng("assets/icons/favicon-16x16.png", 16, 16);
assertPng("assets/icons/favicon-32x32.png", 32, 32);
assertPng("assets/icons/favicon-48x48.png", 48, 48);
assertPng("assets/icons/favicon-96x96.png", 96, 96);
assertPng("assets/icons/apple-touch-icon.png", 180, 180);
assertPng("assets/icons/android-chrome-192x192.png", 192, 192);
assertPng("assets/icons/android-chrome-512x512.png", 512, 512);
assertPng("assets/icons/mstile-150x150.png", 150, 150);
assertPng("assets/icons/og-image.png", 1200, 630);
assertPng("assets/icons/twitter-card.png", 1200, 600);
assert.ok(readSiteFile("assets/icons/favicon.svg").includes("<svg"));
assert.ok(readSiteFile("assets/icons/safari-pinned-tab.svg").includes("<svg"));
assert.ok(readSiteFile("assets/icons/og-image.svg").includes("<svg"));

const manifest = JSON.parse(readSiteFile("site.webmanifest"));
assert.equal(manifest.lang, "en");
assert.ok(manifest.icons.length >= 4, "Webmanifest must define at least 4 icons");
assert.ok(readSiteFile("browserconfig.xml").includes("mstile-150x150.png"));
assert.ok(readSiteFile("robots.txt").includes("Sitemap: https://dots.polente.de/sitemap.xml"));
assert.ok(readSiteFile("sitemap.xml").includes("<loc>https://dots.polente.de/</loc>"));
assert.ok(readSiteFile("sitemap.xml").includes("<loc>https://dots.polente.de/disclaimer.html</loc>"));
assert.ok(readSiteFile("humans.txt").includes("https://dots.polente.de/"));
const ard = JSON.parse(readSiteFile("ard.json"));
assert.equal(ard.entries[0].data.homepage, "https://dots.polente.de/");

function auditSeoAndA11y(html, expectedCanonical, expectedSchemaType, skipTarget) {
  assert.match(html, /<html lang="en">/);
  const titleMatch = html.match(/<title>([^<]+)<\/title>/);
  assert.ok(titleMatch, "Missing <title>");
  assert.ok(titleMatch[1].length >= 40 && titleMatch[1].length <= 78, `Title length out of range: ${titleMatch[1].length}`);

  const descMatch = html.match(/<meta name="description" content="([^"]+)">/);
  assert.ok(descMatch, "Missing meta description");
  assert.ok(descMatch[1].length >= 120 && descMatch[1].length <= 165, `Description length out of range: ${descMatch[1].length}`);

  const h1Matches = html.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/g) || [];
  assert.equal(h1Matches.length, 1, `Expected exactly 1 <h1>, found ${h1Matches.length}`);

  const snippets = [
    `<link rel="canonical" href="${expectedCanonical}">`,
    `<link rel="alternate" hreflang="en" href="${expectedCanonical}">`,
    '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">',
    '<meta property="og:image" content="https://dots.polente.de/assets/icons/og-image.png">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:image" content="https://dots.polente.de/assets/icons/twitter-card.png">',
    `href="${skipTarget}" class="skip-link"`,
  ];
  for (const s of snippets) {
    assert.ok(html.includes(s), `Missing required SEO/A11y snippet: ${s}`);
  }

  const jsonLdMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(jsonLdMatch, "Missing Schema.org JSON-LD");
  const jsonLd = JSON.parse(jsonLdMatch[1]);
  const graphTypes = jsonLd["@graph"].map((node) => node["@type"]);
  assert.deepEqual(graphTypes, ["WebSite", "WebPage", expectedSchemaType]);

  const extLinks = html.match(/<a\b[^>]*href="https?:\/\/[^"]+"[^>]*>/g) || [];
  for (const link of extLinks) {
    assert.ok(link.includes('rel="noopener noreferrer"'), `External link missing noopener noreferrer: ${link}`);
  }
}

auditSeoAndA11y(indexHtml, "https://dots.polente.de/", "WebApplication", "#main-stage");
auditSeoAndA11y(disclaimerHtml, "https://dots.polente.de/disclaimer.html", "TechArticle", "#article-content");
auditSeoAndA11y(compatDisclaimerHtml, "https://dots.polente.de/disclaimer.html", "TechArticle", "#article-content");

// 4. Simulation-specific, Editorial, LICENSE & README checks
assert.ok(!indexHtml.includes("aria-pressed"), "index.html must not use aria-pressed toggles");
assert.ok(!disclaimerHtml.includes("aria-pressed"), "disclaimer.html must not use aria-pressed toggles");
assert.ok(indexHtml.includes('role="switch"') && indexHtml.includes('type="checkbox"'), "Debris toggle must be a native checkbox with role=switch");
assert.ok(indexHtml.includes('type="radio" name="milestone"'), "Milestones must use native radio inputs");
assert.ok(indexHtml.includes('type="radio" name="speed-preset"'), "Speed presets must use native radio inputs");
assert.ok(indexHtml.includes('type="radio" name="sat-type"'), "Satellite legend must use native radio inputs");
assert.ok(indexHtml.includes('type="radio" name="chart-scale"'), "Chart scale toggle must use native radio inputs");
assert.ok(indexHtml.includes('id="telemetryLive"') && indexHtml.includes('aria-live="polite"'), "Telemetry live region must have aria-live=polite");
assert.ok(indexHtml.includes('role="img"'), "Orbital canvas must have role=img");
assert.ok(indexHtml.includes('tabindex="0"'), "Orbital canvas must be keyboard focusable via tabindex=0");
assert.ok(indexHtml.includes('alt="High-brightness NASA Blue Marble'), "Earth image must have descriptive alt text");
assert.ok(disclaimerHtml.includes('<caption class="sr-only">'), "Milestones table must have an accessible caption");
assert.ok(disclaimerHtml.includes('scope="col"'), "Milestones table headers must use scope=col");

const licenseText = fs.readFileSync(path.join(rootDir, "LICENSE"), "utf8");
assert.ok(licenseText.includes("MIT License"), "LICENSE must be MIT License");
assert.ok(licenseText.includes("Copyright (c) 2026 Holger Hellinger"), "LICENSE must credit Holger Hellinger");

const readmeText = fs.readFileSync(path.join(rootDir, "README.md"), "utf8");
assert.ok(readmeText.includes("3D Rotating Earth"), "README.md must document 3D Rotating Earth");
assert.ok(readmeText.includes("./scripts/dots.sh"), "README.md must document dots.sh script");
assert.ok(readmeText.includes("MIT License"), "README.md must reference MIT License");

// 5. Folder deployment check
const deployTestDir = path.join(rootDir, "dist");
execFileSync("node", ["scripts/deploy.mjs", "--skip-build", deployTestDir], { stdio: "inherit" });
assert.ok(fs.existsSync(path.join(deployTestDir, "index.html")), "Deploy failed to copy index.html");
assert.ok(fs.existsSync(path.join(deployTestDir, "disclaimer.html")), "Deploy failed to copy disclaimer.html");

// 6. Playwright E2E, Interactive & Multi-Viewport Check
async function runBrowserTests() {
  const pwCandidates = [
    "playwright",
    "/home/holger/Webseiten/b/node_modules/playwright/index.mjs",
  ];
  let pw = null;
  for (const candidate of pwCandidates) {
    try {
      pw = await import(candidate);
      break;
    } catch {
      // Try next candidate
    }
  }
  if (!pw) {
    console.log("Playwright browser tests skipped: Playwright not installed.");
    return;
  }

  const mime = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".jpg": "image/jpeg",
    ".webp": "image/webp",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".webmanifest": "application/manifest+json",
    ".json": "application/json",
  };
  const server = http.createServer((req, res) => {
    const rel = (req.url === "/" ? "/index.html" : req.url).split("?")[0];
    const file = path.join(deployTestDir, rel);
    if (fs.existsSync(file) && fs.statSync(file).isFile()) {
      res.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream" });
      fs.createReadStream(file).pipe(res);
    } else {
      res.writeHead(404);
      res.end();
    }
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const browser = await pw.chromium.launch().catch(() => pw.firefox.launch());

  try {
    const viewports = [320, 360, 393, 412, 768, 1280];
    for (const width of viewports) {
      for (const route of ["/", "/disclaimer.html", "/why-this-matters/disclaimer.html"]) {
        const page = await browser.newPage({ viewport: { width, height: 800 } });
        const errors = [];
        page.on("pageerror", (err) => errors.push(err.message));
        await page.goto(`${baseUrl}${route}`);
        const metrics = await page.evaluate(() => ({
          vw: document.documentElement.clientWidth,
          sw: document.documentElement.scrollWidth,
        }));
        assert.equal(errors.length, 0, `Page errors on ${route} at ${width}px: ${errors.join("; ")}`);
        assert.ok(metrics.sw <= metrics.vw, `Horizontal overflow on ${route} at ${width}px: ${metrics.sw} > ${metrics.vw}`);
        await page.close();
      }
    }

    // Interactive simulation & accessibility test at desktop viewport
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const runtimeErrors = [];
    page.on("pageerror", (err) => runtimeErrors.push(err.message));
    await page.goto(`${baseUrl}/`);

    // Milestone radio 2040 -> 1.04M+ & telemetry live announcement
    await page.click('.milestone-btn[data-year="2040"]');
    assert.equal(await page.textContent("#yearReadout"), "2040");
    assert.equal(await page.textContent("#satCount"), "1.04M+");
    assert.equal(await page.isChecked('.milestone-radio[data-year="2040"]'), true);
    const live2040 = await page.textContent("#telemetryLive");
    assert.ok(
      live2040 && live2040.includes("Year 2040") && live2040.includes("Black Star") && live2040.includes("1.04M+"),
      `Unexpected telemetryLive for 2040: ${live2040}`
    );

    // Milestone radio 2018 -> ~400 & telemetry live announcement
    await page.click('.milestone-btn[data-year="2018"]');
    assert.equal(await page.textContent("#yearReadout"), "2018");
    assert.equal(await page.textContent("#satCount"), "~400");
    assert.equal(await page.isChecked('.milestone-radio[data-year="2018"]'), true);
    const live2018 = await page.textContent("#telemetryLive");
    assert.ok(
      live2018 && live2018.includes("Year 2018") && live2018.includes("Pre-Starlink") && live2018.includes("~400"),
      `Unexpected telemetryLive for 2018: ${live2018}`
    );

    // Year slider keyboard change updates telemetryLive
    await page.focus("#yearSlider");
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(400);
    const liveSlider = await page.textContent("#telemetryLive");
    assert.ok(
      liveSlider && liveSlider.includes("Year ") && liveSlider.includes("Active LEO Satellites:"),
      `Expected slider change in telemetryLive, got: ${liveSlider}`
    );

    // Debris toggle (native checkbox switch) reveals metric, legend & announces
    assert.equal(await page.isChecked("#debrisSwitch"), false);
    await page.click("label.debris-switch");
    assert.equal(await page.isChecked("#debrisSwitch"), true);
    assert.equal(await page.isVisible("#debrisMetricWrap"), true);
    assert.equal(await page.isVisible("#debrisLegendItem"), true);
    const liveDebris = await page.textContent("#telemetryLive");
    assert.ok(liveDebris && liveDebris.includes("231,000,000+"), `Expected debris count in telemetryLive: ${liveDebris}`);

    // Legend native radio lock toggle (Starlink -> All)
    await page.click('.legend-type-btn[data-sat-type="starlink"]');
    assert.equal(await page.isChecked('.legend-type-radio[data-sat-type="starlink"]'), true);
    const liveStarlink = await page.textContent("#telemetryLive");
    assert.ok(liveStarlink && liveStarlink.includes("Starlink"), `Expected Starlink in telemetryLive: ${liveStarlink}`);
    await page.click('.legend-type-btn[data-sat-type="all"]');
    assert.equal(await page.isChecked('.legend-type-radio[data-sat-type="all"]'), true);
    const liveAll = await page.textContent("#telemetryLive");
    assert.ok(liveAll && liveAll.includes("all satellite types"), `Expected all satellite types in telemetryLive: ${liveAll}`);

    // 3D Globe rotates automatically over time even when timeline year is paused
    const autoYawStart = Number(await page.getAttribute("#orbitalCanvas", "data-rot-yaw"));
    await page.waitForTimeout(250);
    const autoYawEnd = Number(await page.getAttribute("#orbitalCanvas", "data-rot-yaw"));
    assert.ok(autoYawEnd > autoYawStart + 0.02, `Expected automatic globe rotation: ${autoYawStart} -> ${autoYawEnd}`);

    // 3D Globe pointer drag rotation & keyboard ArrowRight rotation
    const box = await page.locator("#orbitalCanvas").boundingBox();
    assert.ok(box && box.width > 100, "Orbital canvas bounding box should be visible");
    const yawBefore = Number(await page.getAttribute("#orbitalCanvas", "data-rot-yaw"));
    const pitchBefore = Number(await page.getAttribute("#orbitalCanvas", "data-rot-pitch"));

    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.5 + 120, box.y + box.height * 0.5 + 80, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(80);

    const yawAfterDrag = Number(await page.getAttribute("#orbitalCanvas", "data-rot-yaw"));
    const pitchAfterDrag = Number(await page.getAttribute("#orbitalCanvas", "data-rot-pitch"));
    assert.ok(yawAfterDrag > yawBefore + 0.3, `Expected drag yaw increase: ${yawBefore} -> ${yawAfterDrag}`);
    assert.ok(pitchAfterDrag > pitchBefore + 0.2, `Expected drag pitch increase: ${pitchBefore} -> ${pitchAfterDrag}`);

    await page.focus("#orbitalCanvas");
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(80);
    const yawAfterKey = Number(await page.getAttribute("#orbitalCanvas", "data-rot-yaw"));
    assert.ok(yawAfterKey > yawAfterDrag + 0.05, `Expected ArrowRight yaw increase: ${yawAfterDrag} -> ${yawAfterKey}`);

    // Theme toggle switches data-theme and announces via themeLive
    await page.click("#themeToggle");
    const themeAfterFirst = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    assert.ok(themeAfterFirst === "dark" || themeAfterFirst === "light");
    const themeLiveFirst = await page.textContent("#themeLive");
    assert.ok(themeLiveFirst && themeLiveFirst.includes("color theme enabled"), `Unexpected themeLive: ${themeLiveFirst}`);
    await page.click("#themeToggle");
    const themeAfterSecond = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    assert.notEqual(themeAfterFirst, themeAfterSecond);

    // Speed presets (slower and faster) & readout update
    for (const [dataSpeed, expectedLabel] of [
      ["0.01", "0.01x"],
      ["0.02", "0.02x"],
      ["0.1", "0.1x"],
      ["10", "10x"],
      ["1", "1x"],
    ]) {
      await page.click(`.speed-preset-btn[data-speed="${dataSpeed}"]`);
      assert.equal(await page.textContent("#speedReadout"), expectedLabel);
      assert.equal(await page.isChecked(`.speed-preset-radio[data-speed="${dataSpeed}"]`), true);
    }

    // Early-year (2018) cascade starts slowly rather than completing immediately
    await page.click('.milestone-btn[data-year="2018"]');
    await page.click("#kesslerBtn");
    await page.waitForTimeout(600);
    assert.equal(await page.isVisible("#kesslerEndCard"), false);
    const earlySatText = await page.textContent("#satCount");
    const earlySats = Number((earlySatText || "").replace(/[^0-9]/g, ""));
    assert.ok(earlySats > 350, `Expected slow early-year cascade in 2018, got satCount=${earlySatText}`);
    await page.click("#kesslerBtn");

    // Kessler Syndrome exponential N^2 cascade escalation, debris & collision increase, end card & reset
    await page.click('.milestone-btn[data-year="2038"]');
    assert.equal(await page.isVisible("#kesslerEndCard"), false);
    assert.equal(await page.isVisible("#kesslerPanel"), false);
    await page.click("#kesslerBtn");
    assert.equal(await page.evaluate(() => document.getElementById("kesslerBtn").classList.contains("is-active")), true);
    assert.equal(await page.textContent("#kesslerBtnLabel"), "Reset Orbit");
    assert.equal(await page.isVisible("#kesslerPanel"), true);
    const liveKesslerStart = await page.textContent("#telemetryLive");
    assert.ok(liveKesslerStart && liveKesslerStart.includes("Kessler Syndrome cascade started"), `Unexpected Kessler start live text: ${liveKesslerStart}`);
    const chartBox = await page.locator("#kesslerChartCanvas").boundingBox();
    assert.ok(chartBox && chartBox.width > 50 && chartBox.height > 50, "Kessler chart canvas should have non-zero size");
    const initSS = Number(((await page.textContent("#colSSReadout")) || "").replace(/[^0-9]/g, ""));
    assert.ok(initSS >= 1, `Expected initial Sat x Sat seed >= 1, got ${initSS}`);

    // Chart scale toggle (Log -> Linear)
    await page.click('.chart-scale-btn[data-scale="log"]');
    assert.equal(await page.isChecked('.chart-scale-radio[data-scale="log"]'), true);
    await page.click('.chart-scale-btn[data-scale="linear"]');
    assert.equal(await page.isChecked('.chart-scale-radio[data-scale="linear"]'), true);
    await page.waitForFunction(
      () => {
        const el = document.getElementById("debrisCount");
        const col = document.getElementById("collisionReadout");
        if (!el || !col) return false;
        const val = Number(el.textContent.replace(/[^0-9]/g, ""));
        const colVal = Number(col.textContent.replace(/[^0-9]/g, ""));
        return val > 231000000 && colVal > 1;
      },
      null,
      { timeout: 5000 }
    );
    assert.equal(await page.isVisible("#kesslerEndCard"), false);

    // Responsive check with active Kessler panel at 320px and 1280px
    const desktopMetrics = await page.evaluate(() => ({
      vw: document.documentElement.clientWidth,
      sw: document.documentElement.scrollWidth,
    }));
    assert.ok(desktopMetrics.sw <= desktopMetrics.vw, `Horizontal overflow at 1280px with Kessler panel: ${desktopMetrics.sw} > ${desktopMetrics.vw}`);
    await page.setViewportSize({ width: 320, height: 800 });
    await page.waitForTimeout(80);
    const mobileMetrics = await page.evaluate(() => ({
      vw: document.documentElement.clientWidth,
      sw: document.documentElement.scrollWidth,
    }));
    assert.ok(mobileMetrics.sw <= mobileMetrics.vw, `Horizontal overflow at 320px with Kessler panel: ${mobileMetrics.sw} > ${mobileMetrics.vw}`);
    await page.setViewportSize({ width: 1280, height: 900 });

    await page.click('.speed-preset-btn[data-speed="50"]');
    await page.waitForSelector("#kesslerEndCard:not([hidden])", { timeout: 10000 });
    assert.equal(await page.isVisible("#kesslerPanel"), true);
    const finalSS = Number(((await page.textContent("#colSSReadout")) || "").replace(/[^0-9]/g, ""));
    const finalDS = Number(((await page.textContent("#colDSReadout")) || "").replace(/[^0-9]/g, ""));
    const finalDD = Number(((await page.textContent("#colDDReadout")) || "").replace(/[^0-9]/g, ""));
    assert.ok(finalSS >= 1 && finalDS > 0 && finalDD > 0, `Expected all 3 collision channels > 0, got SS=${finalSS}, DS=${finalDS}, DD=${finalDD}`);
    const lethalText = (await page.textContent("#lethalDebrisReadout")) || "";
    assert.ok(lethalText.includes("M") || lethalText.includes("B") || Number(lethalText.replace(/[^0-9]/g, "")) > 1000000, `Expected massive lethal debris growth, got ${lethalText}`);
    assert.equal(await page.textContent("#kesslerEndTitle"), "The Sky Is Closed.");
    const endStats = await page.textContent("#kesslerEndStats");
    assert.ok(
      endStats && endStats.includes("0 active satellites") && endStats.includes("Sat×Sat") && endStats.includes("Debris×Sat") && endStats.includes("Debris×Debris"),
      `Unexpected end stats: ${endStats}`
    );
    const liveKesslerComplete = await page.textContent("#telemetryLive");
    assert.ok(
      liveKesslerComplete && liveKesslerComplete.includes("Kessler Syndrome Complete"),
      `Expected Kessler completion in telemetryLive: ${liveKesslerComplete}`
    );
    await page.click("#kesslerResetBtn");
    await page.click('.speed-preset-btn[data-speed="1"]');
    assert.equal(await page.isVisible("#kesslerEndCard"), false);
    assert.equal(await page.isVisible("#kesslerPanel"), false);
    assert.equal(await page.evaluate(() => document.getElementById("kesslerBtn").classList.contains("is-active")), false);
    assert.equal(await page.textContent("#kesslerBtnLabel"), "Kessler Syndrome");
    assert.equal(await page.textContent("#collisionReadout"), "0");
    assert.equal(await page.textContent("#colSSReadout"), "0");
    assert.equal(await page.textContent("#colDSReadout"), "0");
    assert.equal(await page.textContent("#colDDReadout"), "0");
    const liveReset = await page.textContent("#telemetryLive");
    assert.ok(liveReset && liveReset.includes("Orbit reset"), `Expected Orbit reset in telemetryLive: ${liveReset}`);

    // Navigation to Why This Matters
    await page.click('a.nav-link[href="disclaimer.html"]');
    await page.waitForURL("**/disclaimer.html");
    assert.equal(await page.textContent("h1"), "Why a Shell of Black Dots Matters");

    assert.equal(runtimeErrors.length, 0, `Runtime errors: ${runtimeErrors.join("; ")}`);
    await page.close();
    console.log("Playwright E2E, interactive controls, and responsive checks [320..1280] passed.");
  } finally {
    await browser.close();
    server.close();
  }
}

await runBrowserTests();

console.log("Verification passed: Eleventy build, Stitch fidelity, SEO, accessibility, folder deploy, and browser tests.");
