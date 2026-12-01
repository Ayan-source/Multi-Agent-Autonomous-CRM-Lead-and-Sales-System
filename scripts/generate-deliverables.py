"""Build editable Office deliverables using Python's standard library only.

Sources: docs/PROJECT_REPORT.md and docs/deliverables/slides.json.
No network, provider credentials, Office installation or extra packages required.
"""
from pathlib import Path
from xml.sax.saxutils import escape
from zipfile import ZipFile, ZIP_DEFLATED
import json
import re

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'docs' / 'deliverables'
OUT.mkdir(parents=True, exist_ok=True)
CT = 'http://schemas.openxmlformats.org/package/2006/content-types'
REL = 'http://schemas.openxmlformats.org/package/2006/relationships'
OFF = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
A = 'http://schemas.openxmlformats.org/drawingml/2006/main'
P = 'http://schemas.openxmlformats.org/presentationml/2006/main'
DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'

def save_zip(path, parts):
    with ZipFile(path, 'w', ZIP_DEFLATED) as package:
        for name, content in parts.items():
            package.writestr(name, DECL + content)

def relationships(entries):
    return f'<Relationships xmlns="{REL}">' + ''.join(f'<Relationship Id="rId{i}" Type="{kind if kind.startswith("http") else OFF+kind}" Target="{escape(target)}"/>' for i, (kind, target) in enumerate(entries, 1)) + '</Relationships>'

def content_types(overrides):
    return f'<Types xmlns="{CT}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' + ''.join(f'<Override PartName="/{name}" ContentType="{kind}"/>' for name, kind in overrides.items()) + '</Types>'

def core(title):
    return '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + escape(title) + '</dc:title><dc:creator>SalesGenie AI project</dc:creator><dc:description>Local prototype. Simulated outreach. Pending human evaluation is disclosed.</dc:description><dcterms:created xsi:type="dcterms:W3CDTF">2026-12-01T00:00:00Z</dcterms:created></cp:coreProperties>'

def plain(text):
    text = re.sub(r'\[([^\]]+)\]\(([^)]+)\)', r'\1 (\2)', text)
    return text.replace('**', '').replace('`', '')

def paragraph(text='', style='Normal', page_break=False):
    properties = f'<w:pStyle w:val="{style}"/>' + ('<w:pageBreakBefore/>' if page_break else '')
    return f'<w:p><w:pPr>{properties}</w:pPr><w:r><w:t xml:space="preserve">{escape(plain(text))}</w:t></w:r></w:p>'

