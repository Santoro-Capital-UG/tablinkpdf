// Read-only tour of the public, fixed 2027 PDF. The separate download needs no JS.
// Only the cover is requested on arrival. Page changes use the local page table.
const $ = id => document.getElementById(id);
const reader = $("planner-preview");
const viewport = $("paper-window");
const surface = $("paper-surface");
const image = $("preview-sheet");
const sheet = $("jump-sheet");
const dialog = $("expanded-planner");
const choose = $("preview-links");
const previous = $("prev-sheet"), next = $("next-sheet");
const open = $("expand-sheet"), close = $("close-preview"), zoom = $("zoom-sheet");
const counter = $("page-count"), tip = $("preview-tip");
const index = $("index-sheet");
const count = 385;
const months = [3,35,64,96,127,159,190,222,254,285,317,348];
const names = ["Cover","Year index"];
const dayName = new Intl.DateTimeFormat("en-US",{timeZone:"UTC",weekday:"long",month:"long",day:"numeric"});
const monthName = new Intl.DateTimeFormat("en-US",{timeZone:"UTC",month:"long",year:"numeric"});
for(let m=0;m<12;m++){
  names.push(monthName.format(Date.UTC(2027,m,1)));
  const total = new Date(Date.UTC(2027,m+1,0)).getUTCDate();
  for(let d=1;d<=total;d++)names.push(dayName.format(Date.UTC(2027,m,d)));
}
names.push("Goals","Budget","Habits","Projects","Lined notes","Dot grid");
let group;
names.forEach((name,i)=>{
  if(months.includes(i+1) || i===379){
    group=document.createElement("optgroup");
    group.label=i===379?"Notebooks":name;
    sheet.append(group);
  }
  (group || sheet).append(new Option(name,String(i+1)));
});
// The first 13 destinations are also verified against the PDF on each build.
const coverLinks = [...months.map((p,i)=>[724,42+44*i,60,44,p]),[78,414,169,50,2]];
let current=1, wanted=1, revision=0, resource, activeUrl, retry=0;
let scrollBefore=0;

function showLinks(links){
  const buttons=document.createDocumentFragment();
  for(const [x,y,w,h,target] of links){
    const button=document.createElement("button");
    button.type="button";
    button.dataset.to=String(target);
    button.title=names[target-1];
    button.setAttribute("aria-label",button.title+", page "+target);
    if(target===current)button.setAttribute("aria-current","page");
    button.style.left=x/792*100+"%";
    button.style.top=y/612*100+"%";
    button.style.width=w/792*100+"%";
    button.style.height=h/612*100+"%";
    buttons.append(button);
  }
  choose.replaceChildren(buttons);
}
function ui(){
  sheet.value=String(wanted);
  previous.disabled=wanted===1;
  next.disabled=wanted===count;
  reader.dataset.page=String(current);
  reader.setAttribute("aria-busy",String(current!==wanted));
  counter.textContent=current+" / "+count;
  counter.setAttribute("aria-label",names[current-1]+", page "+current+" of "+count);
  tip.textContent=current!==wanted ? "Opening "+names[wanted-1]+"…" :
    reader.classList.contains("is-zoomed") ? "Scroll across the page, or choose Fit page." :
    current===1 ? "Try a month tab or open the index." :
    current===2 ? "Choose a month or notebook." :
    months.includes(current) ? "Pick a date to open its daily page." :
    "Use the tabs or return to the index.";
}
async function loadPages(){
  const url=retry ? "./assets/planner-sheets.js?retry="+retry : "./assets/planner-sheets.js";
  const {data,originalSha256}=await import(url);
  if(originalSha256!=="80d90b13816288031315d60143e8e9e525a36e21bd43fe68ba66f12c447e948c")
    throw Error("Planner asset version");
  const encoded=Uint8Array.from(atob(data.replaceAll("~","/")), c=>c.charCodeAt(0));
  let json;
  if(typeof DecompressionStream==="function"){
    const input=new Blob([encoded]).stream().pipeThrough(new DecompressionStream("deflate"));
    json=await new Response(input).text();
  }else{
    const {inflateZlib}=await import("./core.js");
    json=new TextDecoder().decode(inflateZlib(encoded));
  }
  const [header,glyphs,shapes,pages]=JSON.parse(json);
  if(pages.length!==count || pages.some((page,i)=>page[0]!==names[i]) ||
     JSON.stringify(pages[0][3])!==JSON.stringify(coverLinks))
    throw Error("Planner page table");
  return number=>{
    const [label,used,commands,links]=pages[number-1];
    const svg=header+"<defs>"+used.map(i=>glyphs[i]).join("")+"</defs>"+
      commands.map(i=>shapes[i]).join("")+"</svg>";
    return {label,links,url:URL.createObjectURL(new Blob([svg],{type:"image/svg+xml"}))};
  };
}

