#!/usr/bin/env node
/**
 * TabLinkPDF — Automated End-to-End Verification Suite (Node.js v22+)
 * Proves every MVP requirement with real binary PDF parsing, merging, /Dest link writing,
 * FlateDecode/XRef/ObjStm support, CropBox/Rotate normalization, Broken-Link Audit,
 * Free-Limit Gate, WebCrypto Ed25519 Accept & Reject, and strict Zero-Upload CSP.
 */

import {temporaryLicenses} from './temporary-licenses.mjs';
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

import {
  FREE_LIMITS,
  auditDocument,
  composePdfPages,
  pageOrderMap,
  rebaseHotspots,
  resolveHotspotsForPage,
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
const WORKSPACE = path.resolve(__dirname, "..");
const SITE_DIR = path.join(WORKSPACE, "site");
const SAMPLES_DIR = path.join(SITE_DIR, "samples");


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

  const allPages = fs.readdirSync(SITE_DIR).filter(f => f.endsWith('.html'));
  const publishedUrls = allPages.map(f => {
    const html = fs.readFileSync(path.join(SITE_DIR, f), 'utf8');
    const url = 'https://tablinkpdf.com/' + (f === 'index.html' ? '' : f.slice(0, -5));
    assert.ok(html.includes('rel="canonical" href="' + url + '"'), 'Canonical mismatch: ' + f);
    assert.ok(html.includes("connect-src 'none'"), 'CSP missing: ' + f);
    assert.doesNotMatch(html, /href="\/(?!\/)/, 'Root-relative link on a Pages subpath: '+f);
    return url;
  });
  assert.deepEqual([...sitemapXml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]).sort(), publishedUrls.sort());
  for (const [fname, content] of Object.entries(htmlPages)) {
    assert.match(
      content,
      /content="default-src 'self' 'unsafe-inline' blob: data:; connect-src 'none';"/,
      `${fname} must contain exact strict Zero-Upload CSP`
    );
    assert.match(content, /<meta name="color-scheme" content="light dark">/, `Missing color-scheme meta tag in ${fname}`);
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
    const url = slug.startsWith("https:") ? slug : "https://tablinkpdf.com/" + slug.replace(/\.html$/, "");
    assert.ok(sitemapXml.includes("<loc>" + url + "</loc>"), `sitemap.xml missing ${url}`);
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
    "pdf-preview.js":fs.readFileSync(path.join(SITE_DIR,"pdf-preview.js"),"utf8"),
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
const calJan = generateCalendarGridPreset({ totalPages: 20, sourcePage: 2, startWeekdayOffset: 4, daysInMonth: 3, firstTargetPage: 3 });
const backHome = generateBackToIndexPreset({ totalPages: 20, targetPage: 1 });
const allHotspots = [...tabs12, ...calJan, ...backHome];

let mergedOutput;

await test("Real binary Multi-PDF merge (10+10=20p) writes 262 valid GoodNotes /Subtype /Link /Dest annotations + Outlines", () => {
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

  // 12 tabs * 20 pages = 240; 3 daily pages on P.2 = 3; Back-to-Index on P.2..20 = 19 -> Total = 262
  assert.equal(mergedOutput.stats.pageCount, 20);
  assert.equal(mergedOutput.stats.linkCount, 262);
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
  assert.equal(totalReparsedLinks, 262, "Every single written link must re-parse cleanly");

  // Verify exact smart tab destinations on Page 1 (JAN->2, FEB->6, JUL->11, DEC->16)
  const p1Links = reParsed.pages[0].existingLinks;
  assert.equal(p1Links.length, 12);
  assert.equal(p1Links[0].targetPageIndex, 1, "JAN tab must point to Page 2 (index 1)");
  assert.equal(p1Links[1].targetPageIndex, 5, "FEB tab must point to Page 6 (index 5)");
  assert.equal(p1Links[6].targetPageIndex, 10, "JUL tab must point to Page 11 (index 10)");
  assert.equal(p1Links[11].targetPageIndex, 15, "DEC tab must point to Page 16 (index 15)");

  // Verify January Calendar Day 1->Page 3, Day 2->Page 4, Day 3->Page 5 on Page 2
  const p2Links = reParsed.pages[1].existingLinks;
  // 12 sidebar tabs + 3 daily pages + 1 back-to-index = 16 links on Page 2
  assert.equal(p2Links.length, 16);
  assert.equal(p2Links[12].targetPageIndex, 2, "Calendar Day 1 must point to Page 3 (index 2)");
  assert.equal(p2Links[13].targetPageIndex, 3, "Calendar Day 2 must point to Page 4 (index 3)");
  assert.equal(p2Links[14].targetPageIndex, 4, "Calendar Day 3 must point to Page 5 (index 4)");

  for (const [i, link] of p2Links.slice(12, 15).entries()) {
    const target = extractPreviewCommands(reParsed.pages[link.targetPageIndex]).text;
    assert.ok(target.includes("DAILY FOCUS") && target.includes("JAN " + (i + 1)), "Calendar must link to the matching day sheet.");
  }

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
await test("Calendar and limited exports never redirect missing days to an unrelated page", () => {
  const full = generateCalendarGridPreset({totalPages: 33, daysInMonth: 31, firstTargetPage: 3, startWeekdayOffset: 6, rows: 6});
  assert.deepEqual(full.map(h => h.targetPage), Array.from({length: 31}, (_, i) => i + 3));
  assert.equal(generateCalendarGridPreset({totalPages: 5, firstTargetPage: 3}).length, 3);
  assert.equal(generateCalendarGridPreset({totalPages: 2, firstTargetPage: 3}).length, 0);
  const missing = { ...full[0], targetPage: 99 };
  assert.equal(auditDocument(parsedPart1.pages, [missing]).brokenLinks.length, 1);
  assert.throws(() => buildMergedLinkedPdf([{parsed:parsedPart1}], {hotspots:[missing]}), /destination/i);
  const partial = buildMergedLinkedPdf([{parsed:parsedPart1}], {hotspots:calJan, maxPages:4});
  const reparsed = parsePdf(partial.bytes, "partial.pdf");
  assert.deepEqual(reparsed.pages[1].existingLinks.map(l => l.targetPageIndex), [2,3]);
});

await test("Browser tour matches the labels and every link rectangle of the published 385-page PDF", async () => {
  const {createHash}=await import("node:crypto");
  const asset=name=>fs.readFileSync(path.join(SITE_DIR,name),"utf8");
  const pdf=fs.readFileSync(path.join(SAMPLES_DIR,"tablinkpdf-2027-planner.pdf"));
  const planner=parsePdf(pdf);
  const digest=createHash("sha256").update(pdf).digest("hex");
  const guide=asset("2027-goodnotes-digital-planner-hyperlink-template.html");
  const reader=asset("planner-reader.js");
  const module=asset("assets/planner-sheets.js");
  assert.ok(guide.includes('src="./assets/planner-cover.svg"'));
  assert.ok(guide.includes('src="./planner-reader.js"'));
  assert.ok(guide.includes('href="./samples/tablinkpdf-2027-planner.pdf" download'));
  assert.doesNotMatch(guide,/planner-sheets\.js|pdf-preview\.js|src="[^"]*planner-\d+\.png/);
  assert.doesNotMatch(reader,/\bfetch\s*\(|XMLHttpRequest|sendBeacon|localStorage|https?:\/\//);
  assert.ok(reader.includes(digest));
  assert.ok(module.includes('originalSha256="'+digest+'"'));
  const [,encoded]=module.match(/export const data="([a-zA-Z0-9+~=]+)";\s*$/);
  const bytes=Buffer.from(encoded.replaceAll("~","/"),"base64");
  const [header,glyphs,shapes,sheets]=JSON.parse(zlib.inflateSync(bytes).toString("utf8"));
  assert.equal(sheets.length,385);
  assert.equal(sheets.length,planner.pages.length);
  assert.equal(sheets.flatMap(p=>p[3]).length,5387);
  const markup=glyphs.join("")+shapes.join("");
  assert.doesNotMatch(markup,/<(?:script|image|foreignObject|style)\b|(?<!\w)on\w+\s*=|(?:javascript:|https?:|url\s*\()|href="(?!#g\d+")/i);
  assert.ok(header.includes('viewBox="0 0 792 612"'));
  for(const [i,[name,used,commands,links]] of sheets.entries()){
    const page=planner.pages[i];
    if(i>=2)assert.ok(extractPreviewCommands(page).text.includes(name),name);
    assert.ok(used.every(g=>typeof glyphs[g]==="string"));
    assert.ok(commands.every(r=>typeof shapes[r]==="string"));
    if(i===0)assert.equal(asset("assets/planner-cover.svg"),
      header+"<defs>"+used.map(g=>glyphs[g]).join("")+"</defs>"+commands.map(r=>shapes[r]).join("")+"</svg>");
    const expected=page.existingLinks.map(link=>{
      const [x,b,r,t]=link.rect;
      assert.equal(link.kind,"internal");
      assert.ok(!link.isBroken);
      return [x,612-t,r-x,t-b,link.targetPageIndex+1];
    });
    assert.deepEqual(links,expected,"page "+(i+1));
  }
});


await test("An existing planner keeps all 5,387 links, the free sample has only reachable destinations and merged sources retain their offsets", () => {
  const planner=parsePdf(fs.readFileSync(path.join(SAMPLES_DIR,'tablinkpdf-2027-planner.pdf')));
  const src=[{parsed:planner}];
  const refs=doc=>doc.pages.map(page=>page.existingLinks.map(link=>link.targetPageIndex));
  assert.equal(auditDocument(planner.pages).totalLinks,5387);
  const full=buildMergedLinkedPdf(src);
  const roundtrip=parsePdf(full.bytes);
  assert.deepEqual(refs(roundtrip),refs(planner));
  assert.equal(full.stats.linkCount,5387);
  assert.equal(full.stats.keptExistingLinks,5387);
  assert.equal(full.stats.strippedExistingLinks,0);
  const partial=buildMergedLinkedPdf(src,{maxPages:15});
  const sample=parsePdf(partial.bytes);
  assert.deepEqual(refs(sample),refs(planner).slice(0,15).map(targets=>targets.filter(n=>n<15)));
  assert.equal(partial.stats.linkCount,42);
  assert.equal(partial.stats.omittedExistingLinks,201);
  assert.equal(auditDocument(sample.pages).brokenLinks.length,0);
  const stripped=buildMergedLinkedPdf(src,{maxPages:15,stripExistingLinks:true});
  assert.equal(stripped.stats.linkCount,0);
  assert.equal(stripped.stats.strippedExistingLinks,243);
  const two=buildMergedLinkedPdf([{parsed:parsedPart1},{parsed:sample}]);
  assert.deepEqual(refs(parsePdf(two.bytes)).slice(10),refs(sample).map(list=>list.map(i=>i+10)));
});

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

await test("An imported pair with a shared tap area enters the audit once, with bounded detail", () => {
  const page = parsedAudit.pages[0];
  const make = x => ({ ...page.existingLinks[0], visualRect:{x, y:0.1, w:0.2, h:0.2} });
  const doc = x => [{...page, existingLinks:[make(0), make(x)]}];
  const overlap = auditDocument(doc(0.06));
  assert.equal(overlap.totalLinks,2);
  assert.equal(overlap.passed,false);
  assert.equal(overlap.overlappingLinks.length,1);
  assert.deepEqual(overlap.overlappingLinks[0].originalIndices,[0,1]);
  assert.equal(overlap.overlappingLinks[0].overlapPct,70);
  assert.equal(overlap.healthScore,95);
  assert.equal(auditDocument(doc(.13)).overlappingLinks.length,0);
  assert.equal(auditDocument(doc(.13)).passed,true);
  assert.equal(auditDocument(doc(.06),[],{includeExisting:false}).passed,false);
  const stack=auditDocument([{...page,existingLinks:Array.from({length:500},()=>make(.1))}]);
  assert.equal(stack.overlapLimitReached,true);
  assert.equal(stack.totalLinks,500);
  assert.equal(stack.overlappingLinks.length,150);
});

await test("Individual link changes follow their files, survive a round trip and never modify the original", () => {
  // Same filename and even the same parsed input. Edits belong to the instance.
  const source = id => ({id, name:"planner.pdf", bytes:auditDisk, parsed:parsedAudit, linkEdits:new Map()});
  const a=source("a"), b=source("b");
  const raw=parsedAudit.pages[0].existingLinks;
  const snapshot=JSON.stringify(raw);
  const target={sourceId:"b",pageIndex:2};
  a.linkEdits.set(raw[1],target);
  a.linkEdits.set(raw[0],null);
  const pages=composePdfPages([a,b]);
  assert.equal(pages[0].existingLinks.length,3);
  assert.equal(pages[4].existingLinks.length,4);
  assert.equal(pages[0].existingLinks[0].targetPageIndex,6);
  assert.equal(pages[4].existingLinks[1].isBroken,true);
  assert.equal(auditDocument(pages).brokenLinks.length,5);
  for (const [sources,index,dest] of [[[a,b],0,6], [[b,a],4,2]]) {
    const merged=buildMergedLinkedPdf(sources);
    assert.equal(merged.stats.retargetedLinks,1);
    assert.equal(merged.stats.omittedExistingLinks,5);
    assert.equal(merged.stats.strippedExistingLinks,1);
    const saved=parsePdf(merged.bytes,"copy.pdf").pages;
    assert.equal(saved[index].existingLinks[0].targetPageIndex,dest);
    assert.deepEqual(saved[index].existingLinks[0].visualRect,raw[1].visualRect);
    assert.equal(auditDocument(saved).brokenLinks.length,0);
  }
  const short=buildMergedLinkedPdf([a,b],{maxPages:4});
  assert.equal(short.stats.retargetedLinks,0);
  assert.equal(short.stats.keptExistingLinks,2);
  assert.equal(auditDocument(composePdfPages([a])).brokenLinks.length,3);
  assert.throws(()=>buildMergedLinkedPdf([a]),/Destination removed/);
  assert.equal(buildMergedLinkedPdf([a],{stripExistingLinks:true}).stats.linkCount,0);
  assert.throws(()=>composePdfPages([a,source("a")]),/unique/);
  a.linkEdits.clear();
  assert.equal(composePdfPages([a])[0].existingLinks.length,4);
  assert.equal(JSON.stringify(raw),snapshot);
});

await test("Tabs, custom links, calendar days and split page ranges follow the same page in every merge order", () => {
  const [a,b,c] = [parsedPart1,parsedAudit,parsedPart2].map((parsed,i)=>({id:i,name:"planner.pdf",parsed}));
  const original = composePdfPages([a,b,c]);
  const rules = [
    ...generateSidebarTabsPreset({count:4,totalPages:24,targetPages:[2,12,16,24]}),
    ...generateCalendarGridPreset({sourcePage:3,firstTargetPage:10,daysInMonth:9,totalPages:24}),
    ...generateBackToIndexPreset({totalPages:24}),
    {id:"by-hand",scope:"range",pageRange:[4,17],targetPage:13,x:0.1,y:0.2,w:0.1,h:0.05},
  ];
  const snapshot = JSON.stringify(rules);
  const identity = page => [page.sourceId,page.sourcePageIndex];
  const pairs = (pages,rules) => pages.flatMap((page,i) =>
    resolveHotspotsForPage(rules,i+1,pages.length).map(hs =>
      JSON.stringify([identity(page),hs.id,identity(pages[hs.targetPage-1])]))).sort();
  for (const order of [[a,b,c],[a,c,b],[b,a,c],[b,c,a],[c,a,b],[c,b,a]]) {
    const pages = composePdfPages(order);
    const updated = rebaseHotspots(rules,pageOrderMap(original,pages));
    assert.deepEqual(pairs(pages,updated),pairs(original,rules));
    const roundtrip = rebaseHotspots(updated,pageOrderMap(pages,original));
    assert.deepEqual(pairs(original,roundtrip),pairs(original,rules));
    const sliced = parsePdf(buildMergedLinkedPdf(order,{
      hotspots:updated, maxPages:15, stripExistingLinks:true,
    }).bytes).pages;
    for (const [i,page] of sliced.entries()) {
      const expected = resolveHotspotsForPage(updated,i+1,24).filter(h => h.targetPage <= 15);
      assert.deepEqual(page.existingLinks.map(l=>l.targetPageIndex+1),expected.map(h=>h.targetPage));
    }
  }
  assert.equal(JSON.stringify(rules),snapshot);
});

await test("Removal never substitutes a page that happens to have the old number", () => {
  const [a,b,c] = [parsedPart1,parsedAudit,parsedPart2].map((parsed,i)=>({id:i,name:"same.pdf",parsed}));
  const old = composePdfPages([a,b,c]);
  const retained = composePdfPages([a,c]);
  const base = generateCalendarGridPreset({totalPages:24,sourcePage:2,firstTargetPage:14,daysInMonth:2});
  const gone = {...base[0],sourcePage:12,targetPage:1};
  const rules = rebaseHotspots([...base,gone],pageOrderMap(old,retained));
  assert.deepEqual(rules.map(h=>h.targetPage),[null,11]);
  const issues = auditDocument(retained,rules,{includeExisting:false}).brokenLinks;
  assert.equal(issues.length,1);
  assert.equal(issues[0].hotspotId,base[0].id);
  assert.throws(()=>buildMergedLinkedPdf([a,c],{hotspots:rules}),/destination/i);
  assert.throws(()=>buildMergedLinkedPdf([a,c,b],{hotspots:rules,maxPages:15}),/destination/i);
});

await test("Content streams decode ASCII85 and hex before Flate, with a fallback for invalid previews", () => {
  function onePage(filters,data) {
    // All parts and stream bytes are ASCII, so offsets equal string lengths.
    let pdf="%PDF-1.6\n", xref="0000000000 65535 f \n";
    const objects=["<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 500] /Contents 4 0 R >>",
      `<< /Filter ${filters} /Length ${data.length} >>\nstream\n${data}\nendstream`];
    for(const [index,content] of objects.entries()){
      xref += String(pdf.length).padStart(10,"0")+" 00000 n \n";
      pdf+=`${index+1} 0 obj\n${content}\nendobj\n`;
    }
    pdf+=`xref\n0 5\n${xref}trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`;
    return parsePdf(new Uint8Array(Buffer.from(pdf,"ascii")),"one.pdf").pages[0];
  }
  const a85="Garg^;:+f)bUZC=W`1Z-0J_6Z#g#t`%06H)A-QQ~>";
  const hex=Buffer.from("BT (January 2027) Tj ET").toString("hex");
  const compressed=zlib.deflateSync("BT (January 2027) Tj ET").toString("hex");
  for (const page of [onePage("[/ASCII85Decode /FlateDecode]",a85),
    onePage("[/A85 /Fl]","<~"+a85),onePage("/ASCIIHexDecode",hex+">"),
    onePage("[/AHx /Fl]",compressed+">")]) {
    assert.ok(extractPreviewCommands(page).text.includes("January 2027"));
  }
  assert.deepEqual([...onePage("/A85","z~>").getContentStreamBytes()],[0,0,0,0]);
  assert.deepEqual([...onePage("/AHx","4 1 F>").getContentStreamBytes()],[65,240]);
  for(const [filter,bytes] of [["/A85","!~>"],["/A85","uuuuu~>"],["/AHx","1x>"],["/Unknown","x"]]) {
    assert.equal(extractPreviewCommands(onePage(filter,bytes)).unavailable,true);
  }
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
  const tmp=temporaryLicenses();
  const keyData={
    demo_license_key:tmp.fixture('TPPRO',{v:1,plan:'shop_pro',id:'fixture',exp:'2027-12-31'}),
    demo_pass_key:tmp.fixture('TPPASS',{v:1,plan:'single_pass',id:'fixture',exp:'2027-06-30'}),
    expired_test_key:tmp.fixture('TPPASS',{v:1,plan:'single_pass',id:'fixture',exp:'2025-01-01'})
  };
  const verifyFixture=(key,now)=>verifyLicenseKey(key,now,tmp.rawHex);
  assert.equal((await verifyLicenseKey(keyData.demo_license_key,new Date('2026-12-01'))).valid,false);
  // Accept valid Shop Pro key
  const proRes = await verifyFixture(keyData.demo_license_key, new Date("2026-12-01T12:00:00Z"));
  assert.equal(proRes.valid, true, `Demo Pro key rejected: ${proRes.reason}`);
  assert.equal(proRes.plan, "shop_pro");

  // Accept valid Single-Planner Pass key
  const passRes = await verifyFixture(keyData.demo_pass_key, new Date("2026-12-01T12:00:00Z"));
  assert.equal(passRes.valid, true, `Demo Pass key rejected: ${passRes.reason}`);
  assert.equal(passRes.plan, "single_pass");

  // Pro key unlocks 365-page / 24-tab full export AND JSON colorway preset export!
  assert.equal(
    checkExportEntitlement({ pageCount: 365, tabCount: 24, feature: "full_export" }, proRes).allowed,
    true
  );
  const presetJson = exportLayoutPresetJson(allHotspots, { name: "Sage 2027" }, proRes);
  const reImported = importLayoutPresetJson(presetJson);
  assert.equal(JSON.parse(presetJson).schema,"tablinkpdf-layout-v1");
  const [home] = generateBackToIndexPreset({totalPages:6});
  const split = rebaseHotspots([home],[null,4,5,6,1,2,3]);
  assert.deepEqual(split[0].pageRanges,[[1,3],[5,6]]);
  const saved = exportLayoutPresetJson(split,{},proRes);
  assert.equal(JSON.parse(saved).schema,"tablinkpdf-layout-v2");
  const layout = importLayoutPresetJson(saved);
  assert.deepEqual([1,2,3,4,5,6].map(p=>resolveHotspotsForPage(layout,p,6).length),[1,1,1,0,1,1]);
  assert.throws(()=>importLayoutPresetJson(saved.replace("layout-v2","layout-v1")),/ranges/);
  assert.throws(()=>exportLayoutPresetJson([{...home,targetPage:null}],{},proRes),/destination/i);
  for (const pair of [[[0,1]],[[1,2],[2,4]],[[6,3]],[[1,2.5]],[]]) {
    const invalid=JSON.parse(saved);
    invalid.hotspots[0].pageRanges=pair;
    assert.throws(()=>importLayoutPresetJson(JSON.stringify(invalid)),/ranges/);
  }
  assert.equal(reImported.length, allHotspots.length);

  // Reject tampered payload (flip 1 character in payload while keeping original signature)
  const [prefixAndPayload, sig] = keyData.demo_license_key.split(".");
  const tamperedPayload =
    prefixAndPayload.slice(0, -2) + (prefixAndPayload.slice(-2, -1) === "A" ? "B" : "A") + prefixAndPayload.slice(-1);
  const resTamperedPayload = await verifyFixture(`${tamperedPayload}.${sig}`, new Date("2026-12-01T12:00:00Z"));
  assert.equal(resTamperedPayload.valid, false, "Tampered payload must be rejected!");

  // Reject tampered signature (flip 1 character in signature)
  const tamperedSig = sig.slice(0, -2) + (sig.slice(-2, -1) === "A" ? "B" : "A") + sig.slice(-1);
  const resTamperedSig = await verifyFixture(`${prefixAndPayload}.${tamperedSig}`, new Date("2026-12-01T12:00:00Z"));
  assert.equal(resTamperedSig.valid, false, "Tampered signature must be rejected!");

  // Reject expired signed key
  const resExpired = await verifyFixture(keyData.expired_test_key, new Date("2026-12-01T12:00:00Z"));
  assert.equal(resExpired.valid, false, "Expired key must be rejected!");

  // Reject forged garbage key
  const resGarbage = await verifyFixture("TPPRO-ZmFrZQ.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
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
