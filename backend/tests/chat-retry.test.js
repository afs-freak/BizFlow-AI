import {afterEach,beforeEach,expect,jest,test} from '@jest/globals';
import {ReadableStream} from 'node:stream/web';
import {TextEncoder} from 'node:util';
import {providerChatStream} from '../src/llm-provider.js';

let fetchSpy,previousTimeout;
beforeEach(()=>{
 previousTimeout=process.env.LLM_TIMEOUT_MS;
 process.env.LLM_TIMEOUT_MS='5000';
 fetchSpy=jest.spyOn(globalThis,'fetch');
});
afterEach(()=>{
 fetchSpy.mockRestore();
 if(previousTimeout===undefined)delete process.env.LLM_TIMEOUT_MS;
 else process.env.LLM_TIMEOUT_MS=previousTimeout;
});

const unavailable=()=>({ok:false,status:503});
const success=()=>new Response(
 'data: {"choices":[{"delta":{"content":"Hello"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n'
);

test('retries 503 responses before opening a stream and emits output once',async()=>{
 fetchSpy.mockResolvedValueOnce(unavailable()).mockResolvedValueOnce(unavailable())
  .mockResolvedValueOnce(success());
 const deltas=[];
 const result=await providerChatStream({model:'test'},{onDelta:delta=>deltas.push(delta)});
 expect(fetchSpy).toHaveBeenCalledTimes(3);
 expect(result.content).toBe('Hello');
 expect(deltas).toEqual(['Hello']);
});

test('stops after two retries and does not retry other HTTP statuses',async()=>{
 fetchSpy.mockResolvedValue(unavailable());
 await expect(providerChatStream({})).rejects.toMatchObject({code:'server',diagnostic:{httpStatus:503}});
 expect(fetchSpy).toHaveBeenCalledTimes(3);
 fetchSpy.mockClear().mockResolvedValue({ok:false,status:429});
 await expect(providerChatStream({})).rejects.toMatchObject({code:'rate_limit'});
 expect(fetchSpy).toHaveBeenCalledTimes(1);
});

test('cancellation interrupts backoff before another request',async()=>{
 const controller=new AbortController();
 fetchSpy.mockImplementation(async()=>{
  setTimeout(()=>controller.abort(),10);
  return unavailable();
 });
 await expect(providerChatStream({},{signal:controller.signal})).rejects.toMatchObject({code:'cancelled'});
 expect(fetchSpy).toHaveBeenCalledTimes(1);
});

test('a stream failure after a delta never retries',async()=>{
 const bytes=new TextEncoder().encode('data: {"choices":[{"delta":{"content":"Partial"}}]}\n\n');
 fetchSpy.mockResolvedValue({ok:true,body:new ReadableStream({
  start(controller){controller.enqueue(bytes);},
  pull(controller){controller.error(new Error('Stream interrupted'));}
 })});
 const deltas=[];
 await expect(providerChatStream({},{onDelta:delta=>deltas.push(delta)})).rejects.toBeDefined();
 expect(deltas).toEqual(['Partial']);
 expect(fetchSpy).toHaveBeenCalledTimes(1);
});

test('retries can be disabled when earlier output was already sent',async()=>{
 fetchSpy.mockResolvedValue(unavailable());
 await expect(providerChatStream({},{allowRetry:false})).rejects.toMatchObject({code:'server'});
 expect(fetchSpy).toHaveBeenCalledTimes(1);
});
