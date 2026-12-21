// No file contents, names or outcomes are sent or stored. Etsy remains the final check.
const section=document.querySelector('#files');
const input=section.querySelector('input');
const result=section.querySelector('[role=status]');
const list=section.querySelector('ol');
const reset=section.querySelector('[data-reset]');
const next=section.querySelector('[data-next]');
const demo=section.querySelector('[data-example]');
const samples=[{name:'Weekbook-Monday.pdf',size:605561},{name:'Weekbook Sunday.pdf',size:605574}];
function show(files,example=false) {
  input.value='';
  next.hidden=true;
  list.replaceChildren();
  reset.hidden=!files.length;
  result.textContent='';
  if(!files.length)return;
  if(files.length>5){
    result.textContent='You selected '+files.length+' files. Choose up to five for one instant download.';
    return;
  }
  let flagged=0;
  for(const file of files){
    const row=document.createElement('li');
    const heading=document.createElement('strong');
    const issues=[];
    heading.textContent=file.name+' · '+(file.size/1000000).toFixed(2)+' MB';
    if(file.size===0)issues.push('This file is empty. Export a fresh copy.');
    if(file.size>20000000)issues.push('Above 20 MB using decimal megabytes. Reduce image size and recheck the export.');
    if(!/^.+\.pdf$/i.test(file.name))issues.push('Choose a PDF for this planner check.');
    if(file.name.length>70)issues.push('Shorten the name to 70 characters including the extension.');
    if(/[^A-Za-z0-9._-]/.test(file.name))issues.push('Try letters A to Z, numbers, periods, underscores or hyphens. Replace spaces.');
    if(files.filter(f=>f.name.toLowerCase()===file.name.toLowerCase()).length>1)
      issues.push('These names look the same. Add a version or week start so buyers can tell them apart.');
    row.append(heading,document.createTextNode(issues.join(' ')||'No name or size issue found.'));
    if(issues.length){flagged++;row.classList.add('review')}
    list.append(row);
  }
  const msg=flagged? 'Review '+flagged+' of '+files.length+(files.length===1?' file.':' files.'): 'Name and size checks passed. Test the links next.';
  result.textContent=(example?'Example only. ':'')+msg;
  next.hidden=false;
}
input.addEventListener('change',()=>show([...input.files]));
demo.addEventListener('click',()=>show(samples,true));
reset.addEventListener('click',()=>{show([]);input.focus()});
window.addEventListener('pagehide',()=>show([]));