def table(rows):
    columns = len(rows[0])
    widths = [9360 // columns] * columns
    parts = ['<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="DDE3ED"/><w:bottom w:val="single" w:sz="4" w:color="DDE3ED"/><w:insideH w:val="single" w:sz="4" w:color="DDE3ED"/></w:tblBorders><w:tblCellMar><w:top w:w="110" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="110" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>']
    parts += [f'<w:gridCol w:w="{width}"/>' for width in widths]
    parts.append('</w:tblGrid>')
    for index, row in enumerate(rows):
        parts.append('<w:tr>' + ('<w:trPr><w:tblHeader/></w:trPr>' if index == 0 else ''))
        for column, cell in enumerate(row):
            props = f'<w:tcW w:w="{widths[column]}" w:type="dxa"/>' + ('<w:shd w:fill="EDF1FA"/>' if index == 0 else '')
            parts.append(f'<w:tc><w:tcPr>{props}</w:tcPr>{paragraph(cell, "TableText")}</w:tc>')
        parts.append('</w:tr>')
    return ''.join(parts) + '</w:tbl>'

def make_report():
    lines = (ROOT / 'docs' / 'PROJECT_REPORT.md').read_text(encoding='utf-8').splitlines()
    body = [paragraph('SALESGENIE AI', 'Title'), paragraph('Multi-Agent CRM Lead and Sales Workflow', 'Subtitle'), paragraph('Implementation and evaluation report', 'Subtitle'), paragraph('1 December 2026'), paragraph('Local prototype · Simulated outreach'), paragraph('Real dataset results, human draft ratings, browser acceptance and live-provider measurements remain pending.', 'Notice'), paragraph('Report', 'Heading1', True)]
    i = 1
    code = False
    while i < len(lines):
        line = lines[i]
        if line.startswith('```'):
            code = not code
            i += 1
            continue
        if code:
            body.append(paragraph(line, 'Code'))
        elif line.startswith('|'):
            rows = []
            while i < len(lines) and lines[i].startswith('|'):
                cells = [cell.strip() for cell in lines[i].strip().strip('|').split('|')]
                if not all(re.fullmatch(r'[:\- ]+', cell) for cell in cells):
                    rows.append(cells)
                i += 1
            body.append(table(rows))
            continue
        elif line.startswith('## '):
            body.append(paragraph(line[3:], 'Heading1'))
        elif line.startswith('### '):
            body.append(paragraph(line[4:], 'Heading2'))
        elif line.strip():
            body.append(paragraph(line))
        i += 1
    body.append('<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1440" w:bottom="1080" w:left="1440" w:header="500" w:footer="500"/></w:sectPr>')
    styles = f'<w:styles xmlns:w="{W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/><w:color w:val="253044"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'
    for name, size, color, before, after in [('Normal',22,'253044',0,140),('Title',68,'102F62',0,300),('Subtitle',32,'334DDD',0,240),('Heading1',32,'102F62',320,160),('Heading2',26,'334DDD',240,120),('TableText',19,'253044',0,70),('Code',17,'253044',0,30),('Notice',22,'626977',180,180)]:
        keep = '<w:keepNext/>' if name in ['Heading1','Heading2','Title','Subtitle'] else ''
        outline = f'<w:outlineLvl w:val="{0 if name == "Heading1" else 1}"/>' if name.startswith('Heading') else ''
        font = '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>' if name == 'Code' else ''
        styles += f'<w:style w:type="paragraph" w:styleId="{name}"><w:name w:val="{name}"/><w:pPr>{keep}{outline}<w:spacing w:before="{before}" w:after="{after}"/></w:pPr><w:rPr>{font}<w:sz w:val="{size}"/><w:color w:val="{color}"/></w:rPr></w:style>'
    styles += '</w:styles>'
    parts = {
        '_rels/.rels': relationships([('officeDocument','word/document.xml'),('http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties','docProps/core.xml')]),
        'word/document.xml': f'<w:document xmlns:w="{W}" xmlns:r="{OFF[:-1]}"><w:body>{"".join(body)}</w:body></w:document>',
        'word/styles.xml': styles,
        'word/_rels/document.xml.rels': relationships([('styles','styles.xml'),('footer','footer1.xml')]),
        'word/footer1.xml': f'<w:ftr xmlns:w="{W}"><w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:rPr><w:sz w:val="18"/><w:color w:val="626977"/></w:rPr><w:t>SalesGenie AI  /  </w:t></w:r><w:fldSimple w:instr="PAGE"/></w:p></w:ftr>',
        'docProps/core.xml': core('SalesGenie AI — Project Report'),
    }
    overrides = {'word/document.xml':'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml','word/styles.xml':'application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml','word/footer1.xml':'application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml','docProps/core.xml':'application/vnd.openxmlformats-package.core-properties+xml'}
    parts['[Content_Types].xml'] = content_types(overrides)
    save_zip(OUT / 'SalesGenie-Project-Report.docx', parts)

EMU = 914400
SW, SH = 12192000, 6858000
GEOMETRY = []

def shape(index, x, y, width, height, text='', font=20, color='253044', fill=None, rounded=False):
    assert x >= 0 and y >= 0 and x + width <= 13.334 and y + height <= 7.5, (index,x,y,width,height)
    GEOMETRY.append({'x':x,'y':y,'w':width,'h':height,'text':text,'font':font,'color':color,'fill':fill})
    fill_xml = f'<a:solidFill><a:srgbClr val="{fill}"/></a:solidFill>' if fill else '<a:noFill/>'
    paragraphs = ''.join(f'<a:p><a:pPr><a:lnSpc><a:spcPct val="112000"/></a:lnSpc></a:pPr><a:r><a:rPr lang="en-US" sz="{int(font*100)}"><a:solidFill><a:srgbClr val="{color}"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>{escape(line)}</a:t></a:r><a:endParaRPr lang="en-US" sz="{int(font*100)}"/></a:p>' for line in text.split('\n'))
    return f'<p:sp><p:nvSpPr><p:cNvPr id="{index}" name="Text {index}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="{round(x*EMU)}" y="{round(y*EMU)}"/><a:ext cx="{round(width*EMU)}" cy="{round(height*EMU)}"/></a:xfrm><a:prstGeom prst="{"roundRect" if rounded else "rect"}"><a:avLst/></a:prstGeom>{fill_xml}<a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="{int(.13*EMU) if fill else 0}" rIns="{int(.13*EMU) if fill else 0}" tIns="{int(.10*EMU) if fill else 0}" bIns="0"/><a:lstStyle/>{paragraphs}</p:txBody></p:sp>'

GROUP = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
COLOR_MAP = '<p:clrMap accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" bg1="lt1" bg2="lt2" folHlink="folHlink" hlink="hlink" tx1="dk1" tx2="dk2"/>'

def theme():
    colors = ''.join(f'<a:{name}><a:srgbClr val="{value}"/></a:{name}>' for name,value in [('dk1','102F62'),('lt1','FFFFFF'),('dk2','253044'),('lt2','F5F6F8'),('accent1','334DDD'),('accent2','626977'),('accent3','286045'),('accent4','845114'),('accent5','B0BCFF'),('accent6','D7DBE2'),('hlink','334DDD'),('folHlink','334DDD')])
    return f'<a:theme xmlns:a="{A}" name="SalesGenie"><a:themeElements><a:clrScheme name="Studio">{colors}</a:clrScheme><a:fontScheme name="Studio"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Studio"><a:fillStyleLst>' + '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'*3 + '</a:fillStyleLst><a:lnStyleLst>' + '<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>'*3 + '</a:lnStyleLst><a:effectStyleLst>' + '<a:effectStyle><a:effectLst/></a:effectStyle>'*3 + '</a:effectStyleLst><a:bgFillStyleLst>' + '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'*3 + '</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>'

def make_slides():
    slides = json.loads((OUT / 'slides.json').read_text(encoding='utf-8'))
    parts = {'_rels/.rels':relationships([('officeDocument','ppt/presentation.xml'),('http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties','docProps/core.xml')]),'docProps/core.xml':core('SalesGenie AI — Project Presentation')}
    overrides = {'ppt/presentation.xml':'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml','ppt/slideMasters/slideMaster1.xml':'application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml','ppt/slideLayouts/slideLayout1.xml':'application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml','ppt/theme/theme1.xml':'application/vnd.openxmlformats-officedocument.theme+xml','ppt/notesMasters/notesMaster1.xml':'application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml','docProps/core.xml':'application/vnd.openxmlformats-package.core-properties+xml'}
    relationships_list = [('slideMaster','slideMasters/slideMaster1.xml'),('notesMaster','notesMasters/notesMaster1.xml')]
    ids = []
    geometries = []
    for number, slide in enumerate(slides,1):
        GEOMETRY.clear()
        cover = slide.get('kind') == 'cover'
        bg = '102F62' if cover else 'FFFFFF'
        ink = 'F8FAFF' if cover else '102F62'
        soft = 'C6D4EE' if cover else '626977'
        shapes = [shape(2,.65,.45,11.7,.3,slide['eyebrow'],12,soft),shape(3,.65,1.12,11.8,1.45,slide['title'],66 if cover else 42,ink)]
        kind = slide.get('kind','body')
        if cover:
            shapes.append(shape(4,.65,2.9,11.7,.9,slide.get('subtitle',''),29,'C6D4EE'))
            for i,text in enumerate(slide['body']):shapes.append(shape(5+i,.65,5.05+i*.57,11.7,.52,text,20,'F8FAFF'))
        elif kind == 'flow':
            for i,text in enumerate(slide['body']):
                y=2.8+i*.7
                shapes += [shape(10+i*2,.7,y,.5,.47,str(i+1),16,'FFFFFF','334DDD',True),shape(11+i*2,1.5,y+.02,10.8,.5,text,23,'253044')]
        elif kind == 'architecture':
            for i,text in enumerate(slide['body']):
                title, detail = text.split(' / ',1)
                x=.65+i*4.1
                shapes += [shape(10+i*3,x,2.9,3.8,2.95,'',20,fill='F1F4FA',rounded=True),shape(11+i*3,x+.25,3.2,3.25,1.2,title,27,'102F62'),shape(12+i*3,x+.25,4.7,3.25,.9,detail,19,'626977')]
        elif kind == 'agents':
            for i,text in enumerate(slide['body']):
                title, detail=text.split(' / ',1)
                x=.65+(i%2)*6.1;y=2.8+(i//2)*1.12
                shapes += [shape(10+i*2,x,y,5.7,.43,title,24,'102F62'),shape(11+i*2,x,y+.5,5.7,.45,detail,18,'626977')]
        elif kind == 'weights':
            for i,text in enumerate(slide['body']):
                label,value=text.split(' / ');y=2.8+i*.8
                shapes += [shape(10+i*3,.65,y,3.2,.5,label,23,'253044'),shape(11+i*3,4.2,y+.06,int(value)/35*6.8,.3,'',fill='334DDD'),shape(12+i*3,11.4,y,.8,.5,value,23,'102F62')]
        elif kind == 'evidence':
            for i,text in enumerate(slide['body']):
                value,label=text.split(' / ',1);x=.65+(i%2)*6.1;y=2.8+(i//2)*1.7
                shapes += [shape(10+i*2,x,y,5.7,.83,value,48 if value!='Pending' else 36,'334DDD'),shape(11+i*2,x,y+.9,5.7,.6,label,19,'626977')]
        else:
            for i,text in enumerate(slide['body']):
                y=2.9+i*.86
                shapes += [shape(10+i*2,.7,y+.1,.045,.38,'',fill='334DDD'),shape(11+i*2,1.0,y,11.3,.76,text,21,'253044')]
        shapes += [shape(90,.65,7.03,9.8,.25,'SALESGENIE AI  /  LOCAL PROTOTYPE · SIMULATED OUTREACH',10,soft),shape(91,11.9,7.03,.75,.25,f'{number:02d} / {len(slides):02d}',10,soft)]
        name=f'ppt/slides/slide{number}.xml'
        parts[name]=f'<p:sld xmlns:p="{P}" xmlns:a="{A}" xmlns:r="{OFF[:-1]}"><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="{bg}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>{GROUP}{"".join(shapes)}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>'
        parts[f'ppt/slides/_rels/slide{number}.xml.rels']=relationships([('slideLayout','../slideLayouts/slideLayout1.xml'),('notesSlide',f'../notesSlides/notesSlide{number}.xml')])
        notes=f'<p:sp><p:nvSpPr><p:cNvPr id="2" name="Presenter notes"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>{escape(slide["notes"])}</a:t></a:r></a:p></p:txBody></p:sp>'
        note_name=f'ppt/notesSlides/notesSlide{number}.xml'
        parts[note_name]=f'<p:notes xmlns:p="{P}" xmlns:a="{A}"><p:cSld><p:spTree>{GROUP}{notes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>'
        parts[f'ppt/notesSlides/_rels/notesSlide{number}.xml.rels']=relationships([('notesMaster','../notesMasters/notesMaster1.xml'),('slide',f'../slides/slide{number}.xml')])
        overrides[name]='application/vnd.openxmlformats-officedocument.presentationml.slide+xml'
        overrides[note_name]='application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml'
        relationships_list.append(('slide',f'slides/slide{number}.xml'))
        ids.append(f'<p:sldId id="{255+number}" r:id="rId{number+2}"/>')
        geometries.append({'slide':number,'background':bg,'shapes':GEOMETRY.copy()})
    parts['ppt/presentation.xml']=f'<p:presentation xmlns:p="{P}" xmlns:a="{A}" xmlns:r="{OFF[:-1]}"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst><p:sldIdLst>{"".join(ids)}</p:sldIdLst><p:sldSz cx="{SW}" cy="{SH}" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle/></p:presentation>'
    parts['ppt/_rels/presentation.xml.rels']=relationships(relationships_list)
    parts['ppt/slideMasters/slideMaster1.xml']=f'<p:sldMaster xmlns:p="{P}" xmlns:a="{A}" xmlns:r="{OFF[:-1]}"><p:cSld name="Studio"><p:spTree>{GROUP}</p:spTree></p:cSld>{COLOR_MAP}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>'
    parts['ppt/slideMasters/_rels/slideMaster1.xml.rels']=relationships([('slideLayout','../slideLayouts/slideLayout1.xml'),('theme','../theme/theme1.xml')])
    parts['ppt/slideLayouts/slideLayout1.xml']=f'<p:sldLayout xmlns:p="{P}" xmlns:a="{A}" type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>{GROUP}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>'
    parts['ppt/slideLayouts/_rels/slideLayout1.xml.rels']=relationships([('slideMaster','../slideMasters/slideMaster1.xml')])
    parts['ppt/notesMasters/notesMaster1.xml']=f'<p:notesMaster xmlns:p="{P}" xmlns:a="{A}"><p:cSld><p:spTree>{GROUP}</p:spTree></p:cSld>{COLOR_MAP}<p:notesStyle/></p:notesMaster>'
    parts['ppt/notesMasters/_rels/notesMaster1.xml.rels']=relationships([('theme','../theme/theme1.xml')])
    parts['ppt/theme/theme1.xml']=theme()
    parts['[Content_Types].xml']=content_types(overrides)
    save_zip(OUT/'SalesGenie-Presentation.pptx',parts)
    (OUT/'slide-layout.json').write_text(json.dumps(geometries,indent=2),encoding='utf-8')
    notes='\n\n'.join(f'## {i}. {slide["title"]}\n\n{slide["notes"]}' for i,slide in enumerate(slides,1))
    (OUT/'PRESENTER_NOTES.md').write_text('# SalesGenie presentation notes\n\n'+notes+'\n',encoding='utf-8')
    return len(slides)

if __name__=='__main__':
    make_report()
    count=make_slides()
    print(json.dumps({'report':'docs/deliverables/SalesGenie-Project-Report.docx','presentation':'docs/deliverables/SalesGenie-Presentation.pptx','slides':count,'providerCalls':0,'officeRendering':'pending user review'}))
