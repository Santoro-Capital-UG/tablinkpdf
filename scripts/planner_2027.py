"""Generate two original, undated-by-build-time PDF inputs for the public TabLinkPDF example."""
import calendar
import datetime as dt
import json
import sys
from pathlib import Path
from reportlab import rl_config
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor

rl_config.useA85 = 0
W, H = 792, 612
paper, ink, muted, linecol = '#FFFEFB', '#2D322D', '#635F56', '#DEDCD0'
evergreen, clay, olive, blue = '#355A4A', '#9A4935', '#796128', '#365865'
season = [evergreen, evergreen, evergreen, olive, olive, olive, clay, clay, clay, blue, blue, blue]
pastels = ['#E6EFE8'] * 3 + ['#F6EED8'] * 3 + ['#F9E6DE'] * 3 + ['#E4EEF0'] * 3
roman, italic, sans, bold = 'Times-Roman', 'Times-Italic', 'Helvetica', 'Helvetica-Bold'
directory = Path(sys.argv[1])
directory.mkdir(parents=True, exist_ok=True)
year = 2027
month_pages = []
cur = 3
for month in range(1, 13):
    month_pages.append(cur)
    cur += 1 + calendar.monthrange(year, month)[1]
assert cur == 380
extras = ['Goals', 'Budget', 'Habits', 'Projects', 'Lined notes', 'Dot grid']
layout = dict(months=month_pages, shortcuts=[], bonus=extras)

def box(x, y, w, h, color, radius=0):
    c.setFillColor(HexColor(color))
    c.roundRect(x, H-y-h, w, h, radius, stroke=0, fill=1)

def rule(x1, y1, x2, y2, color=linecol, width=0.55):
    c.setStrokeColor(HexColor(color))
    c.setLineWidth(width)
    c.line(x1, H-y1, x2, H-y2)

def label(x, y, text, size=10, font=sans, color=ink, align='left'):
    c.setFillColor(HexColor(color))
    c.setFont(font, size)
    {'left': c.drawString, 'center': c.drawCentredString, 'right': c.drawRightString}[align](x, H-y, text)

def marker(x, y, r, color):
    c.setFillColor(HexColor(color))
    c.circle(x, H-y, r, stroke=0, fill=1)

def sprig(x, y, length, angle, color):
    c.saveState()
    c.translate(x,H-y)
    c.rotate(angle)
    c.setLineWidth(1.25)
    c.setStrokeColor(HexColor(color))
    c.line(0,0,0,length)
    for i in range(1,8):
        d = (1 - 0.035*i) * length * .24
        c.saveState()
        c.translate(0, length*i/9)
        c.rotate((48-i) * (-1 if i%2 else 1))
        p=c.beginPath()
        p.moveTo(0,0)
        p.curveTo(-d*.30,d*.26,-d*.13,d*.82,0,d)
        p.curveTo(d*.21,d*.69,d*.21,d*.27,0,0)
        c.setFillColor(HexColor(color))
        c.drawPath(p,stroke=0,fill=1)
        c.restoreState()
    c.restoreState()

def open_sheet(n, month=None):
    box(0,0,W,H,paper)
    box(0,0,11,H,'#F1EEE5')
    rule(21,0,21,H,'#E7E1D2',.7)
    for i in range(12):
        selected = i+1 == month
        x = 716 if selected else 724
        y = 42+i*44
        box(x,y,784-x,41,season[i] if selected else pastels[i],6)
        label(754,y+24,calendar.month_abbr[i+1].upper(),10,bold,paper if selected else season[i],'center')
    if n != 1:
        if n != 2:
            box(48,26,98,40,'#EDF1E9',6)
            label(97,51,'Year index',11,bold,evergreen,'center')
        rule(48,565,705,565)
        label(48,584,'TabLinkPDF.com',9,bold,evergreen)
        label(132,584,'2027 planner',9,sans,muted)
        label(705,584,f'{n}  /  385',9,sans,muted,'right')

def heading(name, right, color):
    label(164,55,name,27,roman)
    label(705,52,right,12,italic,color,'right')
    rule(48,81,705,81,color,.9)

def cover():
    open_sheet(1)
    box(37,20,665,570,'#F1F1E8')
    box(47,30,645,550,'#FAF8EF')
    box(421,30,271,550,'#DEE8DB')
    marker(553,177,93,'#E5B588')
    box(421,177,271,403,'#DEE8DB')
    sprig(551,581,365,-12,evergreen)
    sprig(539,580,314,17,'#65876D')
    sprig(549,580,244,-28,'#87966A')
    sprig(540,580,210,29,'#4A6043')
    label(78,93,'TabLinkPDF',16,bold,evergreen)
    rule(78,118,365,118,'#B2B99C')
    label(73,245,'2027',107,roman,evergreen)
    label(78,298,'Daily planner',38,italic,ink)
    label(79,356,'Twelve months. A page for every day.',13,sans,muted)
    label(79,383,'Tap a month, then a date to start writing.',12,sans,muted)
    box(78,414,169,50,evergreen,7)
    label(162,445,'Open year index',14,bold,paper,'center')
    label(79,532,'Linked in the browser with TabLinkPDF.com',10,sans,muted)
    layout['shortcuts'].append([1,2,78,414,169,50,'Year index'])
    c.showPage()

