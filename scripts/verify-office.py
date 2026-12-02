"""Use separately created Office instances; never close a user's open document."""
from pathlib import Path
import json
import pythoncom
import win32com.client
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'docs'/'deliverables'
results={}
pythoncom.CoInitialize()
for kind,progid,name in [('word','Word.Application','SalesGenie-Project-Report.docx'),('powerpoint','PowerPoint.Application','SalesGenie-Presentation.pptx')]:
    app=None;document=None
    try:
        app=win32com.client.DispatchEx(progid)
        if kind=='word':
            app.Visible=False;app.DisplayAlerts=0
            document=app.Documents.Open(str(OUT/name),False,True,False)
            if document is None:raise RuntimeError('Installed Word automation returned no document; the supplied original proposal also failed this automation check.')
            results[kind]={'opened':True,'pages':int(document.ComputeStatistics(2))}
        else:
            app.DisplayAlerts=1
            document=app.Presentations.Open(str(OUT/name),True,False,False)
            if document is None:raise RuntimeError('PowerPoint did not return an opened presentation.')
            pages=OUT/'presentation-pages';pages.mkdir(exist_ok=True)
            document.Export(str(pages),'PNG',1600,900)
            document.SaveAs(str(OUT/'SalesGenie-Presentation.pdf'),32)
            results[kind]={'opened':True,'slides':int(document.Slides.Count),'nativePngExport':True,'nativePdfExport':True}
    except Exception as error:results[kind]={'opened':False,'error':str(error)}
    finally:
        if document is not None:
            try:document.Close(False) if kind=='word' else document.Close()
            except Exception:pass
        if app is not None:
            try:app.Quit()
            except Exception:pass
pythoncom.CoUninitialize()
(OUT/'office-check.json').write_text(json.dumps(results,indent=2)+'\n',encoding='utf-8')
print(json.dumps(results))
if not results['powerpoint']['opened']:raise SystemExit(1)
