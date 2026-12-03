"""Reopen generated Office files and check their PDFs, relationships and layouts."""
from pathlib import Path, PurePosixPath
from zipfile import ZipFile
from docx import Document
from pptx import Presentation
import json
import posixpath
import re
import xml.etree.ElementTree as ET

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'docs'/'deliverables'
REL='{http://schemas.openxmlformats.org/package/2006/relationships}'
def package_check(name):
    with ZipFile(OUT/name) as package:
        assert package.testzip() is None,'ZIP corruption'
        names=set(package.namelist())
        assert '[Content_Types].xml' in names and '_rels/.rels' in names
        for entry in names:
            if not entry.endswith(('.xml','.rels')):continue
            node=ET.fromstring(package.read(entry))
            if entry.endswith('.rels'):
                base='' if entry=='_rels/.rels' else str(PurePosixPath(entry).parent.parent)
                for relation in node.findall(REL+'Relationship'):
                    if relation.attrib.get('TargetMode')=='External':continue
                    target=posixpath.normpath(posixpath.join(base,relation.attrib['Target']))
                    assert not target.startswith('..') and target in names,(entry,target)
        return len(names)

def pdf_check(name):
    data=(OUT/name).read_bytes()
    assert data.startswith(b'%PDF-') and b'%%EOF' in data[-1024:]
    pages=len(re.findall(rb'/Type\s*/Page(?:\s|/)',data))
    assert pages>=10,(name,pages)
    return {'pages':pages,'bytes':len(data)}

def main():
    doc=Document(OUT/'SalesGenie-Project-Report.docx')
    deck=Presentation(OUT/'SalesGenie-Presentation.pptx')
    source=json.loads((OUT/'slides.json').read_text(encoding='utf-8'))
    expected_tables=sum(bool(re.fullmatch(r'\|(?:\s*:?-+:?\s*\|)+',line.strip())) for line in (ROOT/'docs/PROJECT_REPORT.md').read_text(encoding='utf-8').splitlines())
    assert len(doc.paragraphs)>100 and len(doc.tables)==expected_tables and len(doc.inline_shapes)==3
    assert len(deck.slides)==len(source) and len(source)>=18
    assert len({slide['title'] for slide in source})==len(source)
    for slide in deck.slides:
        assert slide.has_notes_slide and slide.notes_slide.notes_text_frame.text.strip()
        assert any(shape.has_text_frame and shape.text.strip() for shape in slide.shapes)
        for shape in slide.shapes:
            assert shape.left>=0 and shape.top>=0
            assert shape.left+shape.width<=deck.slide_width+50
            assert shape.top+shape.height<=deck.slide_height+50
    layout=json.loads((OUT/'layout-check.json').read_text(encoding='utf-8'))
    assert not layout['textOverflow'],layout['textOverflow']
    result={'docx':{'reopenedBy':'python-docx','parts':package_check('SalesGenie-Project-Report.docx'),'paragraphs':len(doc.paragraphs),'tables':len(doc.tables),'figures':len(doc.inline_shapes)},'pptx':{'reopenedBy':'python-pptx','parts':package_check('SalesGenie-Presentation.pptx'),'slides':len(deck.slides),'presenterNotes':len(deck.slides)},'reportPdf':pdf_check('SalesGenie-Project-Report.pdf'),'presentationPdf':pdf_check('SalesGenie-Presentation.pdf'),'textOverflow':[],'desktopOffice':'Native automation is unavailable here, including saving a new blank deck; user desktop opening remains pending.'}
    (OUT/'validation.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(result))

if __name__=='__main__':main()
