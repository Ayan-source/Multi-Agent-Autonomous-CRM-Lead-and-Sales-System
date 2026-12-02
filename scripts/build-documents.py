"""Professional report and presentation generation using maintained Office libraries.

Install requirements-documents.txt. Outputs are editable DOCX/PPTX plus PDFs.
ReportLab exports the PDFs from the shared content/layout; PDF rasterization and
native desktop Office opening are separate verification steps.
"""
from pathlib import Path
import reportlab
from html import escape
import json
import re
import textwrap
from docx import Document
from docx.shared import Inches as DInches, Pt as DPt, RGBColor as DColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE, MSO_CONNECTOR
from pptx.enum.text import MSO_ANCHOR
from reportlab.platypus import BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, PageBreak, Table, TableStyle, Image as PDFImage, Preformatted
from reportlab.platypus.tableofcontents import TableOfContents
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from PIL import Image, ImageDraw, ImageFont

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'docs'/'deliverables'
ASSETS=OUT/'assets'
NAVY='142D4E';BLUE='3155D9';INK='243348';MUTED='526175';PALE='EEF2F8';LINE='D7DFEA';WHITE='FFFFFF'
TITLE='SalesGenie AI'
SUBTITLE='Multi-Agent Autonomous CRM Lead and Sales System'
GEOMETRY=[]


def pick_font(serif=False,bold=False):
    candidates=([f'C:/Windows/Fonts/times{"bd" if bold else ""}.ttf',f'/usr/share/fonts/truetype/liberation2/LiberationSerif-{"Bold" if bold else "Regular"}.ttf'] if serif else [f'C:/Windows/Fonts/calibri{"b" if bold else ""}.ttf',f'/usr/share/fonts/truetype/dejavu/DejaVuSans{"-Bold" if bold else ""}.ttf'])
    for item in candidates:
        if Path(item).exists():return item
    return str(Path(reportlab.__file__).parent/'fonts'/('VeraBd.ttf' if bold else 'Vera.ttf'))


def diagram(name,labels,footer):
    canvas=Image.new('RGB',(2200,900),'white');d=ImageDraw.Draw(canvas)
    regular=ImageFont.truetype(pick_font(),31);large=ImageFont.truetype(pick_font(bold=True),36)
    if name=='architecture':
        data=[('BROWSER',['React + TypeScript','Profiles, leads and reviews']),('API & SERVICES',['Express / controllers / services','Authentication and validation']),('AGENT WORKFLOW',['LangGraph + bounded tools','Review pauses and durable resume']),('PERSISTENCE',['PostgreSQL + Prisma + pgvector','CRM, checkpoints and passages'])]
        positions=[(50,100,1000,310),(1190,100,2140,310),(1190,440,2140,650),(50,440,1000,650)]
        for (title,lines),(x,y,x2,y2) in zip(data,positions):
            d.rounded_rectangle((x,y,x2,y2),radius=20,fill='#'+PALE)
            d.text((x+35,y+27),title,font=large,fill='#'+NAVY)
            for j,line in enumerate(lines):d.text((x+35,y+95+j*47),line,font=regular,fill='#'+INK)
        for x1,y1,x2,y2 in [(1000,205,1190,205),(1660,310,1660,440),(1190,545,1000,545)]:
            d.line((x1,y1,x2,y2),fill='#'+BLUE,width=6)
            if x1!=x2:
                sign=1 if x2>x1 else -1;d.polygon([(x2,y2),(x2-sign*18,y2-10),(x2-sign*18,y2+10)],fill='#'+BLUE)
            else:d.polygon([(x2,y2),(x2-10,y2-18),(x2+10,y2-18)],fill='#'+BLUE)
        d.text((70,715),'EXTERNAL ADAPTERS  Hunter: discovery / contacts / verification   |   Groq: structured generation',font=regular,fill='#'+MUTED)
    elif name=='data-model':
        groups=[('User / session','Private ownership and access'),('Business profile / ICP','Versioned customer criteria'),('Lead / company','Stored contact evidence'),('Qualification / review','Fit snapshot and decision'),('Document / chunk / vector','Product knowledge and sources'),('Run / event / checkpoint','Persistent workflow progress'),('Draft / activity','Approved simulated contact'),('Reply / suppression / opportunity','CRM outcomes and opt-out')]
        for i,(title,body) in enumerate(groups):
            col=i%2;row=i//2;x=45+col*1100;y=35+row*185
            d.rounded_rectangle((x,y,x+1040,y+150),radius=16,fill='#'+PALE)
            d.text((x+25,y+23),title,font=large,fill='#'+NAVY);d.text((x+25,y+85),body,font=regular,fill='#'+MUTED)
    else:
        steps=[('Sources','Profile-owned, versioned text'),('Passages','Chunks with source offsets'),('Embeddings','Local MiniLM / 384 dimensions'),('Retrieval','Scoped pgvector similarity'),('Draft checks','Claim support and review')]
        for i,(title,body) in enumerate(steps):
            x=35+i*435;y=200
            d.rounded_rectangle((x,y,x+390,y+350),radius=18,fill='#'+PALE)
            d.text((x+24,y+30),f'0{i+1}',font=large,fill='#'+BLUE)
            d.text((x+24,y+110),title,font=large,fill='#'+NAVY)
            for j,line in enumerate(textwrap.wrap(body,20)):d.text((x+24,y+190+j*42),line,font=regular,fill='#'+MUTED)
            if i<4:d.line((x+390,y+175,x+430,y+175),fill='#'+BLUE,width=5)
    d.text((50,830),footer,font=ImageFont.truetype(pick_font(),26),fill='#'+MUTED)
    target=ASSETS/f'{name}.png';canvas.save(target);return target


