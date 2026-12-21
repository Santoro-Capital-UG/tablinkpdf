// Static exports of the real pages. Edition & preview work without a network API.
const pages={
  '01':'Year page with a calendar for every month of 2027.',
  '02':'Calendar for January 2027 with space for priorities and key dates.',
  '15':'The second week of January, with one writing space for each day.',
  '67':'Notes page with a dot grid.'
};
const hosted=location.hostname==='tablinkpdf.com';
let page='01';
const picture=document.querySelector('#proof');
const choices=document.querySelectorAll('input[name=start]');
const buttons=document.querySelectorAll('[data-page]');
function preview(){
  const variant=choices[1].checked?'sunday':'monday';
  const label=variant==='sunday'?'Sunday':'Monday';
  document.body.dataset.variant=variant;
  picture.src='./assets/weekly-'+variant+'-'+page+'.png';
  picture.alt=label+' start. '+pages[page];
  document.querySelector('#take').href='./samples/tablinkpdf-2027-weekly-'+variant+'.pdf'+(hosted?'?download=1':'');
  document.querySelector('#take').setAttribute('aria-label','Download the free PDF, '+label+' start');
  document.querySelector('#edition').textContent=label+' start · 67 pages · 606 KB · No account';
  document.querySelector('.folio-no').textContent=page+' / 67';
  for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.page===page));
}
for(const radio of choices)radio.addEventListener('change',preview);
for(const button of buttons)button.addEventListener('click',()=>{
  page=button.dataset.page;
  preview();
});
if(hosted){
  // Let the first-party server attach the file on a regular navigation.
  // Static copies and the no-script fallback use the download attribute.
  document.querySelector('#take').removeAttribute('download');
  document.querySelector('[data-offer="tablinkpdf-pass"]').href='/go/tablinkpdf-pass?from=weekly';
}
document.querySelector('#take').addEventListener('click',()=>{document.querySelector('#after').hidden=false});
window.addEventListener('pageshow',preview);
preview();
