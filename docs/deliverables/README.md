# Project report and presentation

The deliverables were rebuilt using python-docx, python-pptx and ReportLab after the original hand-authored Office files failed the user's opening checks. Use the PDF copies for immediate review.

| File | Purpose |
| --- | --- |
| SalesGenie-Project-Report.pdf | 18-page report with cover, paginated contents, numbered chapters, tables, diagrams, references and appendix. |
| SalesGenie-Project-Report.docx | Editable Word version, reopened successfully with python-docx. |
| SalesGenie-Presentation.pdf | 20-slide presentation PDF with actual Windows PDF rendering checked. |
| SalesGenie-Presentation.pptx | Editable widescreen PowerPoint, including presenter notes, reopened with python-pptx. |
| report-overview.png / presentation-overview.png | Contact sheets made from actual PDF page rasterization, not a schematic recreation. |
| PRESENTER_NOTES.md | Notes for presentation rehearsal. |
| slides.json | Editable slide content and speaker notes. |
| assets/ | Report architecture, logical data model and retrieval diagrams. |
| validation.json / render-validation.json | Library reopening, file checks, layout checks and actual PDF-render evidence. |
| verification.json | Application test evidence and the remaining human evaluation checks. |

Install and rebuild from the repository root:

```powershell
python -m pip install -r requirements-documents.txt
python scripts/generate-deliverables.py
python scripts/validate-deliverables.py
```

The generator uses maintained libraries rather than manually assembling Office XML. It creates both PDFs directly, without needing Microsoft Office or network/provider requests during generation. Font fallbacks support Linux CI; the report and deck include only the recorded project evidence and explicitly pending evaluations.

For actual PDF rasterization on Windows:

```powershell
.\scripts\render-pdf.ps1
.\scripts\render-pdf.ps1 -PdfPath docs/deliverables/SalesGenie-Presentation.pdf -OutputDirectory docs/deliverables/presentation-pages
python scripts/review-documents.py
```

`python scripts/verify-office.py` optionally checks native Office opening/export when pywin32 and functioning Office applications are available. In the agent environment, Word automation could not open the supplied original proposal, and PowerPoint could not save a newly created blank presentation. Native Office compatibility could therefore not be established here. This is recorded separately from the successful document-library and actual Windows PDF checks. Please verify DOCX/PPTX opening on your desktop before submission.

Add course-required identification and formatting where applicable; student/supervisor/institution details have not been invented. Real dataset metrics, independent human draft ratings, browser acceptance and live-provider measurements remain separate pending work.