async function turn(number){
  if(!Number.isInteger(number)||number<1||number>count)return;
  const ticket=++revision;
  wanted=number;
  $("preview-alert").hidden=true;
  ui();
  if(number===current)return;
  let url;
  try{
    resource??=loadPages().catch(e=>{resource=undefined;retry++;throw e;});
    const draw=await resource;
    if(ticket!==revision)return;
    const result=draw(number);
    url=result.url;
    const candidate=new Image();
    candidate.src=result.url;
    await candidate.decode();
    if(ticket!==revision)return;
    const former=activeUrl;
    activeUrl=url;
    url=undefined;
    current=number;
    // Commit artwork, title and targets only when the new sheet has decoded.
    image.src=result.url;
    image.alt=result.label+" from the 2027 daily planner";
    if(choose.contains(document.activeElement))surface.focus({preventScroll:true});
    showLinks(result.links);
    viewport.scrollTo(0,0);
    ui();
    if(former)URL.revokeObjectURL(former);
  }catch{
    if(ticket!==revision)return;
    wanted=current;
    ui();
    $("preview-alert").hidden=false;
  }finally{
    if(url)URL.revokeObjectURL(url);
  }
}

function fit(){
  if(!dialog.open)return;
  const width=Math.min(viewport.clientWidth-8,(viewport.clientHeight-8)*792/612);
  reader.style.setProperty("--fit",Math.max(1,width)+"px");
  reader.style.setProperty("--zoom",Math.max(Math.min(790,viewport.clientWidth*1.7),width*1.7)+"px");
}
function magnify(enabled){
  reader.classList.toggle("is-zoomed",enabled);
  zoom.setAttribute("aria-pressed",String(enabled));
  zoom.textContent=enabled?"Fit page":"Zoom in";
  ui();
  viewport.scrollTo(0,0);
}
function expand(enabled){
  open.hidden=enabled;
  zoom.hidden=close.hidden=!enabled;
  if(enabled){
    scrollBefore=window.scrollY;
    $("preview-home").style.minHeight=reader.offsetHeight+"px";
    dialog.append(reader);
    dialog.showModal();
    fit();
    magnify(viewport.clientWidth<540);
    close.focus({preventScroll:true});
  }else{
    $("preview-home").prepend(reader);
    magnify(false);
    $("preview-home").style.minHeight="";
    window.scrollTo({top:scrollBefore,behavior:"instant"});
    open.focus({preventScroll:true});
  }
}
choose.addEventListener("click",event=>{
  const button=event.target.closest("[data-to]");
  if(button)turn(Number(button.dataset.to));
});
previous.addEventListener("click",()=>turn(wanted-1));
next.addEventListener("click",()=>turn(wanted+1));
sheet.addEventListener("change",()=>turn(Number(sheet.value)));
index.addEventListener("click",()=>turn(2));
reader.addEventListener("keydown",event=>{
  if(event.target===sheet || event.altKey || event.ctrlKey || event.metaKey)return;
  const target={ArrowRight:wanted+1,ArrowLeft:wanted-1,Home:1,End:count}[event.key];
  if(Number.isInteger(target)){event.preventDefault();turn(target);}
});
open.addEventListener("click",()=>expand(true));
zoom.addEventListener("click",()=>magnify(!reader.classList.contains("is-zoomed")));
close.addEventListener("click",()=>dialog.close());
dialog.addEventListener("close",()=>expand(false));
dialog.addEventListener("click",e=>{if(e.target===dialog)dialog.close();});
if("ResizeObserver" in window)new ResizeObserver(fit).observe(viewport);
window.addEventListener("resize",fit);
showLinks(coverLinks);
ui();
for(const part of reader.querySelectorAll(".reader-tools,.reader-info"))part.hidden=false;
if(!dialog.showModal)open.hidden=true;
