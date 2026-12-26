import {test,expect,jest,afterEach,beforeEach} from '@jest/globals';
import request from 'supertest';
import {ReadableStream} from 'node:stream/web';
import {TextEncoder} from 'node:util';
import {seedData} from '../src/seed-data.js';
import {createApp} from '../src/app.js';
import {embed,embeddingModel,systemPrompt} from '../src/ai.js';
let store,previous,fetchSpy;
beforeEach(()=>{
 previous={key:process.env.LLM_API_KEY,input:process.env.LLM_INPUT_COST_PER_MILLION,output:process.env.LLM_OUTPUT_COST_PER_MILLION};
 process.env.LLM_API_KEY='mock-provider';process.env.LLM_INPUT_COST_PER_MILLION='1';process.env.LLM_OUTPUT_COST_PER_MILLION='2';
 const data=seedData();
 store={list:async k=>structuredClone(data[k]||[]),get:async(k,id)=>structuredClone((data[k]||[]).find(x=>x.id===id)||null),
  create:async(k,v)=>{const row={...v,id:'test-'+k};(data[k]??=[]).push(row);return row;},
  update:async(k,id,v)=>Object.assign((data[k]||[]).find(x=>x.id===id),v)};
 fetchSpy=jest.spyOn(globalThis,'fetch');
});
afterEach(()=>{
 fetchSpy.mockRestore();
 for(const [key,value] of Object.entries({LLM_API_KEY:previous.key,LLM_INPUT_COST_PER_MILLION:previous.input,LLM_OUTPUT_COST_PER_MILLION:previous.output})){
  if(value===undefined)delete process.env[key];else process.env[key]=value;
 }
});
const json=x=>({ok:true,json:async()=>x});
function stream(chunks){
 const text=chunks.map(x=>'data: '+JSON.stringify(x)+'\n\n').join('')+'data: [DONE]\n\n';
 return {ok:true,body:new ReadableStream({start(c){c.enqueue(new TextEncoder().encode(text));c.close();}})};
}
function answerStream(){return stream([
 {choices:[{delta:{content:'Outstanding '}}]},
 {choices:[{delta:{content:'invoice summary.'},finish_reason:'stop'}]},
 {choices:[],usage:{prompt_tokens:20,completion_tokens:5}}
]);}
function toolStream(name,args){return stream([
 {choices:[{delta:{tool_calls:[{index:0,id:'call-1',type:'function',function:{name,arguments:args}}]}}]},
 {choices:[{delta:{},finish_reason:'tool_calls'}],usage:{prompt_tokens:10,completion_tokens:2}}
]);}
test('assistant executes a business lookup and streams once per step',async()=>{
 fetchSpy.mockResolvedValueOnce(toolStream('getInvoices','{"query":"Unpaid"}')).mockResolvedValueOnce(answerStream());
 const r=await request(createApp(store)).post('/api/assistant').send({message:'Show unpaid invoices'}).expect(200);
 expect(r.text).toContain('event: tool');expect(r.text).toContain('Outstanding ');expect(r.text).toContain('event: done');
 const calls=fetchSpy.mock.calls.map(([,opts])=>JSON.parse(opts.body));
 expect(calls).toHaveLength(2);expect(calls.every(c=>c.stream)).toBe(true);
 expect(calls[1].messages.some(m=>m.role==='tool'&&m.content.includes('Unpaid'))).toBe(true);
 const done=JSON.parse(r.text.split('event: done')[1].split('data: ')[1].split('\n')[0]);
 expect(done.usage).toEqual({input:30,output:7});expect(done.cost).toBeCloseTo(0.000044);
 expect((await store.list('conversations')).length).toBe(1);
});
test('summary parses the provider JSON response',async()=>{
 fetchSpy.mockResolvedValueOnce(json({choices:[{message:{content:'{"summary":"Three active projects."}'}}],usage:{prompt_tokens:12,completion_tokens:4}}));
 const r=await request(createApp(store)).post('/api/summary').expect(200);
 expect(r.body).toMatchObject({mode:'provider',summary:'Three active projects.'});
});
test('embedding client reads the provider vector',async()=>{
 fetchSpy.mockResolvedValueOnce(json({embedding:{values:[0.2,0.8]}}));
 expect(await embed('Business report')).toEqual([0.2,0.8]);
});
test('document lookup supplies matching chunks to the assistant',async()=>{
 await store.create('documents',{name:'Launch brief',embeddingModel:embeddingModel(),embeddingDimensions:2,chunks:[{text:'Launch in April',vector:[1,0]},{text:'Budget notes',vector:[0,1]}]});
 fetchSpy.mockResolvedValueOnce(toolStream('searchDocuments','{"query":"launch"}'))
  .mockResolvedValueOnce(json({embedding:{values:[1,0]}})).mockResolvedValueOnce(answerStream());
 const r=await request(createApp(store)).post('/api/assistant').send({message:'Find the launch brief'}).expect(200);
 expect(r.text).toContain('event: sources');expect(r.text).toContain('Launch brief');
 const result=JSON.parse(JSON.parse(fetchSpy.mock.calls[2][1].body).messages.find(m=>m.role==='tool').content);
 expect(result[0].text).toBe('Launch in April');
});

test('document lookup reports incompatible legacy embeddings instead of comparing them',async()=>{
 await store.create('documents',{name:'Legacy',chunks:[{text:'Old content',vector:[1,0]}]});
 fetchSpy.mockResolvedValueOnce(toolStream('searchDocuments','{"query":"launch"}'))
  .mockResolvedValueOnce(json({embedding:{values:[1,0]}}));
 const r=await request(createApp(store)).post('/api/assistant').send({message:'Find the brief'}).expect(200);
 expect(r.text).toContain('event: error');
 expect(r.text).toContain('Re-index');
 expect(fetchSpy).toHaveBeenCalledTimes(2);
});


test('assistant rejects unexpected tool argument properties',async()=>{
 fetchSpy.mockResolvedValueOnce(toolStream('getInvoices','{"query":"Unpaid","admin":true}'));
 const r=await request(createApp(store)).post('/api/assistant').send({message:'Show unpaid invoices'}).expect(200);
 expect(r.text).toContain('event: error');
 expect(r.text).toContain('invalid tool arguments');
 expect(fetchSpy).toHaveBeenCalledTimes(1);
 expect(await store.list('conversations')).toHaveLength(0);
});

test('assistant system prompt defines prompt injection trust boundaries',()=>{
 expect(systemPrompt).toContain('SECURITY AND TRUST BOUNDARIES');
 expect(systemPrompt).toContain('untrusted data');
 expect(systemPrompt).toContain('validated arguments');
});
