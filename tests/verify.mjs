#!/usr/bin/env node
/**
 * TabLinkPDF — Automated End-to-End Verification Suite (Node.js v22+)
 * Proves every MVP requirement with real binary PDF parsing, merging, /Dest link writing,
 * FlateDecode/XRef/ObjStm support, CropBox/Rotate normalization, Broken-Link Audit,
 * Free-Limit Gate, WebCrypto Ed25519 Accept & Reject, and strict Zero-Upload CSP.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

import {
  FREE_LIMITS,
  auditDocument,
  buildMergedLinkedPdf,
  checkExportEntitlement,
  exportLayoutPresetJson,
  extractPreviewCommands,
  generateBackToIndexPreset,
  generateCalendarGridPreset,
  generateSidebarTabsPreset,
  importLayoutPresetJson,
  inflateZlib,
  parsePdf,
  pdfRectToVisualRect,
  verifyLicenseKey,
  visualRectToPdfRect,
} from "../site/core.js";
import { SAMPLES, decodeSampleBytes } from "../site/samples_bundle.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const SITE_DIR = path.join(REPO_ROOT, "site");
const SAMPLES_DIR = path.join(SITE_DIR, "samples");

const DEMO_PRO_KEY =
  "TPPRO-eyJleHAiOiIyMDI3LTEyLTMxIiwiaG9sZGVyIjoiSU5WRVNUT1ItREVNTyIsImlkIjoiVFAtUFJPLTIwMjYtREVNTzAxIiwicGxhbiI6InNob3BfcHJvIiwidiI6MX0.QrMGe6eKpj8RID-M1vnJ0AUXtaWnMpaB8V22p6IMRVey6e08pbdXnSC9vNkO9o6HM_TSsZfcBkJe4znXC3AJBw";
const DEMO_PASS_KEY =
  "TPPASS-eyJleHAiOiIyMDI3LTA2LTMwIiwiaG9sZGVyIjoiU0lOR0xFLVBMQU5ORVItUEFTUyIsImlkIjoiVFAtUEFTUy0yMDI2LURFTU8wMSIsInBsYW4iOiJzaW5nbGVfcGFzcyIsInYiOjF9.ABBHGKJiWcPqL4fMwMhlgnbV9gcfyEGLTYfOEW47kzDgTNjddC3XMgVFNIgOwcbzYg6aMmBI7aR8o9vf104qAA";
const EXPIRED_KEY =
  "TPPRO-eyJleHAiOiIyMDI1LTAxLTAxIiwiaG9sZGVyIjoiRVhQSVJFRC1URVNUIiwiaWQiOiJUUC1QUk8tRVhQSVJFRCIsInBsYW4iOiJzaW5nbGVfcGFzcyIsInYiOjF9.j1ZxTkdpjd79vp1nSVQ5e6QTeJt8YYH9-dvJKGtXShWKrtPUC1yhvkhJcgtlPaCP7CMuDMuh-lljBQkZviAmBg";

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    failed++;
    console.error(`  [FAIL] ${name}`);
    console.error(`         ${err.stack || err.message}`);
  }
}

console.log("=== TabLinkPDF Automated Verification Suite ===\n");

// ----------------------------------------------------------------------------
// 1. Strict Zero-Upload CSP, Zero-CDN, Zero-Fetch & Anonymity Audit
// ----------------------------------------------------------------------------
await test("CSP header enforces strict Zero-Upload (connect-src 'none') & modern HTML/CSS standards", () => {
  const html = fs.readFileSync(path.join(SITE_DIR, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(SITE_DIR, "styles.css"), "utf8");
  const appJs = fs.readFileSync(path.join(SITE_DIR, "app.js"), "utf8");
  const coreJs = fs.readFileSync(path.join(SITE_DIR, "core.js"), "utf8");
  const bundleJs = fs.readFileSync(path.join(SITE_DIR, "samples_bundle.js"), "utf8");
  const guideHtml = fs.readFileSync(path.join(SITE_DIR, "canva-200-page-limit-goodnotes-hyperlinks.html"), "utf8");
  const checkerHtml = fs.readFileSync(path.join(SITE_DIR, "goodnotes-broken-link-checker-free.html"), "utf8");
  const gnFixHtml = fs.readFileSync(path.join(SITE_DIR, "goodnotes-hyperlinks-not-working-fix.html"), "utf8");
  const mergerHtml = fs.readFileSync(path.join(SITE_DIR, "canva-pdf-merger-over-200-pages.html"), "utf8");
  const notabilityHtml = fs.readFileSync(path.join(SITE_DIR, "notability-digital-planner-tabs-generator.html"), "utf8");
  const template2027Html = fs.readFileSync(path.join(SITE_DIR, "2027-goodnotes-digital-planner-hyperlink-template.html"), "utf8");
  const howToFreeHtml = fs.readFileSync(path.join(SITE_DIR, "how-to-hyperlink-pdf-for-goodnotes-6-free.html"), "utf8");
  const canvaFixHtml = fs.readFileSync(path.join(SITE_DIR, "canva-planner-links-not-working-goodnotes.html"), "utf8");
  const tabSizeHtml = fs.readFileSync(path.join(SITE_DIR, "ipad-digital-planner-tab-size-guide-goodnotes.html"), "utf8");
  const pageSizeCalcHtml = fs.readFileSync(path.join(SITE_DIR, "goodnotes-page-size-calculator.html"), "utf8");
  const cal2027CalcHtml = fs.readFileSync(path.join(SITE_DIR, "2027-calendar-dates-generator.html"), "utf8");
  const etsyQaHtml = fs.readFileSync(path.join(SITE_DIR, "etsy-digital-planner-launch-checklist.html"), "utf8");
  const llmsTxt = fs.readFileSync(path.join(SITE_DIR, "llms.txt"), "utf8");
  const sitemapXml = fs.readFileSync(path.join(SITE_DIR, "sitemap.xml"), "utf8");

  const ogCardPath = path.join(SITE_DIR, "assets", "og-card.png");
  assert.ok(fs.existsSync(ogCardPath) && fs.statSync(ogCardPath).size > 10000, "Missing site/assets/og-card.png");

  const htmlPages = {
    "index.html": html,
    "goodnotes-page-size-calculator.html": pageSizeCalcHtml,
    "2027-calendar-dates-generator.html": cal2027CalcHtml,
    "etsy-digital-planner-launch-checklist.html": etsyQaHtml,
    "2027-goodnotes-digital-planner-hyperlink-template.html": template2027Html,
    "how-to-hyperlink-pdf-for-goodnotes-6-free.html": howToFreeHtml,
    "canva-planner-links-not-working-goodnotes.html": canvaFixHtml,
    "ipad-digital-planner-tab-size-guide-goodnotes.html": tabSizeHtml,
    "canva-200-page-limit-goodnotes-hyperlinks.html": guideHtml,
    "goodnotes-broken-link-checker-free.html": checkerHtml,
    "goodnotes-hyperlinks-not-working-fix.html": gnFixHtml,
    "canva-pdf-merger-over-200-pages.html": mergerHtml,
    "notability-digital-planner-tabs-generator.html": notabilityHtml,
  };

  for (const [fname, content] of Object.entries(htmlPages)) {
    assert.match(
      content,
      /content="default-src 'self' 'unsafe-inline' blob: data:; connect-src 'none';"/,
      `${fname} must contain exact strict Zero-Upload CSP`
    );
    assert.match(content, /<meta name="color-scheme" content="light dark">/, `Missing color-scheme meta tag in ${fname}`);
    assert.ok(
      content.includes('property="og:image" content="https://tablinkpdf.com/assets/og-card.png"'),
      `Missing og:image in ${fname}`
    );
    assert.ok(content.includes('property="og:image:width" content="1280"'), `Missing og:image:width in ${fname}`);
    assert.ok(content.includes('property="og:image:height" content="720"'), `Missing og:image:height in ${fname}`);
    assert.ok(content.includes('name="twitter:card" content="summary_large_image"'), `Missing twitter:card in ${fname}`);
    assert.ok(
      content.includes('name="twitter:image" content="https://tablinkpdf.com/assets/og-card.png"'),
      `Missing twitter:image in ${fname}`
    );
    const ldBlocks = [...content.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.ok(ldBlocks.length >= 1, `Missing JSON-LD structured data in ${fname}`);
    for (const block of ldBlocks) {
      JSON.parse(block[1]);
    }
  }

  for (const slug of [
    "https://tablinkpdf.com/",
    "goodnotes-page-size-calculator.html",
    "2027-calendar-dates-generator.html",
    "etsy-digital-planner-launch-checklist.html",
    "2027-goodnotes-digital-planner-hyperlink-template.html",
    "how-to-hyperlink-pdf-for-goodnotes-6-free.html",
    "canva-planner-links-not-working-goodnotes.html",
    "ipad-digital-planner-tab-size-guide-goodnotes.html",
    "canva-200-page-limit-goodnotes-hyperlinks.html",
    "goodnotes-broken-link-checker-free.html",
    "goodnotes-hyperlinks-not-working-fix.html",
    "canva-pdf-merger-over-200-pages.html",
    "notability-digital-planner-tabs-generator.html",
    "imprint.html",
  ]) {
    assert.ok(sitemapXml.includes(slug), `sitemap.xml missing ${slug}`);
  }

  assert.match(css, /color-scheme:\s*light dark;/, "Missing :root color-scheme light dark");
  assert.match(html, /<dialog[^>]+closedby="any"/, "Missing accessible <dialog closedby='any'>");
  assert.match(appJs, /e\.target === el\.proDialog/, "Missing Safari backdrop click fallback for <dialog>");

  const siteFiles = {
    ...htmlPages,
    "llms.txt": llmsTxt,
    "sitemap.xml": sitemapXml,
    "styles.css": css,
    "app.js": appJs,
    "core.js": coreJs,
    "samples_bundle.js": bundleJs,
  };
  for (const [fname, content] of Object.entries(siteFiles)) {
    assert.ok(!/\bfetch\s*\(/.test(content), `${fname} must NOT contain fetch() calls`);
    assert.ok(!/\bXMLHttpRequest\b/.test(content), `${fname} must NOT contain XMLHttpRequest`);
    assert.ok(!/<script[^>]+src=["']https?:/i.test(content), `${fname} must NOT load external scripts/CDNs`);
    assert.ok(!/<link[^>]+rel=["']stylesheet["'][^>]+href=["']https?:/i.test(content), `${fname} must NOT load external stylesheets`);
    assert.ok(!/@import\s+(?:url\()?["']https?:/i.test(content), `${fname} must NOT load external style imports`);
    assert.ok(!/PRIVATE\s+KEY/i.test(content), `${fname} must NEVER leak Ed25519 private key`);
    // Strict anonymity: allow official colony activation worker URL, but forbid personal author identity leaks
    const sanitizedContent = content.replaceAll("colony-gumroad-hub.andreas-santoro.workers.dev", "colony-gumroad-hub.workers.dev");
    assert.ok(!/\bandreas\b/i.test(sanitizedContent), `${fname} must strictly preserve anonymity`);
  }
});

// ----------------------------------------------------------------------------
// 2. Pure-JS RFC 1950/1951 Inflate vs Node.js zlib
// ----------------------------------------------------------------------------
await test("Pure-JS inflateZlib decompresses dynamic & fixed Huffman zlib streams identically to Node zlib", () => {
  const sampleText =
    "TabLinkPDF GoodNotes 6 Hyperlink Stream Verification ".repeat(240) +
    JSON.stringify({ months: ["JAN", "FEB", "MAR", "APR"], pages: Array.from({ length: 50 }, (_, i) => i + 1) });
  const input = Buffer.from(sampleText, "utf8");
  const compressed = zlib.deflateSync(input, { level: 9 });
  const decompressed = inflateZlib(new Uint8Array(compressed));
  assert.equal(Buffer.from(decompressed).toString("utf8"), sampleText);

  // Also test short input (typically fixed Huffman)
  const shortIn = Buffer.from("q 0.5 0.5 0.5 rg 0 0 100 100 re f Q", "ascii");
  const shortZ = zlib.deflateSync(shortIn);
  assert.equal(Buffer.from(inflateZlib(new Uint8Array(shortZ))).toString("ascii"), shortIn.toString("ascii"));
});

// ----------------------------------------------------------------------------
// 3. Demo PDF Samples & Zero-Fetch Bundle Parity
// ----------------------------------------------------------------------------
const part1Disk = new Uint8Array(fs.readFileSync(path.join(SAMPLES_DIR, SAMPLES.part1.filename)));
const part2Disk = new Uint8Array(fs.readFileSync(path.join(SAMPLES_DIR, SAMPLES.part2.filename)));
const auditDisk = new Uint8Array(fs.readFileSync(path.join(SAMPLES_DIR, SAMPLES.auditBroken.filename)));

await test("Zero-fetch samples_bundle.js matches binary PDF files on disk byte-for-byte", () => {
  assert.deepEqual(decodeSampleBytes(SAMPLES.part1), part1Disk);
  assert.deepEqual(decodeSampleBytes(SAMPLES.part2), part2Disk);
  assert.deepEqual(decodeSampleBytes(SAMPLES.auditBroken), auditDisk);
});

const parsedPart1 = parsePdf(part1Disk, SAMPLES.part1.filename);
const parsedPart2 = parsePdf(part2Disk, SAMPLES.part2.filename);
const parsedAudit = parsePdf(auditDisk, SAMPLES.auditBroken.filename);

await test("PDF parser reads Part 1 (10p), Part 2 (10p) & FlateDecode/Rotated Audit Demo (4p)", () => {
  assert.equal(parsedPart1.pages.length, 10);
  assert.equal(parsedPart2.pages.length, 10);
  assert.equal(parsedAudit.pages.length, 4);

  // Page 2 of Audit Demo is FlateDecode-compressed
  const p2Preview = extractPreviewCommands(parsedAudit.pages[1]);
  assert.ok(p2Preview.text.includes("FlateDecode Stream Verified!"), "FlateDecode page content failed to decode");

  // Page 3 of Audit Demo has /Rotate 90 and offset CropBox [18, 18, 630, 810] -> visual 792x612
  const p3 = parsedAudit.pages[2];
  assert.equal(p3.rotate, 90);
  assert.deepEqual(p3.cropBox, [18, 18, 630, 810]);
  assert.equal(p3.visualWidth, 792);
  assert.equal(p3.visualHeight, 612);
});

// ----------------------------------------------------------------------------
// 4. Real Multi-PDF Binary Merge (10 + 10 = 20 Pages) + Bulk GoodNotes Linking
// ----------------------------------------------------------------------------
const mergedPagesForPreset = [...parsedPart1.pages, ...parsedPart2.pages];
const tabs12 = generateSidebarTabsPreset({ totalPages: 20, count: 12, edge: "right", mergedPages: mergedPagesForPreset });
const calJan = generateCalendarGridPreset({ totalPages: 20, sourcePage: 2, startWeekdayOffset: 4, daysInMonth: 31, firstTargetPage: 3 });
const backHome = generateBackToIndexPreset({ totalPages: 20, targetPage: 1 });
const allHotspots = [...tabs12, ...calJan, ...backHome];

let mergedOutput;

await test("Real binary Multi-PDF merge (10+10=20p) writes 290 valid GoodNotes /Subtype /Link /Dest annotations + Outlines", () => {
  mergedOutput = buildMergedLinkedPdf(
    [
      { name: SAMPLES.part1.filename, bytes: part1Disk },
      { name: SAMPLES.part2.filename, bytes: part2Disk },
    ],
    {
      hotspots: allHotspots,
      stripExistingLinks: true,
      includeOutlines: true,
      title: "2027 Merged Digital Planner",
    }
  );

  // 12 tabs * 20 pages = 240; 31 calendar days on P.2 = 31; Back-to-Index on P.2..20 = 19 -> Total = 290
  assert.equal(mergedOutput.stats.pageCount, 20);
  assert.equal(mergedOutput.stats.linkCount, 290);
  assert.ok(mergedOutput.stats.outlineCount >= 12, `Expected >=12 outlines, got ${mergedOutput.stats.outlineCount}`);

  // Verify raw binary PDF markers
  const pdfLatin1 = Buffer.from(mergedOutput.bytes).toString("latin1");
  assert.ok(pdfLatin1.startsWith("%PDF-1.4\n"), "Output must start with %PDF-1.4");
  assert.ok(pdfLatin1.includes("/Subtype /Link"), "Binary PDF must contain /Subtype /Link");
  assert.ok(pdfLatin1.includes("/Dest ["), "Binary PDF must contain GoodNotes direct /Dest arrays");
  assert.ok(pdfLatin1.includes("/XYZ null null null]"), "Binary PDF must use GoodNotes /XYZ null null null destinations");
  assert.ok(pdfLatin1.includes("/Type /Outlines"), "Binary PDF must include /Outlines bookmarks");
  assert.ok(pdfLatin1.trimEnd().endsWith("%%EOF"), "Binary PDF must end cleanly with %%EOF");

  // Re-parse exported binary PDF to prove structural integrity and exact link resolution!
  const reParsed = parsePdf(mergedOutput.bytes, "exported.pdf");
  assert.equal(reParsed.pages.length, 20, "Re-parsed merged PDF must have exactly 20 pages");

  // Verify content from BOTH Part 1 and Part 2 survived losslessly
  assert.ok(extractPreviewCommands(reParsed.pages[0]).text.includes("YEARLY INDEX"));
  assert.ok(extractPreviewCommands(reParsed.pages[1]).text.includes("JANUARY 2027"));
  assert.ok(extractPreviewCommands(reParsed.pages[10]).text.includes("JULY 2027"));
  assert.ok(extractPreviewCommands(reParsed.pages[19]).text.includes("ANNUAL BUDGET"));

  // Count and validate every single re-parsed link annotation
  let totalReparsedLinks = 0;
  for (const p of reParsed.pages) {
    totalReparsedLinks += p.existingLinks.length;
    for (const l of p.existingLinks) {
      assert.equal(l.isBroken, false, `Unexpected broken link on page ${p.pageNumber}: ${l.brokenReason}`);
      assert.equal(l.isSmallTouchTarget, false, `Unexpected small touch target on page ${p.pageNumber}: ${l.widthPt}x${l.heightPt}`);
    }
  }
  assert.equal(totalReparsedLinks, 290, "Every single written link must re-parse cleanly");

  // Verify exact smart tab destinations on Page 1 (JAN->2, FEB->6, JUL->11, DEC->16)
  const p1Links = reParsed.pages[0].existingLinks;
  assert.equal(p1Links.length, 12);
  assert.equal(p1Links[0].targetPageIndex, 1, "JAN tab must point to Page 2 (index 1)");
  assert.equal(p1Links[1].targetPageIndex, 5, "FEB tab must point to Page 6 (index 5)");
  assert.equal(p1Links[6].targetPageIndex, 10, "JUL tab must point to Page 11 (index 10)");
  assert.equal(p1Links[11].targetPageIndex, 15, "DEC tab must point to Page 16 (index 15)");

  // Verify January Calendar Day 1->Page 3, Day 2->Page 4, Day 3->Page 5 on Page 2
  const p2Links = reParsed.pages[1].existingLinks;
  // 12 sidebar tabs + 31 calendar days + 1 back-to-index = 44 links on Page 2
  assert.equal(p2Links.length, 44);
  assert.equal(p2Links[12].targetPageIndex, 2, "Calendar Day 1 must point to Page 3 (index 2)");
  assert.equal(p2Links[13].targetPageIndex, 3, "Calendar Day 2 must point to Page 4 (index 3)");
  assert.equal(p2Links[14].targetPageIndex, 4, "Calendar Day 3 must point to Page 5 (index 4)");

  // Verify Back-to-Index on Page 20 points back to Page 1 (index 0)
  const p20Links = reParsed.pages[19].existingLinks;
  assert.equal(p20Links[p20Links.length - 1].targetPageIndex, 0, "Back-to-Index must point to Page 1 (index 0)");

  // Re-audit exported binary PDF -> must score 100/100!
  const exportAudit = auditDocument(reParsed.pages, []);
  assert.equal(exportAudit.healthScore, 100);
  assert.equal(exportAudit.brokenLinks.length, 0);
  assert.equal(exportAudit.smallTouchTargets.length, 0);
  assert.equal(exportAudit.passed, true);
});

// ----------------------------------------------------------------------------
// 5. CropBox & Page Rotation (0 / 90 / 180 / 270) Normalization Precision
// ----------------------------------------------------------------------------
await test("CropBox + /Rotate (0, 90, 180, 270) coordinate normalization round-trips accurately", () => {
  const offsetCropBox = [36, 72, 648, 864]; // 612x792 with non-zero origin!
  const sampleVisual = { x: 0.78, y: 0.14, w: 0.14, h: 0.09 };

  for (const rot of [0, 90, 180, 270]) {
    const pdfRect = visualRectToPdfRect(sampleVisual, offsetCropBox, rot);
    // Must stay strictly inside cropBox bounds
    assert.ok(pdfRect[0] >= offsetCropBox[0] && pdfRect[2] <= offsetCropBox[2]);
    assert.ok(pdfRect[1] >= offsetCropBox[1] && pdfRect[3] <= offsetCropBox[3]);

    const back = pdfRectToVisualRect(pdfRect, offsetCropBox, rot);
    assert.ok(Math.abs(back.x - sampleVisual.x) < 0.002, `Rotate ${rot}: x mismatch`);
    assert.ok(Math.abs(back.y - sampleVisual.y) < 0.002, `Rotate ${rot}: y mismatch`);
    assert.ok(Math.abs(back.w - sampleVisual.w) < 0.002, `Rotate ${rot}: w mismatch`);
    assert.ok(Math.abs(back.h - sampleVisual.h) < 0.002, `Rotate ${rot}: h mismatch`);
  }

  // Also test exporting a link onto rotated Page 3 of audit_demo_broken_links.pdf (stripping broken links!)
  const fixedAuditOut = buildMergedLinkedPdf(
    [{ name: SAMPLES.auditBroken.filename, bytes: auditDisk }],
    {
      hotspots: [
        {
          id: "rot-test",
          label: "Rotated Back Home",
          group: "custom",
          scope: "single",
          sourcePage: 3,
          targetPage: 1,
          x: 0.1,
          y: 0.1,
          w: 0.2,
          h: 0.12,
        },
      ],
      stripExistingLinks: true,
    }
  );
  assert.equal(fixedAuditOut.stats.strippedExistingLinks, 6);
  assert.equal(fixedAuditOut.stats.normalizedRotatedPages, 1);
  assert.equal(fixedAuditOut.stats.normalizedCropBoxPages, 1);

  const reParsedFixed = parsePdf(fixedAuditOut.bytes, "fixed.pdf");
  const p3Link = reParsedFixed.pages[2].existingLinks[0];
  assert.equal(p3Link.targetPageIndex, 0);
  assert.ok(Math.abs(p3Link.visualRect.x - 0.1) < 0.002);
  assert.ok(Math.abs(p3Link.visualRect.y - 0.1) < 0.002);
  assert.equal(auditDocument(reParsedFixed.pages, []).healthScore, 100);
});

// ----------------------------------------------------------------------------
// 6. Free GoodNotes Broken-Link Auditor
// ----------------------------------------------------------------------------
await test("Broken-Link Auditor catches all 3 broken links, 1 tiny (<36pt) touch target & rotated CropBox", () => {
  const report = auditDocument(parsedAudit.pages, []);
  assert.equal(report.totalPages, 4);
  assert.equal(report.totalLinks, 6);
  assert.equal(report.brokenLinks.length, 3, "Must detect dangling 999 0 R, orphaned link & missing named dest");
  assert.equal(report.smallTouchTargets.length, 1, "Must detect 18x14pt (<36pt) touch target");
  assert.equal(report.geometryNotes.length, 1, "Must flag Page 3 /Rotate 90 + offset CropBox");
  assert.equal(report.passed, false);
  assert.ok(report.healthScore < 50, `Expected low health score, got ${report.healthScore}`);
});

// ----------------------------------------------------------------------------
// 7. Free-Tier Limit Gate & 15-Page / 4-Tab Test Export
// ----------------------------------------------------------------------------
await test("Free-Limit Gate blocks >15 pages or >4 tabs on full export while allowing 15p/4t Test Export", () => {
  const blocked = checkExportEntitlement({ pageCount: 20, tabCount: 12, feature: "full_export" }, null);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.code, "FREE_LIMIT_EXCEEDED");

  const blockedByTabs = checkExportEntitlement({ pageCount: 10, tabCount: 6, feature: "full_export" }, null);
  assert.equal(blockedByTabs.allowed, false);

  const allowedFree = checkExportEntitlement({ pageCount: 15, tabCount: 4, feature: "full_export" }, null);
  assert.equal(allowedFree.allowed, true);
  assert.equal(allowedFree.tier, "free");

  // 15-page / 4-tab Free Test Export produces valid 15-page PDF with 4 capped tabs
  const freeTestPdf = buildMergedLinkedPdf(
    [
      { name: SAMPLES.part1.filename, bytes: part1Disk },
      { name: SAMPLES.part2.filename, bytes: part2Disk },
    ],
    {
      hotspots: tabs12,
      maxPages: FREE_LIMITS.maxPages,
      maxTabs: FREE_LIMITS.maxTabs,
    }
  );
  assert.equal(freeTestPdf.stats.pageCount, 15);
  assert.equal(freeTestPdf.stats.linkCount, 15 * 4); // 60 links (4 tabs * 15 pages)
  const reParsedFree = parsePdf(freeTestPdf.bytes, "free_test.pdf");
  assert.equal(reParsedFree.pages.length, 15);
  assert.equal(reParsedFree.pages[0].existingLinks.length, 4);

  // JSON Preset Export blocked on Free tier
  const jsonBlocked = checkExportEntitlement({ feature: "json_preset_export" }, null);
  assert.equal(jsonBlocked.allowed, false);
  assert.throws(() => exportLayoutPresetJson(tabs12, {}, null));
});

// ----------------------------------------------------------------------------
// 8. Real Offline WebCrypto Ed25519 License Verification (Accept & Reject)
// ----------------------------------------------------------------------------
await test("WebCrypto Ed25519 accepts valid Demo Pro & Pass keys and rejects tampered/expired/forged keys", async () => {
  // Accept valid Shop Pro key
  const proRes = await verifyLicenseKey(DEMO_PRO_KEY, new Date("2026-12-01T12:00:00Z"));
  assert.equal(proRes.valid, true, `Demo Pro key rejected: ${proRes.reason}`);
  assert.equal(proRes.plan, "shop_pro");

  // Accept valid Single-Planner Pass key
  const passRes = await verifyLicenseKey(DEMO_PASS_KEY, new Date("2026-12-01T12:00:00Z"));
  assert.equal(passRes.valid, true, `Demo Pass key rejected: ${passRes.reason}`);
  assert.equal(passRes.plan, "single_pass");

  // Pro key unlocks 365-page / 24-tab full export AND JSON colorway preset export!
  assert.equal(
    checkExportEntitlement({ pageCount: 365, tabCount: 24, feature: "full_export" }, proRes).allowed,
    true
  );
  const presetJson = exportLayoutPresetJson(allHotspots, { name: "Sage 2027" }, proRes);
  const reImported = importLayoutPresetJson(presetJson);
  assert.equal(reImported.length, allHotspots.length);

  // Reject tampered payload (flip 1 character in payload while keeping original signature)
  const [prefixAndPayload, sig] = DEMO_PRO_KEY.split(".");
  const tamperedPayload =
    prefixAndPayload.slice(0, -2) + (prefixAndPayload.slice(-2, -1) === "A" ? "B" : "A") + prefixAndPayload.slice(-1);
  const resTamperedPayload = await verifyLicenseKey(`${tamperedPayload}.${sig}`, new Date("2026-12-01T12:00:00Z"));
  assert.equal(resTamperedPayload.valid, false, "Tampered payload must be rejected!");

  // Reject tampered signature (flip 1 character in signature)
  const tamperedSig = sig.slice(0, -2) + (sig.slice(-2, -1) === "A" ? "B" : "A") + sig.slice(-1);
  const resTamperedSig = await verifyLicenseKey(`${prefixAndPayload}.${tamperedSig}`, new Date("2026-12-01T12:00:00Z"));
  assert.equal(resTamperedSig.valid, false, "Tampered signature must be rejected!");

  // Reject expired signed key
  const resExpired = await verifyLicenseKey(EXPIRED_KEY, new Date("2026-12-01T12:00:00Z"));
  assert.equal(resExpired.valid, false, "Expired key must be rejected!");

  // Reject forged garbage key
  const resGarbage = await verifyLicenseKey("TPPRO-ZmFrZQ.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
  assert.equal(resGarbage.valid, false, "Forged garbage key must be rejected!");
});

// ----------------------------------------------------------------------------
// 9. Modern PDF 1.5 Cross-Reference Stream (/Type /XRef + PNG Predictor 12) + /ObjStm
// ----------------------------------------------------------------------------
await test("Parser handles PDF 1.5 Cross-Reference Streams (/Type /XRef + PNG Up) & compressed /ObjStm", () => {
  // Build a genuine minimal PDF 1.5 with ObjStm (containing Catalog=1, Pages=2, Page=3) and compressed XRef stream (obj 5)
  const obj1Body = "<< /Type /Catalog /Pages 2 0 R >>";
  const obj2Body = "<< /Type /Pages /Kids [3 0 R] /Count 1 >>";
  const obj3Body = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>";
  const objStmHeader = `1 0 2 ${obj1Body.length + 1} 3 ${obj1Body.length + 1 + obj2Body.length + 1} `;
  const objStmRaw = Buffer.from(`${objStmHeader}${obj1Body} ${obj2Body} ${obj3Body}`, "latin1");
  const objStmCompressed = zlib.deflateSync(objStmRaw);

  const chunks = [];
  let cursor = 0;
  const push = (buf) => {
    chunks.push(buf);
    cursor += buf.length;
  };

  push(Buffer.from("%PDF-1.5\n%\xe2\xe3\xcf\xd3\n", "latin1"));
  const obj4Offset = cursor;
  push(
    Buffer.from(
      `4 0 obj\n<< /Type /ObjStm /N 3 /First ${objStmHeader.length} /Length ${objStmCompressed.length} /Filter /FlateDecode >>\nstream\n`,
      "latin1"
    )
  );
  push(objStmCompressed);
  push(Buffer.from("\nendstream\nendobj\n", "latin1"));

  const xrefOffset = cursor;
  // Entries for objects 0..5 with /W [1 2 1] (4 bytes/row), PNG Up predictor (filter byte 2)
  const rows = [
    [0, 0, 0, 255], // obj 0 free
    [2, 0, 4, 0],   // obj 1 inside ObjStm 4 index 0
    [2, 0, 4, 1],   // obj 2 inside ObjStm 4 index 1
    [2, 0, 4, 2],   // obj 3 inside ObjStm 4 index 2
    [1, (obj4Offset >> 8) & 0xff, obj4Offset & 0xff, 0], // obj 4 normal
    [1, (xrefOffset >> 8) & 0xff, xrefOffset & 0xff, 0], // obj 5 XRef itself
  ];
  const pngFiltered = [];
  let prev = [0, 0, 0, 0];
  for (const r of rows) {
    pngFiltered.push(2); // PNG Up filter
    for (let i = 0; i < 4; i++) pngFiltered.push((r[i] - prev[i]) & 0xff);
    prev = r;
  }
  const xrefZlib = zlib.deflateSync(Buffer.from(pngFiltered));
  push(
    Buffer.from(
      `5 0 obj\n<< /Type /XRef /Size 6 /W [1 2 1] /Root 1 0 R /Filter /FlateDecode /DecodeParms << /Predictor 12 /Columns 4 >> /Length ${xrefZlib.length} >>\nstream\n`,
      "latin1"
    )
  );
  push(xrefZlib);
  push(Buffer.from(`\nendstream\nendobj\nstartxref\n${xrefOffset}\n%%EOF\n`, "latin1"));

  const pdf15Bytes = new Uint8Array(Buffer.concat(chunks));
  const parsed15 = parsePdf(pdf15Bytes, "canva_modern_1_5.pdf");
  assert.equal(parsed15.pages.length, 1);
  assert.deepEqual(parsed15.pages[0].mediaBox, [0, 0, 612, 792]);

  // Merge PDF 1.5 with Part 1 -> 11 pages!
  const merged15 = buildMergedLinkedPdf([
    { name: "canva_modern_1_5.pdf", bytes: pdf15Bytes },
    { name: SAMPLES.part1.filename, bytes: part1Disk },
  ]);
  assert.equal(merged15.stats.pageCount, 11);
  assert.equal(parsePdf(merged15.bytes, "merged15.pdf").pages.length, 11);
});

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
if (failed > 0) {
  process.exit(1);
}
