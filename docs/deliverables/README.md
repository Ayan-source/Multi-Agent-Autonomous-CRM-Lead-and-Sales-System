# Project report and presentation

- `SalesGenie-Project-Report.docx`: editable implementation report generated from `../PROJECT_REPORT.md`.
- `SalesGenie-Presentation.pptx`: 17 editable widescreen slides with embedded presenter notes.
- `slides.json`: presentation content, slide styles and notes source.
- `PRESENTER_NOTES.md`: notes for rehearsal without opening PowerPoint.
- `presentation-overview.png`: schematic contact sheet from the slide shape geometry; not an Office screenshot.
- `verification.json`: observed automated evidence and pending checks.
- `validation.json`: generated Office ZIP/XML/relationship/geometry validation result.

Regenerate and check from the repository root:

```powershell
python scripts/generate-deliverables.py
python scripts/validate-deliverables.py
```

The generator and validator use Python's standard library. `python scripts/preview-slides.py` optionally uses Pillow, which was already available in the author's environment, to recreate the contact sheet and estimate text bounds. It is not needed to open or regenerate the Office files.

Open the DOCX and PPTX in Word/PowerPoint and review layout before submission. Add your course-required name, student ID, supervisor/institution details and formatting where applicable; these have not been invented. Actual Office rendering, browser acceptance, real dataset metrics, human draft ratings and live-provider measurements are pending. PDF can be exported from the reviewed Word report if required by the course.

The presentation/report disclose simulated outreach and synthetic fixtures. They are implementation deliverables, not a claim that the remaining human evaluation has been completed. When new measurements are collected, update the Markdown report, slide content and evidence ledger, then regenerate both files together.
