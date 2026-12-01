import { readFileSync, statSync } from "node:fs";
import { summarizeDraftRatings } from "../evaluation/draft-rubric.ts";
try {
  const [file,...extra]=process.argv.slice(2);
  if(!file||extra.length||statSync(file).size>1_000_000)throw new Error("Provide one bounded ratings file.");
  console.log(JSON.stringify(summarizeDraftRatings(JSON.parse(readFileSync(file,"utf8"))),null,2));
}catch{console.error("Supply a private human ratings JSON file. See docs/EVALUATION.md for the schema; no model calls were made.");process.exitCode=1;}
