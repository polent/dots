# dots.polente.de — Orbital Megaconstellation Simulation

Interactive data journalism site tracking how planned satellite megaconstellations turn Earth's sky into a dense shell of black dots from 2018 to 2040. Built as a fast static site with **Eleventy v3** and **esbuild**, based on the Stitch editorial design.

## Features

- **3D Rotating Earth & 60fps TypedArray Orbital Engine:** A zero-dependency WebGL sphere shader wraps a full 360-degree equirectangular NASA Blue Marble world texture in lockstep with up to 34,000 satellite particles (`Starlink` ~53°, `Starmind` ~97.2° polar sun-synchronous, and rival LEO constellations) plus 4,200 toggleable space debris particles (`231,000,000+` ESA estimate).
- **Mouse, Touch & Keyboard Globe Controls:** Drag the globe with mouse or touch (with momentum inertia), move the cursor across the stage for subtle parallax tilt, hover dots for constellation tooltips, or focus the canvas and press `ArrowLeft` / `ArrowRight` / `ArrowUp` / `ArrowDown` (`Home` or `R` to reset).
- **Interactive Timeline & Speed Controls:** Continuous playback (`Space` to toggle), `2018`–`2040` range slider, six milestone presets (`Pre-Starlink`, `First Launch`, `Today`, `Starmind Begins`, `Halfway`, `Black Star`), and a `1x`–`100x` speed slider with preset buttons.
- **Exponential $N^2$ Kessler Syndrome Cascade:** Trigger a simulated kinetic collision cascade (`Kessler Syndrome`) driven by `rate = k * N²` (`N = active satellites + trackable debris`), spawning capped ring buffers of collision debris (`2,200` particles) and 3D globe impact flashes (`48` slots), tracking live elapsed time and collision counts, freezing rendering on completion (`The Sky Is Closed.`), and resetting cleanly (`Reset Simulation`).
- **Editorial Context & Sources:** Dedicated "Why This Matters" page (`/disclaimer.html` and `/why-this-matters/disclaimer.html`) covering the Kessler Syndrome rapid cascade risk, optical/radio astronomy impacts, upper-atmosphere re-entry, methodology, and linked primary sources.
- **Accessibility (WCAG AA+):** Skip links, keyboard-navigable controls, `prefers-reduced-motion` support, `aria-live` status updates, `role="switch"` toggles, `aria-pressed` states, and light/dark theme switching.
- **SEO & Portability:** Minified inline CSS, content-hashed JS bundles, Open Graph and Twitter Cards, Schema.org JSON-LD (`WebSite`, `WebPage`, `WebApplication`, `TechArticle`), `sitemap.xml`, `robots.txt`, `site.webmanifest`, `ard.json`, and relative paths for subfolder deployment.

## Project Structure

```text
├── LICENSE                      # MIT License
├── README.md
├── eleventy.config.js           # Eleventy v3 + esbuild CSS/JS minification & HTML compression
├── package.json
├── scripts/
│   ├── dots.sh                  # CLI script for local dev server and folder deployment
│   ├── deploy.mjs               # Builds/copies _site/ cleanly into a target folder
│   ├── fetch-earth.mjs          # Fetches NASA Blue Marble image (with offline procedural fallback)
│   ├── generate-icons.mjs       # Generates favicons, ICO, app icons, and OG/Twitter PNGs & SVGs
│   └── verify.mjs               # Build, Stitch fidelity, SEO, A11y, deploy, and Playwright E2E tests
└── src/
    ├── _data/site.json          # Site metadata, milestones, and primary sources
    ├── _includes/               # Nunjucks layout, header, footer, and shared disclaimer content
    ├── assets/
    │   ├── css/styles.css       # Editorial light/dark design tokens and responsive layout
    │   ├── js/main.js           # WebGL sphere shader, pointer/touch/keyboard rotation, orbital engine
    │   ├── images/              # Downloaded NASA Blue Marble Earth texture
    │   └── icons/               # Generated SVG, PNG, and ICO suite
    ├── index.njk                # Main orbital simulation page (/)
    ├── disclaimer.njk           # Context & sources page (/disclaimer.html)
    ├── why-this-matters.njk     # Compatibility route (/why-this-matters/disclaimer.html)
    └── robots.txt, sitemap.xml, site.webmanifest, browserconfig.xml, humans.txt, ard.json
```

## Local Development, Deployment & Tests

```bash
# Install dependencies
npm install

# Run local Eleventy dev server (http://127.0.0.1:8080)
./scripts/dots.sh local

# Build, run all tests, and deploy static site into a target folder
./scripts/dots.sh deploy ./dist

# Build, test, deploy to a folder, and serve directly from that folder
./scripts/dots.sh ./dist --serve

# Run build and verification suite directly
npm test
```

## License & Attribution

- **Code License:** Licensed under the [MIT License](LICENSE).
- **Data & Imagery Sources:** European Space Agency (ESA) Space Debris Office, US Federal Communications Commission (FCC), CelesTrak & Jonathan McDowell's Space Report, and NASA Visible Earth Blue Marble (Public Domain).
