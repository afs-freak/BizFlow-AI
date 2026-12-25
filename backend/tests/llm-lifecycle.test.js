import {test,expect,jest,afterEach,beforeEach} from '@jest/globals';
import request from 'supertest';
import {ReadableStream} from 'node:stream/web';
import {TextEncoder} from 'node:util';
import {providerJson,providerChatStream} from '../src/llm-provider.js';
import {createApp} from '../src/app.js';
let fetchSpy,previous;
beforeEach(()=>{
 previous=Object.fromEntries(['LLM_API_KEY','LLM_TIMEOUT_MS','LLM_STREAM_IDLE_TIMEOUT_MS'].map(k=>[k,process.env[k]]));
 process.env.LLM_API_KEY='mock-provider';process.env.LLM_TIMEOUT_MS='1000';process.env.LLM_STREAM_IDLE_TIMEOUT_MS='100';
 fetchSpy=jest.spyOn(globalThis,'fetch');
});
afterEach(()=>{
 fetchSpy.mockRestore();
 for(const [key,value] of Object.entries(previous)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
});
const pending=()=>new Promise(()=>{});
const openStream=()=>({ok:true,body:new ReadableStream({start(){}})});
test('provider requests time out even when fetch never resolves',async()=>{
 process.env.LLM_TIMEOUT_MS='25';fetchSpy.mockImplementation(pending);
 await expect(providerJson('/embeddings',{})).rejects.toMatchObject({code:'timeout'});
});
test('caller cancellation interrupts an open stream',async()=>{
 fetchSpy.mockResolvedValue(openStream());
 const controller=new AbortController();
 const result=providerChatStream({},{signal:controller.signal});
 setTimeout(()=>controller.abort(),15);
 await expect(result).rejects.toMatchObject({code:'cancelled'});
});
test('an idle stream times out',async()=>{
 process.env.LLM_STREAM_IDLE_TIMEOUT_MS='25';fetchSpy.mockResolvedValue(openStream());
 await expect(providerChatStream({})).rejects.toMatchObject({code:'timeout'});
});
test('a truncated stream ends with an error and does not save a conversation',async()=>{
 const bytes=new TextEncoder().encode('data: {"choices":[{"delta":{"content":"Partial"}}]}\n\n');
 fetchSpy.mockResolvedValue({ok:true,body:new ReadableStream({start(c){c.enqueue(bytes);c.close();}})});
 const store={create:jest.fn()};
 const r=await request(createApp(store)).post('/api/assistant').send({message:'Hello'}).expect(200);
 expect(r.text).toContain('event: delta');expect(r.text).toContain('event: error');
 expect(r.text).not.toContain('event: done');expect(store.create).not.toHaveBeenCalled();
});
test('provider failures produce one terminal error without raw provider details',async()=>{
 fetchSpy.mockResolvedValue({ok:false,status:429});
 const r=await request(createApp({})).post('/api/assistant').send({message:'Hello'}).expect(200);
 expect(r.text.match(/event: error/g)).toHaveLength(1);
 expect(r.text).toContain('HTTP 429');expect(r.text).not.toContain('event: done');
});
test('an assistant timeout produces a terminal error',async()=>{
 process.env.LLM_TIMEOUT_MS='25';fetchSpy.mockImplementation(pending);
 const r=await request(createApp({})).post('/api/assistant').send({message:'Hello'}).expect(200);
 expect(r.text.match(/event: error/g)).toHaveLength(1);
 expect(r.text).toContain('too long');expect(r.text).not.toContain('event: done');
});
test('fragmented tool arguments are reconstructed from a successful stream',async()=>{
 const chunks=[
  {choices:[{delta:{tool_calls:[{index:0,id:'a',function:{name:'getTasks',arguments:'{"qu'}}]}}]},
  {choices:[{delta:{tool_calls:[{index:0,function:{arguments:'ery":""}'}}]},finish_reason:'tool_calls'}]},
 ];
 const text=chunks.map(x=>'data: '+JSON.stringify(x)+'\n\n').join('')+'data: [DONE]\n\n';
 fetchSpy.mockResolvedValue({ok:true,body:new ReadableStream({start(c){c.enqueue(new TextEncoder().encode(text));c.close();}})});
 const result=await providerChatStream({});
 expect(result.toolCalls[0].function).toEqual({name:'getTasks',arguments:'{"query":""}'});
});
