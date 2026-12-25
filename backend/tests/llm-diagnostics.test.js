import {test,expect,jest,beforeEach,afterEach} from '@jest/globals';
import {ReadableStream} from 'node:stream/web';
import {providerJson} from '../src/llm-provider.js';
import {assistant} from '../src/ai.js';
let fetchSpy,warn,previous;
beforeEach(()=>{
 previous=process.env.LLM_API_KEY;process.env.LLM_API_KEY='mock-provider';
 fetchSpy=jest.spyOn(globalThis,'fetch');warn=jest.spyOn(console,'warn').mockImplementation(()=>{});
});
afterEach(()=>{
 fetchSpy.mockRestore();warn.mockRestore();
 if(previous===undefined)delete process.env.LLM_API_KEY;else process.env.LLM_API_KEY=previous;
});
function errorResponse(status,providerStatus){
 const bytes=new TextEncoder().encode(JSON.stringify({error:{code:status,status:providerStatus,message:'private request text and credential'}}));
 return {ok:false,status,body:new ReadableStream({start(c){c.enqueue(bytes);c.close();}})};
}
test.each([
 [401,'UNAUTHENTICATED','authentication'],[403,'PERMISSION_DENIED','authentication'],
 [400,'INVALID_ARGUMENT','invalid_request'],[404,'NOT_FOUND','invalid_request'],
 [429,'RESOURCE_EXHAUSTED','rate_limit'],[500,'INTERNAL','server'],[503,'UNAVAILABLE','server']
])('HTTP %i is classified as %s without logging raw response data',async(status,providerStatus,category)=>{
 fetchSpy.mockResolvedValue(errorResponse(status,providerStatus));
 await expect(providerJson('/chat/completions',{})).rejects.toMatchObject({
  code:category,diagnostic:{httpStatus:status,providerResponse:{code:status,status:providerStatus}}
 });
 const diagnostic=JSON.parse(warn.mock.calls[0][1]);
 expect(diagnostic).toMatchObject({category,httpStatus:status,providerResponse:{code:status,status:providerStatus}});
 expect(JSON.stringify(warn.mock.calls)).not.toContain('private request text');
 expect(JSON.stringify(warn.mock.calls)).not.toContain('mock-provider');
});
test('network failures retain only recognized network codes',async()=>{
 fetchSpy.mockRejectedValue(new TypeError('private URL',{cause:{code:'ENOTFOUND'}}));
 await expect(providerJson('/embeddings',{})).rejects.toMatchObject({code:'network',diagnostic:{networkCode:'ENOTFOUND'}});
 expect(JSON.stringify(warn.mock.calls)).not.toContain('private URL');
});
test('connection timeouts have their own category',async()=>{
 fetchSpy.mockRejectedValue(new TypeError('private',{cause:{code:'ETIMEDOUT'}}));
 await expect(providerJson('/embeddings',{})).rejects.toMatchObject({code:'timeout'});
 expect(JSON.parse(warn.mock.calls[0][1]).category).toBe('timeout');
});
test('internal persistence failure identifies its stage without exposing the error',async()=>{
 delete process.env.LLM_API_KEY;
 const store={list:async()=>[],create:async()=>{throw new Error('private database detail');}};
 const events=[];
 const res={setHeader(){},flushHeaders(){},write:s=>events.push(s),end(){}};
 await assistant({body:{message:'private business question'}},res,store);
 expect(events.join('')).toContain('event: error');
 expect(JSON.parse(warn.mock.calls[0][1])).toMatchObject({stage:'save_conversation',category:'internal'});
 expect(JSON.stringify(warn.mock.calls)).not.toContain('private');
});