def index():
    open_sheet(2)
    label(48,59,'2027',39,roman,evergreen)
    label(150,55,'Year at a glance',22,italic)
    label(705,52,'Select a month or notebook',11,sans,muted,'right')
    for i,m in enumerate(range(1,13)):
        x=48+(i%4)*166
        y=82+(i//4)*134
        rule(x,y,x+153,y,season[i],1.3)
        label(x+3,y+20,calendar.month_name[m],16,roman,season[i])
        label(x+149,y+19,f'{m:02}',9,bold,season[i],'right')
        for d,day in enumerate('MTWTFSS'):
            label(x+11+21.7*d,y+35,day,8,bold,muted,'center')
        for j,week in enumerate(calendar.monthcalendar(2027,m)):
            for d,num in enumerate(week):
                if num:
                    label(x+11+21.7*d,y+50+12.6*j,str(num),9,sans,season[i] if d>=5 else ink,'center')
        layout['shortcuts'].append([2,month_pages[i],x,y,153,129,calendar.month_name[m]])
    for i,title in enumerate(extras):
        x=48+111*i
        box(x,500,102,43,'#F1EEE5',6)
        label(x+51,526,title,11,bold,evergreen,'center')
        layout['shortcuts'].append([2,380+i,x,500,102,43,title])
    c.showPage()

def monthly(n,m):
    color=season[m-1]
    open_sheet(n,m)
    heading(calendar.month_name[m]+' 2027','Tap a date to open its daily page',color)
    weeks=calendar.monthcalendar(year,m)
    rows=max(5,len(weeks))
    height=420/rows
    for d,day in enumerate(calendar.day_name):
        x=54+93*d
        label(x+46.5,109,day,11,bold,color if d>4 else muted,'center')
        if d>4:
            box(x,122,93,420,'#FAF8F3')
        for j in range(rows):
            y=122+j*height
            value=weeks[j][d] if j<len(weeks) else 0
            if value:
                label(x+9,y+19,str(value),12,bold,color)
            else:
                box(x,y,93,height,'#F3F2EC')
        rule(x,122,x,542)
    rule(705,122,705,542)
    for row in range(rows+1):
        rule(54,122+height*row,705,122+height*row)
    c.showPage()

def daily(n,m,d):
    open_sheet(n,m)
    date=dt.date(year,m,d)
    color=season[m-1]
    heading(date.strftime('%A, %B ')+str(d),f'Week {date.isocalendar()[1]}    /    Day {date.timetuple().tm_yday} of 365',color)
    label(48,110,'Schedule',18,roman,color)
    label(385,110,'Three priorities',18,roman,color)
    for i in range(14):
        y=137+30*i
        label(48,y,f'{i+7:02}:00',9,sans,muted)
        rule(86,y+7,349,y+7)
    for i in range(3):
        y=139+30*i
        label(387,y,str(i+1),11,bold,color)
        rule(409,y+6,705,y+6)
    label(385,247,'To do',18,roman,color)
    for i in range(5):
        y=272+29*i
        c.setStrokeColor(HexColor(color))
        c.rect(386,H-y-3,11,11,fill=0)
        rule(409,y+7,705,y+7)
    box(382,420,323,121,pastels[m-1],8)
    label(398,445,'A thought for tomorrow',16,italic,color)
    for y in [473,501,529]:
        rule(398,y,688,y,'#B3BBAD',.5)
    c.showPage()

def notebook(n,i):
    open_sheet(n)
    heading(extras[i],'Notebook  /  '+str(i+1)+' of 6',evergreen)
    if i == 0:
        for j,title in enumerate(['What matters this year','First steps','People to involve','How I will know']):
            x,y = 48+339*(j%2),100+230*(j//2)
            label(x,y+21,title,17,roman,evergreen)
            for k in range(6):
                rule(x,y+50+30*k,x+317,y+50+30*k)
    elif i in (1,3):
        columns = [(48,'Month'),(189,'Planned'),(340,'Actual'),(486,'Notes')] if i == 1 else [(48,'Project'),(244,'Next step'),(482,'Due'),(587,'Status')]
        for x,title in columns:
            label(x,119,title,12,bold,evergreen)
            if x>48: rule(x-10,98,x-10,537)
        for j in range(13):
            y=129+j*34
            rule(48,y,705,y)
            if j<12 and i==1:
                label(48,y+21,calendar.month_name[j+1],11,sans)
    elif i == 2:
        label(48,117,'Month',12,bold,evergreen)
        rule(100,119,330,119)
        label(705,117,'Mark each day you complete a habit.',11,italic,muted,'right')
        for k in range(31):
            x=178+k*17
            if (k//7)%2==0:
                box(x,150,17,377,'#EFF3EC')
            label(x+8.5,145,str(k+1),8,sans,muted,'center')
            rule(x,150,x,527)
        for k in range(14):
            rule(48,150+k*29,705,150+k*29)
        rule(705,150,705,527)
    elif i == 4:
        for k in range(16):
            rule(48,116+k*28,705,116+k*28)
    else:
        for k in range(24):
            for j in range(37):
                marker(52+j*18,110+k*18,.8,'#B7BAAA')
    c.showPage()

for start,end,name in [(1,6,'part-a'),(7,12,'part-b')]:
    c=Canvas(str(directory/(name+'.pdf')),pagesize=(W,H),pageCompression=1,invariant=1)
    if start==1:
        cover()
        index()
    for m in range(start,end+1):
        p=month_pages[m-1]
        monthly(p,m)
        for d in range(1,calendar.monthrange(year,m)[1]+1):
            daily(p+d,m,d)
    if end==12:
        for i in range(6):
            notebook(380+i,i)
    c.save()
(directory/'layout.json').write_text(json.dumps(layout))
