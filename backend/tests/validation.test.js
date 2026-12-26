import {test,expect} from '@jest/globals';
import {parseEntity,parsePayment} from '../src/validation.js';

test('customer input accepts valid data and normalizes email',()=>{
  const result=parseEntity('customers',{
    name:'Northstar Studio',
    email:'  MAYA@EXAMPLE.COM  '
  });

  expect(result.email).toBe('maya@example.com');
  expect(result.status).toBe('Active');
});

test('unknown properties are rejected',()=>{
  expect(()=>parseEntity('customers',{
    name:'Northstar Studio',
    $where:'malicious expression'
  })).toThrow();
});

test('object values cannot replace expected text fields',()=>{
  expect(()=>parseEntity('customers',{
    name:{$ne:null}
  })).toThrow();
});

test('invalid calendar dates are rejected',()=>{
  expect(()=>parsePayment({
    amount:1000,
    date:'2026-02-30'
  })).toThrow();
});

test('valid payments are accepted',()=>{
  const result=parsePayment({
    amount:1000,
    date:'2026-12-25',
    reference:'PAY-001'
  });

  expect(result.amount).toBe(1000);
  expect(result.reference).toBe('PAY-001');
});

test('payment input rejects unexpected properties',()=>{
  expect(()=>parsePayment({
    amount:1000,
    date:'2026-12-25',
    $where:'malicious expression'
  })).toThrow();
});

test('payment reference length is limited',()=>{
  expect(()=>parsePayment({
    amount:1000,
    date:'2026-12-25',
    reference:'A'.repeat(121)
  })).toThrow();
});