def report_blocks():
    lines=(ROOT/'docs/PROJECT_REPORT.md').read_text(encoding='utf-8-sig').splitlines();result=[];i=0;started=False
    while i<len(lines):
        line=lines[i].strip()
        if line=='## Abstract':started=True
        if not started or not line:i+=1;continue
        if line.startswith('```'):
            code=[];i+=1
            while i<len(lines) and not lines[i].startswith('```'):code.append(lines[i]);i+=1
            result.append(('code','\n'.join(code)))
        elif line.startswith('|'):
            rows=[]
            while i<len(lines) and lines[i].strip().startswith('|'):
                cells=[cell.strip() for cell in lines[i].strip().strip('|').split('|')]
                if not all(re.fullmatch(r'[:\- ]+',cell) for cell in cells):rows.append(cells)
                i+=1
            result.append(('table',rows));continue
        elif line.startswith('!['):
            match=re.fullmatch(r'!\[(.*?)\]\((.*?)\)',line)
            if match:result.append(('image',(match[1],ROOT/'docs'/match[2])))
        elif line.startswith('### '):result.append(('h2',line[4:]))
        elif line.startswith('## '):result.append(('h1',line[3:]))
        elif line.startswith('- '):result.append(('bullet',line[2:]))
        else:result.append(('p',line))
        i+=1
    return result


def clear_markup(text):return re.sub(r'\[([^\]]+)\]\(([^)]+)\)',r'\1 (\2)',text).replace('**','').replace('`','')


def shade(cell,fill):
    value=OxmlElement('w:shd');value.set(qn('w:fill'),fill);cell._tc.get_or_add_tcPr().append(value)


def word_report(blocks):
    doc=Document();section=doc.sections[0]
    section.page_width=DInches(8.2677);section.page_height=DInches(11.6929)
    section.top_margin=DInches(.8);section.bottom_margin=DInches(.8);section.left_margin=DInches(.9);section.right_margin=DInches(.9)
    section.different_first_page_header_footer=True
    normal=doc.styles['Normal'];normal.font.name='Times New Roman';normal.font.size=DPt(11.5);normal.font.color.rgb=DColor.from_string(INK)
    normal.paragraph_format.line_spacing=1.18;normal.paragraph_format.space_after=DPt(8)
    for name,size in [('Title',36),('Subtitle',18),('Heading 1',21),('Heading 2',14),('Heading 3',12)]:
        style=doc.styles[name];style.font.name='Calibri';style.font.size=DPt(size);style.font.color.rgb=DColor.from_string(NAVY)
        style.paragraph_format.keep_with_next=True;style.paragraph_format.space_before=DPt(14);style.paragraph_format.space_after=DPt(9)
    header=section.header.paragraphs[0];header.text='SALESGENIE AI  /  PROJECT REPORT';header.style='Caption'
    footer=section.footer.paragraphs[0];footer.alignment=WD_ALIGN_PARAGRAPH.RIGHT
    footer.add_run('SalesGenie AI   |   ')
    field=OxmlElement('w:fldSimple');field.set(qn('w:instr'),'PAGE');footer._p.append(field)
    for _ in range(4):doc.add_paragraph()
    p=doc.add_paragraph('PROJECT IMPLEMENTATION & EVALUATION',style='Subtitle');p.alignment=1
    p=doc.add_paragraph(TITLE,style='Title');p.alignment=1
    p=doc.add_paragraph(SUBTITLE,style='Subtitle');p.alignment=1
    for _ in range(4):doc.add_paragraph()
    p=doc.add_paragraph('Software engineering project report\n1 December 2026');p.alignment=1
    p=doc.add_paragraph('React · Express · PostgreSQL · LangGraph\nEvidence-based workflow with human review');p.alignment=1
    doc.add_page_break()
    doc.add_heading('Contents',0)
    for kind,value in blocks:
        if kind=='h1':doc.add_paragraph(value,style='Normal')
    doc.add_paragraph('Figures',style='Heading 2')
    for kind,value in blocks:
        if kind=='image':doc.add_paragraph(value[0],style='Caption')
    for kind,value in blocks:
        if kind=='h1':
            doc.add_page_break();doc.add_heading(value,1)
        elif kind=='h2':doc.add_heading(value,2)
        elif kind=='table':
            table=doc.add_table(rows=1,cols=len(value[0]));table.style='Light Shading Accent 1'
            for i,row in enumerate(value):
                cells=table.rows[0].cells if i==0 else table.add_row().cells
                for cell,text in zip(cells,row):
                    cell.text=clear_markup(text)
                    for p in cell.paragraphs:
                        p.paragraph_format.space_after=DPt(4);p.paragraph_format.space_before=DPt(3)
                        for run in p.runs:run.font.name='Calibri';run.font.size=DPt(9)
                    if i==0:
                        shade(cell,NAVY)
                        for run in cell.paragraphs[0].runs:run.font.color.rgb=DColor(255,255,255);run.bold=True
            repeat=OxmlElement('w:tblHeader');table.rows[0]._tr.get_or_add_trPr().append(repeat)
            doc.add_paragraph()
        elif kind=='image':
            p=doc.add_paragraph();p.alignment=1;p.add_run().add_picture(str(value[1]),width=DInches(6.4))
            caption=doc.add_paragraph(value[0],style='Caption');caption.alignment=1
        elif kind=='code':
            for line in value.splitlines():
                p=doc.add_paragraph();p.paragraph_format.space_after=DPt(2);run=p.add_run(line);run.font.name='Consolas';run.font.size=DPt(8.5)
        else:doc.add_paragraph(clear_markup(value),style='List Bullet' if kind=='bullet' else 'Normal')
    doc.core_properties.title=f'{TITLE} — Project Report';doc.core_properties.subject=SUBTITLE;doc.core_properties.author='SalesGenie AI project';doc.core_properties.comments='Generated using python-docx; recorded evidence and unperformed evaluation are distinguished.'
    target=OUT/'SalesGenie-Project-Report.docx';doc.save(target)
    reopened=Document(target);assert len(reopened.tables)>=6 and len(reopened.inline_shapes)==3
    return {'paragraphs':len(reopened.paragraphs),'tables':len(reopened.tables),'figures':len(reopened.inline_shapes)}


