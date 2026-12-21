"""Verify every visible calendar target against datetime and the PDF object graph."""
from calendar import Calendar
from datetime import date, timedelta
from pathlib import Path
import sys
import re
from pypdf import PdfReader

def verify(file, first):
    doc=PdfReader(file,strict=True)
    assert len(doc.pages)==67 and len(doc.outline)==67
    assert not doc.is_encrypted
    assert '/OpenAction' not in doc.root_object and '/AA' not in doc.root_object
    ids={p.indirect_reference.idnum:i for i,p in enumerate(doc.pages)}
    for ix,dest in enumerate(doc.outline):
        assert doc.get_destination_page_number(dest)==ix
    jan=date(2027,1,1)
    actual=[jan+timedelta(days=n) for n in range(365)]
    sundays=[day for day in actual if day.weekday()==first]
    segments=[[day for day in actual if day<min(sundays)]]+[actual[(day-jan).days:(day-jan).days+7] for day in sundays]
    assert len(segments)==53 and sum(map(len,segments))==365
    page_of={day:i+13 for i,days in enumerate(segments) for day in days}
    counts=[]
    for ix,p in enumerate(doc.pages):
        assert list(p.mediabox)==[0,0,1024,768]
        rects=[]
        txt=p.extract_text()
        assert 'TABLINKPDF' in txt
        for ref in p['/Annots']:
            ann=ref.get_object()
            assert ann['/Subtype']=='/Link' and '/A' not in ann and '/AA' not in ann
            a,b,c,d=map(float,ann['/Rect'])
            assert 0<=a<c<=1024 and 0<=b<d<=768
            assert ann['/Dest'][1]=='/Fit'
            target=ids[ann['/Dest'][0].idnum]
            assert target!=ix
            rects.append((a,768-d,c,768-b,target))
        counts.append(len(rects))
        def expect(x,y,dest):
            found=[p for a,b,c,d,p in rects if a<x<c and b<y<d]
            assert found==[dest], (file.name,ix+1,x,y,dest,found)
        for t in range(14):
            if (t==ix and t<=12) or (t==13 and ix==66):continue
            expect(68+68*t,722,t if t<13 else 66)
        if ix==0:
            assert first==int('Sunday start' in txt)*6
            for m in range(1,13):
                x=36+241*((m-1)%4);y=135+185*((m-1)//4)
                expect(x+100,y+19,m)
                for ri,week in enumerate(Calendar(first).monthdatescalendar(2027,m)):
                    for col,val in enumerate(week):
                        if val.month==m:expect(x+24+30*col,y+65+18.4*ri,page_of[val])
        elif ix<=12:
            rows=Calendar(first).monthdatescalendar(2027,ix)
            assert date(2027,ix,1).strftime('%B') in txt
            expect(825,74,ix-1);expect(931,74,ix+1 if ix<12 else 66)
            for ri,week in enumerate(rows):
                for col,val in enumerate(week):
                    if val.month==ix:expect(59+136*col,180+ri*414/len(rows),page_of[val])
        elif ix<66:
            expect(825,74,ix-1 if ix>13 else 0);expect(931,74,ix+1)
            assert 'Week '+str(ix-12).zfill(2) in txt
            for val in segments[ix-13]:
                i=(val.weekday()-first)%7
                expect(81+480*(i//4),140+142*(i%4),val.month)
                assert val.strftime('%A') in txt
                assert re.search(val.strftime('%b').upper()+r'\s+'+val.strftime('%d')+r'\b',txt)
    assert sum(counts)==14*13+53*14+12+730+365+130
    print(file.name,'PASS',len(doc.pages),'pages,',sum(counts),'internal links, 365 dates in 3 directions,',len(segments),'weeks')

if __name__=='__main__':
    folder=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'site/samples'
    for name,start in [('monday',0),('sunday',6)]:
        verify(folder/('tablinkpdf-2027-weekly-'+name+'.pdf'),start)
