"""Build the two original 2027 weekly planners. Python 3 and ReportLab 4.4.10.
Usage: python3 build_weekbooks.py <output-directory>
All the links go to pages within the same file. No web fonts or other assets.
"""
from pathlib import Path
import calendar
import datetime as dt
import sys
from reportlab import rl_config
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase.pdfmetrics import stringWidth

rl_config.useA85 = 0
W,H = 1024,768
YEAR = 2027
JAN = dt.date(YEAR,1,1)
DEC = dt.date(YEAR,12,31)
END = dt.timedelta(days=7)
SERIF,ITALIC,SANS,BOLD = 'Times-Roman','Times-Italic','Helvetica','Helvetica-Bold'
MONTHS = 'January February March April May June July August September October November December'.split()
DAYS = 'Monday Tuesday Wednesday Thursday Friday Saturday Sunday'.split()
PAPER, WHITE, LINE = '#FAF9F4', '#FFFFFF', '#DDDCD2'
THEMES = {
    0: ('monday', '#143A3B', '#306960', '#DCEBE4', '#BACFC3', '#EABB56','#556C66','#F4EDDB'),
    6: ('sunday', '#4E273B', '#994536', '#F6E1D9', '#DDB8A0', '#F3AE5F','#765E61','#F5EDD9'),
}

