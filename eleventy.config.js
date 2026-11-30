import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import esbuild from "esbuild";

function minifyHtml(content) {
  const preserved = [];
  let tokenized = content.replace(
    /<(script|style|pre)\b[^>]*>[\s\S]*?<\/\1>/gi,
    (match) => {
      let cleaned = match;
      if (/^<script\b[^>]*type=["']application\/ld\+json["'][^>]*>/i.test(match)) {
        cleaned = match.replace(
          /(<script\b[^>]*>)([\s\S]*?)(<\/script>)/i,
          (_, open, body, close) => {
            try {
              return `${open}${JSON.stringify(JSON.parse(body))}${close}`;
            } catch {
              return match;
            }
          }
        );
      }
      const token = `___PRESERVED_${preserved.length}___`;
      preserved.push(cleaned);
      return token;
    }
  );
  tokenized = tokenized
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/>\s+</g, "><")
    .replace(/\s{2,}/g, " ")
    .trim();

  return tokenized.replace(/___PRESERVED_(\d+)___/g, (_, idx) => preserved[Number(idx)]);
}

function getRelativePrefix(pageUrl) {
  const clean = String(pageUrl || "/").replace(/^\/+/, "");
  const parts = clean.split("/").filter(Boolean);
  const dirDepth = clean.endsWith("/") || parts.length === 0 ? parts.length : Math.max(0, parts.length - 1);
  return "../".repeat(dirDepth);
}

export default function (eleventyConfig) {
  let cssBundle = { code: "", hash: "", hashedFile: "main.min.css", url: "assets/css/main.min.css" };
  let jsBundle = { code: "", hash: "", hashedFile: "main.min.js", url: "assets/js/main.min.js" };
  let assetHashes = new Map();

  function getAssetHash(cleanTarget) {
    if (assetHashes.has(cleanTarget)) return assetHashes.get(cleanTarget);
    const fullPath = path.join("src", cleanTarget);
    if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) return "";
    const hash = crypto.createHash("sha256").update(fs.readFileSync(fullPath)).digest("hex").slice(0, 10);
    assetHashes.set(cleanTarget, hash);
    return hash;
  }

  eleventyConfig.addPassthroughCopy("src/assets/images");
  eleventyConfig.addPassthroughCopy("src/assets/icons");
  eleventyConfig.addPassthroughCopy({ "src/.htaccess": ".htaccess" });
  eleventyConfig.addPassthroughCopy({ "src/assets/.htaccess": "assets/.htaccess" });
  eleventyConfig.addPassthroughCopy("src/favicon.ico");
  eleventyConfig.addPassthroughCopy("src/apple-touch-icon.png");
  eleventyConfig.addPassthroughCopy("src/apple-touch-icon-precomposed.png");
  eleventyConfig.addPassthroughCopy("src/site.webmanifest");
  eleventyConfig.addPassthroughCopy("src/browserconfig.xml");
  eleventyConfig.addPassthroughCopy("src/robots.txt");
  eleventyConfig.addPassthroughCopy("src/sitemap.xml");
  eleventyConfig.addPassthroughCopy("src/humans.txt");
  eleventyConfig.addPassthroughCopy("src/ard.json");
  eleventyConfig.addWatchTarget("src/assets/css");
  eleventyConfig.addWatchTarget("src/assets/js");

  eleventyConfig.on("eleventy.before", () => {
    assetHashes.clear();
    const cssEntry = path.join("src", "assets", "css", "styles.css");
    const rawCss = fs.readFileSync(cssEntry, "utf8");
    const cssResult = esbuild.transformSync(rawCss, {
      loader: "css",
      minify: true,
      charset: "utf8",
    });
    const cssHash = crypto.createHash("sha256").update(cssResult.code).digest("hex").slice(0, 10);
    const cssHashedFile = `main.${cssHash}.min.css`;
    cssBundle = {
      code: cssResult.code,
      hash: cssHash,
      hashedFile: cssHashedFile,
      url: `assets/css/${cssHashedFile}`,
    };

    const jsEntry = path.join("src", "assets", "js", "main.js");
    const jsResult = esbuild.buildSync({
      entryPoints: [jsEntry],
      bundle: true,
      minify: true,
      charset: "utf8",
      format: "iife",
      target: "es2020",
      write: false,
    });
    const jsCode = jsResult.outputFiles[0].text;
    const jsHash = crypto.createHash("sha256").update(jsCode).digest("hex").slice(0, 10);
    const jsHashedFile = `main.${jsHash}.min.js`;
    jsBundle = {
      code: jsCode,
      hash: jsHash,
      hashedFile: jsHashedFile,
      url: `assets/js/${jsHashedFile}`,
    };
  });

  eleventyConfig.on("eleventy.after", ({ dir }) => {
    const outRoot = (dir && dir.output) || "_site";
    const cssOutDir = path.join(outRoot, "assets", "css");
    const jsOutDir = path.join(outRoot, "assets", "js");

    fs.mkdirSync(cssOutDir, { recursive: true });
    for (const entry of fs.readdirSync(cssOutDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith(".css")) {
        fs.unlinkSync(path.join(cssOutDir, entry.name));
      }
    }
    fs.writeFileSync(path.join(cssOutDir, "main.min.css"), cssBundle.code, "utf8");
    fs.writeFileSync(path.join(cssOutDir, cssBundle.hashedFile), cssBundle.code, "utf8");

    fs.mkdirSync(jsOutDir, { recursive: true });
    for (const entry of fs.readdirSync(jsOutDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith(".js")) {
        fs.unlinkSync(path.join(jsOutDir, entry.name));
      }
    }
    fs.writeFileSync(path.join(jsOutDir, "main.min.js"), jsBundle.code, "utf8");
    fs.writeFileSync(path.join(jsOutDir, jsBundle.hashedFile), jsBundle.code, "utf8");
  });

  eleventyConfig.addTransform("htmlmin", function (content) {
    if ((this.page.outputPath || "").endsWith(".html")) {
      return minifyHtml(content);
    }
    return content;
  });

  eleventyConfig.addShortcode("cssAssetUrl", function () {
    return `${getRelativePrefix(this.page?.url)}${cssBundle.url}`;
  });
  eleventyConfig.addShortcode("jsAssetUrl", function () {
    return `${getRelativePrefix(this.page?.url)}${jsBundle.url}`;
  });
  eleventyConfig.addShortcode("inlineCss", () => cssBundle.code);

  eleventyConfig.addFilter("relPath", function (targetPath, pageUrl) {
    const cleanTarget = String(targetPath || "").replace(/^\/+/, "");
    return `${getRelativePrefix(pageUrl ?? this.page?.url)}${cleanTarget}`;
  });

  eleventyConfig.addFilter("assetPath", function (targetPath, pageUrl) {
    const cleanTarget = String(targetPath || "").replace(/^\/+/, "");
    const rel = `${getRelativePrefix(pageUrl ?? this.page?.url)}${cleanTarget}`;
    const hash = getAssetHash(cleanTarget);
    return hash ? `${rel}?v=${hash}` : rel;
  });

  eleventyConfig.addFilter("json", (value) =>
    JSON.stringify(value)
      .replace(/</g, "\\u003c")
      .replace(/>/g, "\\u003e")
      .replace(/&/g, "\\u0026")
  );

  return {
    dir: {
      input: "src",
      includes: "_includes",
      data: "_data",
      output: "_site",
    },
    templateFormats: ["njk", "html", "md"],
    htmlTemplateEngine: "njk",
    markdownTemplateEngine: "njk",
  };
}
