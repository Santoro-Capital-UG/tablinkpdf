# TabLinkPDF — Zero-Upload GoodNotes 6 & Canva Bulk Hyperlink Studio

> **Live Application**: [https://tablinkpdf.com/](https://tablinkpdf.com/)

[![Deploy TabLinkPDF to GitHub Pages](https://github.com/Santoro-Capital-UG/tablinkpdf/actions/workflows/pages.yml/badge.svg)](https://github.com/Santoro-Capital-UG/tablinkpdf/actions/workflows/pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Zero-Upload Privacy](https://img.shields.io/badge/Privacy-100%25%20Local%20(Zero--Upload)-green.svg)](site/index.html)

TabLinkPDF is a 100% client-side web application designed for Etsy digital planner sellers, journal creators, coaches, and digital stationery designers. It allows you to merge multi-part Canva PDF exports (>200 pages) and bulk-inject thousands of clickable GoodNotes 6, Notability, and ZoomNotes navigation tabs and calendar links in seconds — entirely in your browser with zero server uploads.

---


### Live App & Free 2027 Digital Planner Mini-Tools (Zero Login, Zero Uploads)

* **Live Studio (No Download, Runs in Browser):** https://tablinkpdf.com/
* **1-Click Interactive 20-Page 2027 Planner Demo:** https://tablinkpdf.com/?demo=1
* **Free GoodNotes Broken-Link Checker & 36pt Touch Auditor:** https://tablinkpdf.com/goodnotes-broken-link-checker-free
* **GoodNotes 6 & Canva Page / Safe Tab Size Calculator:** https://tablinkpdf.com/goodnotes-page-size-calculator
* **2027 Calendar Page-Count & Canva 200-Page Split Calculator:** https://tablinkpdf.com/2027-calendar-dates-generator
* **2027 Etsy Digital Planner Launch QA Checklist:** https://tablinkpdf.com/etsy-digital-planner-launch-checklist
* **Pricing & Pass Overview:** https://tablinkpdf.com/pricing.md

---

## 🛡️ Zero-Upload Proof & Airgapped Architecture

Most PDF tools upload your proprietary designs and client workbooks to remote cloud servers. TabLinkPDF is architected from the ground up for strict, verifiable client-side privacy:

1. **Hardened Content Security Policy**:
   ```http
   Content-Security-Policy: default-src 'self' 'unsafe-inline' blob: data:; connect-src 'none';
   ```
   With `connect-src 'none'`, modern web browsers physically block any outgoing `fetch()`, `XMLHttpRequest`, `WebSocket`, or `EventSource` network calls.
2. **Zero External Dependencies / CDNs**:
   All rendering, PDF parsing, RFC 1950/1951 Flate decompression, and canvas previews run entirely on pure modern JavaScript without any external CDNs or analytics trackers.
3. **Inspect It Yourself**:
   Open browser Developer Tools (`F12` or `Cmd+Option+I`), navigate to the **Network** tab, load a 400-page planner, and click **Export Full Hyperlinked PDF**. You will see **0 bytes uploaded**. Your PDF files and intellectual property never leave your machine.

---

## 💳 Plans, Gumroad Checkout & 2-Step Offline Activation

TabLinkPDF offers transparent, creator-friendly pricing with instant offline delivery:

| Tier | Price | Ideal For | Features |
| :--- | :--- | :--- | :--- |
| **Free Forever** | **$0** | Testing & Pre-flight | Unlimited Broken-Link Auditor, Live iPad Click-Simulator & 15-Page / 4-Tab Test Export |
| **Single-Planner Pass** | **$15** (14 days) | Single Launch | Unlimited pages (merge 365+ day planners), unlimited master tabs, calendar links & re-exports |
| **Shop Pro** | **$19** / month | Etsy Shop Owners | Unlimited planners + JSON Tab-Layout Presets to relink multi-colorways (Sage, Blush, Charcoal) |

### How 2-Step Airgapped Activation Works:
Because TabLinkPDF runs strictly airgapped (`connect-src 'none'`), the studio never phones home to verify purchases. Instead, license verification is powered by cryptographic Ed25519 signatures:

1. **Checkout on Gumroad**:
   - Buy the [Single-Planner Pass ($15)](https://santorocapital.gumroad.com/l/tablinkpdf-pass) or [Shop Pro ($19/mo)](https://santorocapital.gumroad.com/l/tablinkpdf-pro).
   - Gumroad provides you with a standard license key (`XXXX-XXXX-XXXX-XXXX`).
2. **Convert Key Online Once**:
   - Visit the official Airgapped Activation Hub:
     - Single-Planner Pass: [https://colony-gumroad-hub.andreas-santoro.workers.dev/activate?product=tablinkpdf-pass](https://colony-gumroad-hub.andreas-santoro.workers.dev/activate?product=tablinkpdf-pass)
     - Shop Pro: [https://colony-gumroad-hub.andreas-santoro.workers.dev/activate?product=tablinkpdf-pro](https://colony-gumroad-hub.andreas-santoro.workers.dev/activate?product=tablinkpdf-pro)
   - The minter verifies your Gumroad purchase and issues a cryptographically signed offline key (`TPPASS-...` or `TPPRO-...`).
3. **Paste & Unlock (100% Offline)**:
   - Paste the generated key into the TabLinkPDF Unlock Modal.
   - The studio verifies the Ed25519 signature locally in milliseconds using native browser `crypto.subtle`. Zero server requests, full offline unlock.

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