def pdf_report(blocks):
    pdfmetrics.registerFont(TTFont('SGBody',pick_font(True)))
    pdfmetrics.registerFont(TTFont('SGHead',pick_font()))
    pdfmetrics.registerFont(TTFont('SGHeadBold',pick_font(bold=True)))
    styles={
      'body':ParagraphStyle('body',fontName='SGBody',fontSize=10.7,leading=15.5,textColor=colors.HexColor('#'+INK),spaceAfter=8),
      'h1':ParagraphStyle('h1',fontName='SGHeadBold',fontSize=21,leading=26,textColor=colors.HexColor('#'+NAVY),spaceAfter=18,keepWithNext=True),
      'h2':ParagraphStyle('h2',fontName='SGHeadBold',fontSize=13.5,leading=18,textColor=colors.HexColor('#'+NAVY),spaceBefore=13,spaceAfter=8,keepWithNext=True),
      'caption':ParagraphStyle('caption',fontName='SGHead',fontSize=9,leading=12,textColor=colors.HexColor('#'+MUTED),alignment=1,spaceBefore=5,spaceAfter=15),
      'cell':ParagraphStyle('cell',fontName='SGHead',fontSize=8.4,leading=11.5,textColor=colors.HexColor('#'+INK),wordWrap='CJK'),
      'headcell':ParagraphStyle('headcell',fontName='SGHeadBold',fontSize=8.6,leading=11.5,textColor=colors.white),
    }
    toc=TableOfContents();toc.levelStyles=[ParagraphStyle('toc0',fontName='SGHead',fontSize=11,leading=16,spaceBefore=8,textColor=colors.HexColor('#'+NAVY)),ParagraphStyle('toc1',fontName='SGHead',fontSize=9.5,leading=13,leftIndent=15,spaceBefore=3,textColor=colors.HexColor('#'+MUTED))]
    class Report(BaseDocTemplate):
        def afterFlowable(self,flowable):
            if isinstance(flowable,Paragraph) and flowable.style.name in ['h1','h2']:
                if flowable.getPlainText() in ['Contents','PROJECT IMPLEMENTATION & EVALUATION']:return
                level=0 if flowable.style.name=='h1' else 1;key=f'heading-{self.seq.nextf("heading")}'
                self.canv.bookmarkPage(key);self.canv.addOutlineEntry(flowable.getPlainText(),key,level,False)
                self.notify('TOCEntry',(level,flowable.getPlainText(),self.page,key))
    target=OUT/'SalesGenie-Project-Report.pdf';doc=Report(str(target),pagesize=A4,leftMargin=54,rightMargin=54,topMargin=54,bottomMargin=52,title=f'{TITLE} — Project Report',author='SalesGenie AI project')
    def chrome(c,d):
        if d.page==1:return
        c.saveState();c.setStrokeColor(colors.HexColor('#'+LINE));c.line(54,805,541,805);c.line(54,38,541,38)
        c.setFont('SGHead',8);c.setFillColor(colors.HexColor('#'+MUTED));c.drawString(54,816,'SALESGENIE AI  /  PROJECT REPORT');c.drawRightString(541,24,f'{d.page:02d}');c.restoreState()
    doc.addPageTemplates(PageTemplate(id='report',frames=[Frame(54,52,A4[0]-108,A4[1]-106,id='body',leftPadding=0,rightPadding=0,topPadding=0,bottomPadding=0)],onPage=chrome))
    title_style=ParagraphStyle('cover',fontName='SGHeadBold',fontSize=39,leading=45,textColor=colors.HexColor('#'+NAVY),spaceAfter=18)
    subtitle_style=ParagraphStyle('subtitle',fontName='SGHead',fontSize=23,leading=29,textColor=colors.HexColor('#'+NAVY),spaceAfter=24)
    story=[Spacer(1,100),Paragraph('PROJECT IMPLEMENTATION &amp; EVALUATION',styles['h2']),Spacer(1,20),Paragraph(TITLE,title_style),Paragraph(SUBTITLE,subtitle_style),Spacer(1,55),Paragraph('Software engineering project report',styles['body']),Paragraph('3 December 2026',styles['body']),Spacer(1,30),Paragraph('React · Express · PostgreSQL · LangGraph',styles['body']),Paragraph('Evidence-based workflow with human review',styles['body']),PageBreak(),Paragraph('Contents',styles['h1']),toc]
    for kind,value in blocks:
        if kind=='h1':story.extend([PageBreak(),Paragraph(escape(value),styles['h1'])])
        elif kind=='h2':story.append(Paragraph(escape(value),styles['h2']))
        elif kind=='table':
            rows=[[Paragraph(escape(clear_markup(cell)),styles['headcell' if i==0 else 'cell']) for cell in row] for i,row in enumerate(value)]
            width=(A4[0]-108)/len(rows[0]);table=Table(rows,colWidths=[width]*len(rows[0]),repeatRows=1,hAlign='LEFT')
            table.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#'+NAVY)),('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),8),('RIGHTPADDING',(0,0),(-1,-1),8),('TOPPADDING',(0,0),(-1,-1),8),('BOTTOMPADDING',(0,0),(-1,-1),8),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,colors.HexColor('#F4F6FA')]),('LINEBELOW',(0,0),(-1,0),.5,colors.HexColor('#'+LINE))]))
            story.extend([table,Spacer(1,12)])
        elif kind=='image':
            story.extend([PDFImage(str(value[1]),width=A4[0]-108,height=(A4[0]-108)*900/2200),Paragraph(escape(value[0]),styles['caption'])])
        elif kind=='code':story.extend([Preformatted(value,ParagraphStyle('code',fontName='Courier',fontSize=8,leading=11,spaceBefore=5,spaceAfter=12))])
        else:story.append(Paragraph(('• ' if kind=='bullet' else '')+escape(clear_markup(value)),styles['body']))
    doc.multiBuild(story);return {'pages':doc.page}


