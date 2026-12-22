// Check exactly the same bytes the full export would write. All data remains
// in the tab. A proof contains two pages and at most one jump each way.
import { buildMergedLinkedPdf, parsePdf, FREE_LIMITS } from "./core.js";

const isInternal = (link, n) => link.kind === "internal" && !link.isBroken &&
  Number.isInteger(link.targetPageIndex) && link.targetPageIndex >= 0 && link.targetPageIndex < n;
const visible = ({x,y,w,h}) => [x,y,w,h].every(Number.isFinite) && w > 0 && h > 0 &&
  x >= -.00001 && y >= -.00001 && x + w <= 1.00001 && y + h <= 1.00001;

export function demoTestTabs(hotspots) {
  // Put the two sides of the sample file boundary in the four-tab test.
  // Never change a designer's own order, layout, or full export.
  const preferred = ["tab-1","tab-6","tab-7","tab-8"];
  const first = preferred.map(id => hotspots.find(h => h.id === id && h.group === "sidebar-tab"));
  if (!first.every(Boolean)) return hotspots;
  return [...first, ...hotspots.filter(h => !first.includes(h))];
}

export function inspectExport(sources, options, startPage = 1) {
  const count = sources.reduce((sum,s) => sum + s.parsed.pages.length, 0);
  const bytes = sources.reduce((sum,s) => sum + s.parsed.byteLength, 0);
  // One extra parse plus the source documents and previews can exhaust
  // a mobile browser. Keep the existing export path for larger files.
  if (bytes > 48 * 1024 * 1024 || count > 1800 || count * (options.hotspots?.length || 0) > 500000) {
    return {limited:true};
  }
  const {bytes:output,stats} = buildMergedLinkedPdf(sources, {
    hotspots:options.hotspots, includeOutlines:options.includeOutlines,
    stripExistingLinks:options.stripExistingLinks,
    title:"TabLinkPDF Full Hyperlinked Planner",
  });
  const result = parsePdf(output, "Local export check.pdf");
  if (result.pages.length !== count) throw Error("The number of pages changed. Check the original PDFs.");
  const parts = sources.flatMap((source, i) => source.parsed.pages.map((_,j) => ({file:i+1,page:j+1})));
  let internal = 0, links = 0, cross = 0, picks = 0, best = null, rank = -1;
  const byPage = result.pages.map((page, p) => {
    const choices = [];
    for (const [i,link] of page.existingLinks.entries()) {
      links++;
      if (link.isBroken) throw Error("The exported PDF contains an unreadable link on page " + (p + 1) + ".");
      if (link.kind !== "internal") continue;
      if (!isInternal(link,count)) throw Error("An internal link has no destination on page " + (p + 1) + ".");
      internal++;
      const to = link.targetPageIndex;
      const across = parts[p].file !== parts[to].file;
      if (across) cross++;
      if (p === to || !visible(link.visualRect)) continue;
      const entry = {from:p, to, i, across, region:link.visualRect};
      choices.push(entry);
      picks++;
      // Prefer a cross-file jump on the page being edited. In the example
      // this is the JUL tab on January's page, linking the two PDF parts.
      const score = (across ? 4 : 0) + (p + 1 === startPage ? 2 : 0) + (to > p ? 1 : 0);
      if (score > rank) { rank = score; best = entry; }
    }
    return choices;
  });
  if (links !== stats.linkCount) throw Error("The PDF reader could not confirm all exported links.");
  return {result,stats,parts,byPage,best,picks,internal,cross};
}

function selectPage(result, p, choice, target) {
  const page = result.pages[p];
  const entries = new Map(page.dict.entries);
  entries.delete("Annots");
  const existingLinks = [];
  if (choice) {
    const link = page.existingLinks[choice.i];
    // Output annotations have direct page destinations and indirect objects
    // created by our writer. Include only the exact chosen annotation.
    if (!link || link.targetPageIndex !== choice.to || !Number.isInteger(link.annotObjNum)) {
      throw Error("This link has no usable page destination.");
    }
    existingLinks.push({...link,targetPageIndex:target});
    entries.set("Annots",{type:"array",items:[{type:"ref",obj:link.annotObjNum,gen:0}]});
  }
  return {...page,existingLinks,dict:{...page.dict,entries}};
}

export function makeLinkProof(check, choice) {
  if (!choice || !check.byPage?.[choice.from]?.includes(choice)) throw Error("Choose a link from this export.");
  const {from,to} = choice;
  const back = check.byPage[to].find(link => link.to === from);
  const pages = [selectPage(check.result,from,choice,1), selectPage(check.result,to,back,0)];
  const {bytes} = buildMergedLinkedPdf([{parsed:{...check.result,pages}}],{
    maxPages:2, maxTabs:2, includeOutlines:false, title:"Two-page link test",
  });
  const verified = parsePdf(bytes,"Two-page link test.pdf");
  let ok = verified.pages.length === 2;
  for (const [i,expected] of [choice,back].entries()) {
    const links = verified.pages[i]?.existingLinks || [];
    if (!expected) { ok = ok && links.length === 0; continue; }
    const original = check.result.pages[expected.from].existingLinks[expected.i];
    ok = ok && links.length === 1 && isInternal(links[0],2) && links[0].targetPageIndex === 1-i &&
      links[0].rect.every((n,j) => Math.abs(n-original.rect[j]) < 0.001);
  }
  if (!ok) throw Error("The two-page test could not be verified. Try a different jump.");
  return {bytes,back};
}

export function skippedTargets(pages,strip) {
  if (strip) return 0;
  let n = 0;
  for (const page of pages.slice(0,FREE_LIMITS.maxPages)) {
    for (const link of page.originalLinks) {
      if (!link.removed && isInternal(link,pages.length) && link.targetPageIndex >= FREE_LIMITS.maxPages) n++;
    }
  }
  return n;
}
