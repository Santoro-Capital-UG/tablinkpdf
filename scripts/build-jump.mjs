// Produce the real two-page sales example and its source files for QA.
// Usage: python3 planner_2027.py <temporary input directory> first.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { parsePdf, generateSidebarTabsPreset, composePdfPages, buildMergedLinkedPdf } from "../site/core.js";
import { inspectExport, makeLinkProof, skippedTargets } from "../site/export-proof.js";

if (!process.argv[2]) throw Error("Input directory required.");
const root = resolve(process.argv[2]), paths = ["part-a.pdf","part-b.pdf"];
const sources = paths.map(name => {
  const bytes = readFileSync(join(root,name));
  return { id:name, name, bytes, parsed:parsePdf(bytes,name) };
});
const mergedPages = composePdfPages(sources);
const hotspots = generateSidebarTabsPreset({mergedPages,totalPages:mergedPages.length,count:12});
assert.deepEqual(hotspots.map(h=>h.targetPage),JSON.parse(readFileSync(join(root,"layout.json"))).months);
const result = inspectExport(sources,{hotspots},3);
assert.deepEqual([result.stats.pageCount,result.internal,result.cross,result.best.from,result.best.to],[385,4620,2310,2,189]);
const proof = makeLinkProof(result,result.best);
assert.equal(proof.back.to,2);
assert.equal(skippedTargets(mergedPages,false),0);
const free = buildMergedLinkedPdf(sources,{hotspots,maxTabs:4,maxPages:15});
assert.equal(free.stats.pageCount,15);
assert.ok(!parsePdf(free.bytes).pages.some(p=>p.existingLinks.some(l=>l.targetPageIndex>14)));
const output = resolve(process.argv[3] || root);
mkdirSync(output,{recursive:true});
writeFileSync(join(output,"tablinkpdf-january-july.pdf"),proof.bytes);
console.log("189 + 196 pages, 4620 internal links, 2310 cross-file links. Test p.3 ⇄ p.190 written as p.1 ⇄ p.2.");
