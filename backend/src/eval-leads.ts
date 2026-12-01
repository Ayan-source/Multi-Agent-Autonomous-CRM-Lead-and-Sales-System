import { runEvaluation } from "../evaluation/evaluate-leads.ts";
try { console.log(JSON.stringify(runEvaluation(process.argv.slice(2)),null,2)); }
catch { console.error("Evaluation failed. Check the permitted CSV, independent labels, splits, ICP and command arguments. No CRM or provider calls were made.");process.exitCode=1; }
