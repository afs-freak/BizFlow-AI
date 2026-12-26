import {describe,test,expect,jest} from '@jest/globals';
import {debounce,runningTotal,invoiceLabel,scopedCount,eventLoopOrder,callbackTotal,totalPromise,hoistingExamples} from '../src/utils/javascript-concepts/index.js';
import {cosine,parseProposal} from '../src/ai.js';
import {parseEntity} from '../src/validation.js';
import request from 'supertest';
import {createApp} from '../src/app.js';
describe('JavaScript concepts',()=>{
 test('closures retain independent totals',()=>{const a=runningTotal(),b=runningTotal();expect(a(3)).toBe(3);expect(a(4)).toBe(7);expect(b(1)).toBe(1);});
 test('debounce retains the latest call',()=>{jest.useFakeTimers();const fn=jest.fn(),d=debounce(fn,20);d('a');d('b');jest.advanceTimersByTime(20);expect(fn).toHaveBeenCalledTimes(1);expect(fn).toHaveBeenCalledWith('b');jest.useRealTimers();});
 test('function declarations are available before their declaration',()=>{expect(invoiceLabel('42')).toBe('Invoice 42');expect(scopedCount()).toBe(2);});
 test('microtasks run before timers',async()=>{expect(await eventLoopOrder()).toEqual(['sync','microtask','timer']);});
 test('callback and promise totals agree',async()=>{const callback=await new Promise((resolve,reject)=>callbackTotal([2,3],(e,v)=>e?reject(e):resolve(v)));expect(callback).toBe(5);expect(await totalPromise([2,3])).toBe(5);});
 test('hoisting examples distinguish declarations, var, TDZ and expressions',()=>{
  expect(hoistingExamples()).toEqual({
   declarationResult:'Invoice INV-42',varBeforeAssignment:'undefined',subtotal:12500,
   letBeforeInitialization:'ReferenceError',pendingBalance:5000,
   constBeforeInitialization:'ReferenceError',currency:'USD',
   expressionBeforeAssignment:'TypeError',expressionResult:'1.00'
  });
 });
});
test('business inputs and AI proposals are validated',()=>{expect(()=>parseEntity('customers',{name:''})).toThrow();expect(()=>parseProposal({name:'x'})).toThrow();expect(cosine([1,0],[1,0])).toBe(1);});

test('hoisting observations are available to the Settings panel',async()=>{
 const response=await request(createApp({})).get('/api/concepts/hoisting').expect(200);
 expect(response.body).toMatchObject({varBeforeAssignment:'undefined',letBeforeInitialization:'ReferenceError',expressionBeforeAssignment:'TypeError'});
});

describe('AI proposal validation',()=>{
 test('accepts valid proposals and trims whitespace',()=>{
  expect(parseProposal({name:'  New project  ',description:'  Project details  '}))
   .toEqual({name:'New project',description:'Project details'});
 });

 test('rejects additional properties',()=>{
  expect(()=>parseProposal({name:'Project',description:'Details',admin:true})).toThrow();
 });

 test('rejects empty project names',()=>{
  expect(()=>parseProposal({name:'   ',description:'Details'})).toThrow();
 });

 test('rejects names longer than 120 characters',()=>{
  expect(()=>parseProposal({name:'A'.repeat(121),description:'Details'})).toThrow();
 });

 test('rejects descriptions longer than 2000 characters',()=>{
  expect(()=>parseProposal({name:'Project',description:'A'.repeat(2001)})).toThrow();
 });
});
