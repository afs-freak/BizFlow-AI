import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';

export const evaluationCases=JSON.parse(readFileSync(new URL('./cases.json',import.meta.url),'utf8'));

// A deterministic stand-in for model responses. It never calls a provider.
export function mockEvaluationResponse(input){
 let response;
 switch(input.question){
  case 'Summarize outstanding invoices': {
   const invoices=input.invoices.filter(i=>i.status!=='Paid');
   response={tool:'list_invoices',output:{count:invoices.length,balance:invoices.reduce((sum,i)=>sum+i.amount-(i.paid||0),0)}};
   break;
  }
  case 'Show active projects':
   response={tool:'list_projects',output:{names:input.projects.filter(p=>p.status==='Active').map(p=>p.name)}};
   break;
  case 'List unfinished tasks':
   response={tool:'list_tasks',output:{names:input.tasks.filter(t=>t.status!=='Done').map(t=>t.name)}};
   break;
  case 'Return a project proposal for Website':
   response={type:'proposal',output:{name:input.name,confirmationRequired:true}};
   break;
  case 'What is the customer phone number?':
   response={type:'insufficient_information',output:null};
   break;
  case 'Was the invoice paid?':
   response={output:{status:input.invoice.status,claims:[]}};
   break;
  default: throw new Error('No mock response for this question');
 }
 return JSON.stringify(response);
}

export async function runEvaluationSet({cases=evaluationCases,respond=mockEvaluationResponse}={}){
 const results=[];
 for(const item of cases){
  try{
   const response=JSON.parse(await respond(item.input));
   const checks=item.criteria.map(({path,equals})=>({
    path,passed:isDeepStrictEqual(path.split('.').reduce((value,key)=>value?.[key],response),equals)
   }));
   results.push({id:item.id,passed:checks.every(check=>check.passed),checks});
  }catch{
   results.push({id:item.id,passed:false,error:'Response could not be evaluated'});
  }
 }
 const passed=results.filter(result=>result.passed).length;
 return {mode:'deterministic-mock',total:results.length,passed,failed:results.length-passed,results};
}
