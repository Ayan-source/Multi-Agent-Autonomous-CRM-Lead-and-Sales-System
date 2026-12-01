"""Validate Office ZIP/XML relationships, slide geometry and evidence labels."""
from pathlib import Path, PurePosixPath
from zipfile import ZipFile
import json
import posixpath
import re
import xml.etree.ElementTree as ET

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'docs'/'deliverables'
REL='{http://schemas.openxmlformats.org/package/2006/relationships}'
def package_check(name):
    with ZipFile(OUT/name) as package:
        assert package.testzip() is None, 'ZIP corruption'
        names=set(package.namelist())
        assert '[Content_Types].xml' in names and '_rels/.rels' in names
        for entry in names:
            if not entry.endswith(('.xml','.rels')):continue
            node=ET.fromstring(package.read(entry))
            if entry.endswith('.rels'):
                base='' if entry=='_rels/.rels' else str(PurePosixPath(entry).parent.parent)
                ids=set()
                for relation in node.findall(REL+'Relationship'):
                    assert relation.attrib['Id'] not in ids, 'Duplicate relationship ID'
                    ids.add(relation.attrib['Id'])
                    if relation.attrib.get('TargetMode')=='External':continue
                    target=posixpath.normpath(posixpath.join(base,relation.attrib['Target']))
                    assert not target.startswith('..') and target in names, (entry,target)
        return names

def main():
    report=package_check('SalesGenie-Project-Report.docx')
    slides=package_check('SalesGenie-Presentation.pptx')
    source=json.loads((OUT/'slides.json').read_text(encoding='utf-8'))
    slide_parts=[name for name in slides if re.fullmatch(r'ppt/slides/slide\d+\.xml',name)]
    notes_parts=[name for name in slides if re.fullmatch(r'ppt/notesSlides/notesSlide\d+\.xml',name)]
    assert len(slide_parts)==len(notes_parts)==len(source)==17
    geometry=json.loads((OUT/'slide-layout.json').read_text(encoding='utf-8'))
    assert len(geometry)==len(source)
    for page in geometry:
        for shape in page['shapes']:
            assert shape['x']>=0 and shape['y']>=0
            assert shape['x']+shape['w']<=13.334 and shape['y']+shape['h']<=7.5
            assert shape['font']>=10
    report_text=(ROOT/'docs'/'PROJECT_REPORT.md').read_text(encoding='utf-8')
    for term in ['124','simulated','pending','held-out','source','References']:
        assert term.lower() in report_text.lower(),term
    result={'docxXmlParts':len(report),'slides':len(slide_parts),'presenterNotes':len(notes_parts),'relationships':'passed','geometry':'passed','xml':'passed','officeRendering':'pending user review'}
    (OUT/'validation.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(result))

if __name__=='__main__':main()