def d(n): return dt.timedelta(days=n)
def month(m): return MONTHS[m-1]
def key(m): return 'month-'+str(m)
def week(n): return 'week-'+str(n)
def build(out, first):
    variant,ink,mid,soft,fog,sun,muted,rest=THEMES[first]
    c=Canvas(str(out / f'tablinkpdf-2027-weekly-{variant}.pdf'),pagesize=(W,H),pageCompression=1,invariant=1)
    c.setTitle('Weekbook 2027 | '+variant.title()+' start')
    c.setAuthor('TabLinkPDF Studio | Santoro Capital UG (haftungsbeschränkt)')
    c.setSubject('Linked calendar and weekly writing pages for 2027. Tap a date to open its week.')
    c.setCreator('TabLinkPDF Studio')
    start=JAN-d((JAN.weekday()-first)%7)
    count=(DEC-start).days//7+1
    assert count==53
    spans=[]
    def label(x,y,s,size=13,face=SANS,color=None,align='left',limit=None):
        s=str(s)
        if limit is not None:assert stringWidth(s,face,size)<=limit,(s,limit)
        c.setFillColor(HexColor(color or ink)); c.setFont(face,size)
        {'left':c.drawString,'center':c.drawCentredString,'right':c.drawRightString}[align](x,H-y,s)
    def box(x,y,w,h,color,r=0):
        c.setFillColor(HexColor(color))
        c.roundRect(x,H-y-h,w,h,r,fill=1,stroke=0)
    def line(x,y,x2,y2,color=LINE,width=.7):
        c.setLineWidth(width); c.setStrokeColor(HexColor(color)); c.line(x,H-y,x2,H-y2)
    def disk(x,y,r,color):
        c.setFillColor(HexColor(color));c.circle(x,H-y,r,fill=1,stroke=0)
    def link(x,y,w,h,target):
        assert min(x,y)>=0 and x+w<=W and y+h<=H
        assert all(x+w<=a+.01 or a+b<=x+.01 or y+h<=k+.01 or k+j<=y+.01 for a,k,b,j in spans)
        spans.append((x,y,w,h))
        c.linkRect('',target,(x,H-y-h,x+w,H-y),relative=0,thickness=0)
    def landscape(x,y,w,h):
        # A small hand-drawn woodcut motif. Coordinates are relative to the window.
        c.saveState();c.translate(x,H-y-h);c.scale(w/300,h/100)
        frame=c.beginPath();frame.roundRect(0,0,300,100,10);c.clipPath(frame,stroke=0)
        c.setFillColor(HexColor(soft));c.rect(0,0,300,100,fill=1,stroke=0)
        c.setFillColor(HexColor(sun));c.circle(214,63,26,fill=1,stroke=0)
        for tone,height,curves in [
            (fog,58,[(38,71,66,34,120,54),(147,62,151,73,202,48),(267,16,272,80,310,64)]),
            (mid,23,[(67,0,92,64,151,37),(196,18,206,18,251,43),(269,52,291,54,312,51)]),
            (ink,36,[(40,48,50,12,121,15),(155,17,169,27,217,14),(247,6,261,40,307,42)])]:
            p=c.beginPath();p.moveTo(-2,0);p.lineTo(-2,height)
            for curve in curves:p.curveTo(*curve)
            p.lineTo(310,-2);p.lineTo(-2,-2);p.close()
            c.setFillColor(HexColor(tone));c.drawPath(p,fill=1,stroke=0)
        c.setStrokeColor(HexColor(ink));c.setLineWidth(1.5)
        for xx,yy,size in [(68,71,6),(90,81,4),(113,68,5)]:
            p=c.beginPath();p.moveTo(xx-size,yy+size*.5)
            p.curveTo(xx-2,yy+2,xx-2,yy+1,xx,yy-2)
            p.curveTo(xx+2,yy+1,xx+2,yy+2,xx+size,yy+size*.5)
            c.drawPath(p,stroke=1,fill=0)
        c.restoreState()
    def begin(target,title,active=None):
        spans.clear()
        c.bookmarkPage(target)
        c.addOutlineEntry(title,target,level=0,closed=False)
        box(0,0,W,H,PAPER)
        label(38,33,'TABLINKPDF   /   WEEKBOOK     2027',11,BOLD,mid)
        if active=='index':
            landscape(649,19,337,100)
        else:
            label(986,33,variant.upper()+' START    /    '+f'{c.getPageNumber():02d}'+' OF 67',11,BOLD,muted,'right')
        for n in range(14):
            xx=36+68*n
            sel=active==n or (n==0 and active=='index')
            name='Year' if n==0 else 'Notes' if n==13 else month(n)[:3]
            box(xx,702,64,41,ink if sel else (soft if n in [0,13] else WHITE),8)
            label(xx+32,727,name,14,BOLD,WHITE if sel else ink,'center')
            if not sel:link(xx,702,64,41,'index' if n==0 else 'notes' if n==13 else key(n))
    def band(x,y,w,h,text,tgt,focus=False):
        box(x,y,w,h,mid if focus else soft,8)
        label(x+w*.5,y+h/2+5,text,14,BOLD,WHITE if focus else ink,'center',w-8)
        link(x,y,w,h,tgt)
    def nav(n,maximum,fn):
        if n>1:band(782,57,98,40,'Previous',fn(n-1))
        else:band(782,57,98,40,'Year', 'index')
        if n<maximum:band(888,57,98,40,'Next',fn(n+1),True)
        else:band(888,57,98,40,'Notes','notes',True)
    def weekstart(value):return value-d((value.weekday()-first)%7)
    def weekno(value):return (value-start).days//7+1
    def dates(m):
        zero=weekstart(dt.date(YEAR,m,1))
        for i in range(42):
            value=zero+d(i)
            if value.month==m and value.year==YEAR:yield value,i%7,i//7

    begin('index','2027 at a glance','index')
    label(36,83,'The weekly planner',47,SERIF)
    label(40,111,variant.title()+' start   /   Tap a month for its calendar or a date for its week.',16,SANS,muted)
    for m in range(1,13):
        x=36+241*((m-1)%4);y=135+185*((m-1)//4)
        box(x,y,229,174,WHITE,11)
        box(x,y,229,35,soft,9)
        box(x,y+21,229,14,soft)
        label(x+12,y+24,month(m),19,SERIF)
        label(x+213,y+23,f'{m:02d}',11,BOLD,mid,'right')
        link(x,y,229,35,key(m))
        for i in range(7):
            label(x+24+30*i,y+52,DAYS[(first+i)%7][:2].upper(),9,BOLD,muted,'center')
        for val,col,row in dates(m):
            cx=x+24+30*col;cy=y+69+18.4*row
            label(cx,cy,val.day,12,BOLD if val.weekday()>=5 else SANS,mid if val.weekday()>=5 else ink,'center')
            link(cx-15,cy-13,30,18.3,week(weekno(val)))
    c.showPage()
    for m in range(1,13):
        begin(key(m),month(m),m)
        label(36,92,month(m),51,SERIF)
        label(366,87,'Tap a date to plan that week.',17,ITALIC,muted)
        nav(m,12,key)
        for col in range(7):
            x=36+136*col; day=(col+first)%7
            box(x,124,132,34,soft if day<5 else rest,7)
            label(x+66,146,DAYS[day],14,BOLD,ink,'center')
        cells=list(dates(m));rows=cells[-1][2]+1
        height=414/rows
        for val,col,row in cells:
            x=36+136*col;y=162+row*height
            box(x,y,132,height-4,WHITE if val.weekday()<5 else '#F6F0E2',7)
            label(x+12,y+26,val.day,20,SERIF)
            if col==0 or val.day==1:label(x+120,y+23,'W '+str(weekno(val)).zfill(2),10,BOLD,muted,'right')
            link(x,y,132,height-4,week(weekno(val)))
        for i,s in enumerate(['Main focus','Key dates','For next month']):
            xx=37+321*i
            label(xx,603,s,18,ITALIC,mid)
            for yy in (627,651,675):line(xx,yy,xx+303,yy)
        c.showPage()
    for n in range(1,count+1):
        monday=start+d(7*(n-1))
        end=monday+d(6)
        left=max(monday,JAN);right=min(end,DEC)
        title=month(left.month)[:3]+' '+str(left.day)+' - '+('' if left.month==right.month else month(right.month)[:3]+' ')+str(right.day)
        if left==right:title=month(left.month)+' '+str(left.day)
        begin(week(n),'Week '+str(n).zfill(2)+' / '+title)
        label(36,90,'Week '+str(n).zfill(2),49,SERIF)
        label(242,86,title,25,ITALIC,mid)
        nav(n,count,week)
        for i in range(8):
            x=36+480*(i//4);y=122+142*(i%4);value=monday+d(i)
            unused=i==7 or value.year!=YEAR
            box(x,y,469,134,soft if i==7 else (rest if unused or value.weekday()>=5 else WHITE),10)
            if unused:
                label(x+17,y+28,'Notes & next steps' if i==7 else ('Looking ahead' if value.year>YEAR else 'Before January')+'   /   '+DAYS[value.weekday()],18,ITALIC,mid)
            else:
                label(x+17,y+28,DAYS[value.weekday()],19,SERIF)
                label(x+450,y+27,month(value.month)[:3].upper()+'  '+str(value.day).zfill(2),13,BOLD,mid,'right')
                link(x,y,469,37,key(value.month))
            for yy in (56,80,104):line(x+17,y+yy,x+452,y+yy,fog if i==7 else LINE)
        c.showPage()
    begin('notes','Notes',13)
    label(36,92,'Notes',51,SERIF)
    label(974,86,'An open page for the things in between.',19,ITALIC,mid,'right')
    box(36,122,949,560,WHITE,10)
    for row in range(24):
        for col in range(42):disk(59+22*col,146+22*row,.95,'#CDD4CE')
    c.showPage();c.save()

if __name__=='__main__':
    out=Path(sys.argv[1])
    out.mkdir(parents=True,exist_ok=True)
    for first in THEMES:build(out,first)
