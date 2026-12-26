import {runEvaluationSet} from './eval-sets.js';

const report=await runEvaluationSet();
console.log(JSON.stringify(report,null,2));
if(report.failed)process.exitCode=1;
