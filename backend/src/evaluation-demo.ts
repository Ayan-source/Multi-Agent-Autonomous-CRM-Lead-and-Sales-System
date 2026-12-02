import "./env.ts";
import { runEvaluationDemo, closeEvaluationDemo, EvaluationDemoError } from "./services/evaluation-demo.service.ts";
import { ModelError } from "./services/ai/model.ts";
try { console.log(JSON.stringify(await runEvaluationDemo(process.argv[2]??"verify",process.argv.includes("--retry")),null,2)); }
catch(error){console.error(error instanceof EvaluationDemoError||error instanceof ModelError?error.message:"Evaluation demo stage failed. Inspect its saved status and local provider/database configuration. No automatic retry was made.");process.exitCode=1;}
finally{await closeEvaluationDemo();}
