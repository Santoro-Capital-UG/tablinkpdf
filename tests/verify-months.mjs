// Real project examples plus isolated text streams. No uploads, keys or paid access.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {parsePdf,detectMonthTargetPages,generateSidebarTabsPreset,MONTH_NAMES} from "../site/core.js";
const text=(label,pt=20)=>"BT /F1 "+pt+" Tf 20 605 Td ("+label+") Tj ET\n";
const page=(heading,footer="July")=>({getContentStreamBytes:()=>new TextEncoder().encode(text(heading)+text(footer,8))});
const targets=pages=>detectMonthTargetPages(pages);
const ids=MONTH_NAMES.map((_,i)=>i+1);
for(const suffix of [""," 2027"," 2031"," 2031 - OVERVIEW"," Overview"," - Monthly Calendar"]){
  const pages=MONTH_NAMES.map(m=>page(m+suffix));
  assert.deepEqual(targets(pages),ids,"month titles "+suffix);
}
const onlyJuly=pages=>targets(pages)[6];
assert.equal(onlyJuly([page("Friday, July 1"),page("July 2026")]),2);
assert.equal(onlyJuly([page("July 1, 2026"),page("July 2026 daily")]),null);
assert.equal(onlyJuly([page("July 2026"),page("July 2027")]),null);
assert.equal(onlyJuly([page("July Notes")]),null);
assert.equal(onlyJuly([{getContentStreamBytes(){throw Error("unsupported");}}]),null);
assert.equal(onlyJuly([{getContentStreamBytes:()=>new TextEncoder().encode(text("January 2026")+text("July 2026"))}]),null);
assert.equal(onlyJuly([page("Year overview"),page("December 2029")]),null);
const unknown=Array.from({length:30},(_,i)=>page("Sheet "+(i+1)));
const inputs={mergedPages:unknown,totalPages:30,count:12};
assert.deepEqual(generateSidebarTabsPreset(inputs).map(t=>t.targetPage),ids.map(()=>null));
assert.deepEqual(generateSidebarTabsPreset({...inputs,targetPages:ids}).map(t=>t.targetPage),ids);
for(const start of ["monday","sunday"]){
  const bytes=readFileSync(new URL("../site/samples/tablinkpdf-2027-weekly-"+start+".pdf",import.meta.url));
  const parsed=parsePdf(bytes,start+".pdf");
  assert.deepEqual(targets(parsed.pages),ids.map(i=>i+1));
}
console.log("PASS. Undated, alternative years, daily pages, repeated or unknown headings, both 67-page weekly layouts.");
