import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function parseArgs(argv) {
  let targetArg = null;
  let skipBuild = false;

  for (const arg of argv) {
    if (arg === "--skip-build") {
      skipBuild = true;
    } else if (arg.startsWith("--target=")) {
      targetArg = arg.slice("--target=".length);
    } else if (!arg.startsWith("-")) {
      targetArg = arg;
    }
  }

  return {
    targetDir: path.resolve(process.cwd(), targetArg || process.env.DEPLOY_DIR || "dist"),
    skipBuild,
  };
}

function assertSafeTarget(targetDir) {
  const rootDir = process.cwd();
  const forbidden = new Set([
    path.parse(targetDir).root,
    rootDir,
    path.join(rootDir, "src"),
    path.join(rootDir, "scripts"),
    path.join(rootDir, "_site"),
    path.join(rootDir, "node_modules"),
  ]);
  if (forbidden.has(targetDir)) {
    throw new Error(`Refusing to deploy into protected directory: ${targetDir}`);
  }
}

function main() {
  const { targetDir, skipBuild } = parseArgs(process.argv.slice(2));
  assertSafeTarget(targetDir);

  if (!skipBuild) {
    console.log("Building static site before deployment...");
    execSync("npm run build", { stdio: "inherit" });
  }

  const siteDir = path.join(process.cwd(), "_site");
  if (!fs.existsSync(siteDir)) {
    throw new Error(`Build output directory not found: ${siteDir}`);
  }

  fs.rmSync(targetDir, { recursive: true, force: true });
  fs.mkdirSync(targetDir, { recursive: true });
  fs.cpSync(siteDir, targetDir, { recursive: true });

  const requiredOutputs = [
    "index.html",
    "disclaimer.html",
    path.join("why-this-matters", "disclaimer.html"),
    path.join("assets", "images", "earth_blue_marble.jpg"),
    path.join("assets", "js", "main.min.js"),
    path.join("assets", "css", "main.min.css"),
    "sitemap.xml",
    "robots.txt",
  ];

  for (const rel of requiredOutputs) {
    const full = path.join(targetDir, rel);
    if (!fs.existsSync(full)) {
      throw new Error(`Deployed output verification failed; missing: ${full}`);
    }
  }

  console.log(`Deployed static site cleanly to ${targetDir}`);
}

main();