def rgb(value):return RGBColor.from_string(value)
def text(slide,x,y,w,h,content,size=20,color=INK,bold=False,fill=None):
    assert x>=0 and y>=0 and x+w<=13.334 and y+h<=7.5
    if fill:
        shape=slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE,Inches(x),Inches(y),Inches(w),Inches(h));shape.fill.solid();shape.fill.fore_color.rgb=rgb(fill);shape.line.fill.background()
    else:shape=slide.shapes.add_textbox(Inches(x),Inches(y),Inches(w),Inches(h))
    frame=shape.text_frame;frame.clear();frame.word_wrap=True;frame.margin_left=Inches(.14 if fill else 0);frame.margin_right=Inches(.14 if fill else 0);frame.margin_top=Inches(.1 if fill else 0);frame.margin_bottom=0
    for index,line in enumerate(content.split('\n')):
        paragraph=frame.paragraphs[0] if index==0 else frame.add_paragraph();paragraph.text=line;paragraph.font.name='Calibri';paragraph.font.size=Pt(size);paragraph.font.bold=bold;paragraph.font.color.rgb=rgb(color);paragraph.space_after=Pt(6)
    GEOMETRY.append({'x':x,'y':y,'w':w,'h':h,'text':content,'font':size,'color':color,'fill':fill,'bold':bold})
    return shape

def line(slide,x1,y1,x2,y2,color=BLUE,width=1.5):
    shape=slide.shapes.add_connector(MSO_CONNECTOR.STRAIGHT,Inches(x1),Inches(y1),Inches(x2),Inches(y2));shape.line.color.rgb=rgb(color);shape.line.width=Pt(width)
    GEOMETRY.append({'kind':'line','x1':x1,'y1':y1,'x2':x2,'y2':y2,'color':color,'width':width})

def card(slide,x,y,w,h,title,body,number=None):
    text(slide,x,y,w,h,'',fill=PALE)
    top=y+.2
    if number:text(slide,x+.2,top,w-.4,.35,number,13,BLUE,True);top+=.45
    title_height=.45 if h<2 else .85
    body_top=top+(.58 if h<2 else .95)
    text(slide,x+.2,top,w-.4,title_height,title,22 if h<2 else 23,NAVY,True)
    text(slide,x+.2,body_top,w-.4,y+h-body_top-.12,body,17,MUTED)


