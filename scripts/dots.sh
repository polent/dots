#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${ROOT_DIR}"

usage() {
  cat <<'EOF'
Usage: ./scripts/dots.sh <command> [options]

Commands:
  local [PORT]              Build assets and run local Eleventy dev server (default port: 8080)
  deploy [TARGET_DIR]       Build, run verification tests, and deploy static site to TARGET_DIR (default: ./dist)
  <TARGET_DIR> --serve      Build, test, deploy to TARGET_DIR, and serve the deployed folder locally

Options:
  --serve [PORT]            Serve the deployed target folder on 127.0.0.1:PORT (default: 8080)
  -h, --help                Show this help message
EOF
}

serve_folder() {
  local folder="$1"
  local port="${2:-8080}"
  echo "Serving deployed folder ${folder} at http://127.0.0.1:${port}/"
  node -e '
    const http = require("node:http");
    const fs = require("node:fs");
    const path = require("node:path");
    const root = path.resolve(process.argv[1]);
    const port = Number(process.argv[2]);
    const mime = {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "application/javascript; charset=utf-8",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".svg": "image/svg+xml",
      ".ico": "image/x-icon",
      ".json": "application/json; charset=utf-8",
      ".webmanifest": "application/manifest+json; charset=utf-8",
      ".xml": "application/xml; charset=utf-8",
      ".txt": "text/plain; charset=utf-8",
    };
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || "/").split("?")[0];
      let rel = decodeURIComponent(cleanUrl === "/" ? "/index.html" : cleanUrl);
      let filePath = path.resolve(root, "." + rel);
      if (!filePath.startsWith(root)) {
        res.writeHead(403);
        return res.end("Forbidden");
      }
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, "index.html");
      }
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { "Content-Type": mime[ext] || "application/octet-stream" });
        fs.createReadStream(filePath).pipe(res);
      } else {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Not found");
      }
    });
    server.listen(port, "127.0.0.1", () => {
      console.log(`Local folder server listening on http://127.0.0.1:${port}/ (Ctrl+C to stop)`);
    });
  ' "${folder}" "${port}"
}

if [[ $# -eq 0 ]]; then
  usage
  exit 0
fi

CMD="$1"
case "${CMD}" in
  -h|--help|help)
    usage
    exit 0
    ;;
  local|dev|serve|--local)
    PORT="${2:-8080}"
    npm run prebuild
    npx @11ty/eleventy --serve --port="${PORT}"
    ;;
  deploy)
    TARGET_DIR="${2:-./dist}"
    SERVE_AFTER="false"
    PORT="8080"
    if [[ "${3:-}" == "--serve" ]]; then
      SERVE_AFTER="true"
      PORT="${4:-8080}"
    fi
    npm test
    node scripts/deploy.mjs --skip-build "${TARGET_DIR}"
    if [[ "${SERVE_AFTER}" == "true" ]]; then
      serve_folder "${TARGET_DIR}" "${PORT}"
    fi
    ;;
  *)
    TARGET_DIR="${CMD}"
    SERVE_AFTER="false"
    PORT="8080"
    shift || true
    while [[ $# -gt 0 ]]; do
      case "$1" in
        --serve)
          SERVE_AFTER="true"
          if [[ -n "${2:-}" && "${2:-}" =~ ^[0-9]+$ ]]; then
            PORT="$2"
            shift
          fi
          ;;
        *)
          echo "Unknown option: $1" >&2
          usage
          exit 1
          ;;
      esac
      shift || true
    done
    npm test
    node scripts/deploy.mjs --skip-build "${TARGET_DIR}"
    if [[ "${SERVE_AFTER}" == "true" ]]; then
      serve_folder "${TARGET_DIR}" "${PORT}"
    fi
    ;;
esac
