# Project deliverables plan

The user requested report, presentation and evaluation deliverables. The original generated Office files failed their review; the report and deck have now been rebuilt with maintained document libraries and PDF copies.

| Task | Small steps | Current status |
| --- | --- | --- |
| P04a: Report structure | Cover, abstract, contents, seven numbered chapters, references and reproduction appendix. | Rebuilt |
| P04b: Report content | Requirements, architecture, roles, data model, RAG, verification and honest evaluation limits; three labeled diagrams. | Revised |
| P04c: Word and PDF | Editable DOCX, 18-page PDF, library reopen checks and native Windows PDF rendering. | Automated checks passed; user desktop Word opening pending |
| P05a: Presentation | Problem, objectives, workflow, architecture, agents, tools/RAG, evidence, demonstration and limits. | Rebuilt |
| P05b: PowerPoint and PDF | 18 editable slides, diagrams, references and embedded presenter notes. | Automated checks passed; user desktop PowerPoint opening pending |
| P05c: Visual checks | Check text bounds and inspect actual PDF page renders/contact sheets. | Passed; no measured text overflow |
| P06: Evaluation handoff | Independent-label method, rubric, evidence ledger and rehearsal instructions. | Prepared; actual human evaluation pending |

Commands, from the repository root:

```powershell
python -m pip install -r requirements-documents.txt
python scripts/generate-deliverables.py
python scripts/validate-deliverables.py
Start-Process ".\docs\deliverables\SalesGenie-Project-Report.pdf"
Start-Process ".\docs\deliverables\SalesGenie-Presentation.pdf"
Start-Process ".\docs\deliverables\SalesGenie-Project-Report.docx"
Start-Process ".\docs\deliverables\SalesGenie-Presentation.pptx"
```

Word/PowerPoint automation is not functional in this agent environment even for control documents. Actual desktop Office opening remains explicitly pending. The PDFs were independently opened/rasterized through Windows.Data.Pdf; the editable files were reopened through python-docx/python-pptx, not merely parsed as XML.