def presentation():
    source=[item for item in json.loads((OUT/'slides.json').read_text(encoding='utf-8')) if item.get('kind') not in ('references','real-evaluation','live-demo-evidence','discovery-budget','retrieval-proof')]
    # Preserve reviewed factual content and notes; replace promotional headings and weak layouts.
    titles=['SalesGenie AI','Problem statement','Project objectives','End-to-end workflow','System architecture','Specialized agent responsibilities','LLM, backend and human roles','External tools and API integration','Retrieval-augmented generation','Explainable lead qualification','Persistent workflow and recovery','Security and user control','Automated verification results','Evaluation methodology','Demonstration sequence','Limitations and future work','Conclusion']
    for slide,title in zip(source,titles):slide['title']=title
    source[0]['subtitle']=SUBTITLE
    source[3]['notes']='Select a business profile and ICP, then start an automatic campaign with explicit research/outreach options. The backend inspects suitable saved leads first. Discover can return up to 100 companies; the user chooses a one-to-five-company contact lookup ceiling. The model selects eligible company IDs, the backend enforces limits, and valid contacts are saved automatically. Only up to three contacts are selected for the downstream qualification/outreach batch. Human fit and draft decisions remain separate. Contact and replies are simulated.'
    source[8]['body']=['Product sources / Business brief + notes','Source passages / Overlapping chunks','Local embeddings / MiniLM: 384 dimensions','Vector retrieval / Owner and profile filters','Draft checks / Source support and review']
    source[8]['notes']='Both manual Generate draft and automatic campaigns prepare a versioned Business profile brief from the saved business description and notes. Duplicate entry in Product knowledge is unnecessary; additional documents are optional. The pinned local MiniLM embeds chunks into pgvector. Retrieval uses the selected profile and the reply or outreach question. An ICP defines the customer target; it is not a substitute for product facts. Multiple ICP versions for a profile share its product sources.'
    source[5]['body']=['BusinessProfileAgent / LLM-generated structured ICP','LeadFinderAgent / Reuse, research and auto-save','QualifierAgent / Rule-based fit; review exceptions','OutreachAgent / Prepare RAG and sourced drafts','ResponseAgent / Intent and grounded follow-up','CRMUpdateAgent / Validated, idempotent CRM writes']
    source[7]['body']=['Discover: up to 100 company suggestions; no search credits.','Domain Search: up to 10 contacts per selected company.','Verification has separate app attempt limits.','Backend validates tool arguments, ownership and saved results.']
    source[7]['notes']='Company discovery uses the selected ICP query and is separate from finding contact emails. Domain Search receives the company domain. Hunter documents one Search credit per one-to-ten returned addresses per domain on Data Plan APIs; actual billing/access and query allowances remain account-specific. There is no application daily/monthly Discover cap now; basic rate/concurrency protection remains. Contact and verification app counters are not Hunter balance readings. See Hunter API V2 and Data Plan documentation, accessed 3 December 2026.'
    source[10]['body']=['Durable state, worker leases and validated review resumes.','Separate fit, draft and reply decisions; no invented approvals.','Company budget is saved; retries cannot reset it.','Ceilings: 3 selected leads, 30 steps, 16 model calls, 10 tools.']
    source[10]['notes']='The selected-lead ceiling controls the qualification/outreach batch; additional valid imported contacts remain in Leads. The user company-lookup ceiling is one to five and also counts cached company lookups. Paid contact attempt caps are separate. Provider failures are not retried automatically; safe summaries distinguish model rate limits/timeouts and invalid decisions. When contact allowance is exhausted, fresh owned cache reads can still work; otherwise research stops before another model/provider call. Historic live-demo consumption is measured separately from current execution ceilings.'
    # Keep narrow flow-card captions short enough for the wider Linux fallback fonts.
    source[14]['body']=['Register / Fictional demo account','Start campaign / Selected ICP and lead goal','Agent research / Reuse or save tool results','Draft approval / Simulated contact','Follow-up review / CRM and timeline']
    source[14]['notes']='Use a profile from samplebusiness.md, select its ICP and set the company ceiling. Find leads alone discovers/saves/qualifies contacts; enable Prepare sourced outreach drafts for the full campaign. Resolve fit reviews, inspect a sourced draft and Product context used, approve it and record simulated contact. Enter a product-specific simulated reply, inspect the grounded follow-up and its source snapshot, then review CRM activity. All seven samples have country-specific targets and expected supported/unsupported answers; these are test prompts, not a measured accuracy benchmark.'
    evidence=json.loads((OUT/'verification.json').read_text(encoding='utf-8'))
    source[12]['body']=[f"{evidence['backend']['passed']} / Backend tests passed",f"{evidence['database']['passed']} / PostgreSQL tests passed",f"{evidence['ui']['serverRendersPassed']} / React render checks passed",'Pending / Independent human evaluation']
    if (ROOT/'docs/evaluation/real-results.json').exists():
        source[13]['body']=['763 source records / 98 missing industry values','20-record diagnostic / Frozen 10 + 10 split','Reference labels / Assistant-authored; human review pending','Separate measurements / Filtering, scoring and review coverage']
        source[13]['notes']='The supplied CSV remains outside the CRM. Its Windows-1252 source copy and source hash were preserved. A purposive twenty-record sample was annotated before production predictions. The labels are provisional assistant references, not independent human ground truth; no population-accuracy claim is justified.'
        source[15]['body']=['Current company-status verification is not connected.','Independent labels, human draft ratings and browser review remain pending.','Latest features use mocked regression; historic live evidence is separate.','Public hosting and real messaging remain future extensions.']
        source.insert(14,{'eyebrow':'REAL-DATA DIAGNOSTIC / PROVISIONAL LABELS','title':'Measured CSV results and review coverage','kind':'real-evaluation','body':['20 records: 5 industry/region matches; 15 excluded.','All 5 matches need review; 0 automatically approved.','Held-out binary approval: accuracy 0.70; recall 0; precision undefined.','Small purposive sample; not full-system or population accuracy.'],'notes':'The mandatory industry/region filter agrees with the provisional references: development TP2/TN8 and held-out TP3/TN7, with zero FP/FN. This is a narrow retrieval check on a purposive sample. Score-only and automatic-approval decisions predict no positives: development accuracy .80 and held-out .70; both have recall/F1 zero and precision undefined. All twenty lack company size, and exact role matching misses semantic title variants. The routing result is fifteen exclusions plus five review abstentions, not five definitive rejections. Offline measurement made zero provider requests and zero CRM writes. Groq ICP generation and the separate saved functional demo must be reported separately.'})
    live_file=ROOT/'docs/evaluation/live-demo-results.json'
    if live_file.exists():
        live=json.loads(live_file.read_text(encoding='utf-8'))
        if live['status']=='completed':
            source.insert(15,{'eyebrow':'SAVED LIVE-PROVIDER DEMONSTRATION','title':'Completed agent workflow evidence','kind':'live-demo-evidence','body':[f"{live['leads']['synthetic']} saved fixtures + {live['leads']['hunter']} Hunter contact; one search and one lookup.",f"{live['drafts']['total']} source-backed drafts; 3 replies; {live['opportunities']} simulated opportunity.",f"{live['workflowUsage']['steps']} steps, {live['workflowUsage']['toolCalls']} tool calls, {live['workflowUsage']['modelCalls']} workflow model calls.",'Opt-out and replay checks passed; demo approvals are automated.'],'notes':'The saved primary-account workflow completed using real Groq and bounded Hunter access. It generated three initial drafts and one grounded follow-up, recorded four simulated contact activities, classified three prescribed clear replies, created one simulated opportunity and persisted one opt-out. Post-run verification checked five claim excerpts against five citations in owned sources, blocked another opted-out simulation, and confirmed a completed run cannot replay. Two account logins and owner isolation passed. The six workflow model calls exclude separate ICP generation and failed earlier local attempts; the instrumented total was nine attempts, including those earlier failures. Approvals were explicitly labelled automated evaluation reviews, not independent human ratings. No real outbound messages were sent; no CSV contacts were imported into CRM.'})
    source.insert(next(i for i,item in enumerate(source) if item['title']=='External tools and API integration')+1,{'eyebrow':'LEAD FINDER / CURRENT POLICY','title':'Discovery and contact lookup budgets','kind':'discovery-budget','body':['Discover up to 100 companies; reuse suitable saved leads.','User ceiling: 1-5 company lookups, up to 10 contacts per domain.','Save returned contacts; select at most 3 for this workflow.','Unknown company status stays unknown; fit checks use backend rules.'],'notes':'Company suggestions can be explored without search-credit charges, subject to Hunter access, rate and query allowances. The backend has already scanned saved leads; when companies exist, the model selects a contact target or finishes, rather than repeatedly discovering or scanning. Backend code validates owned company IDs, freshness, duplicate attempts and the saved company ceiling. It saves eligible contacts and enforces separate paid contact/verification attempt caps. A company name/domain does not prove current operating status, size, industry or buying intent. No company-status research source is connected; closure detection is pending.'})
    source.insert(next(i for i,item in enumerate(source) if item['title']=='Retrieval-augmented generation')+1,{'eyebrow':'OUTREACH AND FOLLOW-UP / SOURCE EVIDENCE','title':'Product context visible beside each draft','kind':'retrieval-proof','body':['Business description + notes prepare automatically; extra documents optional.','Product context used shows exact retrieved passages and source versions.','Cited and uncited chunks are labelled; similarity is not confidence.','Snapshots include the source profile and ICP; old drafts are not fabricated.'],'notes':'Manual and automatic drafting now share business-brief preparation. New drafts save the actual retrieval snapshot in owner-scoped grounding JSON: source profile/ICP, product description, question, available embedding metadata, passage text, versions, document/chunk references and similarity. The same card displays evidence for ResponseAgent follow-ups. Source text is escaped, and later source edits preserve historical snapshots while marking stale drafts. The view supports inspection, not independent proof of product truth or answer quality. Older drafts without saved retrieval evidence are labelled as such and need explicit new generation to record a new snapshot.'})
    source.append({'eyebrow':'SOURCES','title':'References','kind':'references','body':['LangGraph — JavaScript orchestration documentation','Lewis et al. (2020) — Retrieval-Augmented Generation','Reimers & Gurevych (2019) — Sentence-BERT','pgvector — PostgreSQL vector extension','Hunter — Discover, Domain Search and API credit rules'],'notes':'Primary references: https://docs.langchain.com/oss/javascript/langgraph/overview ; https://arxiv.org/abs/2005.11401 ; https://aclanthology.org/D19-1410/ ; https://github.com/pgvector/pgvector ; https://hunter.io/api-documentation/v2 ; https://help.hunter.io/en/articles/12149400-hunter-api-for-data-plans . Project-specific behavior is evidenced by the repository source and verification ledger.'})
    prs=Presentation();prs.slide_width=Inches(13.333333);prs.slide_height=Inches(7.5)
    layouts=[]
    for i,data in enumerate(source):
        GEOMETRY.clear();slide=prs.slides.add_slide(prs.slide_layouts[6]);kind=data.get('kind','body');cover=kind=='cover';background=NAVY if cover else WHITE
        slide.background.fill.solid();slide.background.fill.fore_color.rgb=rgb(background)
        text(slide,.65,.38,11.9,.35,data['eyebrow'],12,'BECDE2' if cover else MUTED)
        text(slide,.65,1.05,12,1.35,data['title'],53 if cover else 37,WHITE if cover else NAVY,True)
        if cover:
            text(slide,.65,2.65,10.9,1.3,data.get('subtitle','Specialized responsibilities. Shared context. Human review.'),27,'D9E3F1')
            for j,item in enumerate(data['body']):text(slide,.65,5.0+j*.6,11.8,.52,item,20,'EDF2FA')
            line(slide,.65,4.55,12.6,4.55,'557397',1)
        elif kind=='flow':
            nodes=data['body'];w=(12-.22*(len(nodes)-1))/len(nodes)
            for j,item in enumerate(nodes):
                x=.65+j*(w+.22);main,*detail=item.split(' / ')
                card(slide,x,2.9,w,2.45,main,detail[0] if detail else '',f'{j+1:02d}')
                if j<len(nodes)-1:line(slide,x+w,4.1,x+w+.22,4.1)
            text(slide,.65,5.95,11.9,.65,'Review checkpoints preserve user control. Contact and reply outcomes are simulated.',17,MUTED)
        elif kind=='architecture':
            labels=[('React interface','Profiles, leads, knowledge and review screens'),('Express services','Routes → controllers → validated business logic'),('PostgreSQL + pgvector','CRM records, checkpoints and product passages'),('LangGraph worker','Specialized nodes, budgets and review pauses')]
            for j,(title,body) in enumerate(labels):
                x=.65+(j%2)*6.1;y=2.65+(j//2)*1.75
                card(slide,x,y,5.8,1.5,title,body)
            line(slide,6.45,3.4,6.75,3.4);line(slide,9.65,4.15,9.65,4.4);line(slide,6.75,5.15,6.45,5.15)
            text(slide,.65,6.4,11.9,.4,'Backend adapters: Hunter for research · Groq for generation · Local MiniLM for embeddings',16,MUTED)
        elif kind=='agents':
            for j,item in enumerate(data['body']):
                title,body=item.split(' / ',1);x=.65+(j%2)*6.1;y=2.65+(j//2)*1.17
                text(slide,x,y,5.7,.46,title,23,NAVY,True);text(slide,x,y+.49,5.7,.43,body,18,MUTED);line(slide,x,y+1, x+5.7,y+1,LINE,.8)
        elif kind=='weights':
            for j,item in enumerate(data['body']):
                title,value=item.split(' / ');y=2.7+j*.77
                text(slide,.65,y,3.1,.5,title,23,NAVY);text(slide,11.6,y,.7,.5,value,23,BLUE,True)
                bar=slide.shapes.add_shape(MSO_SHAPE.RECTANGLE,Inches(4),Inches(y+.08),Inches(int(value)/35*6.9),Inches(.29));bar.fill.solid();bar.fill.fore_color.rgb=rgb(BLUE);bar.line.fill.background()
                GEOMETRY.append({'x':4,'y':y+.08,'w':int(value)/35*6.9,'h':.29,'text':'','font':10,'color':BLUE,'fill':BLUE,'bold':False})
            text(slide,.65,6.05,11.7,.7,'High Fit ≥75 · Medium Fit ≥40. Missing evidence and mandatory mismatches still control the review gate.',17,MUTED)
        elif kind=='evidence':
            for j,item in enumerate(data['body']):
                value,label=item.split(' / ',1);x=.65+(j%2)*6.1;y=2.65+(j//2)*1.65
                text(slide,x,y,5.7,.9,value,48 if value!='Pending' else 34,BLUE,True);text(slide,x,y+.93,5.7,.52,label,19,MUTED)
            text(slide,.65,6.45,11.7,.3,'Recorded local checks with mocked providers. These counts do not measure real-world sales quality.',14,MUTED)
        elif i==6:
            for j,(title,body) in enumerate([('LANGUAGE MODEL','Structured ICPs, bounded tool choices and sourced drafts.'),('BACKEND','Ownership, scores, validation, persistence and execution budgets.'),('HUMAN REVIEW','Uncertain lead fit, outreach approval and ambiguous replies.')]):card(slide,.65+j*4.1,2.8,3.8,3.1,title,body,f'{j+1:02d}')
        elif kind=='references':
            urls=['docs.langchain.com/oss/javascript/langgraph/overview','arxiv.org/abs/2005.11401','aclanthology.org/D19-1410','github.com/pgvector/pgvector','hunter.io/api-documentation/v2']
            for j,(item,url) in enumerate(zip(data['body'],urls)):
                text(slide,.65,2.55+j*.88,12,.42,item,22,NAVY);text(slide,.65,3+j*.88,12,.3,url,15,MUTED)
        else:
            for j,item in enumerate(data['body']):
                y=2.65+j*.88
                text(slide,.65,y,.45,.5,f'{j+1:02d}',15,BLUE,True);text(slide,1.3,y,11.2,.78,item,22,INK)
                if j<len(data['body'])-1:line(slide,1.3,y+.77,12.5,y+.77,LINE,.7)
        text(slide,.65,7.03,10,.22,'SALESGENIE AI  /  SOFTWARE ENGINEERING PROJECT',10,'C4D2E5' if cover else MUTED)
        text(slide,11.9,7.03,.8,.25,f'{i+1:02d} / {len(source):02d}',10,'C4D2E5' if cover else MUTED)
        slide.notes_slide.notes_text_frame.text=data['notes']
        layouts.append({'slide':i+1,'background':background,'shapes':GEOMETRY.copy()})
    prs.core_properties.title=f'{TITLE} — Project Presentation';prs.core_properties.subject=SUBTITLE;prs.core_properties.author='SalesGenie AI project'
    target=OUT/'SalesGenie-Presentation.pptx';prs.save(target);assert len(Presentation(target).slides)==len(source)
    (OUT/'slides.json').write_text(json.dumps(source,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
    (OUT/'slide-layout.json').write_text(json.dumps(layouts,indent=2)+'\n',encoding='utf-8')
    presentation_pdf(layouts)
    (OUT/'PRESENTER_NOTES.md').write_text('# Presenter notes\n\n'+'\n\n'.join(f'## {i+1}. {data["title"]}\n\n{data["notes"]}' for i,data in enumerate(source))+'\n',encoding='utf-8')
    return {'slides':len(source),'editableText':True,'notes':len(source)}


def presentation_pdf(layouts):
    canvas=Canvas(str(OUT/'SalesGenie-Presentation.pdf'),pagesize=(960,540))
    canvas.setTitle('SalesGenie AI - Project Presentation');canvas.setAuthor('SalesGenie AI project')
    overflow=[]
    for layout in layouts:
        canvas.setFillColor(colors.HexColor('#'+layout['background']));canvas.rect(0,0,960,540,stroke=0,fill=1)
        for shape in layout['shapes']:
            if shape.get('kind')=='line':
                canvas.setStrokeColor(colors.HexColor('#'+shape['color']));canvas.setLineWidth(shape['width']);canvas.line(shape['x1']*72,540-shape['y1']*72,shape['x2']*72,540-shape['y2']*72);continue
            x,y,w,h=[shape[key]*72 for key in ['x','y','w','h']]
            if shape['fill']:
                canvas.setFillColor(colors.HexColor('#'+shape['fill']));canvas.roundRect(x,540-y-h,w,h,8,stroke=0,fill=1)
            if not shape['text']:continue
            margin=10 if shape['fill'] else 0;top=7.2 if shape['fill'] else 0
            style=ParagraphStyle('slide',fontName='SGHeadBold' if shape.get('bold') else 'SGHead',fontSize=shape['font'],leading=shape['font']*1.13,textColor=colors.HexColor('#'+shape['color']))
            paragraph=Paragraph(escape(shape['text']).replace('\n','<br/>'),style)
            pw,ph=paragraph.wrap(w-2*margin,h)
            if ph+top>h+1:overflow.append({'slide':layout['slide'],'text':shape['text'],'required':round(ph+top,1),'available':round(h,1)})
            paragraph.drawOn(canvas,x+margin,540-y-top-ph)
        canvas.showPage()
    canvas.save()
    (OUT/'layout-check.json').write_text(json.dumps({'textOverflow':overflow,'slides':len(layouts)},indent=2)+'\n',encoding='utf-8')
    if overflow:print(json.dumps({'layoutNeedsReview':overflow}))


def main():
    OUT.mkdir(parents=True,exist_ok=True);ASSETS.mkdir(exist_ok=True)
    diagram('architecture',[],'Figure 3.1 · Implemented application boundaries; external providers are backend adapters.')
    diagram('data-model',[],'Figure 3.2 · Logical entity groups. Arrows/complete physical foreign keys are documented in schema.prisma.')
    diagram('rag',[],'Figure 4.1 · Source versions and ownership remain attached to retrieved passages.')
    blocks=report_blocks()
    result={'generator':'python-docx / python-pptx / ReportLab','docx':word_report(blocks),'reportPdf':pdf_report(blocks),'pptx':presentation(),'nativeOfficeAndPdfRendering':'run separate verification'}
    (OUT/'build-result.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8');print(json.dumps(result))

if __name__=='__main__':main()
