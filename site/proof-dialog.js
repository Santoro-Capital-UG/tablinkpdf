import { inspectExport, makeLinkProof } from "./export-proof.js";
import { renderProofImages } from "./pdf-preview.js";

export function proofDialog(dialog, download, selectFiles, editor) {
  const find = id => dialog.querySelector("#" + id);
  const title = find("pro-dialog-title"), subtitle = find("pro-dialog-subtitle");
  const defaultTitle = title.textContent, defaultSubtitle = subtitle.textContent;
  const panel = find("proof-result"), status = find("proof-status"), warning = find("proof-warning");
  const links = find("proof-links"), from = find("proof-from"), to = find("proof-to");
  const own = find("proof-own"), edit = find("proof-edit"), save = find("proof-download");
  const art = find("proof-art"), left = find("proof-left"), right = find("proof-right");
  const caption = find("proof-caption"), cost = find("proof-cost");
  const plans = dialog.querySelector(".pricing-grid"), trust = dialog.querySelector(".dialog-trust-strip");
  const pass = plans.querySelector('[data-plan="single_pass"]');
  const standardUrl = pass.href;
  const activation = find("license-form");
  let check, proof, render, example = false;

  function clearImages() {
    render?.abort();
    render = null;
    left.replaceChildren();
    right.replaceChildren();
    art.hidden = true;
    proof = null;
    save.disabled = true;
  }
  function reset() {
    clearImages();
    check = null;
    example = false;
    panel.hidden = links.hidden = warning.hidden = own.hidden = edit.hidden = cost.hidden = true;
    plans.hidden = trust.hidden = activation.hidden = false;
    from.replaceChildren();
    to.replaceChildren();
    title.textContent = defaultTitle;
    subtitle.textContent = defaultSubtitle;
    pass.textContent = "Get the $15 pass";
    pass.href = standardUrl;
    dialog.classList.remove("with-proof");
  }

  function showMark(holder,canvas,area) {
    holder.replaceChildren(canvas);
    if (!area) return;
    const mark = document.createElement("span");
    mark.className = "proof-mark";
    Object.assign(mark.style,{left:(100*area.x)+"%",top:(100*area.y)+"%",width:(100*area.w)+"%",height:(100*area.h)+"%"});
    holder.append(mark);
  }

  function showPair() {
    clearImages();
    const jump = check?.byPage[Number(from.value)]?.[Number(to.value)];
    if (!jump) return;
    try {
      const pair = makeLinkProof(check,jump);
      proof = pair.bytes;
      save.disabled = false;
      const jan = example && jump.from === 1 && jump.to === 10 && jump.i === 6 && pair.back?.i === 0 &&
        Math.abs(jump.region.y-.5)<.001 && Math.abs(pair.back.region.y-42/612)<.001;
      let instruction = jan
        ? "Tap JUL on the January sheet, then JAN on the July sheet. Only these two tabs work in the test PDF."
        : "In your test PDF, page " + (jump.from+1) + " and page " + (jump.to+1) +
          " become pages 1 and 2. " + (pair.back ? "Only this jump and one return link are active." : "Only this jump is active.");
      WEB_LESSON: if (example && jump.from === 2 && jump.to === 189 && jump.i === 6 && pair.back?.i === 0 &&
          Math.abs(jump.region.y-.5)<.001 && Math.abs(pair.back.region.y-42/612)<.001) {
        instruction = "July opens on page 190. In the two-page test, tap JUL on January, then JAN on July. Only those two tabs work.";
      }
      caption.textContent = instruction;
      const controller = render = new AbortController();
      renderProofImages(proof,controller.signal).then(result => {
        if (controller.signal.aborted || !result) return;
        showMark(left,result[0],jump.region);
        showMark(right,result[1],pair.back?.region);
        art.hidden = false;
      }).catch(() => {
        if (!controller.signal.aborted) caption.textContent = "Preview unavailable. Open the two pages in your reader. " + instruction;
      });
    } catch {
      caption.textContent = "This jump could not be copied. Try another destination or the 15-page test.";
    }
  }

  function locationText(index) {
    const part = check.parts[index];
    return "Page " + (index + 1) + (check.parts.at(-1).file > 1 ? " · File " + part.file : "");
  }
  function targets(initial) {
    const list = check.byPage[Number(from.value)];
    const first = initial || list.find(link => link.across) || list[0];
    const counts = new Map();
    for (const jump of list) counts.set(jump.to,(counts.get(jump.to)||0)+1);
    to.replaceChildren(...list.map((jump,i) => {
      const extra = counts.get(jump.to) > 1 ? " · Link " + (jump.i+1) : "";
      return new Option(locationText(jump.to)+extra,String(i),false,jump===first);
    }));
    showPair();
  }
  function alertUser(text) {
    warning.textContent = text;
    warning.hidden = false;
  }
  function open(sources, settings, page, demo) {
    reset();
    example = Boolean(demo);
    panel.hidden = false;
    dialog.classList.add("with-proof");
    title.textContent = demo ? "Try a link between two PDFs" : "Check your full export";
    subtitle.textContent = demo ? "This example joins two 10-page files. Try it before you use your own design." :
      "We built and reopened a copy in this tab. Try a link in the reader your customers use.";
    WEB_LESSON: if (demo && sources.some(source => source.workshop)) {
      title.textContent = "Test the planner tabs";
      subtitle.textContent = "We joined the practice PDFs and added monthly tabs. Check a jump in your own reader for free.";
    }
    status.textContent = "";
    plans.hidden = trust.hidden = true;
    own.hidden = cost.hidden = !demo;
    activation.hidden = demo;
    try {
      check = inspectExport(sources, settings, page);
      if (check.limited) {
        subtitle.textContent = "This project is too large for a second copy in memory.";
        status.textContent = "Try the free 15-page test and check Link Audit before buying. The full preview was skipped.";
        edit.hidden = false;
        plans.hidden = trust.hidden = false;
        return;
      }
      const {stats,internal,cross} = check;
      status.textContent = stats.pageCount + " pages · " + internal.toLocaleString("en-US") +
        (internal===1 ? " internal link" : " internal links") + (sources.length > 1 ? " · " + cross.toLocaleString("en-US") + " between files" : "");
      const warn = [];
      if (stats.omittedExistingLinks) warn.push("The export skipped " + stats.omittedExistingLinks + " broken or unsupported original link(s). Check Link Audit before paying.");
      if (stats.strippedExistingLinks) warn.push("Your settings remove " + stats.strippedExistingLinks + " original link(s).");
      if (sources.length > 1 && cross === 0) warn.push("Nothing links these files yet. Add tabs or draw a link on your page, then set the destination in the next file.");
      else if (!internal) warn.push("No internal links found. If you want navigation, add tabs or draw a link first.");
      if (warn.length) {
        alertUser(warn.join(" "));
        edit.hidden = false;
      }
      if (check.best) {
        links.hidden = false;
        const options = [];
        check.byPage.forEach((items,i) => {
          if (items.length) options.push(new Option(locationText(i),String(i),false,i===check.best.from));
        });
        from.replaceChildren(...options);
        targets(check.best);
      }
      if (!demo) {
        plans.hidden = trust.hidden = false;
        if (cross > 0 && !warn.length) {
          pass.href = location.hostname === "tablinkpdf.com" ? "/go/tablinkpdf-pass?from=proof" :
            "https://santorocapital.gumroad.com/l/tablinkpdf-pass?wanted=true";
          pass.textContent = "Unlock " + stats.pageCount + " pages · $15 once";
        }
      }
    } catch (error) {
      subtitle.textContent = "This PDF could not be checked. Return to the editor first.";
      alertUser(error.message || "Check your links and try a fresh PDF export.");
      edit.hidden = false;
      plans.hidden = trust.hidden = cost.hidden = true;
    }
  }
  from.addEventListener("change",()=>targets());
  to.addEventListener("change",showPair);
  save.addEventListener("click",()=>{ if (proof) download(proof,"TabLinkPDF-Two-Page-Test.pdf"); });
  own.addEventListener("click",()=>{ dialog.close(); selectFiles(); });
  edit.addEventListener("click",()=>{ dialog.close(); editor(); });
  dialog.addEventListener("close",()=>{ if (!dialog.open) reset(); });
  return {open, reset};
}
