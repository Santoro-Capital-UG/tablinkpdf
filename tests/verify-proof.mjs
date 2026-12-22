// Public samples only. No account, payment, key or network.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { composePdfPages, parsePdf, generateSidebarTabsPreset, generateBackToIndexPreset, generateCalendarGridPreset, buildMergedLinkedPdf } from "../site/core.js";
import { demoTestTabs, inspectExport, makeLinkProof, skippedTargets } from "../site/export-proof.js";
import { SAMPLES, decodeSampleBytes } from "../site/samples_bundle.js";

const sources=[SAMPLES.part1,SAMPLES.part2].map((s,i)=>({id:i,parsed:parsePdf(decodeSampleBytes(s)),linkEdits:new Map()}));
const mergedPages=composePdfPages(sources),totalPages=mergedPages.length;
const rules=[
  ...generateSidebarTabsPreset({mergedPages,totalPages,count:12}),
  ...generateCalendarGridPreset({totalPages,sourcePage:2,startWeekdayOffset:4,daysInMonth:3,firstTargetPage:3}),
  ...generateBackToIndexPreset({totalPages,targetPage:1})
];
const report=inspectExport(sources,{hotspots:rules},2);
assert.deepEqual([report.internal,report.cross,report.best.from,report.best.to],[262,130,1,10]);
const pdf=makeLinkProof(report,report.best);
assert.equal(pdf.back.to,1);
const targets=bytes=>parsePdf(bytes).pages.map(page=>page.existingLinks.map(link=>[link.targetPageIndex,...link.rect]));
assert.deepEqual(targets(pdf.bytes),[[[1,724,262,784,306]],[[0,724,526,784,570]]]);
assert.throws(()=>makeLinkProof(report,{...report.best}), /Choose/);
const oneWay=inspectExport(sources,{hotspots:[{...rules[6],scope:"single",sourcePage:3}]},3);
assert.deepEqual(targets(makeLinkProof(oneWay,oneWay.best).bytes),[[[1,724,262,784,306]],[]]);
assert.equal(inspectExport(sources,{}).best,null);
assert.equal(inspectExport([{parsed:{pages:[],byteLength:(49<<20)}}],{}).limited,true);
assert.throws(()=>inspectExport(sources,{hotspots:[{...rules[6],targetPage:999}]}),/destination/);
const short=buildMergedLinkedPdf(sources,{hotspots:demoTestTabs(rules),maxPages:15,maxTabs:4});
assert.equal(short.stats.linkCount,77);
assert.equal(targets(short.bytes).slice(0,10).flat().filter(([to])=>to>=10).length,20);
assert.equal(rules[1].id,"tab-2");
const file=name=>readFileSync(new URL("../site/samples/"+name,import.meta.url));
for(const [name,n] of [["tablinkpdf-2027-planner.pdf",201],["tablinkpdf-2027-weekly-monday.pdf",727],["tablinkpdf-2027-weekly-sunday.pdf",729]]){
  const source=[{parsed:parsePdf(file(name))}];
  const projected=composePdfPages(source);
  assert.equal(skippedTargets(projected,false),n);
  assert.equal(skippedTargets(projected,true),0);
  assert.equal(inspectExport(source,{stripExistingLinks:true}).picks,0);
  const c=inspectExport(source,{},1);
  const far=c.byPage[0].find(x=>x.to>=15);
  assert(far);
  assert.equal(targets(makeLinkProof(c,far).bytes)[0][0][0],1);
}
assert.deepEqual(targets(file("tablinkpdf-january-july.pdf")),targets(pdf.bytes));
console.log("PASS. Two-file example, real far jumps, skipped sample links, missing targets and memory limit.");
