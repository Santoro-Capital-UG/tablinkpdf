# TabLinkPDF — Zero-Upload GoodNotes 6 & Canva Bulk Hyperlink Studio

> **Live Application**: [https://santoro-capital-ug.github.io/tablinkpdf/](https://santoro-capital-ug.github.io/tablinkpdf/)

[![Deploy TabLinkPDF to GitHub Pages](https://github.com/Santoro-Capital-UG/tablinkpdf/actions/workflows/pages.yml/badge.svg)](https://github.com/Santoro-Capital-UG/tablinkpdf/actions/workflows/pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Zero-Upload Privacy](https://img.shields.io/badge/Privacy-100%25%20Local%20(Zero--Upload)-green.svg)](site/index.html)

TabLinkPDF is a 100% client-side web application designed for Etsy digital planner sellers, journal creators, coaches, and digital stationery designers. It allows you to merge multi-part Canva PDF exports (>200 pages) and bulk-inject thousands of clickable GoodNotes 6, Notability, and ZoomNotes navigation tabs and calendar links in seconds — entirely in your browser with zero server uploads.

---

## 🌟 Key Features

1. **Bypass Canva's 200-Page Document Cap**:
   - Merge multiple PDF parts (e.g., Part 1: Jan–Jun + Part 2: Jul–Dec) into a unified 380+ page dated planner.
   - Pure client-side binary PDF-1.4–1.7 parser and merger with full RFC-1950/1951 `FlateDecode` inflation, PDF-1.5 cross-reference streams (`/Type /XRef`), and compressed object streams (`/ObjStm`).

2. **1-Click Bulk Hyperlink Automation**:
   - **Sidebar Tab Splitter**: Select any sidebar margin and split into 4, 6, 12 (Jan–Dec), or 24 tabs with automatic page detection.
   - **Calendar Grid Auto-Mapper**: Select a 31-day calendar grid on monthly overview pages and instantly map days 1–31 to their corresponding daily pages.
   - **Back-to-Index Button**: Stamp a persistent return link across all pages in one click.
   - **JSON Tab-Layout Presets**: Export and import complete link layouts to relink multiple planner colorways (Sage, Blush, Charcoal, Neutral) in seconds.

3. **Strict GoodNotes 6 Compatibility**:
   - Generates authentic ISO PDF `/Annot /Subtype /Link /Dest [pageRef /XYZ null null null]` link objects.
   - Automatically handles CropBox and `/Rotate` (0°, 90°, 180°, 270°) coordinate normalization, eliminating broken or shifted touch targets on iPadOS.
   - Generates clickable PDF Outlines (document bookmarks) for top-level navigation.

4. **Free Broken-Link Auditor & Live iPad Click-Simulator**:
   - Validates all link destinations and flags orphaned/out-of-bounds targets.
   - Detects touch targets smaller than 36pt (difficult to tap with Apple Pencil or finger).
   - Interactive iPad frame allows you to test page flips and tab clicks before downloading.

5. **100% Client-Side Privacy (Zero-Upload Architecture)**:
   - Enforces strict Content Security Policy: `default-src 'self' 'unsafe-inline' blob: data:; connect-src 'none';`.
   - Zero external CDNs, zero third-party tracking scripts, zero cloud uploads. Your proprietary digital products never leave your computer.
   - Offline license verification powered by standard WebCrypto Ed25519 digital signatures.

---

## 🚀 Quick Start (Local Run)

TabLinkPDF requires no build step and has zero external npm runtime dependencies. You can run it locally with any static web server:

```bash
# 1. Clone repository
git clone https://github.com/Santoro-Capital-UG/tablinkpdf.git
cd tablinkpdf

# 2. Start local server from site/ directory
cd site
python3 -m http.server 8080

# 3. Open in browser
# Navigate to http://localhost:8080
```

---

## 🧪 Automated Testing

TabLinkPDF includes an end-to-end automated verification test suite running on pure Node.js (v20+):

```bash
node tests/verify.mjs
```

### Verified Test Matrix:
- Strict CSP validation (`connect-src 'none'`), Zero-CDN audit & anonymity preservation
- Pure-JS RFC 1950/1951 inflate decompression vs. native Node.js zlib
- Binary sample bundle bit-for-bit parity
- Real binary Multi-PDF merge (10 + 10 = 20 pages) writing 290 GoodNotes `/Dest` links and 13 Outlines
- CropBox and `/Rotate` coordinate transformation round-trips
- Broken-Link Auditor detection of invalid destinations and `<36pt` touch targets
- Free-tier export limitations vs. Pro entitlements
- WebCrypto Ed25519 offline license verification (acceptance of valid keys, rejection of tampered/expired/forged keys)
- PDF 1.5 compressed cross-reference and object streams

---

## 📂 Project Structure

```text
tablinkpdf/
├── .github/
│   └── workflows/
│       └── pages.yml           # Automated GitHub Pages deployment
├── site/
│   ├── index.html              # Main Studio application
│   ├── canva-200-page-limit-goodnotes-hyperlinks.html  # SEO tutorial & guide
│   ├── styles.css              # Modern responsive CSS (light/dark mode)
│   ├── core.js                 # Pure-JS PDF parser, merger, link writer & Ed25519 crypto
│   ├── app.js                  # Studio UI & iPad simulator controller
│   ├── samples_bundle.js       # Zero-fetch binary test planners
│   ├── samples/                # Standalone demo PDFs
│   ├── robots.txt              # Search engine directives
│   └── sitemap.xml             # XML sitemap for GitHub Pages
├── tests/
│   └── verify.mjs              # Standalone Node.js verification test suite
├── .gitignore
├── LICENSE                     # MIT License
└── README.md
```

---

## 📄 License

MIT License — Copyright (c) 2026 TabLinkPDF Contributors. See [LICENSE](LICENSE) for details.
