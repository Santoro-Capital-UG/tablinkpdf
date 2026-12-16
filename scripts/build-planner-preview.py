"""Reproduce the 385-page browser preview from the published TabLinkPDF sample only.

Requires Python 3.10+, pypdf and Poppler with pdftocairo. Tested with pypdf 7.3.1
and Poppler 26.02.0. No fonts, remote resources or reader are needed at runtime.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path
from xml.etree import ElementTree as ET
import argparse
import base64
import calendar
import hashlib
import json
import re
import subprocess
import zlib

from pypdf import PdfReader

SITE=Path(__file__).resolve().parents[1]/'site'
ORIGINAL=SITE/'samples/tablinkpdf-2027-planner.pdf'
SHA256='80d90b13816288031315d60143e8e9e525a36e21bd43fe68ba66f12c447e948c'
VIEWBOX='0 0 792 612'
HEADER='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="792" height="612" viewBox="'+VIEWBOX+'">'
SHAPES={
 'svg': {'viewBox','width','height'}, 'defs':set(), 'g':{'fill-opacity','fill','id'},
 'path':{'stroke-miterlimit','fill-rule','stroke-linecap','stroke','d','transform','fill',
         'stroke-linejoin','stroke-opacity','stroke-width','fill-opacity'},
 'rect':{'fill-opacity','y','width','height','fill','x'},'use':{'x','href','y'}}
def render(n):
    return subprocess.check_output(['pdftocairo','-svg','-f',str(n),'-l',str(n),
                                    str(ORIGINAL),'-'],timeout=20,stderr=subprocess.PIPE).decode()

def vector(svg, glyphs):
    # Accept only the inert shapes produced by this sample. Copy no PDF actions,
    # arbitrary strings, renderer metadata, font imports or external URLs.
    doc=ET.fromstring(svg)
    assert doc.get('viewBox')==VIEWBOX and len(doc[0])==1
    for node in doc.iter():
        tag=node.tag.rsplit('}',1)[-1]
        assert tag in SHAPES and not (node.text or '').strip()
        for attr,value in node.attrib.items():
            name=attr.rsplit('}',1)[-1]
            assert name in SHAPES[tag]
            if name=='href':assert tag=='use' and re.fullmatch(r'#glyph-\d+-\d+',value)
            else:assert 'url' not in value.lower() and re.fullmatch(r'[-+. \w,()%]+',value)
    # Cairo numbers glyphs separately on each page. Deduplicate their actual
    # outlines, then give references stable IDs for the whole planner.
    ids={}
    definition,body=svg.split('</defs>')
    for code,paths in re.findall(r'<g id="(glyph-\d+-\d+)">\n(.*?)</g>',definition,re.S):
        outlines=paths.replace('\n','')
        ids[code]=glyphs.setdefault(outlines,len(glyphs))
    assert len(ids)==len(doc[0][0])
    body=re.sub(r'#(glyph-\d+-\d+)',lambda m:'#g'+str(ids[m[1]]),body.split('</svg>')[0])
    assert 'glyph-' not in body and not re.search(r'<[!?]',body)
    return sorted(set(ids.values())),body.strip().splitlines()

def labels():
    result=['Cover','Year index']
    for month in range(1,13):
        result.append(calendar.month_name[month]+' 2027')
        for d in range(1,calendar.monthrange(2027,month)[1]+1):
            result.append(date(2027,month,d).strftime('%A, %B ')+str(d))
    return result+['Goals','Budget','Habits','Projects','Lined notes','Dot grid']

def build():
    if not __debug__:raise RuntimeError('Assertions must be enabled.')
    assert hashlib.sha256(ORIGINAL.read_bytes()).hexdigest()==SHA256
    doc=PdfReader(ORIGINAL,strict=True)
    titles=labels()
    assert len(doc.pages)==len(titles)==385
    by_id={page.indirect_reference.idnum:n for n,page in enumerate(doc.pages,1)}
    glyphs={}
    fragments={}
    pages=[]
    total=0
    with ThreadPoolExecutor(max_workers=4) as pool:
        for i,svg in enumerate(pool.map(render,range(1,386))):
            page=doc.pages[i]
            assert not page.rotation and list(page.mediabox)==[0,0,792,612]
            if i>=2:assert titles[i] in page.extract_text()
            links=[]
            for ref in page['/Annots']:
                link=ref.get_object()
                assert link['/Subtype']=='/Link' and '/A' not in link
                target=by_id[link['/Dest'][0].idnum]
                x,b,r,t=link['/Rect']
                assert all(int(v)==v for v in [x,b,r,t]) and 0<=x<r<=792 and 0<=b<t<=612
                links.append([int(x),612-int(t),int(r-x),int(t-b),target])
            ids,lines=vector(svg,glyphs)
            fragments_for_page=[fragments.setdefault(line,len(fragments)) for line in lines]
            pages.append([titles[i],ids,fragments_for_page,links])
            total+=len(links)
    assert total==5387
    defs=['<g id="g'+str(num)+'">'+outline+'</g>' for outline,num in glyphs.items()]
    commands=list(fragments)
    def draw(page):
        _,used,refs,_=page
        return HEADER+'<defs>'+''.join(defs[g] for g in used)+'</defs>'+''.join(commands[r] for r in refs)+'</svg>'
    cover=draw(pages[0])
    assert len(pages[0][-1])==13
    # A single compressed payload keeps the rest of the pages available even
    # if the network is disconnected after the first page turn.
    data=json.dumps([HEADER,defs,commands,pages],separators=(',',':'),ensure_ascii=True).encode()
    zipped=zlib.compress(data,9)
    assert zlib.decompress(zipped)==data
    encoded=base64.b64encode(zipped).decode().replace('/','~')
    module=('// Generated by scripts/build-planner-preview.py from the public 2027 PDF.\n'
            'export const originalSha256="'+SHA256+'";\nexport const data="'+encoded+'";\n')
    print(len(pages),'pages,',total,'links,',len(defs),'outlines,',len(commands),'fragments,',
          len(cover),'cover bytes,',len(data),'raw bytes,',len(module),'lazy bytes.')
    return {'planner-cover.svg':cover,'planner-sheets.js':module}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write',action='store_true',help='Replace the two generated preview assets.')
    args=parser.parse_args()
    for name,value in build().items():
        target=SITE/'assets'/name
        assert target.resolve()==target and target.parent.is_dir()
        if args.write:target.write_text(value,encoding='utf-8')
        assert target.read_bytes()==value.encode(),name+' differs from this build.'
