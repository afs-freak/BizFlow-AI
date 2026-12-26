import {test,expect} from '@jest/globals';
import request from 'supertest';
import {createApp} from '../src/app.js';
import {evaluationCases,runEvaluationSet} from '../src/evaluation/eval-sets.js';

test('the deterministic set reports each case and totals',async()=>{
 const report=await runEvaluationSet();
 expect(report).toMatchObject({mode:'deterministic-mock',total:6,passed:6,failed:0});
 expect(report.results.map(result=>result.id)).toEqual(evaluationCases.map(item=>item.id));
 expect(report.results.every(result=>result.passed&&result.checks.length>0)).toBe(true);
});

test('incorrect responses fail individual criteria',async()=>{
 const report=await runEvaluationSet({cases:[evaluationCases[0]],respond:()=>JSON.stringify({tool:'wrong'})});
 expect(report).toMatchObject({total:1,passed:0,failed:1});
 expect(report.results[0].checks[0]).toEqual({path:'tool',passed:false});
});

test.each([()=>'{',()=>{throw new Error('offline');}])('malformed or failed responses are reported',async respond=>{
 const report=await runEvaluationSet({cases:[evaluationCases[0]],respond});
 expect(report).toMatchObject({total:1,passed:0,failed:1});
 expect(report.results[0]).toMatchObject({id:'invoice-summary',passed:false,error:'Response could not be evaluated'});
});

test('the evaluation endpoint returns the mock report',async()=>{
 const response=await request(createApp({})).get('/api/evaluations/llm').expect(200);
 expect(response.body).toMatchObject({mode:'deterministic-mock',total:6,passed:6,failed:0});
});
