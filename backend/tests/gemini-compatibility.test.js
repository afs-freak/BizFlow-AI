import {test,expect,jest,beforeEach,afterEach} from '@jest/globals';
import {providerGeminiEmbedding,providerChatStream} from '../src/llm-provider.js';
import {cosine} from '../src/ai.js';

let previous,fetchSpy;
beforeEach(()=>{
 previous={base:process.env.LLM_BASE_URL,key:process.env.LLM_API_KEY};
 process.env.LLM_BASE_URL='https://generativelanguage.googleapis.com/v1beta/openai/';
 process.env.LLM_API_KEY='test-placeholder';
 fetchSpy=jest.spyOn(globalThis,'fetch');
});
afterEach(()=>{
 fetchSpy.mockRestore();
 for(const [key,value] of Object.entries({LLM_BASE_URL:previous.base,LLM_API_KEY:previous.key})){
  if(value===undefined)delete process.env[key];else process.env[key]=value;
 }
});
const json=value=>new Response(JSON.stringify(value),{status:200});

test('native embedding uses the v1beta model endpoint and document task type',async()=>{
 fetchSpy.mockResolvedValueOnce(json({embedding:{values:[0.25,0.75]}}));
 expect(await providerGeminiEmbedding('Example',{model:'gemini-embedding-001',taskType:'RETRIEVAL_DOCUMENT'})).toEqual([0.25,0.75]);
 const [url,options]=fetchSpy.mock.calls[0];
 expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent');
 expect(options.headers['x-goog-api-key']).toBe('test-placeholder');
 expect(JSON.parse(options.body)).toEqual({model:'models/gemini-embedding-001',content:{parts:[{text:'Example'}]},taskType:'RETRIEVAL_DOCUMENT'});
});

test.each([{values:[]},{values:[0,0]},{values:[1,'2']},{values:[null,1]}])('rejects invalid embedding values $values',async ({values})=>{
 fetchSpy.mockResolvedValueOnce(json({embedding:{values}}));
 await expect(providerGeminiEmbedding('Example')).rejects.toMatchObject({code:'provider'});
});

test('embedding quota errors retain status and category',async()=>{
 fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({error:{status:'RESOURCE_EXHAUSTED'}}),{status:429}));
 await expect(providerGeminiEmbedding('Example')).rejects.toMatchObject({
  code:'rate_limit',diagnostic:{httpStatus:429,providerResponse:{status:'RESOURCE_EXHAUSTED'}}
 });
 expect(fetchSpy).toHaveBeenCalledTimes(1);
});

test('stream preserves Google thought signatures across tool-call fragments',async()=>{
 const chunks=[
  {choices:[{delta:{tool_calls:[{index:0,id:'call-a',function:{name:'getProjects',arguments:'{"query":'},extra_content:{google:{thought_signature:'opaque-test'}}}]}}]},
  {choices:[{delta:{tool_calls:[{index:0,function:{arguments:'"launch"}'},extra_content:{google:{other:'value'}}}]},finish_reason:'tool_calls'}]}
 ];
 const body=chunks.map(c=>'data: '+JSON.stringify(c)+'\n\n').join('')+'data: [DONE]\n\n';
 fetchSpy.mockResolvedValueOnce(new Response(body));
 const result=await providerChatStream({model:'test',messages:[]});
 expect(fetchSpy.mock.calls[0][0]).toBe('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
 expect(result.toolCalls[0]).toMatchObject({id:'call-a',function:{name:'getProjects',arguments:'{"query":"launch"}'},extra_content:{google:{thought_signature:'opaque-test',other:'value'}}});
});

test('cosine rejects mismatched, empty and invalid vectors',()=>{
 expect(cosine([1,0],[1,0])).toBe(1);
 for(const vector of [[],[1],[NaN,1],[0,0]]) {
  expect(()=>cosine([1,0],vector)).toThrow();
 }
});
