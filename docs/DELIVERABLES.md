# Project deliverables plan

The user requested project report, presentation and evaluation deliverables on 2026-12-01. Prepare them from the implemented system and observed checks; do not invent student details, business results, human ratings or live-provider measurements.

| Task | Small steps | Status |
| --- | --- | --- |
| P04a: Report outline | Define problem, objectives, requirements, architecture, agents, implementation, testing, evaluation, limitations and references. | Complete |
| P04b: Report content | Map each major claim to code, tests or a primary reference. Separate synthetic measurements from real evaluation still pending. | Complete |
| P04c: Word report | Generate editable DOCX from the Markdown report and validate its package structure. | Complete; Office rendering review pending |
| P05a: Presentation story | Explain problem → workflow → architecture → agents/tools → RAG → demo → evidence → limits. | Complete |
| P05b: PowerPoint | Generate an editable widescreen PPTX, architecture/workflow diagrams and presenter notes. | Complete; 17 slides |
| P05c: Presentation checks | Check slide count, bounds, XML, relationships and matching claims; provide a visual overview. | Complete; schematic preview has no estimated overflow |
| P06: Evaluation handoff | Provide labeled-set instructions, draft rubric, result table, rehearsal steps and a clear pending-review checklist. | Complete; actual human evaluation pending |

Commands after P04–P06, from the repository root:

```powershell
python scripts/generate-deliverables.py
python scripts/validate-deliverables.py
Start-Process ".\docs\deliverables\SalesGenie-Project-Report.docx"
Start-Process ".\docs\deliverables\SalesGenie-Presentation.pptx"
```

User verification remains pending: open Word/PowerPoint, inspect page/slide formatting, add course-required identification/formatting if applicable, rehearse the demo, and complete the real evaluation inputs. Generation and XML checks do not prove rendering in Microsoft Office.
