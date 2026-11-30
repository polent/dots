# dots.polente.de — Satellite Megaconstellation Orbital Simulation

Interactive static site built with **Eleventy v3** and **esbuild**, implementing the Stitch orbital megaconstellation design (`2018`–`2040`).

## Features

- **60fps TypedArray Orbital Engine:** Simulates up to 34,000 visual satellite particles across Starlink (`~53°`), Starmind (`~97.2°` polar sun-synchronous), and rival LEO operators, plus toggleable space debris (`231,000,000+` ESA estimate).
- **Interactive Timeline & Milestones:** Continuous playback, range slider (`2018`–`2040`), and 6 milestone presets (`Pre-Starlink`, `First Launch`, `Today`, `Starmind Begins`, `Halfway`, `Black Star`).
- **Accessibility:** Keyboard navigation (`Space` to play/pause, `Escape` to clear constellation lock, arrow keys on slider), `prefers-reduced-motion` support, semantic landmarks, live status announcements, and WCAG AA+ contrast in light and dark themes.
- **SEO & Metadata:** Minified inline CSS, hashed JS bundles, Open Graph & Twitter Cards, Schema.org JSON-LD (`WebSite`, `WebPage`, `WebApplication`, `TechArticle`), `sitemap.xml`, `robots.txt`, `site.webmanifest`, and `ard.json`.

## Usage

```bash
# Install dependencies
npm install

# Run local Eleventy dev server (http://127.0.0.1:8080)
./scripts/dots.sh local

# Build, verify, and deploy static site into a target folder
./scripts/dots.sh deploy ./dist

# Build, verify, deploy to a folder, and serve directly from that folder
./scripts/dots.sh ./dist --serve

# Run full build + automated verification suite
npm test
```
