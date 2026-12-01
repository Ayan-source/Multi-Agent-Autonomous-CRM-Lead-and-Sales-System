"""Render a contact sheet from the same shape geometry, not a PowerPoint screenshot.

Pillow is optional and already available in the authoring environment. Office review
still matters because its font layout may differ from this schematic preview.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import json

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'docs'/'deliverables'
PPI=96
slides=json.loads((OUT/'slide-layout.json').read_text(encoding='utf-8'))
font_path=Path('C:/Windows/Fonts/calibri.ttf')
if not font_path.exists():font_path=Path('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')
def font(points):return ImageFont.truetype(str(font_path),round(points*PPI/72))
thumbnails=[]
overflow=[]
for slide in slides:
    page=Image.new('RGB',(1280,720),'#'+slide['background']);draw=ImageDraw.Draw(page)
    for shape in slide['shapes']:
        x,y,w,h=[shape[key]*PPI for key in ['x','y','w','h']]
        if shape['fill']:draw.rounded_rectangle((x,y,x+w,y+h),radius=12,fill='#'+shape['fill'])
        if not shape['text']:continue
        face=font(shape['font']);left=x+(12 if shape['fill'] else 0);top=y+(9 if shape['fill'] else 0)
        limit=w-(24 if shape['fill'] else 0)
        lines=[]
        for paragraph in shape['text'].split('\n'):
            current=''
            for word in paragraph.split():
                trial=(current+' '+word).strip()
                if draw.textlength(trial,font=face)>limit and current:lines.append(current);current=word
                else:current=trial
            lines.append(current)
        line_height=shape['font']*PPI/72*1.12
        if len(lines)*line_height>h+3:overflow.append({'slide':slide['slide'],'text':shape['text'],'lines':len(lines),'height':h,'estimatedTextHeight':len(lines)*line_height})
        for line in lines:draw.text((left,top),line,font=face,fill='#'+shape['color']);top+=line_height
    page.thumbnail((640,360))
    thumbnails.append(page)
columns=3;rows=(len(thumbnails)+columns-1)//columns
sheet=Image.new('RGB',(columns*660+20,rows*400+20),'#e4e8f0');pen=ImageDraw.Draw(sheet)
for i,page in enumerate(thumbnails):
    x=20+(i%columns)*660;y=20+(i//columns)*400
    sheet.paste(page,(x,y));pen.text((x,y+365),f'{i+1:02d}',font=font(12),fill='#102f62')
sheet.save(OUT/'presentation-overview.png')
(OUT/'preview-check.json').write_text(json.dumps({'schematicNotOfficeRender':True,'slides':len(slides),'estimatedOverflow':overflow},indent=2)+'\n',encoding='utf-8')
print(json.dumps({'slides':len(slides),'estimatedOverflow':overflow,'preview':'docs/deliverables/presentation-overview.png'}))
